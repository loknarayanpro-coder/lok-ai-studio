// Media validation, safe SVG sanitization, and video URL parsing utilities.
// Pure browser-safe code — zero secrets, zero unsafe HTML injection.

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024 // 2 MB (safe for GitHub + Vercel 4.5 MB cap)
export const MAX_SVG_BYTES = 250 * 1024 // 250 KB
export const MAX_VIDEO_WARNING_MB = 10

export const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/svg+xml'
])

export const ALLOWED_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'webp', 'gif', 'ico', 'svg'
])

export const ASSET_ROLES = [
  { id: 'logo', label: 'Logo' },
  { id: 'hero', label: 'Hero image' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'product', label: 'Product' },
  { id: 'icon', label: 'Icon' },
  { id: 'general', label: 'General' }
]

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function sanitizeFilename(name) {
  const base = String(name || 'asset')
    .trim()
    .toLowerCase()
    .replace(/\\/g, '/')
    .split('/')
    .pop()

  const dotIdx = base.lastIndexOf('.')
  const rawStem = dotIdx > 0 ? base.slice(0, dotIdx) : base
  const rawExt = dotIdx > 0 ? base.slice(dotIdx + 1) : ''

  const stem = rawStem
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64) || 'asset'

  const ext = rawExt.replace(/[^a-z0-9]/g, '').slice(0, 8)
  return ext ? `${stem}.${ext}` : stem
}

export function validateImageFile(file) {
  if (!file) return { valid: false, error: 'No file selected.' }

  const name = String(file.name || '')
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : ''

  if (file.type && file.type.startsWith('video/')) {
    return {
      valid: false,
      error: 'Direct video uploads to GitHub are blocked due to repository and serverless size limits. Add a YouTube, Vimeo, or external HTTPS video URL in the Video Library tab instead.'
    }
  }

  if (!ALLOWED_IMAGE_TYPES.has(file.type) && !ALLOWED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: `Unsupported file type (${file.type || ext || 'unknown'}). Allowed: PNG, JPEG, WebP, GIF, ICO, SVG.`
    }
  }

  const isSvg = file.type === 'image/svg+xml' || ext === 'svg'
  const limit = isSvg ? MAX_SVG_BYTES : MAX_IMAGE_BYTES
  if (file.size > limit) {
    return {
      valid: false,
      error: `${isSvg ? 'SVG' : 'Image'} exceeds the ${formatFileSize(limit)} limit (${formatFileSize(file.size)}). Optimize the file before uploading.`
    }
  }

  if (file.size === 0) {
    return { valid: false, error: 'File is empty.' }
  }

  return { valid: true, isSvg, ext: ext || (isSvg ? 'svg' : 'png') }
}

