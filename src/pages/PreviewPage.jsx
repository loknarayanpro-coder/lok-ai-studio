import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  Info,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tablet
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import EmptyState from '../components/EmptyState.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { extractDeploymentInfo, firstValue, formatTime, safeUrl } from '../utils/format.js'

const VIEWPORTS = [
  { id: 'desktop', label: 'Desktop', width: '100%', icon: Monitor },
  { id: 'tablet', label: 'Tablet', width: '768px', icon: Tablet },
  { id: 'mobile', label: 'Mobile', width: '390px', icon: Smartphone }
]

export default function PreviewPage() {
  const {
    selectedRepo,
    selectedVercelProject,
    lastDeploymentResult,
    lastGenerationResult,
    lastEditResult,
    stagedAssets,
    stagedVideos,
    notify
  } = useStudio()

  const derivedUrl = useMemo(() => {
    const candidates = [
      lastDeploymentResult?.info?.liveUrl,
      lastDeploymentResult?.info?.url,
      safeUrl(firstValue(lastGenerationResult?.data, ['liveUrl', 'live_url', 'deploymentUrl', 'deployment_url', 'url'])),
      safeUrl(firstValue(lastEditResult?.data, ['liveUrl', 'live_url', 'deploymentUrl', 'deployment_url', 'url']))
    ].filter(Boolean)
    return candidates[0] || ''
  }, [lastDeploymentResult, lastGenerationResult, lastEditResult])

  const [urlInput, setUrlInput] = useState(derivedUrl)
  const [previewUrl, setPreviewUrl] = useState(derivedUrl)
  const [iframeKey, setIframeKey] = useState(0)
  const [viewport, setViewport] = useState('desktop')
  const [lookupProject, setLookupProject] = useState(selectedVercelProject || selectedRepo?.split('/').pop() || '')
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupError, setLookupError] = useState('')

  const [qaLoading, setQaLoading] = useState(false)
  const [qaError, setQaError] = useState('')
  const [qaResult, setQaResult] = useState(null)

  useEffect(() => {
    if (derivedUrl && !previewUrl) {
      setUrlInput(derivedUrl)
      setPreviewUrl(derivedUrl)
    }
  }, [derivedUrl, previewUrl])

  useEffect(() => {
    if (selectedVercelProject) {
      setLookupProject(selectedVercelProject)
    } else if (selectedRepo) {
      setLookupProject(selectedRepo.split('/').pop())
    }
  }, [selectedVercelProject, selectedRepo])

  const projectAssets = useMemo(
    () => stagedAssets.filter(a => a.projectKey === selectedRepo || a.projectKey === 'global'),
    [stagedAssets, selectedRepo]
  )
  const projectVideos = useMemo(
    () => stagedVideos.filter(v => v.projectKey === selectedRepo || v.projectKey === 'global'),
    [stagedVideos, selectedRepo]
  )

  async function handleLookupDeployment(e) {
    e.preventDefault()
    const clean = lookupProject.trim()
    if (!clean || lookupLoading) return
    setLookupLoading(true)
    setLookupError('')
    try {
      const data = await api.getDeploymentStatus(clean)
      const info = extractDeploymentInfo(data)
      const found = info?.liveUrl || info?.url
      if (!found) {
        setLookupError('Deployment responded, but no live URL was returned.')
        return
      }
      setUrlInput(found)
      setPreviewUrl(found)
      setIframeKey(k => k + 1)
      notify(`Loaded preview URL for ${clean}.`, 'success')
    } catch (err) {
      setLookupError(err.message || 'Unable to fetch deployment URL.')
    } finally {
      setLookupLoading(false)
    }
  }

  function handleLoadUrl(e) {
    e.preventDefault()
    const valid = safeUrl(urlInput)
    if (!valid || !valid.startsWith('https://')) {
      setQaError('Enter a valid https:// URL to preview.')
      return
    }
    setQaError('')
    setPreviewUrl(valid)
    setIframeKey(k => k + 1)
  }

  async function handleRunQa() {
    const target = safeUrl(previewUrl || urlInput)
    if (!target || !target.startsWith('https://')) {
      setQaError('Load a valid https:// URL first.')
      return
    }
    setQaLoading(true)
    setQaError('')
    try {
      const data = await api.runQaCheck(target)
      setQaResult(data)
      notify('Quality audit completed.', 'success', 'QA complete')
    } catch (err) {
      setQaError(err.message || 'Unable to run QA audit.')
      notify(err.message || 'QA check failed.', 'error')
    } finally {
      setQaLoading(false)
    }
  }

  const activeViewport = VIEWPORTS.find(v => v.id === viewport) || VIEWPORTS[0]
  const failCount = qaResult?.checks?.filter(c => c.status === 'fail').length || 0
  const warnCount = qaResult?.checks?.filter(c => c.status === 'warn').length || 0
  const isProtectedVercelPreview = Boolean(
    previewUrl && /-[a-z0-9]{9}-[a-z0-9-]+-projects\.vercel\.app/i.test(previewUrl)
  )
  const isSameOriginPreview = useMemo(() => {
    if (!previewUrl) return false
    try {
      return new URL(previewUrl).origin === window.location.origin
    } catch {
      return false
    }
  }, [previewUrl])

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Preview & QA</h1>
          <p className="page-subtitle">
            Preview deployed sites across viewports and run a live server-side check for HTTP status, mobile viewport, SEO tags, broken image URLs, and anchor integrity.
          </p>
        </div>
        <div className="button-row">
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={handleRunQa}
            disabled={!previewUrl || qaLoading}
          >
            <ShieldCheck size={16} strokeWidth={1.5} />
            <span>{qaLoading ? 'Auditing…' : 'Run QA audit'}</span>
          </button>
          {previewUrl && (
            <a className="btn-primary btn-sm" href={previewUrl} target="_blank" rel="noreferrer">
              <span>Open live site</span>
              <ExternalLink size={16} strokeWidth={1.5} />
            </a>
          )}
        </div>
      </div>

      <div className="split-grid-equal">
        <form className="panel" onSubmit={handleLoadUrl}>
          <div className="panel-header">
            <h2 className="panel-title">Preview URL</h2>
            <span className="meta-chip is-mono">HTTPS</span>
          </div>
          <div className="form-inline">
            <div className="field flex-1">
              <label htmlFor="preview-url" className="sr-only">Deployment URL</label>
              <input
                id="preview-url"
                type="url"
                className="input is-mono"
                value={urlInput}
                onChange={e => setUrlInput(e.target.value)}
                placeholder="https://your-site.vercel.app"
              />
            </div>
            <button type="submit" className="btn-primary btn-sm" disabled={!urlInput.trim()}>
              <Eye size={16} strokeWidth={1.5} />
              <span>Load</span>
            </button>
          </div>
        </form>

        <form className="panel" onSubmit={handleLookupDeployment}>
          <div className="panel-header">
            <h2 className="panel-title">Fetch from Vercel project</h2>
            <span className="meta-chip is-mono">GET /api/deployment-status</span>
          </div>
          <div className="form-inline">
            <div className="field flex-1">
              <label htmlFor="lookup-project" className="sr-only">Vercel project name</label>
              <input
                id="lookup-project"
                type="text"
                className="input is-mono"
                value={lookupProject}
                onChange={e => setLookupProject(e.target.value)}
                placeholder="nova-studio-landing"
              />
            </div>
            <button type="submit" className="btn-secondary btn-sm" disabled={!lookupProject.trim() || lookupLoading}>
              <RefreshCw size={16} strokeWidth={1.5} className={lookupLoading ? 'is-spinning' : ''} />
              <span>{lookupLoading ? 'Fetching' : 'Fetch URL'}</span>
            </button>
          </div>
          {lookupError && <p className="field-error">{lookupError}</p>}
        </form>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="viewport-switcher" role="group" aria-label="Viewport size">
            {VIEWPORTS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`vp-btn ${viewport === id ? 'is-active' : ''}`}
                onClick={() => setViewport(id)}
              >
                <Icon size={16} strokeWidth={1.5} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="button-row">
            <span className="meta-chip is-mono">{activeViewport.width}</span>
            {previewUrl && (
              <button
                type="button"
                className="icon-button"
                aria-label="Reload preview"
                title="Reload preview"
                onClick={() => setIframeKey(k => k + 1)}
              >
                <RefreshCw size={16} strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>

        {!previewUrl ? (
          <EmptyState
            icon={Eye}
            title="No live URL loaded"
            description="Paste your deployed HTTPS site URL or fetch it from a Vercel project above."
          />
        ) : isProtectedVercelPreview ? (
          <EmptyState
            icon={ExternalLink}
            title="Preview protected by Vercel SSO"
            description="This immutable deployment URL redirects to Vercel login, which blocks iframe embedding. Open it directly in a new tab, or load the project's public production alias."
            action={
              <a className="btn-primary btn-sm" href={previewUrl} target="_blank" rel="noreferrer">
                <span>Open live deployment</span>
                <ExternalLink size={16} strokeWidth={1.5} />
              </a>
            }
          />
        ) : (
          <div className="preview-stage">
            <div className="preview-frame-wrap" style={{ width: activeViewport.width }}>
              <iframe
                key={`${previewUrl}-${iframeKey}`}
                src={previewUrl}
                title="Live website preview"
                className="preview-iframe"
                sandbox={
                  isSameOriginPreview
                    ? 'allow-scripts allow-forms allow-popups'
                    : 'allow-scripts allow-same-origin allow-forms allow-popups'
                }
                loading="lazy"
              />
            </div>
            <p className="muted-note">
              If a site blocks embedded previews via X-Frame-Options or CSP headers, use <strong>Open live site</strong> above.
            </p>
          </div>
        )}
      </div>

      {qaError && (
        <div className="alert is-danger" role="alert">
          <AlertCircle size={16} strokeWidth={1.5} />
          <span>{qaError}</span>
        </div>
      )}

      {qaResult && (
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title-row">
              <h2 className="panel-title">Quality audit report</h2>
              <StatusBadge
                tone={failCount > 0 ? 'danger' : warnCount > 0 ? 'warning' : 'success'}
                label={
                  failCount > 0
                    ? `${failCount} failed`
                    : warnCount > 0
                      ? `${warnCount} warning(s)`
                      : 'All checks passed'
                }
                mono
              />
            </div>
            <span className="meta-chip is-mono">
              HTTP {qaResult.status} · {qaResult.responseTimeMs}ms · {formatTime(qaResult.checkedAt)}
            </span>
          </div>

          <div className="qa-grid">
            {qaResult.checks.map(check => {
              const Icon = check.status === 'pass'
                ? CheckCircle2
                : check.status === 'fail'
                  ? AlertCircle
                  : check.status === 'warn'
                    ? AlertTriangle
                    : Info
              return (
                <div className={`qa-item is-${check.status}`} key={check.id}>
                  <Icon size={16} strokeWidth={1.5} className="qa-icon" />
                  <div className="qa-body">
                    <strong>{check.label}</strong>
                    <span>{check.detail}</span>
                  </div>
                </div>
              )
            })}
          </div>

          {qaResult.brokenImages?.length > 0 && (
            <div className="file-list-block">
              <span className="field-label">Broken image URLs</span>
              <ul className="file-list">
                {qaResult.brokenImages.map(img => (
                  <li key={img.url} className="file-item is-mono">
                    {img.url} (HTTP {img.status || 'ERR'})
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {(projectAssets.length > 0 || projectVideos.length > 0) && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Attached studio media</h2>
            <span className="meta-chip is-mono">
              {projectAssets.length} image(s) · {projectVideos.length} video(s)
            </span>
          </div>
          <div className="kv-grid">
            {projectAssets.map(asset => (
              <div className="kv-item" key={asset.id}>
                <span className="kv-label">{asset.role} · {asset.status}</span>
                <span className="kv-value is-mono">{asset.repoPath}</span>
              </div>
            ))}
            {projectVideos.map(video => (
              <div className="kv-item" key={video.id}>
                <span className="kv-label">{video.provider} · {video.usage}</span>
                <span className="kv-value">{video.title}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
