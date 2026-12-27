import crypto from 'node:crypto'

const DEFAULT_WORKER_URL = 'https://lok-cloudai.loknarayanpro.workers.dev'
const SESSION_COOKIE = 'lok_studio_session'
const SESSION_TTL_SECONDS = 60 * 60 * 12 // 12 hours

export function getWorkerUrl() {
  const raw = process.env.LOK_WORKER_URL?.trim() || DEFAULT_WORKER_URL
  return raw.replace(/\/+$/, '')
}

export function getAdminKey() {
  return process.env.LOK_ADMIN_KEY?.trim() || ''
}

export function getStudioPassword() {
  return process.env.LOK_STUDIO_PASSWORD?.trim() || ''
}

function getSigningSecret() {
  const explicit = process.env.LOK_SESSION_SECRET?.trim()
  if (explicit) return explicit
  const base = getStudioPassword() || getAdminKey()
  if (!base) return ''
  return crypto.createHash('sha256').update(`lok-studio-session-v1:${base}`).digest('hex')
}

export function getAuthMode() {
  const hasAdmin = Boolean(getAdminKey())
  const hasPassword = Boolean(getStudioPassword())
  if (!hasPassword && !hasAdmin) return 'unconfigured'
  if (!hasPassword) return 'studio_password_missing'
  if (!hasAdmin) return 'admin_key_missing'
  return 'studio_password'
}

export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function signSessionToken() {
  const secret = getSigningSecret()
  if (!secret) return null
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS
  const payload = Buffer.from(JSON.stringify({ exp, v: 1 })).toString('base64url')
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

export function verifySessionToken(token) {
  const secret = getSigningSecret()
  if (!secret || !token || typeof token !== 'string') return false
  const parts = token.split('.')
  if (parts.length !== 2) return false
  const [payload, sig] = parts
  const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url')
  if (!safeEqual(sig, expectedSig)) return false
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (!data || typeof data.exp !== 'number') return false
    return data.exp > Math.floor(Date.now() / 1000)
  } catch {
    return false
  }
}

export function getCookieValue(request, name) {
  const header = request.headers.get('cookie') || ''
  const pairs = header.split(';')
  for (const part of pairs) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const key = part.slice(0, idx).trim()
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim())
    }
  }
  return null
}

export function isSessionAuthenticated(request) {
  const token = getCookieValue(request, SESSION_COOKIE)
  return verifySessionToken(token)
}

export function buildSessionCookie(token, maxAgeSeconds = SESSION_TTL_SECONDS) {
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1'
  const attrs = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSeconds}`
  ]
  if (secure) attrs.push('Secure')
  return attrs.join('; ')
}

export function buildClearSessionCookie() {
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1'
  const attrs = [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0'
  ]
  if (secure) attrs.push('Secure')
  return attrs.join('; ')
}

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders
    }
  })
}

export function requireAdminAccess(request) {
  if (!getStudioPassword()) {
    return jsonResponse(
      {
        error: 'LOK_STUDIO_PASSWORD is not configured in Vercel Production environment variables.',
        code: 'STUDIO_PASSWORD_MISSING'
      },
      503
    )
  }

  if (!getAdminKey()) {
    return jsonResponse(
      {
        error: 'LOK_ADMIN_KEY is not configured in Vercel server environment variables.',
        code: 'ADMIN_KEY_MISSING'
      },
      503
    )
  }

  if (!isSessionAuthenticated(request)) {
    return jsonResponse(
      {
        error: 'Session expired or not authenticated. Please sign in again.',
        code: 'AUTH_REQUIRED'
      },
      401
    )
  }

  return null
}

export async function forwardToWorker(path, options = {}) {
  const {
    method = 'GET',
    body,
    includeAdminKey = false,
    timeoutMs = 30000
  } = options

  const url = `${getWorkerUrl()}${path}`
  const headers = { Accept: 'application/json' }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  if (includeAdminKey) {
    const key = getAdminKey()
    if (!key) {
      return jsonResponse(
        {
          error: 'LOK_ADMIN_KEY is not configured on the server.',
          code: 'ADMIN_KEY_MISSING'
        },
        503
      )
    }
    headers['X-LOK-ADMIN-KEY'] = key
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const upstream = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal
    })

    const text = await upstream.text()
    let data = null
    try {
      data = text ? JSON.parse(text) : {}
    } catch {
      data = { raw: text }
    }

    return jsonResponse(data, upstream.status)
  } catch (error) {
    if (error && error.name === 'AbortError') {
      return jsonResponse(
        { error: 'Upstream Cloudflare Worker request timed out.', code: 'UPSTREAM_TIMEOUT' },
        504
      )
    }
    console.error(`[proxy] Upstream error for ${method} ${path}:`, error?.message || error)
    return jsonResponse(
      { error: 'Unable to reach the LOK AI Cloudflare Worker.', code: 'UPSTREAM_UNREACHABLE' },
      502
    )
  } finally {
    clearTimeout(timer)
  }
}

export function isValidRepoName(value) {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > 140) return false
  return /^[a-zA-Z0-9._-]+(\/[a-zA-Z0-9._-]+)?$/.test(trimmed)
}

export function isValidProjectName(value) {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > 100) return false
  return /^[a-zA-Z0-9._-]+$/.test(trimmed)
}