export function sanitizeSvg(rawSvg) {
  if (typeof rawSvg !== 'string') {
    return { safe: false, content: '', warnings: ['SVG content must be text.'] }
  }

  const warnings = []
  let cleaned = rawSvg
    // Strip XML processing instructions and DOCTYPE (prevents XXE / entity tricks)
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')

  // Remove dangerous elements completely
  const dangerousTags = ['script', 'foreignObject', 'iframe', 'object', 'embed', 'applet', 'meta', 'link', 'base']
  for (const tag of dangerousTags) {
    const regex = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>|<${tag}\\b[^>]*\\/?>`, 'gi')
    if (regex.test(cleaned)) {
      warnings.push(`Removed <${tag}> element for security`)
      cleaned = cleaned.replace(regex, '')
    }
  }

  // Strip inline event handlers (onclick, onload, onerror, etc.)
  const eventRegex = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi
  if (eventRegex.test(cleaned)) {
    warnings.push('Removed inline event handler attributes')
    cleaned = cleaned.replace(eventRegex, '')
  }

  // Strip javascript: / vbscript: / unsafe data: URIs in href, xlink:href, src
  const unsafeUriRegex = /\s+(?:xlink:)?(?:href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi
  if (unsafeUriRegex.test(cleaned)) {
    warnings.push('Removed unsafe URI attribute')
    cleaned = cleaned.replace(unsafeUriRegex, '')
  }

  // Neutralize CSS url(javascript:...) inside style attributes or <style>
  if (/url\s*\(\s*['"]?\s*javascript:/i.test(cleaned)) {
    warnings.push('Removed javascript: URL from style')
    cleaned = cleaned.replace(/url\s*\(\s*['"]?\s*javascript:[^)]*\)/gi, 'none')
  }

  cleaned = cleaned.trim()
  if (!/<svg\b[^>]*>/i.test(cleaned) || !/<\/svg>/i.test(cleaned)) {
    return { safe: false, content: '', warnings: ['File does not contain a valid <svg> root element.'] }
  }

  return { safe: true, content: cleaned, warnings }
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Failed to read file.'))
    reader.readAsDataURL(file)
  })
}

export function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Failed to read text file.'))
    reader.readAsText(file)
  })
}

export function getImageDimensions(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => resolve({ width: null, height: null })
    img.src = dataUrl
  })
}

export function parseVideoUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return { valid: false, error: 'Enter a video URL.' }
  const trimmed = rawUrl.trim()
  if (!trimmed) return { valid: false, error: 'Enter a video URL.' }

  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    return { valid: false, error: 'Enter a valid full URL starting with https://.' }
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only http:// and https:// video URLs are allowed.' }
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '')

  // YouTube
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    let id = parsed.searchParams.get('v')
    if (!id && parsed.pathname.startsWith('/embed/')) id = parsed.pathname.split('/')[2]
    if (!id && parsed.pathname.startsWith('/shorts/')) id = parsed.pathname.split('/')[2]
    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
      return {
        valid: true,
        provider: 'youtube',
        id,
        originalUrl: trimmed,
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
        backgroundUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=0&rel=0`,
        thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
      }
    }
    return { valid: false, error: 'Could not extract a valid 11-character YouTube video ID.' }
  }

  if (host === 'youtu.be') {
    const id = parsed.pathname.replace(/^\/+/, '').split('/')[0]
    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
      return {
        valid: true,
        provider: 'youtube',
        id,
        originalUrl: trimmed,
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
        backgroundUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=0&rel=0`,
        thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
      }
    }
    return { valid: false, error: 'Could not extract a valid YouTube ID from youtu.be link.' }
  }

  // Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = parsed.pathname.match(/\/(?:video\/)?(\d{6,12})/)
    if (match) {
      const id = match[1]
      return {
        valid: true,
        provider: 'vimeo',
        id,
        originalUrl: trimmed,
        embedUrl: `https://player.vimeo.com/video/${id}`,
        backgroundUrl: `https://player.vimeo.com/video/${id}?background=1&autoplay=1&loop=1&muted=1`,
        thumbnailUrl: ''
      }
    }
    return { valid: false, error: 'Could not extract a valid Vimeo video ID.' }
  }

  // Direct external video URL (MP4 / WebM / MOV / M3U8)
  if (parsed.protocol === 'https:') {
    return {
      valid: true,
      provider: 'external',
      id: '',
      originalUrl: trimmed,
      embedUrl: trimmed,
      backgroundUrl: trimmed,
      thumbnailUrl: ''
    }
  }

  return { valid: false, error: 'External video files must use HTTPS.' }
}

export function buildVideoSnippet(video) {
  if (!video) return ''
  const title = (video.title || 'Showcase video').replace(/"/g, '&quot;')
  const posterAttr = video.posterUrl ? ` poster="${video.posterUrl.replace(/"/g, '&quot;')}"` : ''

  if (video.usage === 'background') {
    if (video.provider === 'external') {
      return `<video src="${video.originalUrl}"${posterAttr} autoplay muted loop playsinline aria-hidden="true" class="bg-video"></video>`
    }
    return `<iframe src="${video.backgroundUrl}" title="${title}" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen class="bg-video-embed"></iframe>`
  }

  if (video.provider === 'external') {
    return `<video src="${video.originalUrl}"${posterAttr} controls playsinline preload="metadata" class="video-player"></video>`
  }
  return `<div class="video-frame" style="aspect-ratio:16/9"><iframe src="${video.embedUrl}" title="${title}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen style="width:100%;height:100%;border:0"></iframe></div>`
}

export function buildAssetSnippet(asset) {
  if (!asset) return ''
  const alt = (asset.alt || asset.filename || 'Asset').replace(/"/g, '&quot;')
  return `<img src="${asset.repoPath}" alt="${alt}" loading="lazy" />`
}
