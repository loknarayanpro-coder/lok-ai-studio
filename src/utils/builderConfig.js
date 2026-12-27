// Complete catalog and helpers for the 8-step AI Website Builder Wizard.

export const WIZARD_STEPS = [
  { id: 1, title: 'Website type', subtitle: 'Choose category' },
  { id: 2, title: 'Website details', subtitle: 'Brand & audience' },
  { id: 3, title: 'Design', subtitle: 'Style & palette' },
  { id: 4, title: 'Pages & sections', subtitle: 'Structure' },
  { id: 5, title: 'Images & media', subtitle: 'Photos & video' },
  { id: 6, title: 'Features', subtitle: 'Functionality' },
  { id: 7, title: 'Final review', subtitle: 'Check & confirm' },
  { id: 8, title: 'Generate', subtitle: 'Build & publish' }
]

export const WEBSITE_TYPES = [
  {
    id: 'business',
    label: 'Business website',
    desc: 'Company overview, services, credibility, and inquiries',
    exampleName: 'Northbridge Advisory',
    examplePurpose: 'Present consulting services and capture qualified client inquiries',
    exampleAudience: 'Operations leaders and mid-market founders',
    exampleDesc: 'A calm, authoritative corporate site highlighting advisory services, real client outcomes, leadership, and a consultation booking form.',
    imageQuery: 'modern corporate architecture office',
    defaultStyle: 'corporate',
    defaultTheme: 'light',
    defaultLayout: 'structured',
    defaultTypography: 'ibm-plex',
    defaultPages: [
      { id: 'home', name: 'Home', sections: ['Hero', 'Key metrics', 'Services overview', 'Selected outcomes', 'CTA'] },
      { id: 'services', name: 'Services', sections: ['Service categories', 'Engagement process', 'FAQ'] },
      { id: 'about', name: 'About', sections: ['Mission', 'Leadership team', 'Partners'] },
      { id: 'contact', name: 'Contact', sections: ['Inquiry form', 'Office details'] }
    ]
  },
  {
    id: 'portfolio',
    label: 'Portfolio',
    desc: 'Showcase selected work, craft, case studies, and contact',
    exampleName: 'Arjun Mehta Studio',
    examplePurpose: 'Showcase product design and engineering case studies to potential clients',
    exampleAudience: 'Startup founders, design leads, and hiring managers',
    exampleDesc: 'An editorial monograph portfolio with a clean masthead, staggered case-study grid, short biography, and direct contact inquiry.',
    imageQuery: 'minimalist creative workspace desk',
    defaultStyle: 'minimal',
    defaultTheme: 'dark',
    defaultLayout: 'editorial',
    defaultTypography: 'instrument-serif',
    defaultPages: [
      { id: 'home', name: 'Home', sections: ['Editorial hero', 'Featured work grid', 'Capabilities', 'Contact CTA'] },
      { id: 'work', name: 'Work', sections: ['Project filters', 'Case study gallery'] },
      { id: 'about', name: 'About', sections: ['Bio & portrait', 'Experience timeline'] },
      { id: 'contact', name: 'Contact', sections: ['Contact form', 'Social links'] }
    ]
  },
  {
    id: 'ecommerce',
    label: 'E-commerce store',
    desc: 'Product catalog, filtering, cart drawer, and checkout flow',
    exampleName: 'Kala Goods',
    examplePurpose: 'Sell handcrafted home ceramics and textiles online',
    exampleAudience: 'Design-conscious homeowners aged 25–45',
    exampleDesc: 'A tactile storefront featuring full-bleed campaign photography, category filters, clean 4:5 product frames, a slide-over cart, and brand story.',
    imageQuery: 'minimalist ceramic pottery interior',
    defaultStyle: 'premium',
    defaultTheme: 'light',
    defaultLayout: 'asymmetric',
    defaultTypography: 'playfair',
    defaultPages: [
      { id: 'home', name: 'Home', sections: ['Campaign hero', 'Featured products', 'Material story', 'Newsletter'] },
      { id: 'shop', name: 'Shop', sections: ['Category filter bar', 'Product grid', 'Cart drawer'] },
      { id: 'about', name: 'Our Story', sections: ['Craftsmanship', 'Sustainability'] },
      { id: 'contact', name: 'Support', sections: ['Shipping & returns', 'Contact form'] }
    ]
  },
  {
    id: 'saas',
    label: 'SaaS landing page',
    desc: 'Product narrative, feature bands, pricing tiers, and signup',
    exampleName: 'MetricGrid',
    examplePurpose: 'Convert engineering teams to start a free trial of a cloud monitoring product',
    exampleAudience: 'DevOps engineers and CTOs at growing software teams',
    exampleDesc: 'A crisp dark-canvas SaaS landing page with an asymmetric hero, interactive product frame, feature walkthroughs, pricing matrix, and technical FAQ.',
    imageQuery: 'minimal dark technology abstract architecture',
    defaultStyle: 'modern',
    defaultTheme: 'dark',
    defaultLayout: 'asymmetric',
    defaultTypography: 'inter-mono',
    defaultPages: [
      { id: 'home', name: 'Home', sections: ['Hero + product preview', 'Feature highlights', 'Metrics band', 'Pricing table', 'FAQ', 'Final CTA'] },
      { id: 'features', name: 'Features', sections: ['Workflow breakdown', 'Integrations'] },
      { id: 'pricing', name: 'Pricing', sections: ['Tier comparison', 'Billing toggle', 'Enterprise CTA'] }
    ]
  },
  {
    id: 'agency',
    label: 'Agency website',
    desc: 'Creative services, client work, process, and project briefs',
    exampleName: 'Vektor Digital',
    examplePurpose: 'Present branding and web engineering services and capture project briefs',
    exampleAudience: 'Marketing VPs and technology founders',
    exampleDesc: 'A bold agency site combining editorial typography, widescreen case studies, a clear 4-step process, team intro, and brief submission form.',
    imageQuery: 'modern design studio meeting room',
    defaultStyle: 'creative',
    defaultTheme: 'dark',
    defaultLayout: 'editorial',
    defaultTypography: 'space-grotesk',
    defaultPages: [
      { id: 'home', name: 'Home', sections: ['Widescreen hero', 'Selected work', 'Capabilities', 'Process', 'Inquiry CTA'] },
      { id: 'work', name: 'Case Studies', sections: ['Filterable projects', 'Client outcomes'] },
      { id: 'services', name: 'Services', sections: ['Brand', 'Product design', 'Engineering'] },
      { id: 'contact', name: 'Start a Project', sections: ['Project brief form'] }
    ]
  },
  {
    id: 'restaurant',
    label: 'Restaurant website',
    desc: 'Menu ledger, atmosphere photography, reservations, and hours',
    exampleName: 'Saffron & Clay',
    examplePurpose: 'Showcase seasonal dining menu and drive table reservations',
    exampleAudience: 'Local diners and food enthusiasts',
    exampleDesc: 'A warm atmospheric restaurant site with full-bleed dining photography, a clean typographic menu, chef story, reservation form, and hours/location.',
    imageQuery: 'fine dining restaurant table interior',
    defaultStyle: 'premium',
    defaultTheme: 'dark',
    defaultLayout: 'editorial',
    defaultTypography: 'playfair',
    defaultPages: [
      { id: 'home', name: 'Home', sections: ['Full-bleed hero', 'Signature dishes', 'Dining atmosphere', 'Hours & location'] },
      { id: 'menu', name: 'Menu', sections: ['Starters', 'Mains', 'Desserts', 'Beverages'] },
      { id: 'reserve', name: 'Reservations', sections: ['Reservation form', 'Private dining'] }
    ]
  },
  {
    id: 'blog',
    label: 'Blog',
    desc: 'Readable articles, categories, search, and newsletter signup',
    exampleName: 'Fieldnotes',
    examplePurpose: 'Publish long-form essays on product craft and software engineering',
    exampleAudience: 'Independent builders and engineers',
    exampleDesc: 'A calm publication layout focused on reading comfort, clean category filtering, article archive index, author profile, and newsletter signup.',
    imageQuery: 'open notebook coffee minimalist desk',
    defaultStyle: 'minimal',
    defaultTheme: 'light',
    defaultLayout: 'centered',
    defaultTypography: 'instrument-serif',
    defaultPages: [
      { id: 'home', name: 'Home', sections: ['Featured article', 'Recent posts list', 'Newsletter signup'] },
      { id: 'articles', name: 'Articles', sections: ['Search bar', 'Category filter', 'Article index'] },
      { id: 'about', name: 'About', sections: ['Editorial ethos', 'Author bio'] }
    ]
  },
  {
    id: 'dashboard',
    label: 'Dashboard',
    desc: 'Operational metrics, charts, filters, and data tables',
    exampleName: 'PulseOps',
    examplePurpose: 'Track team operations, revenue KPIs, and activity logs in one workspace',
    exampleAudience: 'Internal team managers and analysts',
    exampleDesc: 'A dense, calm instrumentation dashboard with a collapsible sidebar, 4-stat KPI row, primary trend chart, ranked list, and searchable data table.',
    imageQuery: 'modern minimal architecture grid',
    defaultStyle: 'modern',
    defaultTheme: 'dark',
    defaultLayout: 'structured',
    defaultTypography: 'inter-mono',
    defaultPages: [
      { id: 'overview', name: 'Overview', sections: ['KPI stat row', 'Primary trend chart', 'Recent activity table'] },
      { id: 'analytics', name: 'Analytics', sections: ['Comparison filters', 'Breakdown list'] },
      { id: 'settings', name: 'Settings', sections: ['Profile', 'Notifications', 'Preferences'] }
    ]
  },
  {
    id: 'education',
    label: 'Educational website',
    desc: 'Courses, syllabus modules, instructors, and enrollment',
    exampleName: 'Craft Academy',
    examplePurpose: 'Present cohort-based engineering courses and accept student enrollments',
    exampleAudience: 'Aspiring developers and career switchers',
    exampleDesc: 'A clear, readable learning site with curriculum accordions, learning outcomes, instructor bio, cohort schedule, pricing, and FAQ.',
    imageQuery: 'university library architecture daylight',
    defaultStyle: 'corporate',
    defaultTheme: 'light',
    defaultLayout: 'asymmetric',
    defaultTypography: 'inter-mono',
    defaultPages: [
      { id: 'home', name: 'Home', sections: ['Course hero', 'Outcomes grid', 'Syllabus preview', 'Instructor bio', 'FAQ'] },
      { id: 'curriculum', name: 'Curriculum', sections: ['Module accordion', 'Projects built'] },
      { id: 'enroll', name: 'Enroll', sections: ['Cohort dates', 'Tuition & application form'] }
    ]
  },
  {
    id: 'custom',
    label: 'Custom website',
    desc: 'Start from your own concept, pages, and structure',
    exampleName: 'My Custom Project',
    examplePurpose: 'Build a custom web experience tailored to your exact idea',
    exampleAudience: 'Your target audience',
    exampleDesc: 'Define your own page hierarchy, design style, palette, media, and feature set.',
    imageQuery: 'modern architecture minimal',
    defaultStyle: 'modern',
    defaultTheme: 'dark',
    defaultLayout: 'asymmetric',
    defaultTypography: 'inter-mono',
    defaultPages: [
      { id: 'home', name: 'Home', sections: ['Hero', 'Overview', 'Highlights', 'Call to action'] },
      { id: 'contact', name: 'Contact', sections: ['Contact form'] }
    ]
  }
]

