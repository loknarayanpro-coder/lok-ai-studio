// Helpers for the prompt-first autonomous AI website coding agent.

const STOP_WORDS = new Set([
  'build', 'create', 'make', 'website', 'web', 'app', 'application', 'site', 'page',
  'landing', 'with', 'for', 'and', 'the', 'that', 'this', 'from', 'your', 'into',
  'have', 'include', 'including', 'using', 'modern', 'premium', 'clean', 'beautiful',
  'responsive', 'dark', 'light', 'theme', 'themed', 'design', 'section', 'sections',
  'form', 'contact', 'about', 'hero', 'cards', 'card', 'animations', 'animated',
  'professional', 'awesome', 'great', 'good', 'need', 'want', 'please', 'some', 'very'
])

export const EXAMPLE_PROMPTS = [
  'Build a premium dark-themed portfolio website for a creative developer with animations, project cards, an about section, contact form, and responsive design.',
  'Build a sleek SaaS landing page for an API monitoring platform called PulseGrid with hero preview, features, pricing tiers, FAQ, and mobile menu.',
  'Build an atmospheric restaurant website for Saffron & Clay with dining photography, a seasonal menu ledger, hours, location, and table reservation form.'
]

export function deriveProjectSlug(prompt) {
  const words = String(prompt || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3 && !STOP_WORDS.has(w))
    .slice(0, 3)

  if (words.length === 0) {
    return `lok-site-${Date.now().toString(36).slice(-4)}`
  }
  return words.join('-').slice(0, 40).replace(/-+$/, '')
}

export function extractImageSearchQuery(prompt) {
  const text = String(prompt || '').toLowerCase()
  if (text.includes('coffee') || text.includes('bakery') || text.includes('espresso')) {
    return 'artisan coffee shop interior'
  }
  if (text.includes('restaurant') || text.includes('cafe') || text.includes('bistro') || text.includes('food')) {
    return 'modern restaurant interior dining'
  }
  if (text.includes('hotel') || text.includes('resort') || text.includes('stay')) {
    return 'luxury hotel room interior'
  }
  if (text.includes('ecommerce') || text.includes('e-commerce') || text.includes('shop') || text.includes('store') || text.includes('product')) {
    return 'minimalist product photography studio'
  }
  if (text.includes('gym') || text.includes('fitness') || text.includes('workout')) {
    return 'modern fitness gym interior'
  }
  if (text.includes('real estate') || text.includes('architecture') || text.includes('interior')) {
    return 'modern minimalist architecture interior'
  }
  if (text.includes('travel') || text.includes('tour')) {
    return 'scenic travel landscape'
  }
  if (text.includes('portfolio') || text.includes('developer') || text.includes('designer') || text.includes('studio')) {
    return 'minimalist creative workspace desk'
  }
  if (text.includes('saas') || text.includes('software') || text.includes('analytics') || text.includes('dashboard') || text.includes('api')) {
    return 'modern minimal office technology'
  }
  const tokens = text
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 4 && !STOP_WORDS.has(w))
    .slice(0, 3)
  return tokens.length > 0 ? tokens.join(' ') : 'modern minimalist architecture'
}

