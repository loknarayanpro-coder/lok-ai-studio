import {
  forwardToWorker,
  isValidRepoName,
  jsonResponse,
  requireAdminAccess
} from './_lib/proxy.js'

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 // 2 MB
const MAX_SVG_BYTES = 250 * 1024 // 250 KB
const ALLOWED_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'ico', 'svg'])

function stripTrackingParams(urlStr) {
  if (!urlStr || typeof urlStr !== 'string') return ''
  try {
    const u = new URL(urlStr)
    u.searchParams.delete('utm_source')
    u.searchParams.delete('utm_campaign')
    u.searchParams.delete('utm_content')
    return u.toString()
  } catch {
    return urlStr
  }
}

async function searchOpenverse(query, limit, signal) {
  const endpoint =
    `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}` +
    `&page_size=${Math.min(limit * 3, 24)}&size=large&category=photograph&aspect_ratio=wide&mature=false`

  const res = await fetch(endpoint, {
    headers: {
      'User-Agent': 'lok-ai-studio/1.0 (https://lok-ai-studio.vercel.app)',
      Accept: 'application/json'
    },
    signal
  })

  if (!res.ok) {
    throw new Error(`Openverse returned HTTP ${res.status}`)
  }

  const data = await res.json()
  const results = Array.isArray(data?.results) ? data.results : []
  const images = []

  for (const item of results) {
    const imgUrl = item?.url
    if (typeof imgUrl !== 'string' || !imgUrl.startsWith('https://')) continue
    const width = Number(item.width || 0)
    const height = Number(item.height || 0)
    if (width && width < 700) continue
    if (width && height && width < height * 1.1) continue

    images.push({
      id: `ov-${item.id}`,
      title: String(item.title || query).slice(0, 120),
      url: stripTrackingParams(imgUrl),
      width: width || 1200,
      height: height || 800,
      source: item.source || item.provider || 'Openverse',
      attributionUrl: stripTrackingParams(item.foreign_landing_url || '')
    })

    if (images.length >= limit) break
  }

  return images
}

async function searchWikimedia(query, limit, signal) {
  const endpoint =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
    `&gsrsearch=${encodeURIComponent(query)}` +
    `&gsrnamespace=6&gsrlimit=${Math.min(limit * 3, 24)}` +
    `&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1200&format=json`

  const res = await fetch(endpoint, {
    headers: {
      'User-Agent': 'lok-ai-studio/1.0 (https://lok-ai-studio.vercel.app)',
      Accept: 'application/json'
    },
    signal
  })

  if (!res.ok) {
    throw new Error(`Wikimedia returned HTTP ${res.status}`)
  }

  const data = await res.json()
  const pages = Object.values(data?.query?.pages || {})
  const images = []

  for (const page of pages) {
    const info = Array.isArray(page?.imageinfo) ? page.imageinfo[0] : null
    if (!info) continue
    const mime = String(info.mime || '').toLowerCase()
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) continue
    const width = Number(info.width || 0)
    const height = Number(info.height || 0)
    if (width < 700 || height < 420) continue
    if (width < height * 1.1) continue

    const candidateUrl = stripTrackingParams(info.thumburl || info.url)
    if (!candidateUrl || !candidateUrl.startsWith('https://')) continue

    const title = String(page.title || 'Photo').replace(/^File:/i, '').replace(/\.[^.]+$/, '')
    images.push({
      id: `wm-${page.pageid}`,
      title,
      url: candidateUrl,
      width: Number(info.thumbwidth || width),
      height: Number(info.thumbheight || height),
      source: 'Wikimedia Commons',
      attributionUrl: stripTrackingParams(info.descriptionurl || '')
    })

    if (images.length >= limit) break
  }

  return images
}

async function handleStockImageSearch(url) {
  const rawQuery = (url.searchParams.get('q') || '').trim().slice(0, 100)
  const limitRaw = Number(url.searchParams.get('limit') || 6)
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.round(limitRaw), 1), 12) : 6

  if (!rawQuery) {
    return jsonResponse({ error: 'Search query (?q=...) is required.' }, 400)
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 14000)

  try {
    let images = []
    let lastError = null

    try {
      images = await searchOpenverse(rawQuery, limit, controller.signal)
    } catch (err) {
      lastError = err
    }

    if (images.length === 0) {
      try {
        images = await searchWikimedia(rawQuery, limit, controller.signal)
      } catch (err) {
        lastError = lastError || err
      }
    }

    if (images.length === 0 && lastError) {
      return jsonResponse({ error: `Image search failed: ${lastError.message}`, images: [] }, 502)
    }

    return jsonResponse({ query: rawQuery, images })
  } catch (err) {
    return jsonResponse(
      { error: err?.name === 'AbortError' ? 'Image search timed out.' : 'Unable to reach image provider.' },
      502
    )
  } finally {
    clearTimeout(timer)
  }
}

function isValidAssetFilename(name) {
  if (typeof name !== 'string') return false
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > 100) return false
  if (trimmed.includes('..') || trimmed.includes('/') || trimmed.includes('\\')) return false
  const ext = trimmed.includes('.') ? trimmed.split('.').pop().toLowerCase() : ''
  return ALLOWED_EXT.has(ext) && /^[a-zA-Z0-9._-]+$/.test(trimmed)
}