export const DESIGN_STYLES = [
  { id: 'modern', label: 'Modern', desc: 'Balanced proportions, crisp hairlines, calm hierarchy' },
  { id: 'minimal', label: 'Minimal', desc: 'Generous negative space, monochrome restraint' },
  { id: 'premium', label: 'Premium', desc: 'Editorial luxury, tactile contrast, refined pacing' },
  { id: 'creative', label: 'Creative', desc: 'Bold typography, asymmetric frames, visual drama' },
  { id: 'corporate', label: 'Corporate', desc: 'Authoritative grid, high legibility, clear trust cues' },
  { id: 'futuristic', label: 'Futuristic', desc: 'Technical geometry, dark matte precision, crisp mono' }
]

export const THEME_OPTIONS = [
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
  { id: 'auto', label: 'Auto (system)' }
]

export const COLOR_PALETTES = [
  { id: 'graphite', label: 'Graphite Blue', bg: '#111214', surface: '#1a1b1f', text: '#ededed', accent: '#6e9ef8' },
  { id: 'obsidian-amber', label: 'Obsidian Amber', bg: '#0f0e0c', surface: '#191714', text: '#f2ece1', accent: '#d99b43' },
  { id: 'paper-terracotta', label: 'Warm Paper', bg: '#f7f4ee', surface: '#ece7dd', text: '#1b1814', accent: '#b8432b' },
  { id: 'slate-cobalt', label: 'Crisp Cobalt', bg: '#f6f8fb', surface: '#e9eef6', text: '#0f172a', accent: '#2563eb' },
  { id: 'forest-sage', label: 'Forest Sage', bg: '#f8faf8', surface: '#ebf1ec', text: '#17221c', accent: '#216e51' },
  { id: 'crimson-noir', label: 'Noir Crimson', bg: '#0b0b0c', surface: '#151518', text: '#f4f4f5', accent: '#d94848' }
]

