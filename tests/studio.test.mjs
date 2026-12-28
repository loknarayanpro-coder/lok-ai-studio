import assert from 'node:assert/strict'
import test from 'node:test'
import {
  isValidProjectName,
  isValidRepoName,
  safeEqual,
  signSessionToken,
  verifySessionToken
} from '../api/_lib/proxy.js'
import {
  buildInstantHtmlPreview,
  compileAgentEditPrompt,
  compileAgentGenerationPrompt,
  createEmptyAgentProject,
  deriveProjectSlug,
  extractImageSearchQuery,
  formatAgentToolCall,
  JOB_STAGE_SEQUENCE,
  mapJobStatusToStages,
  selectDesignDirection,
  TERMINAL_JOB_STATUSES
} from '../src/utils/agentHelpers.js'
import {
  deriveRepairState,
  extractBuildInfo,
  extractDeploymentInfo,
  isTerminalBuildStatus,
  isTerminalDeploymentStatus,
  normalizeFilesList,
  safeUrl
} from '../src/utils/format.js'
import {
  formatFileSize,
  parseVideoUrl,
  sanitizeFilename,
  sanitizeSvg,
  validateImageFile
} from '../src/utils/media.js'

// --- SECURITY & PROXY VALIDATION ---
test('safeEqual compares matching and non-matching strings safely', () => {
  assert.equal(safeEqual('secret123', 'secret123'), true)
  assert.equal(safeEqual('secret123', 'secret124'), false)
  assert.equal(safeEqual('short', 'much-longer'), false)
  assert.equal(safeEqual('a', null), false)
})

test('isValidRepoName accepts owner/repo and rejects traversal or injection', () => {
  assert.equal(isValidRepoName('loknarayanpro-coder/lok-ai-studio'), true)
  assert.equal(isValidRepoName('lok-ai-studio'), true)
  assert.equal(isValidRepoName('../etc/passwd'), false)
  assert.equal(isValidRepoName('owner/repo?foo=bar'), false)
  assert.equal(isValidRepoName('a/b/c'), false)
  assert.equal(isValidRepoName(''), false)
})

test('isValidProjectName validates Vercel project slugs strictly', () => {
  assert.equal(isValidProjectName('lok-ai-studio'), true)
  assert.equal(isValidProjectName('my_app.v2'), true)
  assert.equal(isValidProjectName('owner/repo'), false)
  assert.equal(isValidProjectName('../bad'), false)
  assert.equal(isValidProjectName(''), false)
})

test('session token signing and verification rejects tampered tokens', () => {
  const prevPw = process.env.LOK_STUDIO_PASSWORD
  const prevSec = process.env.LOK_SESSION_SECRET
  process.env.LOK_STUDIO_PASSWORD = 'test-password-only'
  process.env.LOK_SESSION_SECRET = 'test-signing-secret-only'
  try {
    const token = signSessionToken()
    assert.ok(token && token.includes('.'))
    assert.equal(verifySessionToken(token), true)
    assert.equal(verifySessionToken(`${token}x`), false)
    assert.equal(verifySessionToken('invalid.token'), false)
    assert.equal(verifySessionToken(''), false)
  } finally {
    if (prevPw === undefined) delete process.env.LOK_STUDIO_PASSWORD
    else process.env.LOK_STUDIO_PASSWORD = prevPw
    if (prevSec === undefined) delete process.env.LOK_SESSION_SECRET
    else process.env.LOK_SESSION_SECRET = prevSec
  }
})

// --- MEDIA, SVG SANITIZATION & VIDEO EMBEDS ---
test('validateImageFile allows safe images and blocks videos/oversized/unknown types', () => {
  assert.equal(validateImageFile({ name: 'hero.webp', type: 'image/webp', size: 10240 }).valid, true)
  assert.equal(validateImageFile({ name: 'logo.svg', type: 'image/svg+xml', size: 2048 }).isSvg, true)
  assert.equal(validateImageFile({ name: 'clip.mp4', type: 'video/mp4', size: 5000 }).valid, false)
  assert.equal(validateImageFile({ name: 'huge.png', type: 'image/png', size: 5 * 1024 * 1024 }).valid, false)
  assert.equal(validateImageFile({ name: 'big.svg', type: 'image/svg+xml', size: 300 * 1024 }).valid, false)
  assert.equal(validateImageFile({ name: 'script.html', type: 'text/html', size: 100 }).valid, false)
  assert.equal(validateImageFile({ name: 'empty.png', type: 'image/png', size: 0 }).valid, false)
})

