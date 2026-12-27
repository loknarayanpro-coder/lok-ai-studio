import {
  forwardToWorker,
  isValidRepoName,
  jsonResponse,
  requireAdminAccess
} from './_lib/proxy.js'

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 // 2 MB
const MAX_SVG_BYTES = 250 * 1024 // 250 KB
const ALLOWED_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'ico', 'svg'])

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
    .replace(/<!--[\s\S]*?-->/gi, '')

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
  if (res.status === 404 || res.status === 405) {
    return jsonResponse(
      {
        error: 'The Cloudflare Worker does not yet implement the /assets endpoint for committing files to public/assets in GitHub.',
        code: 'ASSETS_ENDPOINT_MISSING'
      },
      501
    )
  }
  return res
}

export async function GET(request) {
  const denied = requireAdminAccess(request)
  if (denied) return denied

  const url = new URL(request.url)
  const repo = (url.searchParams.get('repo') || '').trim()

  if (!isValidRepoName(repo)) {
    return jsonResponse({ error: 'Provide a valid repository name (?repo=owner/name).' }, 400)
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