export const TYPOGRAPHY_OPTIONS = [
  { id: 'inter-mono', label: 'Inter + DM Mono', display: 'Inter, system-ui, sans-serif', body: 'Inter, system-ui, sans-serif', desc: 'Technical & clean' },
  { id: 'instrument-serif', label: 'Instrument Serif + Inter', display: 'Georgia, serif', body: 'Inter, system-ui, sans-serif', desc: 'Editorial & warm' },
  { id: 'space-grotesk', label: 'Space Grotesk + Inter', display: 'system-ui, sans-serif', body: 'Inter, system-ui, sans-serif', desc: 'Bold & geometric' },
  { id: 'playfair', label: 'Playfair Display + DM Sans', display: 'Georgia, serif', body: 'system-ui, sans-serif', desc: 'Luxury & classic' },
  { id: 'ibm-plex', label: 'IBM Plex Sans + Mono', display: 'system-ui, sans-serif', body: 'system-ui, sans-serif', desc: 'Authoritative & clear' }
]

export const ANIMATION_STYLES = [
  { id: 'subtle', label: 'Subtle', desc: 'Quick hovers & calm 160ms fades' },
  { id: 'smooth', label: 'Smooth', desc: 'Measured section reveals & gentle easing' },
  { id: 'expressive', label: 'Expressive', desc: 'Richer staggered entrances & transitions' },
  { id: 'none', label: 'None', desc: 'Static instant rendering' }
]