export function createEmptyAgentProject(overrides = {}) {
  const now = new Date().toISOString()
  return {
    id: `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: overrides.name || 'Untitled project',
    repo: overrides.repo || '',
    repoUrl: overrides.repoUrl || '',
    vercelProject: overrides.vercelProject || '',
    framework: overrides.framework || 'react-vite',
    liveUrl: overrides.liveUrl || '',
    messages: [],
    files: [],
    assets: [],
    buildHistory: [],
    lastBuildStatus: '',
    lastDeployStatus: '',
    activeJobId: '',
    createdAt: now,
    updatedAt: now
  }
}

export function compileAgentGenerationPrompt({ userPrompt, framework, stockImages = [], uploadedAssets = [] }) {
  const isFullStack = /\b(backend|api|database|db|auth|login|signup|register|contact form|submit|server|crud|admin|store|ecommerce|e-commerce|checkout|stripe|email)\b/i.test(userPrompt)
  const parts = [
    userPrompt.trim(),
    '',
    '--- AUTONOMOUS BUILD REQUIREMENTS ---',
    `Framework: ${framework === 'html' ? 'HTML / CSS / JavaScript (static site)' : 'React 18 + Vite 5 (ESM, clean modular component architecture with vite.config.js)'}`,
    '- Make smart, cohesive design decisions tailored specifically to this product (typography pairing, calibrated color palette, clear visual hierarchy, generous spacing, refined hover/focus motion).',
    '- Avoid generic repetitive card templates, excessive purple gradients, neon glows, placeholder lorem ipsum, broken local paths like /images/project1.jpg, or dead links.',
    '- Put ALL styles in src/style.css (or style.css for HTML sites). Do NOT import missing per-component CSS files (e.g., ./Navbar.css).',
    '- Include semantic HTML, SEO metadata (<title>, meta description, Open Graph tags), mobile viewport meta, accessible ARIA labels, keyboard focus rings, and a clean 404 fallback.',
    '- Ensure full responsiveness at 390px (mobile with working collapsible nav), 768px (tablet), and 1280px+ (desktop).',
    '- Implement real working interactive UI states (form validation & submission feedback, filters, drawers, smooth transitions honoring prefers-reduced-motion).'
  ]

  if (isFullStack && framework !== 'html') {
    parts.push(
      '- Full-stack mode: Include clean Vercel Serverless Function backend routes under api/*.js (e.g., api/contact.js, api/items.js) using standard Web/Node handlers, input validation, proper HTTP status codes, and NO hardcoded secrets. Include vercel.json routing non-/api/* paths to /index.html. Clearly mark any external DB/email integration that requires env vars.'
    )
  }

  if (uploadedAssets.length > 0) {
    parts.push('', '--- USER-UPLOADED ASSETS (USE THESE EXACT PATHS) ---')
    for (const a of uploadedAssets) {
      parts.push(`- ${a.filename} -> ${a.repoPath} (${a.role || 'asset'})`)
    }
  }

  if (stockImages.length > 0) {
    parts.push('', '--- VERIFIED REAL PHOTOGRAPHS (PREFER THESE HTTPS URLS) ---')
    for (const img of stockImages) {
      parts.push(`- "${img.title}": ${img.url}`)
    }
    parts.push('Apply responsive object-fit cropping, tasteful contrast overlays where text sits over photos, descriptive alt text, and graceful fallback styling on load error.')
  }

  return parts.join('\n')
}

export function compileAgentEditPrompt({ userPrompt, uploadedAssets = [] }) {
  const parts = [
    userPrompt.trim(),
    '',
    'Make targeted edits to the existing project files only. Preserve all unrelated features, sections, routes, and styles.'
  ]

  if (uploadedAssets.length > 0) {
    parts.push('', 'Newly attached assets referenced by this edit:')
    for (const a of uploadedAssets) {
      parts.push(`- ${a.filename} -> ${a.repoPath}`)
    }
  }

  return parts.join('\n')
}

export const JOB_STAGE_SEQUENCE = [
  { id: 'queued', label: 'Queued' },
  { id: 'analyzing', label: 'Analyzing' },
  { id: 'generating', label: 'Generating' },
  { id: 'creating_files', label: 'Validating' },
  { id: 'uploading', label: 'Uploading' },
  { id: 'deploying', label: 'Deploying' },
  { id: 'building', label: 'Building' },
  { id: 'repairing', label: 'Repairing' },
  { id: 'testing', label: 'Testing' },
  { id: 'completed', label: 'Completed' }
]

export const TERMINAL_JOB_STATUSES = new Set(['completed', 'failed'])

export function mapJobStatusToStages(status, errorStage = null, repairAttempts = 0) {
  const order = [
    'queued', 'analyzing', 'generating', 'creating_files',
    'uploading', 'deploying', 'building', 'repairing', 'testing', 'completed'
  ]
  const effective = status === 'failed' && errorStage ? errorStage : status
  const activeIdx = order.indexOf(effective)
  const map = {}
  for (let i = 0; i < order.length; i++) {
    const id = order[i]
    if (id === 'repairing' && repairAttempts === 0 && status !== 'repairing' && errorStage !== 'repairing') {
      map[id] = 'skipped'
      continue
    }
    if (status === 'completed') {
      map[id] = 'done'
    } else if (status === 'failed') {
      if (i < activeIdx) map[id] = 'done'
      else if (i === activeIdx) map[id] = 'failed'
      else map[id] = 'pending'
    } else if (activeIdx >= 0) {
      if (i < activeIdx) map[id] = 'done'
      else if (i === activeIdx) map[id] = 'active'
      else map[id] = 'pending'
    } else {
      map[id] = 'pending'
    }
  }
  return map
}

export function humanizeAgentError(err) {
  if (!err) return 'Something went wrong.'
  return (
    (err.data && typeof err.data === 'object' && (err.data.error || err.data.message || err.data.details)) ||
    err.message ||
    'Request failed.'
  )
}

export function buildInstantHtmlPreview(files = []) {
  if (!Array.isArray(files) || files.length === 0) return ''
  const byName = new Map()
  for (const f of files) {
    if (f && typeof f.path === 'string' && typeof f.content === 'string') {
      byName.set(f.path.replace(/^\.?\//, ''), f.content)
    }
  }
  const html = byName.get('index.html')
  if (!html) return ''

  let out = html
  // Inline local stylesheet if generated
  const css = byName.get('style.css') || byName.get('styles.css') || byName.get('src/style.css')
  if (css) {
    const inlineStyle = `<style>\n${css}\n</style>`
    if (/<link[^>]+href=["'](?:\.\/)?(?:style|styles)\.css["'][^>]*>/i.test(out)) {
      out = out.replace(/<link[^>]+href=["'](?:\.\/)?(?:style|styles)\.css["'][^>]*>/gi, inlineStyle)
    } else if (/<\/head>/i.test(out)) {
      out = out.replace(/<\/head>/i, `${inlineStyle}\n</head>`)
    } else {
      out = `${inlineStyle}\n${out}`
    }
  }

  // Inline local JS if generated
  const js = byName.get('script.js') || byName.get('app.js') || byName.get('main.js')
  if (js) {
    const safeJs = js.replace(/<\/script>/gi, '<\\/script>')
    const inlineScript = `<script>\n${safeJs}\n</script>`
    if (/<script[^>]+src=["'](?:\.\/)?(?:script|app|main)\.js["'][^>]*>\s*<\/script>/i.test(out)) {
      out = out.replace(/<script[^>]+src=["'](?:\.\/)?(?:script|app|main)\.js["'][^>]*>\s*<\/script>/gi, inlineScript)
    } else if (/<\/body>/i.test(out)) {
      out = out.replace(/<\/body>/i, `${inlineScript}\n</body>`)
    } else {
      out = `${out}\n${inlineScript}`
    }
  }

  return out
}

export function formatAgentToolCall(logEntry) {
  const msg = String(logEntry?.msg || '')
  if (/^Job queued/i.test(msg)) return { tool: 'queue_job', detail: msg }
  if (/^Analyzing prompt|^Reading /i.test(msg)) return { tool: 'plan_architecture', detail: msg }
  if (/^Planned /i.test(msg)) return { tool: 'write_plan', detail: msg }
  if (/^Generated /i.test(msg)) {
    const m = msg.match(/^Generated ([^\s(]+)/)
    return { tool: m ? `write_file("${m[1]}")` : 'write_file', detail: msg }
  }
  if (/^Validated /i.test(msg)) return { tool: 'validate_project', detail: msg }
  if (/^Created GitHub/i.test(msg)) return { tool: 'github_create_repo', detail: msg }
  if (/^Committed /i.test(msg)) return { tool: 'git_commit_atomic', detail: msg }
  if (/^Connected Vercel|^Vercel not/i.test(msg)) return { tool: 'connect_vercel', detail: msg }
  if (/Build completed|No GitHub Actions|GitHub Actions build failed/i.test(msg)) return { tool: 'check_build', detail: msg }
  if (/repair/i.test(msg)) return { tool: 'auto_repair', detail: msg }
  if (/Deployment READY|Vercel deployment/i.test(msg)) return { tool: 'verify_deploy', detail: msg }
  if (/cancelled/i.test(msg)) return { tool: 'cancel_job', detail: msg }
  if (/Retrying/i.test(msg)) return { tool: 'retry_stage', detail: msg }
  return { tool: logEntry?.level === 'error' ? 'error' : 'agent_step', detail: msg }
}
