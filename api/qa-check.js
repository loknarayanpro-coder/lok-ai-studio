import { jsonResponse, requireAdminAccess } from './_lib/proxy.js'

const MAX_HTML_BYTES = 512 * 1024 // 512 KB
const MAX_ASSET_CHECKS = 12

function isBlockedHostname(hostname) {
  const host = hostname.toLowerCase()
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.startsWith('[::1]')
  ) {
    return true
  }
  // Block private IPv4 literals
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])]
    if (a === 10 || a === 127 || a === 0) return true
    if (a === 169 && b === 254) return true
    if (a === 172 && b >= 16 && b <= 31) return true
    if (a === 192 && b === 168) return true
  }
  return false
}

function resolveSafeUrl(raw, base) {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('mailto:') || trimmed.startsWith('tel:') || trimmed.startsWith('javascript:')) {
    return null
  }
  try {
    const resolved = new URL(trimmed, base)
    if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return null
    if (isBlockedHostname(resolved.hostname)) return null
    return resolved.toString()
  } catch {
    return null
  }
}

async function checkAssetReachability(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)
  try {
    let res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: controller.signal })
    if (res.status === 405 || res.status === 403) {
      res = await fetch(url, { method: 'GET', redirect: 'follow', signal: controller.signal })
    }
    return { url, ok: res.ok, status: res.status }
  } catch {
    return { url, ok: false, status: 0 }
  } finally {
    clearTimeout(timer)
  }
}