export const LAYOUT_OPTIONS = [
  { id: 'asymmetric', label: 'Asymmetric split', desc: 'Left narrative, right visual focal frame' },
  { id: 'editorial', label: 'Editorial full-bleed', desc: 'Large display masthead & wide media bands' },
  { id: 'structured', label: 'Structured grid', desc: 'Disciplined columns & aligned rows' },
  { id: 'centered', label: 'Centered narrative', desc: 'Calm single-column reading focus' }
]

export const FEATURE_CATALOG = [
  { id: 'contact-form', label: 'Contact forms', scope: 'built-in', note: 'Client validation + submission state (email delivery needs external API).' },
  { id: 'auth', label: 'Login and registration', scope: 'external', note: 'Requires backend auth provider or server credentials.' },
  { id: 'search', label: 'Search', scope: 'built-in', note: 'Client-side instant search across page content or items.' },
  { id: 'cart', label: 'Shopping cart', scope: 'built-in', note: 'Local cart drawer with add, remove, quantity, and totals.' },
  { id: 'filtering', label: 'Product filtering', scope: 'built-in', note: 'Interactive category and attribute filtering.' },
  { id: 'checkout', label: 'Checkout integration', scope: 'external', note: 'Requires Stripe/payment provider credentials & backend.' },
  { id: 'admin-dashboard', label: 'Admin dashboard', scope: 'external', note: 'Full persistent admin requires backend API and auth.' },
  { id: 'blog-cms', label: 'Blog management', scope: 'external', note: 'Dynamic CMS editing requires a database or headless CMS.' },
  { id: 'database', label: 'Database integration', scope: 'external', note: 'Requires Postgres/Supabase/Neon connection configured server-side.' },
  { id: 'email', label: 'Email integration', scope: 'external', note: 'Requires Resend/SMTP API key on the server.' },
  { id: 'analytics', label: 'Analytics', scope: 'external', note: 'Requires Vercel Analytics or external analytics snippet.' },
  { id: 'responsive-nav', label: 'Responsive navigation', scope: 'built-in', note: 'Desktop navbar + accessible mobile drawer.' },
  { id: 'animations', label: 'Animations', scope: 'built-in', note: 'Lightweight CSS transitions honoring prefers-reduced-motion.' }
]