test('sanitizeSvg strips dangerous elements, event handlers, and javascript URIs', () => {
  const dirty = '<svg viewBox="0 0 10 10" onload="alert(1)"><script>evil()</script><a href="javascript:alert(2)"><rect width="10" height="10" onclick="x()"/></a></svg>'
  const result = sanitizeSvg(dirty)
  assert.equal(result.safe, true)
  assert.ok(!/<script/i.test(result.content))
  assert.ok(!/onload=/i.test(result.content))
  assert.ok(!/onclick=/i.test(result.content))
  assert.ok(!/javascript:/i.test(result.content))
  assert.ok(result.warnings.length >= 2)
  assert.equal(sanitizeSvg('<div>not svg</div>').safe, false)
})

test('sanitizeFilename strips traversal and normalizes names', () => {
  assert.equal(sanitizeFilename('../../My Hero Image!.PNG'), 'my-hero-image.png')
  assert.equal(sanitizeFilename('brand logo (final).svg'), 'brand-logo-final.svg')
})

test('formatFileSize formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatFileSize(512), '512 B')
  assert.equal(formatFileSize(2048), '2.0 KB')
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.00 MB')
})

test('parseVideoUrl handles YouTube, Vimeo, HTTPS external, and rejects HTTP/invalid', () => {
  const yt = parseVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  assert.equal(yt.valid, true)
  assert.equal(yt.provider, 'youtube')
  assert.equal(yt.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0')

  const ytShort = parseVideoUrl('https://youtu.be/dQw4w9WgXcQ')
  assert.equal(ytShort.valid, true)
  assert.equal(ytShort.id, 'dQw4w9WgXcQ')

  const vimeo = parseVideoUrl('https://vimeo.com/76979871')
  assert.equal(vimeo.valid, true)
  assert.equal(vimeo.provider, 'vimeo')

  const ext = parseVideoUrl('https://cdn.example.com/demo.mp4')
  assert.equal(ext.valid, true)
  assert.equal(ext.provider, 'external')

  assert.equal(parseVideoUrl('http://cdn.example.com/demo.mp4').valid, false)
  assert.equal(parseVideoUrl('javascript:alert(1)').valid, false)
})

// --- FORMAT & STATUS HELPERS ---
test('safeUrl blocks unsafe protocols and normalizes valid URLs', () => {
  assert.equal(safeUrl('javascript:alert(1)'), null)
  assert.equal(safeUrl('data:text/html,hi'), null)
  assert.equal(safeUrl('https://lok-ai-studio.vercel.app'), 'https://lok-ai-studio.vercel.app/')
  assert.equal(safeUrl('lok-ai-studio.vercel.app'), 'https://lok-ai-studio.vercel.app/')
})

test('extractBuildInfo reads snake_case build_status including not_started', () => {
  const info = extractBuildInfo({
    success: true,
    repository: 'loknarayanpro-coder/lok-ai-studio',
    build_status: 'not_started'
  })
  assert.equal(info.repo, 'loknarayanpro-coder/lok-ai-studio')
  assert.equal(info.status, 'not_started')
  assert.equal(isTerminalBuildStatus(info), false)
  assert.equal(isTerminalBuildStatus({ status: 'completed', conclusion: 'success' }), true)
})

test('extractDeploymentInfo normalizes READY deployments', () => {
  const info = extractDeploymentInfo({
    project: 'lok-ai-studio',
    readyState: 'READY',
    id: 'dpl_123',
    url: 'https://lok-ai-studio.vercel.app'
  })
  assert.equal(info.ready, true)
  assert.equal(info.id, 'dpl_123')
  assert.equal(isTerminalDeploymentStatus(info), true)
  assert.equal(isTerminalDeploymentStatus({ state: 'BUILDING' }), false)
})

test('deriveRepairState handles all repair state categories honestly', () => {
  assert.equal(deriveRepairState({ conclusion: 'success' }).code, 'not_needed')
  assert.equal(deriveRepairState({ repair_triggered: true }).code, 'triggered')
  assert.equal(deriveRepairState({ repair_status: 'in_progress' }).code, 'in_progress')
  assert.equal(deriveRepairState({ repair_status: 'repaired' }).code, 'successful')
  assert.equal(deriveRepairState({ repair_status: 'repair_failed' }).code, 'failed')
  assert.equal(deriveRepairState({ repair_status: 'max_attempts_reached' }).code, 'limit_reached')
  assert.equal(deriveRepairState({ conclusion: 'failure' }).code, 'failed_build')
})

test('normalizeFilesList handles strings, objects, and records', () => {
  assert.deepEqual(normalizeFilesList(['a.js', { path: 'b.css' }]), ['a.js', 'b.css'])
  assert.deepEqual(normalizeFilesList({ 'index.html': '...', 'app.js': '...' }), ['index.html', 'app.js'])
})

// --- AGENT BUILDER HELPERS ---
test('deriveProjectSlug and extractImageSearchQuery produce sensible identifiers', () => {
  const slug = deriveProjectSlug('Build a sleek SaaS landing page for PulseGrid monitoring platform')
  assert.ok(slug.includes('pulsegrid'))
  assert.ok(!slug.includes(' '))

  assert.equal(extractImageSearchQuery('Build an Italian restaurant website'), 'modern restaurant interior dining')
  assert.equal(extractImageSearchQuery('Build a simple one-page coffee shop website'), 'artisan coffee shop interior')
  assert.equal(extractImageSearchQuery('Minimalist developer portfolio'), 'minimalist creative workspace desk')
})

test('createEmptyAgentProject isolates project arrays and prompts include assets/images', () => {
  const a = createEmptyAgentProject({ name: 'Site A' })
  const b = createEmptyAgentProject({ name: 'Site B' })
  assert.notEqual(a.id, b.id)
  a.messages.push({ id: '1' })
  assert.equal(b.messages.length, 0)

  const genPrompt = compileAgentGenerationPrompt({
    userPrompt: 'Build a coffee shop site',
    framework: 'react-vite',
    stockImages: [{ title: 'Cafe', url: 'https://example.com/cafe.jpg' }],
    uploadedAssets: [{ filename: 'logo.svg', repoPath: '/assets/logo.svg', role: 'logo' }]
  })
  assert.ok(genPrompt.includes('React 18 + Vite 5'))
  assert.ok(genPrompt.includes('/assets/logo.svg'))
  assert.ok(genPrompt.includes('https://example.com/cafe.jpg'))

  const editPrompt = compileAgentEditPrompt({
    userPrompt: 'Make header darker',
    uploadedAssets: [{ filename: 'banner.webp', repoPath: '/assets/banner.webp' }]
  })
  assert.ok(editPrompt.includes('Make header darker'))
  assert.ok(editPrompt.includes('/assets/banner.webp'))

  const fullStackPrompt = compileAgentGenerationPrompt({
    userPrompt: 'Build a SaaS dashboard with login auth, backend API, and contact form',
    framework: 'react-vite'
  })
  assert.ok(fullStackPrompt.includes('Full-stack mode:'))
  assert.ok(fullStackPrompt.includes('api/*.js'))
  assert.ok(fullStackPrompt.includes('vercel.json'))
})

test('async job status mapper covers all 11 lifecycle states accurately', () => {
  const requiredIds = [
    'queued', 'analyzing', 'generating', 'creating_files',
    'uploading', 'deploying', 'building', 'repairing', 'testing', 'completed'
  ]
  assert.deepEqual(JOB_STAGE_SEQUENCE.map(s => s.id), requiredIds)
  assert.equal(TERMINAL_JOB_STATUSES.has('completed'), true)
  assert.equal(TERMINAL_JOB_STATUSES.has('failed'), true)
  assert.equal(TERMINAL_JOB_STATUSES.has('generating'), false)

  const genStages = mapJobStatusToStages('generating')
  assert.equal(genStages.queued, 'done')
  assert.equal(genStages.analyzing, 'done')
  assert.equal(genStages.generating, 'active')
  assert.equal(genStages.uploading, 'pending')
  assert.equal(genStages.repairing, 'skipped')

  const failedStages = mapJobStatusToStages('failed', 'uploading')
  assert.equal(failedStages.creating_files, 'done')
  assert.equal(failedStages.uploading, 'failed')
  assert.equal(failedStages.building, 'pending')

  const repairStages = mapJobStatusToStages('repairing', null, 1)
  assert.equal(repairStages.repairing, 'active')

  const doneStages = mapJobStatusToStages('completed', null, 1)
  assert.equal(doneStages.completed, 'done')
})

test('buildInstantHtmlPreview inlines CSS/JS and formatAgentToolCall parses real logs', () => {
  const preview = buildInstantHtmlPreview([
    { path: 'index.html', content: '<!doctype html><html><head><link rel="stylesheet" href="./style.css"></head><body><h1>Hi</h1><script src="./script.js"></script></body></html>' },
    { path: 'style.css', content: 'h1 { color: red; }' },
    { path: 'script.js', content: 'console.log("ok")' }
  ])
  assert.ok(preview.includes('<style>\nh1 { color: red; }\n</style>'))
  assert.ok(preview.includes('<script>\nconsole.log("ok")\n</script>'))
  assert.equal(buildInstantHtmlPreview([]), '')
  assert.equal(buildInstantHtmlPreview([
    { path: 'index.html', content: '<script type="module" src="/src/main.jsx"></script>' },
    { path: 'src/App.jsx', content: 'export default function App(){ return null }' }
  ]), '')

  assert.equal(formatAgentToolCall({ msg: 'Generated index.html (11431 chars, 1/3 done).' }).tool, 'write_file("index.html")')
  assert.equal(formatAgentToolCall({ msg: 'Planned 3 files (html): index.html, style.css, script.js' }).tool, 'write_plan')
  assert.equal(formatAgentToolCall({ msg: 'Committed 4 files in 1 atomic commit (abc1234).' }).tool, 'git_commit_atomic')
})

test('selectDesignDirection picks distinct sellable agency directions per category', () => {
  assert.equal(selectDesignDirection('Build a fine dining Italian restaurant website').id, 'restaurant')
  assert.equal(selectDesignDirection('Build an API monitoring SaaS landing page').id, 'saas')
  assert.equal(selectDesignDirection('Build a luxury skincare ecommerce store').id, 'ecommerce')
  assert.equal(selectDesignDirection('Build an independent creative developer portfolio').id, 'portfolio')
  const prompt = compileAgentGenerationPrompt({ userPrompt: 'Build a SaaS analytics app', framework: 'react-vite' })
  assert.ok(prompt.includes('Plus Jakarta Sans'))
  assert.ok(prompt.includes('STRICTLY BANNED:'))

  const huge = compileAgentGenerationPrompt({ userPrompt: 'x'.repeat(40000), framework: 'react-vite' })
  assert.ok(huge.length <= 30000, `Expected <= 30000 chars, got ${huge.length}`)

  assert.equal(selectDesignDirection('Build a personal job hunter placement tracker dashboard').id, 'workspace')
  assert.ok(prompt.includes('HAPTIC SURFACES (Double-Bezel)'))
  assert.ok(prompt.includes('cubic-bezier(0.32, 0.72, 0, 1)'))
  assert.ok(prompt.includes('CSS-SYNC, RESET & ZERO-SLOP CONTRACT'))
  assert.ok(prompt.includes('jobicy.com/api/v2/remote-jobs'))
})

test('auditGeneratedFiles catches CSS mismatch, orphan Tailwind, missing reset, and mock stores', async () => {
  const { auditGeneratedFiles } = await import('../src/utils/agentHelpers.js')
  const broken = auditGeneratedFiles([
    { path: 'index.html', content: '<!doctype html><body class="bg-carbon text-ink antialiased"></body>' },
    { path: 'package.json', content: '{"dependencies":{"react":"^18.3.1"}}' },
    { path: 'src/App.jsx', content: 'import "./Missing.css"\nexport default function App(){return <div className="dashboard-layout sidebar nav-btn"><svg><path d="M0 0"/></svg></div>}' },
    { path: 'src/style.css', content: '.unrelated { color: red; }' },
    { path: 'api/applications.js', content: 'global.mockApplicationsStore = []' }
  ])
  assert.ok(broken.score <= 40, `Expected low score for broken files, got ${broken.score}`)
  assert.ok(broken.issues.some(i => i.code === 'css_mismatch'))
  assert.ok(broken.issues.some(i => i.code === 'orphan_tailwind'))
  assert.ok(broken.issues.some(i => i.code === 'missing_link_reset'))
  assert.ok(broken.issues.some(i => i.code === 'missing_css_import'))
  assert.ok(broken.issues.some(i => i.code === 'mock_backend_store'))
  assert.ok(broken.issues.some(i => i.code === 'svg_no_viewbox'))

  const clean = auditGeneratedFiles([
    { path: 'index.html', content: '<!doctype html><head><link href="https://fonts.googleapis.com/css2?family=Space+Grotesk&display=swap" rel="stylesheet"></head><body><div id="root"></div></body>' },
    { path: 'package.json', content: '{"dependencies":{"react":"^18.3.1"}}' },
    { path: 'src/App.jsx', content: 'export default function App(){return <div className="shell card"><img src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1400&q=82" alt="Dining"/><svg viewBox="0 0 24 24"><path d="M0 0"/></svg></div>}' },
    { path: 'src/style.css', content: 'a { color: inherit; text-decoration: none; } .shell { display: flex; } .card { padding: 16px; } @media (max-width: 820px) { .shell { flex-direction: column; } }' }
  ])
  assert.equal(clean.score, 100)
  assert.equal(clean.issues.length, 0)

  const slop = auditGeneratedFiles([
    { path: 'index.html', content: '<!doctype html><body><div id="root"></div></body>' },
    { path: 'src/App.jsx', content: 'export default function App(){return <div className="hero"><h1>Lorem ipsum</h1><img src="/images/missing.jpg" alt="x"/></div>}' },
    { path: 'src/style.css', content: 'a { color: inherit; } .hero { padding: 20px; }' }
  ])
  assert.ok(slop.issues.some(i => i.code === 'broken_local_image'))
  assert.ok(slop.issues.some(i => i.code === 'placeholder_copy'))
  assert.ok(slop.issues.some(i => i.code === 'missing_google_fonts'))
  assert.ok(slop.issues.some(i => i.code === 'missing_responsive_media'))
})