function sanitizeSvgServer(raw) {
  if (typeof raw !== 'string') return null
  let cleaned = raw
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')

  for (const tag of ['script', 'foreignObject', 'iframe', 'object', 'embed', 'applet', 'meta', 'link', 'base']) {
    cleaned = cleaned.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>|<${tag}\\b[^>]*\\/?>`, 'gi'), '')
  }

  cleaned = cleaned
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(?:xlink:)?(?:href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi, '')
    .replace(/url\s*\(\s*['"]?\s*javascript:[^)]*\)/gi, 'none')
    .trim()

  if (!/<svg\b[^>]*>/i.test(cleaned) || !/<\/svg>/i.test(cleaned)) {
    return null
  }
  return cleaned
}

async function callAssetsWorker(path, options) {
  const res = await forwardToWorker(path, options)
  if (res.status === 405) {
    return jsonResponse(
      {
        error: 'The Cloudflare Worker does not yet implement the /assets endpoint for committing files to public/assets in GitHub.',
        code: 'ASSETS_ENDPOINT_MISSING'
      },
      501
    )
  }
  if (res.status === 404) {
    const clone = res.clone()
    const payload = await clone.json().catch(() => null)
    const errText = String(payload?.error || '').toLowerCase()
    if (errText.includes('endpoint not found')) {
      return jsonResponse(
        {
          error: 'The Cloudflare Worker does not yet implement the /assets endpoint for committing files to public/assets in GitHub.',
          code: 'ASSETS_ENDPOINT_MISSING'
        },
        501
      )
    }
  }
  return res
}

export async function GET(request) {
  const denied = requireAdminAccess(request)
  if (denied) return denied

  const url = new URL(request.url)

  // Stock image search consolidated into /api/assets to stay within Vercel Hobby 12-function limit
  if (url.searchParams.has('q')) {
    return handleStockImageSearch(url)
  }

  const repo = (url.searchParams.get('repo') || '').trim()

  if (!isValidRepoName(repo)) {
    return jsonResponse({ error: 'Provide a valid repository name (?repo=owner/name) or search query (?q=...).' }, 400)
  }

  return callAssetsWorker(`/assets?repo=${encodeURIComponent(repo)}`, {
    method: 'GET',
    includeAdminKey: true,
    timeoutMs: 25000
  })
}

export async function POST(request) {
  const denied = requireAdminAccess(request)
  if (denied) return denied

  let body
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400)
  }

  const repo = typeof body?.repo === 'string' ? body.repo.trim() : ''
  const filename = typeof body?.filename === 'string' ? body.filename.trim() : ''
  const contentBase64 = typeof body?.contentBase64 === 'string' ? body.contentBase64.trim() : ''
  const svgText = typeof body?.svgText === 'string' ? body.svgText : ''
  const role = typeof body?.role === 'string' ? body.role.trim().slice(0, 24) : 'general'

  if (!isValidRepoName(repo)) {
    return jsonResponse({ error: 'A valid repository name (owner/repo) is required.' }, 400)
  }
  if (!isValidAssetFilename(filename)) {
    return jsonResponse({ error: 'Invalid asset filename or unsupported extension.' }, 400)
  }

  const ext = filename.split('.').pop().toLowerCase()
  let finalBase64 = contentBase64

  if (ext === 'svg') {
    const rawSvg = svgText || (contentBase64 ? Buffer.from(contentBase64, 'base64').toString('utf8') : '')
    if (Buffer.byteLength(rawSvg, 'utf8') > MAX_SVG_BYTES) {
      return jsonResponse({ error: 'SVG exceeds the 250 KB limit.' }, 413)
    }
    const safeSvg = sanitizeSvgServer(rawSvg)
    if (!safeSvg) {
      return jsonResponse({ error: 'SVG failed security validation.' }, 400)
    }
    finalBase64 = Buffer.from(safeSvg, 'utf8').toString('base64')
  } else {
    if (!finalBase64) {
      return jsonResponse({ error: 'Asset contentBase64 payload is required.' }, 400)
    }
    const approxBytes = Math.ceil((finalBase64.length * 3) / 4)
    if (approxBytes > MAX_UPLOAD_BYTES) {
      return jsonResponse({ error: 'Image exceeds the 2 MB limit.' }, 413)
    }
  }

  return callAssetsWorker('/assets', {
    method: 'POST',
    body: {
      repo,
      filename,
      path: `public/assets/${filename}`,
      role,
      contentBase64: finalBase64
    },
    includeAdminKey: true,
    timeoutMs: 45000
  })
}

export async function DELETE(request) {
  const denied = requireAdminAccess(request)
  if (denied) return denied

  const url = new URL(request.url)
  const repo = (url.searchParams.get('repo') || '').trim()
  const filename = (url.searchParams.get('filename') || '').trim()

  if (!isValidRepoName(repo)) {
    return jsonResponse({ error: 'A valid repository name is required.' }, 400)
  }
  if (!isValidAssetFilename(filename)) {
    return jsonResponse({ error: 'A valid asset filename is required.' }, 400)
  }

  return callAssetsWorker(
    `/assets?repo=${encodeURIComponent(repo)}&filename=${encodeURIComponent(filename)}`,
    {
      method: 'DELETE',
      includeAdminKey: true,
      timeoutMs: 30000
    }
  )
}