export const GENERATION_STAGES = [
  'Analyzing requirements',
  'Planning pages and components',
  'Creating project structure',
  'Generating UI',
  'Adding images and assets',
  'Implementing functionality',
  'Checking responsiveness',
  'Running build and validation',
  'Fixing detected errors',
  'Preparing deployment'
]

export function createInitialBuilderDraft() {
  const defaultType = WEBSITE_TYPES.find(t => t.id === 'saas') || WEBSITE_TYPES[0]
  const defaultPalette = COLOR_PALETTES[0]
  return {
    websiteType: defaultType.id,
    name: '',
    tagline: '',
    purpose: '',
    description: '',
    targetAudience: '',
    framework: 'react-vite',
    designStyle: defaultType.defaultStyle,
    theme: defaultType.defaultTheme,
    paletteId: defaultPalette.id,
    colors: {
      bg: defaultPalette.bg,
      surface: defaultPalette.surface,
      text: defaultPalette.text,
      accent: defaultPalette.accent
    },
    typography: defaultType.defaultTypography,
    animation: 'subtle',
    layout: defaultType.defaultLayout,
    pages: defaultType.defaultPages.map(p => ({ ...p, sections: [...p.sections] })),
    images: [], // { id, role, title, url, source, isUpload, repoPath }
    videos: [], // { id, provider, title, embedUrl, backgroundUrl, posterUrl, usage }
    features: ['responsive-nav', 'animations', 'contact-form'],
    customFeatures: ''
  }
}

