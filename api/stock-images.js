import { jsonResponse, requireAdminAccess } from './_lib/proxy.js'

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

export async function GET(request) {
  const denied = requireAdminAccess(request)
  if (denied) return denied

  const url = new URL(request.url)
  const rawQuery = (url.searchParams.get('q') || '').trim().slice(0, 100)
  const limitRaw = Number(url.searchParams.get('limit') || 6)
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.round(limitRaw), 1), 12) : 6

  if (!rawQuery) {
    return jsonResponse({ error: 'Search query (?q=...) is required.' }, 400)
  }

  const endpoint =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
    `&gsrsearch=${encodeURIComponent(rawQuery)}` +
    `&gsrnamespace=6&gsrlimit=${Math.min(limit * 3, 24)}` +
    `&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1200&format=json`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10000)

  try {
    const res = await fetch(endpoint, {
      headers: {
        'User-Agent': 'lok-ai-studio/1.0 (https://lok-ai-studio.vercel.app)',
        Accept: 'application/json'
      },
      signal: controller.signal
    })

    if (!res.ok) {
      return jsonResponse({ error: 'Image search provider returned an error.', status: res.status }, 502)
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
      if (width < 600 || height < 360) continue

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