function extractAttr(tag, attrName) {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
  const m = tag.match(re)
  return m ? (m[1] ?? m[2] ?? m[3] ?? '') : null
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

  const rawUrl = typeof body?.url === 'string' ? body.url.trim() : ''
  let targetUrl
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'https:') {
      return jsonResponse({ error: 'Only HTTPS deployment URLs can be audited.' }, 400)
    }
    if (isBlockedHostname(parsed.hostname)) {
      return jsonResponse({ error: 'Internal or localhost URLs are blocked.' }, 400)
    }
    targetUrl = parsed.toString()
  } catch {
    return jsonResponse({ error: 'Provide a valid HTTPS URL to audit.' }, 400)
  }

  const startedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12000)

  let html = ''
  let status = 0
  let finalUrl = targetUrl

  try {
    const res = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: { Accept: 'text/html,application/xhtml+xml' },
      signal: controller.signal
    })
    status = res.status
    finalUrl = res.url || targetUrl
    const buf = await res.arrayBuffer()
    const sliced = buf.byteLength > MAX_HTML_BYTES ? buf.slice(0, MAX_HTML_BYTES) : buf
    html = new TextDecoder('utf-8', { fatal: false }).decode(sliced)
  } catch (err) {
    return jsonResponse(
      {
        error: err?.name === 'AbortError'
          ? 'Timed out fetching the deployed URL.'
          : 'Unable to fetch the deployed URL.',
        url: targetUrl
      },
      502
    )
  } finally {
    clearTimeout(timer)
  }

  const responseTimeMs = Date.now() - startedAt
  const hasTitle = /<title\b[^>]*>[\s\S]*?\S[\s\S]*?<\/title>/i.test(html)
  const hasMetaDesc = /<meta\b[^>]*name\s*=\s*["']description["'][^>]*content\s*=\s*["'][^"']+["']/i.test(html)
  const hasViewport = /<meta\b[^>]*name\s*=\s*["']viewport["'][^>]*>/i.test(html)
  const hasLang = /<html\b[^>]*\blang\s*=\s*["'][^"']+["']/i.test(html)
  const hasH1 = /<h1\b[^>]*>/i.test(html)
  const hasOgTitle = /<meta\b[^>]*property\s*=\s*["']og:title["'][^>]*>/i.test(html)
  const hasNav = /<nav\b[^>]*>/i.test(html)

  // Images
  const imgTags = html.match(/<img\b[^>]*>/gi) || []
  const missingAlt = []
  const imgUrls = []
  for (const tag of imgTags) {
    const src = extractAttr(tag, 'src')
    const alt = extractAttr(tag, 'alt')
    if (alt === null) {
      missingAlt.push(src || '(unknown image)')
    }
    const resolved = resolveSafeUrl(src, finalUrl)
    if (resolved && !imgUrls.includes(resolved)) {
      imgUrls.push(resolved)
    }
  }

  // Links
  const anchorTags = html.match(/<a\b[^>]*>/gi) || []
  const emptyLinks = anchorTags.filter(tag => {
    const href = extractAttr(tag, 'href')
    return href === null || href.trim() === '' || href.trim() === '#'
  }).length

  // Check up to MAX_ASSET_CHECKS unique image URLs live
  const imageChecks = await Promise.all(
    imgUrls.slice(0, MAX_ASSET_CHECKS).map(u => checkAssetReachability(u))
  )
  const brokenImages = imageChecks.filter(c => !c.ok)

  // Stylesheets & scripts
  const linkTags = html.match(/<link\b[^>]*rel\s*=\s*["']stylesheet["'][^>]*>/gi) || []
  const scriptTags = html.match(/<script\b[^>]*src\s*=[^>]*>/gi) || []

  const checks = [
    {
      id: 'http',
      label: 'HTTP response',
      status: status >= 200 && status < 400 ? 'pass' : 'fail',
      detail: `Status ${status} in ${responseTimeMs}ms`
    },
    {
      id: 'viewport',
      label: 'Mobile viewport meta tag',
      status: hasViewport ? 'pass' : 'fail',
      detail: hasViewport ? 'Viewport meta tag present' : 'Missing <meta name="viewport">'
    },
    {
      id: 'seo-title',
      label: 'Page <title>',
      status: hasTitle ? 'pass' : 'fail',
      detail: hasTitle ? 'Title tag found' : 'Missing or empty <title>'
    },
    {
      id: 'seo-desc',
      label: 'Meta description',
      status: hasMetaDesc ? 'pass' : 'warn',
      detail: hasMetaDesc ? 'Description tag present' : 'Add <meta name="description"> for SEO'
    },
    {
      id: 'og-tags',
      label: 'Open Graph title',
      status: hasOgTitle ? 'pass' : 'warn',
      detail: hasOgTitle ? 'og:title present' : 'Optional social preview tag missing'
    },
    {
      id: 'a11y-lang',
      label: 'HTML lang attribute',
      status: hasLang ? 'pass' : 'warn',
      detail: hasLang ? 'lang attribute present' : 'Missing lang attribute on <html>'
    },
    {
      id: 'a11y-h1',
      label: 'Primary <h1> heading',
      status: hasH1 ? 'pass' : 'warn',
      detail: hasH1 ? '<h1> found in initial HTML' : 'No <h1> in initial HTML (may render client-side in SPA)'
    },
    {
      id: 'images-reachability',
      label: 'Image URL reachability',
      status: brokenImages.length > 0 ? 'fail' : imgTags.length === 0 ? 'info' : 'pass',
      detail:
        imgTags.length === 0
          ? 'No static <img> tags in initial HTML (client-rendered SPAs load assets at runtime)'
          : brokenImages.length > 0
            ? `${brokenImages.length} of ${imageChecks.length} checked images failed`
            : `${imageChecks.length} of ${imageChecks.length} checked images returned 2xx/3xx`
    },
    {
      id: 'images-alt',
      label: 'Image alt attributes',
      status: missingAlt.length > 0 ? 'warn' : 'pass',
      detail: missingAlt.length > 0 ? `${missingAlt.length} image(s) missing alt attribute` : 'All static <img> tags include alt'
    },
    {
      id: 'links',
      label: 'Navigation anchors',
      status: emptyLinks > 0 ? 'warn' : 'pass',
      detail:
        emptyLinks > 0
          ? `${emptyLinks} link(s) use empty or "#" href`
          : `${anchorTags.length} anchor(s) checked, none empty`
    },
    {
      id: 'assets-bundle',
      label: 'Stylesheets & scripts',
      status: 'info',
      detail: `${linkTags.length} stylesheet(s), ${scriptTags.length} external script(s), ${hasNav ? '<nav> present' : 'no static <nav>'}`
    }
  ]

  return jsonResponse({
    url: finalUrl,
    status,
    responseTimeMs,
    checkedAt: new Date().toISOString(),
    checks,
    brokenImages,
    missingAlt
  })
}