export function composeWizardPrompt(draft) {
  const typeObj = WEBSITE_TYPES.find(t => t.id === draft.websiteType) || WEBSITE_TYPES[0]
  const styleObj = DESIGN_STYLES.find(s => s.id === draft.designStyle) || DESIGN_STYLES[0]
  const typoObj = TYPOGRAPHY_OPTIONS.find(t => t.id === draft.typography) || TYPOGRAPHY_OPTIONS[0]
  const layoutObj = LAYOUT_OPTIONS.find(l => l.id === draft.layout) || LAYOUT_OPTIONS[0]
  const animObj = ANIMATION_STYLES.find(a => a.id === draft.animation) || ANIMATION_STYLES[0]

  const lines = [
    `Create a complete, production-ready ${typeObj.label} called "${draft.name.trim() || typeObj.exampleName}".`,
    draft.tagline.trim() ? `Tagline: ${draft.tagline.trim()}` : '',
    draft.purpose.trim() ? `Purpose: ${draft.purpose.trim()}` : '',
    draft.description.trim() ? `Description: ${draft.description.trim()}` : '',
    draft.targetAudience.trim() ? `Target audience: ${draft.targetAudience.trim()}` : '',
    `Framework: ${draft.framework === 'html' ? 'HTML / CSS / JavaScript (lightweight static site)' : 'React + Vite (clean component architecture)'}`,
    '',
    '--- DESIGN SYSTEM ---',
    `Style: ${styleObj.label} (${styleObj.desc})`,
    `Theme: ${draft.theme}`,
    `Layout: ${layoutObj.label} (${layoutObj.desc})`,
    `Typography: ${typoObj.label} (${typoObj.desc})`,
    `Color palette: background ${draft.colors.bg}, surface ${draft.colors.surface}, text ${draft.colors.text}, accent ${draft.colors.accent}. Ensure WCAG AA contrast (>= 4.5:1).`,
    `Animations: ${animObj.label} (${animObj.desc}). Always respect prefers-reduced-motion.`,
    '',
    '--- PAGES & SECTIONS ---',
    ...draft.pages.map((p, idx) => `${idx + 1}. ${p.name}: ${p.sections.join(' -> ')}`)
  ]

  if (draft.images.length > 0) {
    lines.push('', '--- IMAGES & ASSETS (USE EXACT VALID SOURCES) ---')
    for (const img of draft.images) {
      lines.push(
        `- Role: ${img.role} | Title: "${img.title}" | Source: ${img.isUpload ? img.repoPath : img.url}`
      )
    }
    lines.push('Include graceful fallback styling if any remote image fails to load, descriptive alt text, and responsive object-fit cropping.')
  }

  if (draft.videos.length > 0) {
    lines.push('', '--- VIDEO EMBEDS ---')
    for (const vid of draft.videos) {
      lines.push(
        `- Usage: ${vid.usage} | Provider: ${vid.provider} | Title: "${vid.title}" | URL: ${vid.usage === 'background' ? vid.backgroundUrl : vid.embedUrl}` +
        (vid.posterUrl ? ` | Poster: ${vid.posterUrl}` : '')
      )
    }
  }

  const selectedFeatures = FEATURE_CATALOG.filter(f => draft.features.includes(f.id))
  if (selectedFeatures.length > 0 || draft.customFeatures.trim()) {
    lines.push('', '--- REQUIRED FEATURES ---')
    for (const f of selectedFeatures) {
      lines.push(`- ${f.label} [${f.scope === 'external' ? 'Note: clearly indicate required external credentials/setup — do not fake backend persistence' : 'Implement working client-side functionality'}]`)
    }
    if (draft.customFeatures.trim()) {
      lines.push(`- Custom features: ${draft.customFeatures.trim()}`)
    }
  }

  lines.push(
    '',
    '--- QUALITY, SEO & ACCESSIBILITY ---',
    '- Build a polished, distinctive site — never reuse a generic template or repetitive rounded card grids.',
    '- Include semantic HTML, <title>, meta description, Open Graph tags, mobile viewport meta, and a proper 404 fallback route/state.',
    '- Ensure full responsiveness at 390px (mobile), 768px (tablet), and 1280px+ (desktop) with working mobile navigation.',
    '- Include loading, empty, success, and error states where interactive flows exist.',
    '- No dead links, empty buttons, broken images, or fabricated testimonials presented as real.'
  )

  return lines.filter((line, i, arr) => !(line === '' && arr[i - 1] === '')).join('\n').trim()
}

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function contrastInk(hex) {
  const clean = String(hex || '').replace('#', '')
  if (clean.length !== 6) return '#ffffff'
  const r = parseInt(clean.slice(0, 2), 16) / 255
  const g = parseInt(clean.slice(2, 4), 16) / 255
  const b = parseInt(clean.slice(4, 6), 16) / 255
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return lum > 0.52 ? '#111113' : '#ffffff'
}

