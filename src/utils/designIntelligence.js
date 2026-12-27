// Design intelligence engine providing 10 distinct, agency-grade design systems
// tailored to each website category. Never falls back to a generic repetitive template.

export const WEBSITE_CATEGORIES = [
  {
    id: 'saas',
    label: 'SaaS & Technology',
    keywords: ['saas', 'software', 'api', 'platform', 'cloud', 'devtools', 'analytics', 'startup', 'ai', 'automation', 'sdk'],
    direction: 'Precision engineering workbench',
    layout: 'Asymmetric hero with live product window rising from the bottom edge, alternating feature bands, structured pricing matrix, technical FAQ',
    navigation: 'Compact sticky top bar (logo, 4 nav links, quiet text sign-in, single high-contrast CTA)',
    typography: 'Geist / Inter (400–500) + JetBrains Mono for metrics, specs, and keyboard shortcuts',
    palette: ['#0c0d10', '#14161b', '#ededed', '#4f8cff', '#8e95a2'],
    heroStyle: 'Left-aligned headline on calm dark canvas above a crisp interactive product frame',
    imageTreatment: 'UI mockups in code with 1px hairlines, subtle elevation, zero neon glows',
    animation: 'Measured ease-out reveals (220ms) and hairline hover states',
    sections: ['Hero + product preview', 'Trusted workflow strip', 'Alternating feature rows', 'Architecture or metrics band', 'Pricing table', 'FAQ', 'Final CTA & structured footer']
  },
  {
    id: 'agency',
    label: 'Agency & Portfolio',
    keywords: ['agency', 'portfolio', 'designer', 'developer', 'freelance', 'case study', 'work', 'creative director', 'architect'],
    direction: 'Editorial monograph',
    layout: 'Oversized typographic masthead, asymmetric staggered case-study index, full-bleed project previews, disciplined colophon footer',
    navigation: 'Minimal single-row header (wordmark left, Work / About / Contact right)',
    typography: 'Instrument Serif or Newsreader (large display) + Inter (clean interface body)',
    palette: ['#f6f4ef', '#ece8df', '#181715', '#b8432b', '#6d675c'],
    heroStyle: 'Spacious editorial headline with metadata index and single featured case study below',
    imageTreatment: 'Tall uncropped editorial frames with crisp edges and subtle caption baselines',
    animation: 'Slow horizontal underline reveals and subtle image scale (1.02) on hover',
    sections: ['Editorial hero', 'Featured work index (asymmetric grid)', 'Capabilities list', 'Process timeline', 'Selected clients', 'Inquiry form & colophon footer']
  },
  {
    id: 'ecommerce',
    label: 'E-commerce',
    keywords: ['shop', 'store', 'ecommerce', 'e-commerce', 'product', 'checkout', 'cart', 'apparel', 'fashion', 'jewelry', 'buy', 'catalog'],
    direction: 'Luxury tactile storefront',
    layout: 'Full-bleed split campaign hero, editorial lookbook band, clean product grid with quick-filter bar, material story, trust strip',
    navigation: 'Clean retail header (category links left, wordmark center, search & bag drawer right)',
    typography: 'Cormorant Garamond / Fraunces (campaign headlines) + DM Sans (prices & UI)',
    palette: ['#faf9f7', '#f0ede7', '#1a1917', '#7a5c3e', '#6f6a61'],
    heroStyle: 'Full-height campaign photography split with restrained serif title and shop CTA',
    imageTreatment: 'Uniform 4:5 portrait product frames, subtle background separation, crisp hover swap',
    animation: 'Quick slide-over cart drawer and gentle opacity crossfade on product hover',
    sections: ['Campaign hero', 'Filterable product grid', 'Material & craftsmanship split', 'Lookbook editorial strip', 'Reviews & guarantees', 'Newsletter & retail footer']
  },
  {
    id: 'hospitality',
    label: 'Restaurants & Hotels',
    keywords: ['restaurant', 'hotel', 'cafe', 'bistro', 'bar', 'bakery', 'resort', 'hospitality', 'menu', 'reservation', 'dining', 'stay'],
    direction: 'Warm atmospheric hospitality',
    layout: 'Edge-to-edge atmospheric hero, story band, typographic menu or room ledger, reservation section, location & hours split',
    navigation: 'Transparent overlay header turning solid on scroll with single Reserve CTA',
    typography: 'Playfair Display / Newsreader (titles) + Instrument Sans (menus & body)',
    palette: ['#181411', '#221c17', '#f2eae0', '#c89552', '#a89a8b'],
    heroStyle: 'Full-bleed evening photography with calm lower-third headline and reservation link',
    imageTreatment: 'Warm natural-light framing, subtle vignette strictly for legibility, zero hard boxes',
    animation: 'Slow gentle fade entrances (380ms) evoking calm arrival',
    sections: ['Full-bleed hero', 'Atmosphere & story', 'Menu or Suites ledger', 'Chef / Experience highlight', 'Reservation form', 'Hours, map & footer']
  },
  {
    id: 'corporate',
    label: 'Business & Corporate',
    keywords: ['business', 'corporate', 'consulting', 'finance', 'legal', 'enterprise', 'firm', 'logistics', 'healthcare', 'real estate', 'b2b'],
    direction: 'Authoritative institutional clarity',
    layout: 'Structured grid hero with executive summary, key metrics strip, practice areas ledger, leadership showcase, contact panel',
    navigation: 'Classic structured header with concise domain dropdowns and Contact button',
    typography: 'IBM Plex Sans (400–600) + IBM Plex Mono for figures and indices',
    palette: ['#f7f8fa', '#edf0f5', '#0f172a', '#1d4ed8', '#526075'],
    heroStyle: 'Left-aligned authoritative statement with structured right-side visual or key figures',
    imageTreatment: 'Balanced architectural photography with neutral tones and crisp borders',
    animation: 'Minimal purposeful transitions (150ms) with zero decorative motion',
    sections: ['Institutional hero', 'Verified metric strip', 'Services / Practice areas', 'Case outcomes', 'Leadership team', 'Consultation CTA & compliance footer']
  },
  {
    id: 'education',
    label: 'Education',
    keywords: ['education', 'course', 'school', 'academy', 'university', 'bootcamp', 'learning', 'lms', 'tutorial', 'students', 'training'],
    direction: 'Clear syllabus & knowledge studio',
    layout: 'Inviting asymmetric hero, curriculum module accordion, learning outcomes grid, instructor profile, cohort schedule & FAQ',
    navigation: 'Friendly single-row header (Curriculum, Outcomes, FAQ, Enroll button)',
    typography: 'Plus Jakarta Sans / DM Sans (body & titles) + DM Mono for module numbers',
    typographyNote: 'High legibility 16px+ body measure',
    palette: ['#fbfaf6', '#f2efe6', '#1c2420', '#1f6f54', '#5c665f'],
    heroStyle: 'Readable left-aligned promise with structured syllabus card preview on the right',
    imageTreatment: 'Natural daylight study/mentor photos with comfortable 12px radius',
    animation: 'Smooth accordion height/opacity transitions and clear active tab indicator',
    sections: ['Course/program hero', 'Who this is for', 'Interactive curriculum modules', 'Student outcomes', 'Instructor bio', 'Enrollment pricing & FAQ']
  },
  {
    id: 'personal',
    label: 'Personal Brands',
    keywords: ['personal', 'founder', 'author', 'speaker', 'creator', 'coach', 'resume', 'cv', 'newsletter', 'blog', 'consultant'],
    direction: 'Calm signature monograph',
    layout: 'Single-column centered intro paired with crisp portrait, selected essays/talks ledger, timeline, newsletter capture',
    navigation: 'Ultra-quiet top strip (name left, Writing / Work / Contact right)',
    typography: 'Newsreader (editorial display) + Inter (clean readable prose)',
    palette: ['#131314', '#1b1b1d', '#ecebe8', '#d4a373', '#96938c'],
    heroStyle: 'Portrait beside concise first-person positioning statement and one primary link',
    imageTreatment: 'Monochrome or natural-toned portrait cropped tightly with quiet hairline frame',
    animation: 'Gentle underline transitions and subtle fade-in on scroll',
    sections: ['Personal intro & portrait', 'Selected work / talks', 'Latest writing list', 'Career timeline', 'Newsletter signup', 'Simple contact footer']
  },
  {
    id: 'landing',
    label: 'Landing Pages',
    keywords: ['landing', 'waitlist', 'launch', 'promo', 'product launch', 'campaign', 'beta', 'signup', 'conversion'],
    direction: 'Focused conversion narrative',
    layout: 'High-impact above-the-fold pitch, visual proof frame, 3-beat benefit narrative, comparison or social proof slot, tight signup band',
    navigation: 'Ultra-lean header (logo + 2 anchor links + single primary action)',
    typography: 'Space Grotesk or Bricolage Grotesque (headlines) + Inter (body)',
    palette: ['#0f1012', '#17191d', '#f2f3f5', '#e55c3c', '#98a0ad'],
    heroStyle: 'Bold left-aligned value proposition with crisp visual showcase and dual CTA pair',
    imageTreatment: 'Single dramatic hero frame plus clean supporting detail crops',
    animation: 'Taut 180ms feedback and crisp entrance stagger capped at 4 items',
    sections: ['High-impact hero', 'Problem / solution split', '3 core capabilities', 'Comparison band', 'FAQ', 'Focused final CTA & minimal footer']
  },
  {
    id: 'dashboard',
    label: 'Dashboards',
    keywords: ['dashboard', 'admin', 'crm', 'internal', 'monitor', 'telemetry', 'finance app', 'tracker', 'workspace', 'portal'],
    direction: 'Dense calm instrumentation',
    layout: 'Persistent collapsible sidebar (240px), compact topbar (56px), 4-stat KPI row, wide primary chart + narrow ranked list, data table',
    navigation: 'Left vertical sidebar grouped by domain with 1px rail separator',
    typography: 'Inter (400–500) + JetBrains Mono with tabular-nums on all metrics & tables',
    palette: ['#0f0f10', '#141415', '#ededed', '#4f8cff', '#85858b'],
    heroStyle: 'Operational page title with period switcher and crisp action bar',
    imageTreatment: 'No stock imagery; data visualization carries the color and craft',
    animation: 'Instant crisp toggles (120ms) and smooth hover row highlights',
    sections: ['Sidebar shell', 'KPI stat row', 'Primary trend chart', 'Secondary breakdown list', 'Sortable data table', 'Filter controls']
  },
  {
    id: 'creative',
    label: 'Creative Studios',
    keywords: ['studio', 'film', 'video', 'photography', 'music', 'art', 'architecture', '3d', 'motion', 'branding', 'exhibition'],
    direction: 'Widescreen gallery showcase',
    layout: 'Edge-to-edge visual reel hero, horizontal project rail or masonry showcase, discipline index, reel player, inquiry drawer',
    navigation: 'Spacious floating minimalist header (mark + 3 links + reel button)',
    typography: 'Syne / Space Grotesk (bold display) + Inter (clean meta captions)',
    palette: ['#090909', '#121212', '#f5f5f5', '#d9d9d9', '#8c8c8c'],
    heroStyle: 'Widescreen visual/video showcase with crisp lower caption and play trigger',
    imageTreatment: '16:9 and 3:2 cinema frames, zero heavy borders, generous black/white negative space',
    animation: 'Cinema-paced crossfades (320ms) and subtle image zoom on focus',
    sections: ['Visual/video hero reel', 'Selected projects gallery', 'Discipline index', 'Studio ethos statement', 'Exhibitions / press list', 'Contact & credits footer']
  }
]

