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

  const suffix = Math.random().toString(36).slice(2, 6)
  if (words.length === 0) {
    return `lok-site-${suffix}`
  }
  const base = words.join('-').slice(0, 30).replace(/-+$/, '')
  return `${base}-${suffix}`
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
  if (text.includes('electronic') || text.includes('headphone') || text.includes('audio') || text.includes('gadget') || text.includes('hardware')) {
    return 'electronics headphones laptop product'
  }
  if (text.includes('clothing') || text.includes('fashion') || text.includes('apparel') || text.includes('boutique')) {
    return 'clothing fashion boutique store'
  }
  if (text.includes('ecommerce') || text.includes('e-commerce') || text.includes('shop') || text.includes('store') || text.includes('product')) {
    return 'minimalist product photography studio'
  }
  if (text.includes('agency') || text.includes('consulting') || text.includes('corporate')) {
    return 'creative agency studio office'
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

const DESIGN_DIRECTIONS = [
  {
    id: 'workspace',
    match: /\b(job\s*hunter|job\s*board|career|placement|tracker|kanban|crm|admin|dashboard|console|portal|workspace|inventory|billing|student|lms|analytics\s*app)\b/i,
    fonts: 'Plus Jakarta Sans (display/headings, 600/700, tight -0.025em) + Inter (body, 400/500/600) + JetBrains Mono (metrics/status/IDs)',
    palette: 'Deep carbon #0b0c0f, sidebar #0e1015, card #13161d, raised #1a1e27, hairline rgba(242,244,248,0.08), crisp ink #f2f4f8, secondary #9ba3b2, electric cobalt #4f8cff, semantic emerald #34d399 / amber #fbbf24 / rose #f87171',
    layout: 'Fixed 256px sticky sidebar (collapses into slide-out mobile drawer below 820px with hamburger button + overlay), sticky translucent top header, 4-column KPI summary strip, live data notice banner, filter/search toolbar with wrapping chips, clean data table or 2-column card grid, interactive split-pane assistant/detail view, and localStorage persistence for user statuses/checklists.'
  },
  {
    id: 'restaurant',
    match: /\b(restaurant|cafe|coffee|bistro|bakery|bar|food|dining|kitchen|pizza|sushi|tea)\b/i,
    fonts: 'Cormorant Garamond (display, 500/600) + Inter (body, 400/500) + JetBrains Mono (prices/hours)',
    palette: 'Warm espresso charcoal #14110f, elevated #1d1814, cream ink #f4efe6, muted sand #a89f91, terracotta accent #c86d44',
    layout: 'Full-bleed atmospheric hero with subtle dark vignette, editorial split story, tabbed seasonal menu ledger with aligned mono prices, gallery strip, reservation form with validation, and hours/location footer.'
  },
  {
    id: 'saas',
    match: /\b(saas|api|platform|analytics|software|dashboard|cloud|devtool|ai|app|startup|monitoring|b2b|crm)\b/i,
    fonts: 'Plus Jakarta Sans (display/headings, 600/700, tight -0.03em tracking) + Inter (body) + JetBrains Mono (metrics/code)',
    palette: 'Deep carbon #0b0c0f, surface #12141a, hairline rgba(255,255,255,0.08), crisp ink #f2f4f8, slate #949ba8, electric cobalt #4f8cff (no rainbow/purple gradients)',
    layout: 'Compact top nav, high-clarity left-aligned hero with interactive product preview panel, logo trust strip, 3-tier pricing toggle (monthly/annual), alternating feature showcases, FAQ accordion, and high-contrast CTA band.'
  },
  {
    id: 'ecommerce',
    match: /\b(ecommerce|e-commerce|shop|store|product|fashion|apparel|brand|merch|furniture|jewelry|skincare|watch)\b/i,
    fonts: 'Playfair Display (editorial display) + DM Sans (clean UI/body) + DM Mono (prices/SKUs)',
    palette: 'Warm gallery off-white #faf8f5, card #ffffff, deep ink #181715, stone #66635e, hairline rgba(24,23,21,0.1), understated bronze accent #8f6b47',
    layout: 'Clean announcement bar, minimal nav with live cart badge, editorial hero banner, category filter pills, responsive product grid with quick-view modal & working slide-over cart drawer (add/remove/qty/subtotal), lookbook split, and newsletter footer.'
  },
  {
    id: 'architecture',
    match: /\b(real estate|architecture|interior|property|hotel|resort|villa|design studio|luxury)\b/i,
    fonts: 'Instrument Serif (refined editorial display) + Inter (body) + JetBrains Mono (specs/dimensions)',
    palette: 'Warm limestone #f5f3ef (or obsidian #0d0d0c when dark requested), hairline rgba(0,0,0,0.1), charcoal #1c1b19, taupe #736f68, muted olive/brass #8a7962',
    layout: 'Architectural asymmetric grid, full-bleed framed photography with crisp 4:3 / 16:10 aspect ratios, project index ledger with location/year/area specs, interactive project lightbox modal, and inquiry form.'
  },
  {
    id: 'portfolio',
    match: /\b(portfolio|developer|designer|creative|agency|studio|freelance|engineer|photographer|architect|writer)\b/i,
    fonts: 'Space Grotesk (display, 500/600/700, tight -0.03em tracking) + Inter (body, 400/500) + JetBrains Mono (indices/tags)',
    palette: 'Matte obsidian #0a0a0c, elevated #111114, crisp hairline rgba(255,255,255,0.08), warm ivory #f4f3ef, stone #9a9aa2, restrained vermilion accent #e85d3f (zero Material purple or neon glow)',
    layout: 'Fixed minimal nav with live availability dot, asymmetric editorial hero with giant headline + stats row + real studio visual, filterable Selected Work showcase with interactive case-study modal, hairline Capabilities grid, About + Process timeline, endorsements, validated Contact form with copy-email button, and minimal footer.'
  }
]

const DEFAULT_DIRECTION = {
  id: 'editorial',
  fonts: 'Space Grotesk (display, 600/700, tight -0.025em) + Inter (body) + JetBrains Mono (metadata)',
  palette: 'Deep graphite #0c0d10, surface #14161b, hairline rgba(255,255,255,0.08), crisp ink #f3f4f6, secondary #9ca3af, calm cobalt #5b8def',
  layout: 'Clean sticky nav, bold editorial hero with concrete value proposition + dual CTAs, real high-resolution photography, structured feature/service grid, social proof section, interactive contact/CTA panel, and concise multi-column footer.'
}

const LAYOUT_ARCHETYPES = [
  { id: 'editorial-split', match: /\b(portfolio|developer|designer|creative|agency|studio|architect|writer|photographer|personal)\b/i, spec: 'Editorial Split hero (giant tight-tracked headline left, framed studio photograph right) + filterable Selected Work grid with case-study modal + hairline Capabilities rows.' },
  { id: 'asymmetric-bento', match: /\b(saas|api|platform|analytics|software|cloud|devtool|ai|startup|monitoring|b2b|crm|fintech)\b/i, spec: 'Compact detached island nav + bold left-aligned hero over live product preview + Asymmetric Bento feature grid (wide 2-col lead tile beside stacked narrow tiles, collapsing cleanly to 1 col below 768px) + pricing toggle + FAQ accordion.' },
  { id: 'framed-gallery', match: /\b(restaurant|cafe|coffee|bistro|bakery|bar|food|dining|kitchen|hotel|resort|villa|real estate|interior|luxury|fashion|ecommerce|e-commerce|shop|store)\b/i, spec: 'Full-bleed atmospheric framed hero with subtle gradient scrim (16:10 / min-height 88dvh) + editorial split narrative + staggered 4:3 photography gallery / catalog grid + interactive drawer or reservation form.' },
  { id: 'command-workspace', match: /\b(job\s*hunter|job\s*board|career|placement|tracker|kanban|admin|dashboard|console|portal|workspace|inventory|billing|student|lms)\b/i, spec: 'Machined sidebar command shell (256px sticky sidebar collapsing to slide-out mobile drawer below 820px) + translucent sticky topbar + 4-col KPI strip + search/filter toolbar with wrapping chips + crisp hairline table or 2-col card grid + split detail/assistant pane.' }
]

const DEFAULT_LAYOUT = { id: 'asymmetric-editorial', spec: 'Clean detached top nav + high-impact editorial hero with real photography & dual CTAs + Asymmetric Bento feature grid + alternating visual split + social proof + high-contrast closing CTA band.' }

export function selectDesignDirection(userPrompt = '') {
  const text = String(userPrompt || '')
  return DESIGN_DIRECTIONS.find(d => d.match.test(text)) || DEFAULT_DIRECTION
}

export function selectLayoutArchetype(userPrompt = '') {
  const text = String(userPrompt || '')
  return LAYOUT_ARCHETYPES.find(l => l.match.test(text)) || DEFAULT_LAYOUT
}

export const MAX_COMPILED_PROMPT_CHARS = 30000

export function compileAgentGenerationPrompt({ userPrompt, framework, stockImages = [], uploadedAssets = [] }) {
  const isFullStack = /\b(backend|api|database|db|auth|login|signup|register|contact form|submit|server|crud|admin|store|ecommerce|e-commerce|checkout|stripe|email)\b/i.test(userPrompt)
  const direction = selectDesignDirection(userPrompt)
  const archetype = selectLayoutArchetype(userPrompt)
  const headerAndRules = [
    '--- ART DIRECTION & $50K+ AGENCY VISUAL CRAFT (MUST FOLLOW) ---',
    `Direction: ${direction.id} | Layout Archetype: ${archetype.id}`,
    `Typography (load via Google Fonts <link> in index.html): ${direction.fonts}`,
    `Color palette: ${direction.palette}`,
    `Layout & UX architecture: ${archetype.spec}`,
    `Section flow: ${direction.layout}`,
    '- HAPTIC SURFACES (Double-Bezel): Frame hero previews, featured cards, and interactive panels inside nested borders — subtle outer shell (padding: 6px; border: 1px solid var(--border); border-radius: 18px) wrapping an inner core (border-radius: 12px; box-shadow: inset 0 1px 0 rgba(255,255,255,0.08)).',
    '- PILL CTA & NESTED ICON: Style primary CTAs as clean pills (border-radius: 999px) with any trailing arrow (↗) nested in a tiny circular chip that nudges translate(2px,-1px) on hover.',
    '- MACRO-WHITESPACE & TYPOGRAPHIC TENSION: Use generous section rhythm (padding: clamp(72px, 9vw, 124px) 0), compact tracked mono eyebrow labels above H1/H2, clamp() display scale with -0.03em tracking, and max-width 62ch on paragraphs.',
    '- MOTION CHOREOGRAPHY (GPU-SAFE): Use cubic-bezier(0.32, 0.72, 0, 1) transitions (no linear/default ease-in-out). Animate ONLY transform and opacity. Add gentle IntersectionObserver scroll reveals (never window scroll listeners) and respect @media (prefers-reduced-motion: reduce). Apply backdrop-filter ONLY to sticky/fixed navbars or overlays.',
    '- PHOTOGRAPHY FRAMING: Give images explicit aspect-ratio (16/10 or 4/3), width: 100%, object-fit: cover, rounded inner corners, and subtle dark gradient scrims when placing text over photos so contrast is always >= 4.5:1.',
    '- STRICTLY BANNED: Roboto/Arial defaults, Material purple (#bb86fc), rainbow/AI-purple gradients, cyan/orange tutorial colors (#03dac6 / #ff5722), heavy neon glows, harsh black drop shadows, symmetrical boring Bootstrap 3-col monotony, emoji icons, "Lorem ipsum", "Project One", "Your Name", broken local paths (/images/*.jpg), h-screen (use min-height: 100dvh), dead buttons, or fake live data presented as real.',
    '- Clearly label any demo/sample dataset or external service requiring env vars (DB, email, Stripe, auth) — never invent unverified live URLs or fake backend responses.',
    '',
    '--- CSS-SYNC, RESET & ZERO-SLOP CONTRACT (CRITICAL) ---',
    `Framework: ${framework === 'html' ? 'HTML / CSS / JavaScript (static site)' : 'React 18 + Vite 5 (ESM, vite.config.js)'}`,
    '- Put ALL styles in src/style.css (or style.css for HTML sites). Do NOT import missing per-component CSS files.',
    '- EVERY single className / class token used in index.html, src/App.jsx, and src/components/*.jsx MUST have a matching rule defined in src/style.css (0% unstyled fallback tolerance).',
    '- ALWAYS include a proper CSS reset at the top of src/style.css: *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; } a { color: inherit; text-decoration: none; } button, input, textarea, select { font-family: inherit; color: inherit; } :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; } — NEVER leave native #0000EE blue links or default white browser buttons.',
    '- DO NOT use Tailwind utility classes (bg-*, text-*, flex, grid-cols-*, antialiased, etc.) anywhere in index.html or JSX unless tailwindcss is actually installed in package.json.',
    '- Every inline <svg> MUST have a valid viewBox="0 0 24 24", clean complete Lucide-style strokes (fill="none" stroke="currentColor" strokeWidth="2"), and explicit width/height.',
    '- Mobile-first responsiveness: sidebar collapses to a slide-out drawer below 820px (drawer z-index HIGHER than backdrop overlay, Escape key closes drawer, backdrop click closes drawer); add flex-wrap: wrap on filter bars/chips/action groups/footers; add min-width: 0 on flex children and overflow-wrap: anywhere on long titles; set overflow-x: hidden on body.',
    '- Accessibility & polish: set color-scheme: dark (for dark themes so scrollbars/selects match), give EVERY <input>/<select>/<textarea> a unique id and name attribute, give copy buttons a safe fallback + clear Copied! state (2.5s), and include semantic HTML, SEO metadata, accessible ARIA labels, keyboard focus rings, responsive 390px/768px/1280px+ layouts, smooth prefers-reduced-motion transitions, and a 404 fallback.',
    '',
    '--- REAL DATA & ZERO-KEY PUBLIC APIs (WHEN RELEVANT) ---',
    '- NEVER create in-memory fake databases (global.mockStore, mockApplicationsStore) pretending to be real live backends. Use localStorage honestly for client-side bookmarks, statuses, and checklists.',
    '- For live external data without API keys, prefer real public endpoints via a Vercel Serverless Function proxy in api/*.js with Cache-Control: s-maxage=3600:',
    '  * Remote software jobs: https://jobicy.com/api/v2/remote-jobs?count=12&industry=engineering (best — pure engineering, zero-key) or https://www.arbeitnow.com/api/job-board-api (zero-key; filter software roles by title/tags). Avoid relying on Remotive unauthenticated endpoint alone because it caps at ~10 mixed-category jobs.',
    '  * Weather: https://api.open-meteo.com/v1/forecast | Countries: https://restcountries.com/v3.1/all | Crypto: https://api.coingecko.com/api/v3/simple/price'
  ]

  if (isFullStack && framework !== 'html') {
    headerAndRules.push(
      '- Full-stack mode: Include clean Vercel Serverless Function backend routes under api/*.js with input validation, proper HTTP status codes, and NO hardcoded secrets, plus vercel.json routing non-/api/* paths to /index.html.'
    )
  }

  if (uploadedAssets.length > 0) {
    headerAndRules.push('', '--- USER-UPLOADED ASSETS (USE THESE EXACT PATHS) ---')
    for (const a of uploadedAssets) {
      headerAndRules.push(`- ${a.filename} -> ${a.repoPath} (${a.role || 'asset'})`)
    }
  }

  if (stockImages.length > 0) {
    headerAndRules.push('', '--- VERIFIED HTTP-200 PHOTOGRAPHY SLOTS (USE EVERY DISTINCT URL, ZERO REPEATS) ---')
    for (const img of stockImages) {
      headerAndRules.push(`- [${img.slot || 'photo'}] "${img.title}": ${img.url}`)
    }
    headerAndRules.push('- Assign the [hero] URL to the above-the-fold hero visual. Assign each remaining distinct URL to a different card/gallery/about slot. NEVER invent /images/*.jpg or repeat one URL across cards.')
  }

  const suffix = `\n\n${headerAndRules.join('\n')}`
  const maxUserLen = Math.max(1000, MAX_COMPILED_PROMPT_CHARS - suffix.length)
  const trimmedUser = userPrompt.trim().slice(0, maxUserLen)
  return `${trimmedUser}${suffix}`
}

export function compileAgentEditPrompt({ userPrompt, uploadedAssets = [] }) {
  const parts = [
    userPrompt.trim(),
    '',
    'Make targeted edits to the existing project files only. Preserve all unrelated features, sections, routes, and styles.',
    'Quality rules: Define CSS rules in src/style.css (or style.css) for EVERY new className you add. Never emit Tailwind classes unless tailwindcss is in package.json. Keep a/button/input CSS resets intact, keep mobile wrapping at 390px, use clean viewBox="0 0 24 24" inline SVGs, and never replace real APIs or honest labels with fake mock stores.'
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

  // React/Vite JSX entrypoints cannot execute raw inside srcdoc iframes — wait for live deploy URL
  if (/src=["'][^"']*\/?src\/main\.(?:jsx|tsx|ts)["']/i.test(html) || byName.has('src/App.jsx') || byName.has('src/App.tsx')) {
    return ''
  }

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

export function auditGeneratedFiles(files = []) {
  if (!Array.isArray(files) || files.length === 0) {
    return { score: 0, totalClasses: 0, missingClasses: [], issues: [] }
  }

  const byPath = new Map()
  for (const f of files) {
    if (f && typeof f.path === 'string' && typeof f.content === 'string') {
      byPath.set(f.path.replace(/^\.?\//, ''), f.content)
    }
  }

  const issues = []
  const cssEntries = [...byPath.entries()].filter(([p]) => /\.css$/i.test(p))
  const combinedCss = cssEntries.map(([, c]) => c).join('\n')
  const pkgRaw = byPath.get('package.json') || ''
  const hasTailwind = /"tailwindcss"\s*:/.test(pkgRaw)

  // 1. CSS class synchronization check across JSX/TSX/HTML
  const codeEntries = [...byPath.entries()].filter(([p]) => /\.(jsx|tsx|html)$/i.test(p))
  const usedClasses = new Set()
  for (const [, content] of codeEntries) {
    for (const m of content.matchAll(/class(?:Name)?\s*=\s*"([^"]+)"/g)) {
      for (const tok of m[1].split(/\s+/)) {
        if (/^[a-zA-Z][a-zA-Z0-9_-]{1,}$/.test(tok)) usedClasses.add(tok)
      }
    }
  }
  const missingClasses = hasTailwind
    ? []
    : [...usedClasses].filter(cls => !new RegExp(`\\.${cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-zA-Z0-9_-])`).test(combinedCss))

  if (usedClasses.size > 0 && missingClasses.length > 0 && !hasTailwind) {
    const coverage = Math.round(((usedClasses.size - missingClasses.length) / usedClasses.size) * 100)
    if (coverage < 85) {
      issues.push({
        severity: coverage < 50 ? 'error' : 'warning',
        code: 'css_mismatch',
        message: `Stylesheet only covers ${coverage}% of static classes (${missingClasses.length} missing: ${missingClasses.slice(0, 8).join(', ')}${missingClasses.length > 8 ? '…' : ''}).`
      })
    }
  }

  // 2. Orphan Tailwind utility leak in index.html
  const html = byPath.get('index.html') || ''
  if (!hasTailwind && /class="[^"]*\b(bg-|text-|antialiased|flex-col|grid-cols-|px-|py-)[^"]*"/.test(html)) {
    issues.push({
      severity: 'error',
      code: 'orphan_tailwind',
      message: 'index.html uses Tailwind utility classes without tailwindcss installed in package.json.'
    })
  }

  // 3. CSS reset & link/button styling guard
  if (combinedCss && !/a\s*\{[^}]*color\s*:\s*inherit/i.test(combinedCss)) {
    issues.push({
      severity: 'warning',
      code: 'missing_link_reset',
      message: 'Stylesheet may be missing `a { color: inherit; text-decoration: none; }`, risking default blue browser links on dark themes.'
    })
  }

  // 4. Dangling local CSS imports
  for (const [p, content] of codeEntries) {
    if (!/\.(jsx|tsx)$/i.test(p)) continue
    const dir = p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : ''
    for (const m of content.matchAll(/import\s+['"](\.\/[^'"]+\.css)['"]/g)) {
      const target = `${dir}${m[1].replace(/^\.\//, '')}`
      if (!byPath.has(target)) {
        issues.push({
          severity: 'error',
          code: 'missing_css_import',
          message: `${p} imports missing stylesheet ${m[1]}.`
        })
      }
    }
  }

  // 5. Mock in-memory store pretending to be a DB
  for (const [p, content] of byPath.entries()) {
    if (/^api\//.test(p) && /global\.mock[A-Za-z0-9_]*Store/i.test(content)) {
      issues.push({
        severity: 'warning',
        code: 'mock_backend_store',
        message: `${p} uses an in-memory mock store (data resets on cold start). Prefer a real public API or honest localStorage tracker.`
      })
    }
  }

  // 6. Malformed inline SVG check
  for (const [p, content] of codeEntries) {
    for (const m of content.matchAll(/<svg\b([^>]*)>/gi)) {
      if (!/viewBox\s*=/i.test(m[1])) {
        issues.push({
          severity: 'warning',
          code: 'svg_no_viewbox',
          message: `${p} contains an inline <svg> without a viewBox attribute.`
        })
        break
      }
    }
  }

  // 7. Image presence, broken local paths, and duplicate image URLs
  const imgSrcs = []
  for (const [p, content] of codeEntries) {
    for (const m of content.matchAll(/(?:src\s*=\s*["']|image\s*:\s*["']|url\(["']?)(https?:\/\/[^"')\s]+|\/images\/[^"')\s]+)/gi)) {
      if (/\.(png|jpg|jpeg|webp|gif|svg)|images\.unsplash\.com|images\.pexels\.com|rawpixel\.com/i.test(m[1])) {
        imgSrcs.push({ file: p, url: m[1] })
      }
    }
  }
  const brokenLocal = imgSrcs.filter(i => i.url.startsWith('/images/') && !byPath.has(`public${i.url}`))
  if (brokenLocal.length > 0) {
    issues.push({
      severity: 'error',
      code: 'broken_local_image',
      message: `Missing local image file(s): ${brokenLocal.slice(0, 4).map(i => i.url).join(', ')}. Use verified HTTPS URLs or uploaded /assets/ files.`
    })
  }
  const urlCounts = new Map()
  for (const i of imgSrcs) {
    if (i.url.startsWith('http')) urlCounts.set(i.url, (urlCounts.get(i.url) || 0) + 1)
  }
  const repeated = [...urlCounts.entries()].filter(([, n]) => n >= 3)
  if (repeated.length > 0) {
    issues.push({
      severity: 'warning',
      code: 'duplicate_images',
      message: `${repeated.length} image URL(s) are repeated 3+ times. Assign distinct photos per card/section.`
    })
  }
  if (codeEntries.some(([p]) => /App\.jsx|index\.html/i.test(p)) && imgSrcs.length === 0) {
    issues.push({
      severity: 'warning',
      code: 'no_imagery',
      message: 'No photography/images detected in generated pages. Add verified category-matched visuals.'
    })
  }

  // 8. Placeholder copy / slop check
  const allCodeText = codeEntries.map(([, c]) => c).join('\n')
  if (/\blorem ipsum\b|\bproject one\b|\byour name\b/i.test(allCodeText)) {
    issues.push({
      severity: 'error',
      code: 'placeholder_copy',
      message: 'Contains generic placeholder copy ("Lorem ipsum", "Project One", or "Your Name"). Replace with original domain-specific copy.'
    })
  }

  // 9. Typography & responsive stylesheet checks
  if (html && !/fonts\.googleapis\.com/i.test(html)) {
    issues.push({
      severity: 'warning',
      code: 'missing_google_fonts',
      message: 'index.html does not load Google Fonts. Add a distinctive display + body font pairing.'
    })
  }
  if (combinedCss && !/@media\s*\(/i.test(combinedCss)) {
    issues.push({
      severity: 'warning',
      code: 'missing_responsive_media',
      message: 'Stylesheet contains no @media responsive breakpoints.'
    })
  }

  const penalty = issues.reduce((sum, i) => sum + (i.severity === 'error' ? 25 : 10), 0)
  const score = Math.max(0, 100 - penalty)
  return {
    score,
    totalClasses: usedClasses.size,
    missingClasses,
    issues
  }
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