export function buildBlueprintPreviewHtml(draft) {
  const typeObj = WEBSITE_TYPES.find(t => t.id === draft.websiteType) || WEBSITE_TYPES[0]
  const typoObj = TYPOGRAPHY_OPTIONS.find(t => t.id === draft.typography) || TYPOGRAPHY_OPTIONS[0]
  const siteName = escHtml(draft.name.trim() || typeObj.exampleName)
  const tagline = escHtml(draft.tagline.trim() || draft.purpose.trim() || typeObj.examplePurpose)
  const desc = escHtml(draft.description.trim() || typeObj.exampleDesc)
  const heroImg = draft.images.find(i => i.role === 'hero' && (i.url || i.dataUrl)) || draft.images[0]
  const heroSrc = heroImg ? escHtml(heroImg.dataUrl || heroImg.url) : ''
  const bg = draft.colors.bg
  const surface = draft.colors.surface
  const text = draft.colors.text
  const accent = draft.colors.accent
  const accentInk = contrastInk(accent)
  const isDarkBg = contrastInk(bg) === '#ffffff'
  const isCentered = draft.layout === 'centered'
  const isEditorial = draft.layout === 'editorial'
  const navPages = (draft.pages || []).slice(0, 5)
  const primarySections = draft.pages?.[0]?.sections || ['Hero', 'Overview', 'Features', 'Contact']
  const galleryImgs = (draft.images || []).filter(i => i !== heroImg && (i.dataUrl || i.url)).slice(0, 4)
  const firstVideo = (draft.videos || [])[0] || null
  const hasContactForm = (draft.features || []).includes('contact-form')

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${siteName}</title>
<style>
  :root { color-scheme: ${isDarkBg ? 'dark' : 'light'}; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: ${typoObj.body};
    background: ${bg};
    color: ${text};
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
  }
  header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 16px 28px;
    border-bottom: 1px solid rgba(128,128,128,0.2);
    position: sticky; top: 0; background: ${bg};
  }
  .logo { font-family: ${typoObj.display}; font-weight: 600; font-size: 16px; }
  nav { display: flex; gap: 18px; font-size: 13px; opacity: 0.78; flex-wrap: wrap; }
  .btn {
    display: inline-block; padding: 10px 18px; border-radius: 8px;
    background: ${accent}; color: ${accentInk}; font-size: 13px; font-weight: 500;
    text-decoration: none; border: 0;
  }
  .hero {
    max-width: 1080px; margin: 0 auto;
    padding: ${isEditorial ? '64px 28px 40px' : '56px 28px'};
    display: grid;
    grid-template-columns: ${heroSrc && !isCentered && !isEditorial ? '1.1fr 0.9fr' : '1fr'};
    gap: 32px; align-items: center;
    text-align: ${isCentered ? 'center' : 'left'};
  }
  .eyebrow {
    font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase;
    color: ${accent}; margin-bottom: 12px; font-weight: 600;
  }
  h1 {
    font-family: ${typoObj.display};
    font-size: clamp(28px, 5vw, ${isEditorial ? '54px' : '44px'});
    line-height: 1.08; letter-spacing: -0.02em; margin: 0 0 14px; font-weight: 500;
  }
  .lead { font-size: 15px; opacity: 0.76; max-width: 52ch; margin: ${isCentered ? '0 auto 24px' : '0 0 24px'}; }
  .hero-media {
    width: 100%; aspect-ratio: ${isEditorial ? '16/8' : '16/11'};
    border-radius: 12px; overflow: hidden;
    background: ${surface};
    border: 1px solid rgba(128,128,128,0.22);
  }
  .hero-media img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .section-band {
    max-width: 1080px; margin: 0 auto; padding: 36px 28px;
    border-top: 1px solid rgba(128,128,128,0.16);
  }
  .section-grid {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px; margin-top: 16px;
  }
  .card {
    background: ${surface}; border: 1px solid rgba(128,128,128,0.18);
    border-radius: 10px; padding: 18px;
  }
  .card-num { font-size: 11px; color: ${accent}; font-family: ui-monospace, monospace; margin-bottom: 8px; }
  .card-title { font-weight: 500; font-size: 14px; margin-bottom: 4px; }
  .card-sub { font-size: 12px; opacity: 0.68; }
  footer {
    padding: 24px 28px; border-top: 1px solid rgba(128,128,128,0.18);
    display: flex; justify-content: space-between; font-size: 12px; opacity: 0.65;
    max-width: 1080px; margin: 0 auto;
  }
  .badge-note {
    font-size: 11px; padding: 4px 8px; border-radius: 4px;
    background: ${surface}; border: 1px solid rgba(128,128,128,0.2);
    text-align: center; opacity: 0.72;
  }
  @media (max-width: 680px) {
    .hero { grid-template-columns: 1fr; padding: 36px 18px; }
    header { padding: 14px 18px; }
    nav { display: none; }
    .section-band { padding: 28px 18px; }
  }
