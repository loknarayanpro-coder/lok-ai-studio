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

const CURATED_EDITORIAL_PHOTOS = {
  restaurant: [
    { id: 'ed-rest-1', title: 'Warm restaurant dining room interior', slot: 'hero', url: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-rest-2', title: 'Plated fine dining dish close-up', slot: 'featured-dish', url: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-rest-3', title: 'Ambient evening restaurant tables', slot: 'about', url: 'https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-rest-4', title: 'Curated dining table and glassware', slot: 'gallery-1', url: 'https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-rest-5', title: 'Seasonal culinary spread overhead', slot: 'gallery-2', url: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-rest-6', title: 'Wood-fired chef signature plate', slot: 'gallery-3', url: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1400&q=82' }
  ],
  coffee: [
    { id: 'ed-cof-1', title: 'Artisan coffee pour on dark counter', slot: 'hero', url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-cof-2', title: 'Minimal cafe interior seating', slot: 'about', url: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-cof-3', title: 'Latte art ceramic cup', slot: 'menu-1', url: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-cof-4', title: 'Specialty espresso roasting bar', slot: 'gallery-1', url: 'https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-cof-5', title: 'Warm brunch and bakery table', slot: 'gallery-2', url: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-cof-6', title: 'Modern neighborhood bistro atmosphere', slot: 'gallery-3', url: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1400&q=82' }
  ],
  saas: [
    { id: 'ed-saas-1', title: 'Analytics product dashboard display', slot: 'hero', url: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-saas-2', title: 'Software metrics workstation view', slot: 'feature-1', url: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-saas-3', title: 'Developer code editor environment', slot: 'feature-2', url: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-saas-4', title: 'Modern engineering team office', slot: 'about', url: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-saas-5', title: 'Cloud infrastructure circuit macro', slot: 'feature-3', url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-saas-6', title: 'Laptop UI design workspace', slot: 'showcase', url: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=1400&q=82' }
  ],
  portfolio: [
    { id: 'ed-port-1', title: 'Minimal developer desk setup', slot: 'hero', url: 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-port-2', title: 'Digital product design wireframe', slot: 'project-1', url: 'https://images.unsplash.com/photo-1522542550221-31fd19575a2d?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-port-3', title: 'Interactive interface design showcase', slot: 'project-2', url: 'https://images.unsplash.com/photo-1545235617-9465d2a55698?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-port-4', title: 'Creative studio laptop workflow', slot: 'project-3', url: 'https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-port-5', title: 'Editorial web design desk', slot: 'project-4', url: 'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-port-6', title: 'Code and architecture close-up', slot: 'about', url: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1400&q=82' }
  ],
  ecommerce: [
    { id: 'ed-ecom-1', title: 'Minimalist fashion boutique racks', slot: 'hero', url: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-ecom-2', title: 'Curated wardrobe apparel collection', slot: 'product-1', url: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-ecom-3', title: 'Minimal luxury wristwatch product shot', slot: 'product-2', url: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-ecom-4', title: 'Contemporary studio clothing display', slot: 'product-3', url: 'https://images.unsplash.com/photo-1441984904996-e0b6ba687e04?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-ecom-5', title: 'Performance sneaker studio shot', slot: 'product-4', url: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-ecom-6', title: 'Compact camera product photography', slot: 'product-5', url: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=1400&q=82' }
  ],
  electronics: [
    { id: 'ed-elec-1', title: 'Studio wireless headphones hero', slot: 'hero', url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-elec-2', title: 'Minimalist flagship laptop', slot: 'product-1', url: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-elec-3', title: 'Modern smartphone product angle', slot: 'product-2', url: 'https://images.unsplash.com/photo-1523206489230-c012c64b2b48?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-elec-4', title: 'Smart watch industrial design', slot: 'product-3', url: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-elec-5', title: 'Analog camera industrial optics', slot: 'product-4', url: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-elec-6', title: 'Hardware engineering board detail', slot: 'feature', url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1400&q=82' }
  ],
  agency: [
    { id: 'ed-ag-1', title: 'Architectural creative agency studio', slot: 'hero', url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-ag-2', title: 'Product strategy team collaboration', slot: 'about', url: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-ag-3', title: 'Glass conference boardroom interior', slot: 'studio', url: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-ag-4', title: 'Modern architectural facade showcase', slot: 'case-1', url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-ag-5', title: 'Minimalist interior design residence', slot: 'case-2', url: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-ag-6', title: 'Digital brand design desk', slot: 'case-3', url: 'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?auto=format&fit=crop&w=1400&q=82' }
  ],
  hotel: [
    { id: 'ed-hot-1', title: 'Luxury resort pool and architecture', slot: 'hero', url: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-hot-2', title: 'Boutique hotel suite interior', slot: 'room-1', url: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-hot-3', title: 'Architectural villa courtyard', slot: 'room-2', url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-hot-4', title: 'Contemporary living pavilion', slot: 'about', url: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-hot-5', title: 'Hotel dining lounge ambiance', slot: 'dining', url: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-hot-6', title: 'Morning coffee terrace service', slot: 'gallery', url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1400&q=82' }
  ],
  fitness: [
    { id: 'ed-fit-1', title: 'Modern strength training studio', slot: 'hero', url: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-fit-2', title: 'Minimal athletic footwear detail', slot: 'feature-1', url: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-fit-3', title: 'Performance studio team space', slot: 'about', url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-fit-4', title: 'Healthy culinary recovery bowl', slot: 'nutrition', url: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-fit-5', title: 'Wearable fitness tracker close-up', slot: 'tech', url: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1400&q=82' },
    { id: 'ed-fit-6', title: 'Architectural wellness lobby', slot: 'studio', url: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=82' }
  ]
}

function pickCuratedEditorialPhotos(query, limit) {
  const q = String(query || '').toLowerCase()
  let key = 'agency'
  if (/\b(coffee|cafe|espresso|bakery|roast|latte)\b/.test(q)) key = 'coffee'
  else if (/\b(restaurant|dining|bistro|food|culinary|kitchen|menu|chef|pizza|sushi)\b/.test(q)) key = 'restaurant'
  else if (/\b(electronic|headphone|audio|laptop|phone|hardware|gadget|camera|tech shop)\b/.test(q)) key = 'electronics'
  else if (/\b(clothing|fashion|apparel|boutique|ecommerce|e-commerce|shop|store|product|merch|brand)\b/.test(q)) key = 'ecommerce'
  else if (/\b(hotel|resort|villa|hospitality|stay|suite|architecture|real estate|property|interior)\b/.test(q)) key = 'hotel'
  else if (/\b(fitness|gym|workout|wellness|athletic|training)\b/.test(q)) key = 'fitness'
  else if (/\b(portfolio|developer|designer|creative|freelance|personal|resume|workspace)\b/.test(q)) key = 'portfolio'
  else if (/\b(saas|software|analytics|dashboard|api|cloud|startup|ai|platform|office technology)\b/.test(q)) key = 'saas'
  return (CURATED_EDITORIAL_PHOTOS[key] || CURATED_EDITORIAL_PHOTOS.agency).slice(0, limit).map(p => ({
    ...p,
    width: 1400,
    height: 933,
    source: 'Unsplash (verified)',
    attributionUrl: 'https://unsplash.com'
  }))
}

async function searchUnsplashOfficial(query, limit, signal) {
  const key = process.env.UNSPLASH_ACCESS_KEY
  if (!key) return []
  const endpoint = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=${Math.min(limit, 12)}&orientation=landscape`
  const res = await fetch(endpoint, {
    headers: { Authorization: `Client-ID ${key}`, Accept: 'application/json' },
    signal
  })
  if (!res.ok) throw new Error(`Unsplash returned HTTP ${res.status}`)
  const data = await res.json()
  return (Array.isArray(data?.results) ? data.results : []).slice(0, limit).map((item, idx) => ({
    id: `us-${item.id}`,
    title: String(item.alt_description || item.description || query).slice(0, 120),
    slot: idx === 0 ? 'hero' : `section-${idx}`,
    url: stripTrackingParams(item.urls?.regular || item.urls?.full),
    width: Number(item.width || 1400),
    height: Number(item.height || 933),
    source: 'Unsplash API',
    attributionUrl: stripTrackingParams(item.links?.html || 'https://unsplash.com')
  })).filter(i => i.url.startsWith('https://'))
}

async function searchPexelsOfficial(query, limit, signal) {
  const key = process.env.PEXELS_API_KEY
  if (!key) return []
  const endpoint = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${Math.min(limit, 12)}&orientation=landscape`
  const res = await fetch(endpoint, {
    headers: { Authorization: key, Accept: 'application/json' },
    signal
  })
  if (!res.ok) throw new Error(`Pexels returned HTTP ${res.status}`)
  const data = await res.json()
  return (Array.isArray(data?.photos) ? data.photos : []).slice(0, limit).map((item, idx) => ({
    id: `px-${item.id}`,
    title: String(item.alt || query).slice(0, 120),
    slot: idx === 0 ? 'hero' : `section-${idx}`,
    url: stripTrackingParams(item.src?.large2x || item.src?.large),
    width: Number(item.width || 1400),
    height: Number(item.height || 933),
    source: 'Pexels API',
    attributionUrl: stripTrackingParams(item.url || 'https://pexels.com')
  })).filter(i => i.url.startsWith('https://'))
}

async function searchOpenverse(query, limit, signal) {
  const endpoint =
    `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}` +
    `&page_size=${Math.min(limit * 3, 24)}&size=large&mature=false`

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
  const manualMode = url.searchParams.get('mode') === 'manual'

  if (!rawQuery) {
    return jsonResponse({ error: 'Search query (?q=...) is required.' }, 400)
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 14000)

  try {
    let images = []

    // Tier 1: Official editorial photography APIs when configured in Vercel env
    if (images.length === 0 && process.env.UNSPLASH_ACCESS_KEY) {
      images = await searchUnsplashOfficial(rawQuery, limit, controller.signal).catch(() => [])
    }
    if (images.length === 0 && process.env.PEXELS_API_KEY) {
      images = await searchPexelsOfficial(rawQuery, limit, controller.signal).catch(() => [])
    }

    // Tier 2 (generation default): Curated HTTP-200 verified Unsplash editorial photography.
    // Openverse/Wikimedia return off-brand CC photos (e.g. fast-food chains & highway rest stops
    // for fine dining), so automatic website generation uses them only on explicit manual search.
    if (images.length === 0 && !manualMode) {
      images = pickCuratedEditorialPhotos(rawQuery, limit)
    }

    // Tier 3 (manual stock search tab only): Openverse -> Wikimedia -> curated fallback
    if (images.length === 0 && manualMode) {
      const ov = await searchOpenverse(rawQuery, limit, controller.signal).catch(() => [])
      const queryTokens = rawQuery.toLowerCase().split(/\s+/).filter(t => t.length >= 4 && !['modern', 'interior', 'minimalist'].includes(t))
      const relevant = ov.filter(item => {
        const title = String(item.title || '').toLowerCase()
        if (!title) return false
        return queryTokens.length === 0 || queryTokens.some(t => title.includes(t))
      })
      if (relevant.length >= Math.min(3, limit)) {
        images = relevant.slice(0, limit)
      }
    }
    if (images.length === 0 && manualMode) {
      const wm = await searchWikimedia(rawQuery, limit, controller.signal).catch(() => [])
      if (wm.length >= Math.min(3, limit)) {
        images = wm.slice(0, limit)
      }
    }
    if (images.length === 0) {
      images = pickCuratedEditorialPhotos(rawQuery, limit)
    }

    // Guarantee every image has a distinct slot label for hero/cards/gallery assignment
    const normalized = images.slice(0, limit).map((img, idx) => ({
      ...img,
      slot: img.slot || (idx === 0 ? 'hero' : `section-${idx}`)
    }))

    return jsonResponse({ query: rawQuery, images: normalized })
  } catch (err) {
    return jsonResponse({
      query: rawQuery,
      images: pickCuratedEditorialPhotos(rawQuery, limit),
      warning: err?.name === 'AbortError' ? 'Live image search timed out; using verified editorial fallback.' : undefined
    })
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