export function detectWebsiteCategory(description) {
  const text = String(description || '').toLowerCase()
  if (!text.trim()) return WEBSITE_CATEGORIES[0]

  let best = WEBSITE_CATEGORIES[0]
  let bestScore = -1

  for (const cat of WEBSITE_CATEGORIES) {
    let score = 0
    for (const kw of cat.keywords) {
      if (text.includes(kw)) {
        score += kw.includes(' ') ? 3 : 2
      }
    }
    if (score > bestScore) {
      bestScore = score
      best = cat
    }
  }

  return best
}

export function composeGenerationPrompt({
  userPrompt,
  category,
  framework,
  includeDesignSystem = true,
  attachedAssets = [],
  attachedVideos = []
}) {
  const parts = [userPrompt.trim()]

  if (includeDesignSystem && category) {
    parts.push(
      '',
      '--- DESIGN DIRECTION & ARCHITECTURE ---',
      `Category: ${category.label}`,
      `Direction: ${category.direction}`,
      `Framework: ${framework === 'html' ? 'HTML / CSS / JavaScript (static, no build errors)' : 'React + Vite'}`,
      `Layout System: ${category.layout}`,
      `Navigation: ${category.navigation}`,
      `Typography Pairing: ${category.typography}`,
      `Color Palette: ${category.palette.join(', ')} (maintain WCAG AA contrast >= 4.5:1)`,
      `Hero Composition: ${category.heroStyle}`,
      `Imagery Treatment: ${category.imageTreatment}`,
      `Motion Style: ${category.animation}`,
      `Recommended Sections: ${category.sections.join(' -> ')}`,
      '',
      '--- QUALITY & ANTI-TEMPLATE REQUIREMENTS ---',
      '- Build a genuinely distinctive site tailored to this exact brand and category. Do NOT reuse a generic template or repetitive equal card grids.',
      '- Include proper SEO metadata (<title>, meta description, Open Graph tags, semantic headings h1-h3, favicon).',
      '- Ensure full mobile responsiveness (390px, 768px, 1280px+) with working mobile navigation.',
      '- Ensure keyboard accessibility, visible focus-visible outlines, ARIA labels on icon buttons, and alt text on all images.',
      '- Include clean interactive UI states (working forms with validation feedback, hover/active states, smooth section scrolling).',
      '- Avoid excessive purple/rainbow gradients, glowing borders, fake testimonials, or placeholder lorem ipsum copy.',
      '- Ensure every asset path, stylesheet link, and navigation anchor resolves cleanly with zero build errors.'
    )
  }

  if (attachedAssets.length > 0) {
    parts.push('', '--- USER-SUPPLIED ASSETS (USE THESE EXACT PATHS) ---')
    for (const asset of attachedAssets) {
      parts.push(
        `- Role: ${asset.role} | Path: ${asset.repoPath} | File: ${asset.filename}` +
        (asset.alt ? ` | Alt: "${asset.alt}"` : '')
      )
    }
    parts.push('Never invent or replace the user\'s logo or claim unrelated images are their product.')
  }

  if (attachedVideos.length > 0) {
    parts.push('', '--- USER-SUPPLIED VIDEOS ---')
    for (const video of attachedVideos) {
      parts.push(
        `- Usage: ${video.usage} | Provider: ${video.provider} | Title: "${video.title || 'Video'}" | Embed URL: ${video.usage === 'background' ? video.backgroundUrl : video.embedUrl}` +
        (video.posterUrl ? ` | Poster: ${video.posterUrl}` : '')
      )
    }
    parts.push('Render videos responsively (16:9 aspect ratio for showcase embeds, muted/loop/playsinline for background videos).')
  }

  return parts.join('\n')
}