</style>
</head>
<body>
  <header>
    <div class="logo">${siteName}</div>
    <nav>${navPages.map(p => `<span>${escHtml(p.name)}</span>`).join('')}</nav>
    <span class="btn">Get started</span>
  </header>

  <section class="hero">
    <div>
      <div class="eyebrow">${escHtml(typeObj.label)} · ${escHtml(draft.designStyle)}</div>
      <h1>${tagline}</h1>
      <p class="lead">${desc}</p>
      <span class="btn">Explore ${escHtml(navPages[1]?.name || 'More')}</span>
    </div>
    ${heroSrc ? `<div class="hero-media"><img src="${heroSrc}" alt="${escHtml(heroImg.title || siteName)}" /></div>` : ''}
  </section>

  <section class="section-band">
    <div style="font-size:12px;opacity:0.65;margin-bottom:4px">Planned structure (${escHtml(draft.pages?.[0]?.name || 'Home')})</div>
    <div class="section-grid">
      ${primarySections.map((sec, idx) => `
        <div class="card">
          <div class="card-num">${String(idx + 1).padStart(2, '0')}</div>
          <div class="card-title">${escHtml(sec)}</div>
          <div class="card-sub">Responsive section blueprint</div>
        </div>
      `).join('')}
    </div>
  </section>

  ${galleryImgs.length > 0 ? `
  <section class="section-band">
    <div style="font-size:12px;opacity:0.65;margin-bottom:12px">Selected media gallery</div>
    <div class="section-grid">
      ${galleryImgs.map(img => `
        <div class="hero-media" style="aspect-ratio:16/10">
          <img src="${escHtml(img.dataUrl || img.url)}" alt="${escHtml(img.title || siteName)}" />
        </div>
      `).join('')}
    </div>
  </section>` : ''}

  ${firstVideo ? `
  <section class="section-band">
    <div style="font-size:12px;opacity:0.65;margin-bottom:12px">${escHtml(firstVideo.title || 'Featured video')}</div>
    <div style="position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;border:1px solid rgba(128,128,128,0.2)">
      <iframe src="${escHtml(firstVideo.embedUrl)}" title="${escHtml(firstVideo.title || 'Video')}" style="width:100%;height:100%;border:0" allowfullscreen loading="lazy"></iframe>
    </div>
  </section>` : ''}

  ${hasContactForm ? `
  <section class="section-band">
    <div style="font-size:12px;opacity:0.65;margin-bottom:8px">Get in touch</div>
    <div class="card" style="max-width:480px;display:flex;flex-direction:column;gap:10px">
      <div style="font-size:13px;opacity:0.75">Interactive contact form preview</div>
      <div style="height:36px;border-radius:6px;border:1px solid rgba(128,128,128,0.25);background:${bg};padding:8px 10px;font-size:12px;opacity:0.6">Your email</div>
      <div style="height:64px;border-radius:6px;border:1px solid rgba(128,128,128,0.25);background:${bg};padding:8px 10px;font-size:12px;opacity:0.6">Message</div>
      <span class="btn" style="align-self:flex-start">Send message</span>
    </div>
  </section>` : ''}

  <footer>
    <span>${siteName}</span>
    <span>Live blueprint preview · Not yet deployed</span>
  </footer>
</body>
</html>`
}
