import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Activity,
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  FolderGit2,
  Globe,
  Image as ImageIcon,
  Plus,
  Redo2,
  RefreshCw,
  Rocket,
  Search,
  ShieldCheck,
  Trash2,
  Undo2,
  Upload,
  Video
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import BuilderPreviewPanel from '../components/BuilderPreviewPanel.jsx'
import JsonInspector from '../components/JsonInspector.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import {
  ANIMATION_STYLES,
  COLOR_PALETTES,
  composeWizardPrompt,
  DESIGN_STYLES,
  FEATURE_CATALOG,
  GENERATION_STAGES,
  LAYOUT_OPTIONS,
  THEME_OPTIONS,
  TYPOGRAPHY_OPTIONS,
  WEBSITE_TYPES,
  WIZARD_STEPS
} from '../utils/builderConfig.js'
import { firstValue, normalizeFilesList, safeUrl } from '../utils/format.js'
import {
  parseVideoUrl,
  readFileAsDataUrl,
  readFileAsText,
  sanitizeFilename,
  sanitizeSvg,
  validateImageFile
} from '../utils/media.js'

export default function CreateWebsitePage() {
  const {
    builderDraft: draft,
    updateBuilderDraft,
    builderStep: step,
    setBuilderStep: setStep,
    builderUndo,
    builderRedo,
    canUndo,
    canRedo,
    builderSaveStatus,
    resetBuilderProject,
    addTrackedProject,
    openProjectIn,
    lastGenerationResult,
    setLastGenerationResult,
    upsertStagedAsset,
    notify
  } = useStudio()

  const [showPreview, setShowPreview] = useState(true)
  const [confirmReset, setConfirmReset] = useState(false)
  const [showPromptPreview, setShowPromptPreview] = useState(false)

  // Pages & sections editing
  const [newPageName, setNewPageName] = useState('')
  const [sectionInputs, setSectionInputs] = useState({})

  // Images & media step state
  const [imageQuery, setImageQuery] = useState('')
  const [imageResults, setImageResults] = useState([])
  const [imageSearching, setImageSearching] = useState(false)
  const [imageSearchError, setImageSearchError] = useState('')
  const [selectedImageRole, setSelectedImageRole] = useState('hero')
  const [videoUrlInput, setVideoUrlInput] = useState('')
  const [videoTitleInput, setVideoTitleInput] = useState('')
  const [videoUsageInput, setVideoUsageInput] = useState('showcase')
  const [videoError, setVideoError] = useState('')
  const uploadInputRef = useRef(null)
  const replaceImageIdRef = useRef(null)

  // Generation & verification state
  const [genStatus, setGenStatus] = useState('idle') // idle | running | succeeded | failed
  const [genElapsed, setGenElapsed] = useState(0)
  const [genError, setGenError] = useState('')
  const [genErrorData, setGenErrorData] = useState(null)
  const [buildCheck, setBuildCheck] = useState(null)
  const [deployCheck, setDeployCheck] = useState(null)
  const [qaCheck, setQaCheck] = useState(null)
  const [checkingKind, setCheckingKind] = useState('')
  const genAbortRef = useRef(null)

  useEffect(() => {
    if (genStatus !== 'running') {
      setGenElapsed(0)
      return
    }
    const started = Date.now()
    const timer = setInterval(() => {
      setGenElapsed(Math.floor((Date.now() - started) / 1000))
    }, 1000)
    return () => clearInterval(timer)
  }, [genStatus])

  const readinessChecks = useMemo(() => ([
    { label: 'Website name', ok: Boolean(draft.name.trim()) },
    { label: 'Purpose & description', ok: Boolean(draft.purpose.trim() || draft.description.trim()) },
    { label: 'Pages & sections', ok: draft.pages.length >= 2 && draft.pages[0]?.sections?.length >= 3 },
    { label: 'Design palette selected', ok: Boolean(draft.designStyle && draft.colors?.accent) },
    { label: 'Images or media attached', ok: draft.images.length > 0 || draft.videos.length > 0 },
    { label: 'Features configured', ok: draft.features.length >= 2 }
  ]), [draft])
  const readinessScore = readinessChecks.filter(c => c.ok).length

  const activeType = useMemo(
    () => WEBSITE_TYPES.find(t => t.id === draft.websiteType) || WEBSITE_TYPES[0],
    [draft.websiteType]
  )
  const compiledPrompt = useMemo(() => composeWizardPrompt(draft), [draft])

  const res = lastGenerationResult?.data || null
  const resRepo = firstValue(res, ['repo', 'repository', 'repoName', 'repo_name', 'github.repo'])
  const resRepoUrl = safeUrl(firstValue(res, ['repoUrl', 'repo_url', 'repository_url', 'githubUrl', 'github_url', 'github.url']))
  const resProjectName = firstValue(res, ['projectName', 'project_name', 'project', 'name'])
  const resLiveUrl = safeUrl(
    deployCheck?.liveUrl ||
    deployCheck?.url ||
    firstValue(res, ['liveUrl', 'live_url', 'deploymentUrl', 'deployment_url', 'vercelUrl', 'vercel_url', 'url'])
  )
  const resFiles = normalizeFilesList(firstValue(res, ['files', 'generatedFiles', 'generated_files', 'uploadedFiles', 'uploaded_files']))

  // Helper: select website type & apply smart defaults without wiping user text if already entered
  function selectWebsiteType(typeId) {
    const t = WEBSITE_TYPES.find(x => x.id === typeId)
    if (!t) return
    updateBuilderDraft(prev => ({
      ...prev,
      websiteType: t.id,
      designStyle: t.defaultStyle,
      theme: t.defaultTheme,
      layout: t.defaultLayout,
      typography: t.defaultTypography,
      pages: t.defaultPages.map(p => ({ ...p, sections: [...p.sections] }))
    }))
    setImageQuery(t.imageQuery)
  }

  function applyExampleDetails() {
    updateBuilderDraft(prev => ({
      ...prev,
      name: activeType.exampleName,
      purpose: activeType.examplePurpose,
      description: activeType.exampleDesc,
      targetAudience: activeType.exampleAudience,
      tagline: activeType.examplePurpose
    }))
    notify(`Loaded example details for ${activeType.label}.`, 'info')
  }

  function selectPalette(pal) {
    updateBuilderDraft(prev => ({
      ...prev,
      paletteId: pal.id,
      colors: { bg: pal.bg, surface: pal.surface, text: pal.text, accent: pal.accent }
    }))
  }

  // Page & section management
  function addPage() {
    const name = newPageName.trim()
    if (!name) return
    updateBuilderDraft(prev => ({
      ...prev,
      pages: [...prev.pages, { id: `p-${Date.now()}`, name, sections: ['Header', 'Content', 'CTA'] }]
    }))
    setNewPageName('')
  }

  function removePage(idx) {
    updateBuilderDraft(prev => ({
      ...prev,
      pages: prev.pages.filter((_, i) => i !== idx)
    }))
  }

  function movePage(idx, dir) {
    updateBuilderDraft(prev => {
      const next = [...prev.pages]
      const target = idx + dir
      if (target < 0 || target >= next.length) return prev
      ;[next[idx], next[target]] = [next[target], next[idx]]
      return { ...prev, pages: next }
    })
  }

  function addSection(pageIdx) {
    const label = (sectionInputs[pageIdx] || '').trim()
    if (!label) return
    updateBuilderDraft(prev => {
      const pages = prev.pages.map((p, i) =>
        i === pageIdx ? { ...p, sections: [...p.sections, label] } : p
      )
      return { ...prev, pages }
    })
    setSectionInputs(prev => ({ ...prev, [pageIdx]: '' }))
  }

  function removeSection(pageIdx, secIdx) {
    updateBuilderDraft(prev => ({
      ...prev,
      pages: prev.pages.map((p, i) =>
        i === pageIdx ? { ...p, sections: p.sections.filter((_, j) => j !== secIdx) } : p
      )
    }))
  }

  function moveSection(pageIdx, secIdx, dir) {
    updateBuilderDraft(prev => ({
      ...prev,
      pages: prev.pages.map((p, i) => {
        if (i !== pageIdx) return p
        const nextSecs = [...p.sections]
        const target = secIdx + dir
        if (target < 0 || target >= nextSecs.length) return p
        ;[nextSecs[secIdx], nextSecs[target]] = [nextSecs[target], nextSecs[secIdx]]
        return { ...p, sections: nextSecs }
      })
    }))
  }

  // Real stock image search via Wikimedia Commons proxy
  async function handleSearchImages(overrideQuery) {
    const q = (overrideQuery ?? (imageQuery || activeType.imageQuery)).trim()
    if (!q) return
    setImageQuery(q)
    setImageSearching(true)
    setImageSearchError('')
    try {
      const data = await api.searchStockImages(q, 6)
      setImageResults(Array.isArray(data?.images) ? data.images : [])
      if (!data?.images?.length) {
        setImageSearchError('No matching high-resolution photos found. Try broader keywords.')
      }
    } catch (err) {
      setImageSearchError(err.message || 'Image search failed.')
    } finally {
      setImageSearching(false)
    }
  }

  function addRemoteImage(img) {
    updateBuilderDraft(prev => {
      if (replaceImageIdRef.current) {
        const targetId = replaceImageIdRef.current
        replaceImageIdRef.current = null
        return {
          ...prev,
          images: prev.images.map(item =>
            item.id === targetId
              ? { ...item, title: img.title, url: img.url, dataUrl: '', source: img.source, isUpload: false }
              : item
          )
        }
      }
      if (prev.images.some(item => item.url === img.url)) return prev
      return {
        ...prev,
        images: [
          ...prev.images,
          { id: img.id, role: selectedImageRole, title: img.title, url: img.url, source: img.source, isUpload: false }
        ]
      }
    })
    notify(`Added "${img.title}" as ${selectedImageRole} image.`, 'success')
  }

  async function handleUploadImage(files) {
    const file = files?.[0]
    if (!file) return
    const check = validateImageFile(file)
    if (!check.valid) {
      notify(check.error, 'error', 'Invalid file')
      return
    }
    try {
      const safeName = sanitizeFilename(file.name)
      let dataUrl = ''
      let base64 = ''
      let svgText = ''

      if (check.isSvg) {
        const raw = await readFileAsText(file)
        const san = sanitizeSvg(raw)
        if (!san.safe) {
          notify(san.warnings[0] || 'SVG rejected for security.', 'error')
          return
        }
        svgText = san.content
        dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`
        base64 = btoa(unescape(encodeURIComponent(svgText)))
      } else {
        dataUrl = await readFileAsDataUrl(file)
        base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : ''
      }

      const newAsset = {
        id: `up-${Date.now()}`,
        role: selectedImageRole,
        title: safeName,
        repoPath: `/assets/${safeName}`,
        dataUrl,
        url: '',
        source: 'Uploaded file',
        isUpload: true
      }

      updateBuilderDraft(prev => {
        if (replaceImageIdRef.current) {
          const targetId = replaceImageIdRef.current
          replaceImageIdRef.current = null
          return {
            ...prev,
            images: prev.images.map(item =>
              item.id === targetId ? { ...newAsset, id: targetId, role: item.role } : item
            )
          }
        }
        return { ...prev, images: [...prev.images, newAsset] }
      })

      upsertStagedAsset({
        id: `global:${safeName}:${Date.now()}`,
        projectKey: 'global',
        filename: safeName,
        repoPath: `/assets/${safeName}`,
        gitPath: `public/assets/${safeName}`,
        role: selectedImageRole,
        sizeBytes: file.size,
        alt: safeName.replace(/\.[^.]+$/, ''),
        dataUrl,
        base64,
        svgText,
        warnings: [],
        status: 'staged',
        updatedAt: new Date().toISOString()
      })

      notify(`Uploaded ${safeName} for public/assets/${safeName}.`, 'success')
    } catch (err) {
      notify(err.message || 'Upload failed.', 'error')
    } finally {
      if (uploadInputRef.current) uploadInputRef.current.value = ''
    }
  }

  function removeImage(id) {
    updateBuilderDraft(prev => ({
      ...prev,
      images: prev.images.filter(img => img.id !== id)
    }))
  }

  function handleAddVideo(e) {
    e.preventDefault()
    setVideoError('')
    const parsed = parseVideoUrl(videoUrlInput)
    if (!parsed.valid) {
      setVideoError(parsed.error)
      return
    }
    updateBuilderDraft(prev => ({
      ...prev,
      videos: [
        ...prev.videos,
        {
          id: `vid-${Date.now()}`,
          ...parsed,
          title: videoTitleInput.trim() || `${parsed.provider} video`,
          usage: videoUsageInput,
          posterUrl: ''
        }
      ]
    }))
    setVideoUrlInput('')
    setVideoTitleInput('')
    notify('Video added to project.', 'success')
  }

  function toggleFeature(id) {
    updateBuilderDraft(prev => ({
      ...prev,
      features: prev.features.includes(id)
        ? prev.features.filter(x => x !== id)
        : [...prev.features, id]
    }))
  }

  // Real generation via POST /api/generate
  async function handleGenerate() {
    if (genStatus === 'running') return
    setStep(8)
    setGenStatus('running')
    setGenError('')
    setGenErrorData(null)
    setBuildCheck(null)
    setDeployCheck(null)
    setQaCheck(null)

    const slug = (draft.name || activeType.exampleName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48)

    const payload = {
      prompt: compiledPrompt,
      framework: draft.framework
    }
    if (slug) {
      payload.projectName = slug
      payload.repoName = slug
    }

    const controller = new AbortController()
    genAbortRef.current = controller

    try {
      const data = await api.generateWebsite(payload, controller.signal)
      setLastGenerationResult({ data, requestedAt: new Date().toISOString(), prompt: compiledPrompt })
      setGenStatus('succeeded')

      const repo = firstValue(data, ['repo', 'repository', 'repoName', 'repo_name', 'github.repo', 'name'])
      const repoUrl = safeUrl(firstValue(data, ['repoUrl', 'repo_url', 'repository_url', 'githubUrl', 'github_url', 'github.url']))
      const liveUrl = safeUrl(firstValue(data, ['liveUrl', 'live_url', 'deploymentUrl', 'deployment_url', 'vercelUrl', 'vercel_url', 'url']))
      const vercelProject = firstValue(data, ['vercelProject', 'vercel_project', 'projectName', 'project_name', 'project'])

      if (typeof repo === 'string' && repo.trim()) {
        addTrackedProject({
          repo: repo.trim(),
          vercelProject: typeof vercelProject === 'string' ? vercelProject : '',
          githubUrl: repoUrl || '',
          liveUrl: liveUrl || ''
        })
      }

      notify('Backend completed website generation.', 'success', 'Generated')
    } catch (err) {
      if (err?.code === 'ABORTED') {
        setGenStatus('idle')
        setGenError('Generation request cancelled.')
        notify('Generation cancelled.', 'info')
        return
      }
      setGenStatus('failed')
      setGenError(err.message || 'Website generation failed.')
      setGenErrorData(err.data || null)
      notify(err.message || 'Generation failed.', 'error')
    } finally {
      genAbortRef.current = null
    }
  }

  async function runBuildVerification() {
    if (!resRepo) return
    setCheckingKind('build')
    try {
      const data = await api.getBuildStatus(String(resRepo))
      setBuildCheck(data)
      notify('Build status refreshed.', 'info')
    } catch (err) {
      notify(err.message || 'Build check failed.', 'error')
    } finally {
      setCheckingKind('')
    }
  }

  async function runDeployVerification() {
    const project = String(resProjectName || resRepo || '').split('/').pop()
    if (!project) return
    setCheckingKind('deploy')
    try {
      const data = await api.getDeploymentStatus(project)
      setDeployCheck(data)
      notify('Deployment status refreshed.', 'info')
    } catch (err) {
      notify(err.message || 'Deployment check failed.', 'error')
    } finally {
      setCheckingKind('')
    }
  }

  async function runLiveQaVerification() {
    if (!resLiveUrl) return
    setCheckingKind('qa')
    try {
      const data = await api.runQaCheck(resLiveUrl)
      setQaCheck(data)
      notify('Live QA check completed.', 'success')
    } catch (err) {
      notify(err.message || 'QA check failed.', 'error')
    } finally {
      setCheckingKind('')
    }
  }

  function isStepComplete(id) {
    if (id === 1) return Boolean(draft.websiteType)
    if (id === 2) return Boolean(draft.name.trim() && (draft.description.trim() || draft.purpose.trim()))
    if (id === 3) return Boolean(draft.designStyle && draft.colors?.accent)
    if (id === 4) return draft.pages.length > 0
    if (id === 5) return draft.images.length > 0 || draft.videos.length > 0
    if (id === 6) return draft.features.length > 0
    if (id === 7) return Boolean(draft.name.trim() || draft.description.trim())
    if (id === 8) return genStatus === 'succeeded'
    return false
  }

  function stageStatus(idx) {
    // Honest statuses — NEVER fake intermediate progress
    if (genStatus === 'idle') return 'idle'
    if (genStatus === 'failed') return idx === 0 ? 'error' : 'idle'
    if (genStatus === 'running') return idx <= 1 ? 'active' : 'idle'
    // succeeded: only mark stages confirmed by backend response
    if (idx <= 5) return 'done'
    if (idx === 6) return qaCheck ? 'done' : 'idle'
    if (idx === 7) return buildCheck ? (String(buildCheck.conclusion || '').toLowerCase() === 'success' ? 'done' : 'active') : 'idle'
    if (idx === 8) return buildCheck?.repair_status ? 'done' : 'idle'
    if (idx === 9) return resLiveUrl ? 'done' : 'idle'
    return 'idle'
  }

  return (
    <div className="builder-studio">
      {/* Top Studio Bar */}
      <div className="builder-topbar">
        <div className="builder-topbar-left">
          <input
            id="builder-project-name"
            name="projectName"
            type="text"
            className="builder-name-input"
            aria-label="Project name"
            value={draft.name}
            onChange={e => updateBuilderDraft({ name: e.target.value })}
            placeholder={activeType.exampleName}
          />
          <span className="builder-save-chip is-mono">
            {builderSaveStatus === 'saving' ? 'Saving…' : 'Saved'}
          </span>
        </div>

        <div className="builder-topbar-actions">
          <button
            type="button"
            className="icon-button"
            aria-label="Undo"
            title="Undo"
            disabled={!canUndo}
            onClick={builderUndo}
          >
            <Undo2 size={16} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Redo"
            title="Redo"
            disabled={!canRedo}
            onClick={builderRedo}
          >
            <Redo2 size={16} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            aria-label={showPreview ? 'Hide preview' : 'Show preview'}
            onClick={() => setShowPreview(prev => !prev)}
          >
            {showPreview ? <EyeOff size={15} strokeWidth={1.5} /> : <Eye size={15} strokeWidth={1.5} />}
            <span className="hide-xs">{showPreview ? 'Hide preview' : 'Preview'}</span>
          </button>
          <button
            type="button"
            className="btn-ghost btn-sm"
            aria-label="New project"
            onClick={() => setConfirmReset(true)}
          >
            <Plus size={15} strokeWidth={1.5} />
            <span className="hide-xs">New project</span>
          </button>
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={() => setStep(8)}
          >
            <Rocket size={15} strokeWidth={1.5} />
            <span>Publish</span>
          </button>
        </div>
      </div>

      {/* 3-Pane Studio Workspace */}
      <div className={`builder-grid ${showPreview ? 'has-preview' : ''}`}>
        {/* Left Step Sidebar */}
        <nav className="builder-steps" aria-label="Creation steps">
          {WIZARD_STEPS.map(s => {
            const active = step === s.id
            const done = isStepComplete(s.id)
            return (
              <button
                key={s.id}
                type="button"
                className={`step-nav-item ${active ? 'is-active' : ''} ${done ? 'is-done' : ''}`}
                onClick={() => setStep(s.id)}
              >
                <span className="step-num is-mono">
                  {done && !active ? <Check size={12} strokeWidth={2} /> : String(s.id).padStart(2, '0')}
                </span>
                <span className="step-copy">
                  <span className="step-title">{s.title}</span>
                  <span className="step-sub">{s.subtitle}</span>
                </span>
              </button>
            )
          })}
        </nav>

        {/* Main Step Content */}
        <div className="builder-main">
          {step === 1 && (
            <div className="wizard-panel">
              <div className="wizard-head">
                <h2>What type of website are you creating?</h2>
                <p>Pick a category to load tailored pages, sections, design defaults, and image suggestions.</p>
              </div>
              <div className="type-grid">
                {WEBSITE_TYPES.map(t => (
                  <button
                    key={t.id}
                    type="button"
                    className={`segment-card type-card ${draft.websiteType === t.id ? 'is-selected' : ''}`}
                    onClick={() => selectWebsiteType(t.id)}
                  >
                    <span className="segment-title">{t.label}</span>
                    <span className="segment-hint">{t.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="wizard-panel">
              <div className="wizard-head-row">
                <div className="wizard-head">
                  <h2>Tell us about your website</h2>
                  <p>Provide clear details so the AI crafts specific copy and structure instead of generic filler.</p>
                </div>
                <button type="button" className="btn-secondary btn-sm" onClick={applyExampleDetails}>
                  Use example
                </button>
              </div>

              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="wiz-name" className="field-label">Website name</label>
                  <input
                    id="wiz-name"
                    type="text"
                    className="input"
                    value={draft.name}
                    onChange={e => updateBuilderDraft({ name: e.target.value })}
                    placeholder={activeType.exampleName}
                  />
                </div>
                <div className="field">
                  <label htmlFor="wiz-framework" className="field-label">Framework</label>
                  <select
                    id="wiz-framework"
                    className="select"
                    value={draft.framework}
                    onChange={e => updateBuilderDraft({ framework: e.target.value })}
                  >
                    <option value="react-vite">React + Vite (recommended)</option>
                    <option value="html">HTML / CSS / JavaScript</option>
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="wiz-purpose" className="field-label">Primary purpose</label>
                <input
                  id="wiz-purpose"
                  type="text"
                  className="input"
                  value={draft.purpose}
                  onChange={e => updateBuilderDraft({ purpose: e.target.value })}
                  placeholder={activeType.examplePurpose}
                />
              </div>

              <div className="field">
                <label htmlFor="wiz-desc" className="field-label">Description</label>
                <textarea
                  id="wiz-desc"
                  className="textarea"
                  rows={4}
                  value={draft.description}
                  onChange={e => updateBuilderDraft({ description: e.target.value })}
                  placeholder={activeType.exampleDesc}
                />
              </div>

              <div className="field">
                <label htmlFor="wiz-audience" className="field-label">Target audience</label>
                <input
                  id="wiz-audience"
                  type="text"
                  className="input"
                  value={draft.targetAudience}
                  onChange={e => updateBuilderDraft({ targetAudience: e.target.value })}
                  placeholder={activeType.exampleAudience}
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="wizard-panel">
              <div className="wizard-head">
                <h2>Choose your visual direction</h2>
                <p>Watch the live blueprint preview on the right update immediately as you tweak style, colors, and typography.</p>
              </div>

              <div className="field">
                <span className="field-label">Style</span>
                <div className="segmented-grid-3">
                  {DESIGN_STYLES.map(s => (
                    <button
                      key={s.id}
                      type="button"
                      className={`segment-card ${draft.designStyle === s.id ? 'is-selected' : ''}`}
                      onClick={() => updateBuilderDraft({ designStyle: s.id })}
                    >
                      <span className="segment-title">{s.label}</span>
                      <span className="segment-hint">{s.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-row-2">
                <div className="field">
                  <span className="field-label">Theme</span>
                  <div className="button-row">
                    {THEME_OPTIONS.map(t => (
                      <button
                        key={t.id}
                        type="button"
                        className={`attach-chip ${draft.theme === t.id ? 'is-selected' : ''}`}
                        onClick={() => updateBuilderDraft({ theme: t.id })}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="wiz-accent" className="field-label">Custom accent color</label>
                  <div className="color-input-row">
                    <input
                      id="wiz-accent"
                      type="color"
                      className="color-picker"
                      value={draft.colors.accent}
                      onChange={e => updateBuilderDraft(prev => ({ ...prev, colors: { ...prev.colors, accent: e.target.value } }))}
                    />
                    <span className="is-mono meta-chip">{draft.colors.accent}</span>
                  </div>
                </div>
              </div>

              <div className="field">
                <span className="field-label">Color palette</span>
                <div className="palette-grid">
                  {COLOR_PALETTES.map(pal => (
                    <button
                      key={pal.id}
                      type="button"
                      className={`palette-card ${draft.paletteId === pal.id ? 'is-selected' : ''}`}
                      onClick={() => selectPalette(pal)}
                    >
                      <div className="palette-dots">
                        <span style={{ background: pal.bg }} />
                        <span style={{ background: pal.surface }} />
                        <span style={{ background: pal.text }} />
                        <span style={{ background: pal.accent }} />
                      </div>
                      <span className="palette-label">{pal.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="wiz-typo" className="field-label">Typography</label>
                  <select
                    id="wiz-typo"
                    className="select"
                    value={draft.typography}
                    onChange={e => updateBuilderDraft({ typography: e.target.value })}
                  >
                    {TYPOGRAPHY_OPTIONS.map(t => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="wiz-anim" className="field-label">Animation style</label>
                  <select
                    id="wiz-anim"
                    className="select"
                    value={draft.animation}
                    onChange={e => updateBuilderDraft({ animation: e.target.value })}
                  >
                    {ANIMATION_STYLES.map(a => (
                      <option key={a.id} value={a.id}>{a.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <span className="field-label">Layout preference</span>
                <div className="segmented-grid">
                  {LAYOUT_OPTIONS.map(l => (
                    <button
                      key={l.id}
                      type="button"
                      className={`segment-card ${draft.layout === l.id ? 'is-selected' : ''}`}
                      onClick={() => updateBuilderDraft({ layout: l.id })}
                    >
                      <span className="segment-title">{l.label}</span>
                      <span className="segment-hint">{l.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="wizard-panel">
              <div className="wizard-head">
                <h2>Organize pages and sections</h2>
                <p>Add, remove, or reorder pages and sections to shape the exact site hierarchy.</p>
              </div>

              <div className="form-inline">
                <div className="field flex-1">
                  <label htmlFor="add-page-input" className="sr-only">New page name</label>
                  <input
                    id="add-page-input"
                    type="text"
                    className="input"
                    value={newPageName}
                    onChange={e => setNewPageName(e.target.value)}
                    placeholder="Add a page (e.g., Pricing, Blog, Careers)"
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addPage() } }}
                  />
                </div>
                <button type="button" className="btn-primary btn-sm" onClick={addPage} disabled={!newPageName.trim()}>
                  <Plus size={15} strokeWidth={1.5} />
                  <span>Add page</span>
                </button>
              </div>

              <div className="pages-editor">
                {draft.pages.map((page, pIdx) => (
                  <div className="panel page-edit-card" key={page.id || pIdx}>
                    <div className="panel-header">
                      <span className="panel-title">{String(pIdx + 1).padStart(2, '0')} · {page.name}</span>
                      <div className="button-row">
                        <button type="button" className="icon-button" disabled={pIdx === 0} onClick={() => movePage(pIdx, -1)} aria-label="Move page up">
                          <ArrowUp size={14} strokeWidth={1.5} />
                        </button>
                        <button type="button" className="icon-button" disabled={pIdx === draft.pages.length - 1} onClick={() => movePage(pIdx, 1)} aria-label="Move page down">
                          <ArrowDown size={14} strokeWidth={1.5} />
                        </button>
                        <button type="button" className="icon-button" disabled={draft.pages.length <= 1} onClick={() => removePage(pIdx)} aria-label="Remove page">
                          <Trash2 size={14} strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>

                    <div className="sections-list">
                      {page.sections.map((sec, sIdx) => (
                        <div className="section-row" key={`${sec}-${sIdx}`}>
                          <span className="section-label">{sec}</span>
                          <div className="button-row">
                            <button type="button" className="icon-button icon-xs" disabled={sIdx === 0} onClick={() => moveSection(pIdx, sIdx, -1)} aria-label="Move section up">
                              <ArrowUp size={12} strokeWidth={1.5} />
                            </button>
                            <button type="button" className="icon-button icon-xs" disabled={sIdx === page.sections.length - 1} onClick={() => moveSection(pIdx, sIdx, 1)} aria-label="Move section down">
                              <ArrowDown size={12} strokeWidth={1.5} />
                            </button>
                            <button type="button" className="icon-button icon-xs" onClick={() => removeSection(pIdx, sIdx)} aria-label="Remove section">
                              <Trash2 size={12} strokeWidth={1.5} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="form-inline">
                      <input
                        type="text"
                        className="input flex-1"
                        value={sectionInputs[pIdx] || ''}
                        onChange={e => setSectionInputs(prev => ({ ...prev, [pIdx]: e.target.value }))}
                        placeholder="Add section (e.g., FAQ, Testimonials, Team)"
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSection(pIdx) } }}
                      />
                      <button type="button" className="btn-secondary btn-sm" onClick={() => addSection(pIdx)}>
                        Add
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="wizard-panel">
              <div className="wizard-head">
                <h2>Images and media</h2>
                <p>Search real high-resolution Wikimedia Commons photos, upload your own sanitized images/logos, or attach YouTube/Vimeo/HTTPS videos.</p>
              </div>

              <input
                ref={uploadInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.gif,.ico,.svg,image/*"
                className="sr-only"
                onChange={e => handleUploadImage(e.target.files)}
              />

              <div className="form-inline">
                <select
                  className="select select-sm"
                  value={selectedImageRole}
                  onChange={e => setSelectedImageRole(e.target.value)}
                  aria-label="Image role"
                >
                  <option value="hero">Hero image</option>
                  <option value="background">Background</option>
                  <option value="product">Product</option>
                  <option value="service">Services</option>
                  <option value="gallery">Gallery</option>
                  <option value="logo">Logo</option>
                </select>
                <div className="field flex-1">
                  <input
                    id="wiz-image-search"
                    name="imageQuery"
                    type="search"
                    className="input"
                    value={imageQuery}
                    onChange={e => setImageQuery(e.target.value)}
                    placeholder={activeType.imageQuery}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleSearchImages() } }}
                  />
                </div>
                <button type="button" className="btn-primary btn-sm" disabled={imageSearching} onClick={() => handleSearchImages()}>
                  <Search size={14} strokeWidth={1.5} />
                  <span>{imageSearching ? 'Searching' : 'Find images'}</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => { replaceImageIdRef.current = null; uploadInputRef.current?.click() }}
                >
                  <Upload size={14} strokeWidth={1.5} />
                  <span>Upload</span>
                </button>
              </div>

              {imageSearchError && (
                <div className="alert is-warning">
                  <AlertCircle size={16} strokeWidth={1.5} />
                  <span>{imageSearchError}</span>
                </div>
              )}

              {imageResults.length > 0 && (
                <div className="stock-grid">
                  {imageResults.map(img => (
                    <button key={img.id} type="button" className="stock-card" onClick={() => addRemoteImage(img)}>
                      <img src={img.url} alt={img.title} loading="lazy" />
                      <span className="stock-title">{img.title}</span>
                    </button>
                  ))}
                </div>
              )}

              {draft.images.length > 0 && (
                <div className="field">
                  <span className="field-label">Selected images ({draft.images.length})</span>
                  <div className="selected-media-grid">
                    {draft.images.map(img => (
                      <div className="selected-media-card" key={img.id}>
                        <div className="selected-media-thumb">
                          {img.dataUrl || img.url ? (
                            <img src={img.dataUrl || img.url} alt={img.title} />
                          ) : (
                            <ImageIcon size={16} strokeWidth={1.5} />
                          )}
                        </div>
                        <div className="selected-media-meta">
                          <span className="asset-name">{img.title}</span>
                          <span className="muted-inline is-mono">{img.role} · {img.isUpload ? img.repoPath : img.source}</span>
                        </div>
                        <div className="button-row">
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            onClick={() => { replaceImageIdRef.current = img.id; uploadInputRef.current?.click() }}
                          >
                            Replace
                          </button>
                          <button type="button" className="icon-button" aria-label="Remove image" onClick={() => removeImage(img.id)}>
                            <Trash2 size={14} strokeWidth={1.5} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="panel">
                <div className="panel-header">
                  <span className="panel-title">Attach video (YouTube, Vimeo, or HTTPS MP4)</span>
                </div>
                <form className="form-inline" onSubmit={handleAddVideo}>
                  <input
                    type="url"
                    className="input flex-1 is-mono"
                    value={videoUrlInput}
                    onChange={e => setVideoUrlInput(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
                  />
                  <input
                    type="text"
                    className="input"
                    value={videoTitleInput}
                    onChange={e => setVideoTitleInput(e.target.value)}
                    placeholder="Title"
                    style={{ maxWidth: 160 }}
                  />
                  <select className="select select-sm" value={videoUsageInput} onChange={e => setVideoUsageInput(e.target.value)}>
                    <option value="showcase">Showcase</option>
                    <option value="background">Background</option>
                  </select>
                  <button type="submit" className="btn-secondary btn-sm" disabled={!videoUrlInput.trim()}>
                    <Video size={14} strokeWidth={1.5} />
                    <span>Add</span>
                  </button>
                </form>
                {videoError && <p className="field-error">{videoError}</p>}
                {draft.videos.length > 0 && (
                  <div className="attach-chips">
                    {draft.videos.map(v => (
                      <span className="attach-chip is-selected" key={v.id}>
                        <Video size={13} strokeWidth={1.5} />
                        <span>{v.title} ({v.provider})</span>
                        <button type="button" className="chip-remove" onClick={() => updateBuilderDraft(prev => ({ ...prev, videos: prev.videos.filter(x => x.id !== v.id) }))} aria-label="Remove video">
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="wizard-panel">
              <div className="wizard-head">
                <h2>Select required features</h2>
                <p>Built-in items run cleanly in the browser. Items requiring external credentials or databases are explicitly marked.</p>
              </div>

              <div className="feature-grid">
                {FEATURE_CATALOG.map(f => {
                  const selected = draft.features.includes(f.id)
                  return (
                    <button
                      key={f.id}
                      type="button"
                      className={`feature-card ${selected ? 'is-selected' : ''}`}
                      onClick={() => toggleFeature(f.id)}
                    >
                      <div className="feature-head">
                        <span className="feature-title">{f.label}</span>
                        <StatusBadge
                          tone={f.scope === 'external' ? 'warning' : 'success'}
                          label={f.scope === 'external' ? 'Needs setup' : 'Built-in'}
                        />
                      </div>
                      <span className="feature-note">{f.note}</span>
                    </button>
                  )
                })}
              </div>

              <div className="field">
                <label htmlFor="wiz-custom-feat" className="field-label">Other custom features</label>
                <textarea
                  id="wiz-custom-feat"
                  className="textarea"
                  rows={3}
                  value={draft.customFeatures}
                  onChange={e => updateBuilderDraft({ customFeatures: e.target.value })}
                  placeholder="Describe any additional workflows, calculators, or custom interactions"
                />
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="wizard-panel">
              <div className="wizard-head-row">
                <div className="wizard-head">
                  <h2>Review your project</h2>
                  <p>Click any step to edit without losing entered information.</p>
                </div>
                <StatusBadge
                  tone={readinessScore >= 5 ? 'success' : 'warning'}
                  label={`Readiness ${readinessScore}/${readinessChecks.length}`}
                  mono
                />
              </div>

              <div className="readiness-row">
                {readinessChecks.map(item => (
                  <span className={`readiness-chip ${item.ok ? 'is-ok' : ''}`} key={item.label}>
                    {item.ok ? <Check size={12} strokeWidth={2} /> : <AlertCircle size={12} strokeWidth={1.5} />}
                    <span>{item.label}</span>
                  </span>
                ))}
              </div>

              <div className="kv-grid">
                <div className="kv-item">
                  <div className="review-head">
                    <span className="kv-label">Website type</span>
                    <button type="button" className="inline-link-btn" onClick={() => setStep(1)}>Edit</button>
                  </div>
                  <span className="kv-value">{activeType.label}</span>
                </div>
                <div className="kv-item">
                  <div className="review-head">
                    <span className="kv-label">Details & framework</span>
                    <button type="button" className="inline-link-btn" onClick={() => setStep(2)}>Edit</button>
                  </div>
                  <span className="kv-value">{draft.name || activeType.exampleName} · {draft.framework}</span>
                </div>
                <div className="kv-item">
                  <div className="review-head">
                    <span className="kv-label">Design</span>
                    <button type="button" className="inline-link-btn" onClick={() => setStep(3)}>Edit</button>
                  </div>
                  <span className="kv-value">{draft.designStyle} · {draft.theme} · {draft.layout}</span>
                </div>
                <div className="kv-item">
                  <div className="review-head">
                    <span className="kv-label">Pages</span>
                    <button type="button" className="inline-link-btn" onClick={() => setStep(4)}>Edit</button>
                  </div>
                  <span className="kv-value">{draft.pages.map(p => p.name).join(', ')}</span>
                </div>
                <div className="kv-item">
                  <div className="review-head">
                    <span className="kv-label">Media</span>
                    <button type="button" className="inline-link-btn" onClick={() => setStep(5)}>Edit</button>
                  </div>
                  <span className="kv-value">{draft.images.length} image(s) · {draft.videos.length} video(s)</span>
                </div>
                <div className="kv-item">
                  <div className="review-head">
                    <span className="kv-label">Features</span>
                    <button type="button" className="inline-link-btn" onClick={() => setStep(6)}>Edit</button>
                  </div>
                  <span className="kv-value">{draft.features.length} selected</span>
                </div>
              </div>

              <div className="toggle-row">
                <span className="field-label">Compiled generation prompt</span>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setShowPromptPreview(p => !p)}>
                  {showPromptPreview ? 'Hide prompt' : 'Show full prompt'}
                </button>
              </div>
              {showPromptPreview && (
                <pre className="json-pre"><code>{compiledPrompt}</code></pre>
              )}

              <div className="panel-actions">
                <button type="button" className="btn-primary" onClick={handleGenerate}>
                  <Globe size={16} strokeWidth={1.5} />
                  <span>Generate website</span>
                </button>
              </div>
            </div>
          )}

          {step === 8 && (
            <div className="wizard-panel">
              <div className="wizard-head-row">
                <div className="wizard-head">
                  <h2>Generate & publish</h2>
                  <p>Real backend execution via <code>POST /api/generate</code>. Generating code, creating the GitHub repo, and linking Vercel typically takes 30–120 seconds.</p>
                </div>
                <div className="button-row">
                  {genStatus === 'running' && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => genAbortRef.current?.abort()}
                    >
                      Cancel
                    </button>
                  )}
                  <button type="button" className="btn-primary" disabled={genStatus === 'running'} onClick={handleGenerate}>
                    <Globe size={16} strokeWidth={1.5} />
                    <span>
                      {genStatus === 'running'
                        ? `Generating (${genElapsed}s)`
                        : genStatus === 'succeeded'
                          ? 'Regenerate'
                          : 'Generate now'}
                    </span>
                  </button>
                </div>
              </div>

              <ul className="stage-list stage-grid">
                {GENERATION_STAGES.map((label, idx) => {
                  const st = stageStatus(idx)
                  return (
                    <li className={`stage-item ${st === 'done' ? 'is-done' : st === 'active' ? 'is-active' : st === 'error' ? 'is-error' : ''}`} key={label}>
                      <span className="stage-dot" />
                      <span>{idx + 1}. {label}</span>
                    </li>
                  )
                })}
              </ul>

              {genError && (
                <div className="alert is-danger" role="alert">
                  <AlertCircle size={16} strokeWidth={1.5} />
                  <span>{genError}</span>
                </div>
              )}
              {genErrorData && <JsonInspector data={genErrorData} title="Backend error response" defaultOpen />}

              {res && (
                <div className="panel">
                  <div className="panel-header">
                    <div className="panel-title-row">
                      <CheckCircle2 size={16} strokeWidth={1.5} className="text-positive" />
                      <h3 className="panel-title">Published repository</h3>
                    </div>
                    <div className="button-row">
                      {resRepo && (
                        <button type="button" className="btn-secondary btn-sm" disabled={checkingKind === 'build'} onClick={runBuildVerification}>
                          <Activity size={14} strokeWidth={1.5} />
                          <span>{checkingKind === 'build' ? 'Checking' : 'Check build'}</span>
                        </button>
                      )}
                      {(resProjectName || resRepo) && (
                        <button type="button" className="btn-secondary btn-sm" disabled={checkingKind === 'deploy'} onClick={runDeployVerification}>
                          <Rocket size={14} strokeWidth={1.5} />
                          <span>{checkingKind === 'deploy' ? 'Checking' : 'Check deploy'}</span>
                        </button>
                      )}
                      {resLiveUrl && (
                        <button type="button" className="btn-secondary btn-sm" disabled={checkingKind === 'qa'} onClick={runLiveQaVerification}>
                          <ShieldCheck size={14} strokeWidth={1.5} />
                          <span>{checkingKind === 'qa' ? 'Auditing' : 'Run QA'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="kv-grid">
                    <div className="kv-item">
                      <span className="kv-label">GitHub repository</span>
                      <span className="kv-value is-mono">
                        {resRepoUrl ? (
                          <a href={resRepoUrl} target="_blank" rel="noreferrer" className="inline-link">
                            <FolderGit2 size={14} strokeWidth={1.5} />
                            <span>{resRepo ? String(resRepo) : resRepoUrl}</span>
                            <ExternalLink size={14} strokeWidth={1.5} />
                          </a>
                        ) : String(resRepo || 'Not returned')}
                      </span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">Live website URL</span>
                      <span className="kv-value is-mono">
                        {resLiveUrl ? (
                          <a href={resLiveUrl} target="_blank" rel="noreferrer" className="inline-link">
                            <span>{resLiveUrl}</span>
                            <ExternalLink size={14} strokeWidth={1.5} />
                          </a>
                        ) : 'Not returned yet'}
                      </span>
                    </div>
                  </div>

                  {resFiles.length > 0 && (
                    <div className="file-list-block">
                      <span className="field-label">Generated files ({resFiles.length})</span>
                      <ul className="file-list">
                        {resFiles.map(f => (
                          <li key={f} className="file-item is-mono">
                            <FileCode2 size={14} strokeWidth={1.5} />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {qaCheck && (
                    <div className="kv-grid">
                      {qaCheck.checks.slice(0, 4).map(c => (
                        <div className="kv-item" key={c.id}>
                          <span className="kv-label">{c.label}</span>
                          <span className="kv-value">{c.status.toUpperCase()} — {c.detail}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <JsonInspector data={res} title="Raw /generate response" />
                </div>
              )}

              <div className="button-row">
                <button type="button" className="btn-secondary btn-sm" onClick={() => openProjectIn('builds', resRepo ? String(resRepo) : '')}>
                  Open Build Monitor
                </button>
                <button type="button" className="btn-secondary btn-sm" onClick={() => openProjectIn('deployments', resRepo ? String(resRepo) : '', resProjectName ? String(resProjectName) : '')}>
                  Open Deployments
                </button>
                <button type="button" className="btn-secondary btn-sm" onClick={() => openProjectIn('preview', resRepo ? String(resRepo) : '', resProjectName ? String(resProjectName) : '')}>
                  Open Preview & QA
                </button>
              </div>
            </div>
          )}

          {/* Step Footer Navigation */}
          <div className="wizard-footer">
            <button
              type="button"
              className="btn-secondary"
              disabled={step <= 1}
              onClick={() => setStep(Math.max(1, step - 1))}
            >
              <ArrowLeft size={16} strokeWidth={1.5} />
              <span>Previous</span>
            </button>
            <span className="muted-inline is-mono">Step {step} of 8</span>
            {step < 8 ? (
              <button
                type="button"
                className="btn-primary"
                onClick={() => setStep(Math.min(8, step + 1))}
              >
                <span>Next step</span>
                <ArrowRight size={16} strokeWidth={1.5} />
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary"
                disabled={genStatus === 'running'}
                onClick={handleGenerate}
              >
                <Globe size={16} strokeWidth={1.5} />
                <span>{genStatus === 'running' ? `Generating (${genElapsed}s)` : 'Generate'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Live Preview & Quick Edit Panel */}
        {showPreview && (
          <BuilderPreviewPanel
            deployedUrl={resLiveUrl}
            deployedRepo={resRepo ? String(resRepo) : ''}
            onEdited={() => setTimeout(runBuildVerification, 2000)}
          />
        )}
      </div>

      {/* Confirm New Project Dialog */}
      {confirmReset && createPortal(
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmReset(false)}>
          <div className="modal" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <h2 className="modal-title">Start a new project?</h2>
            <p className="modal-desc">
              This clears the current wizard draft and undo history. Already-published GitHub repositories are never deleted.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={() => setConfirmReset(false)}>
                Keep current project
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  resetBuilderProject()
                  setConfirmReset(false)
                  setGenStatus('idle')
                  setBuildCheck(null)
                  setDeployCheck(null)
                  setQaCheck(null)
                }}
              >
                New project
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
