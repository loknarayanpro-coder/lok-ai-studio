import { useMemo, useState } from 'react'
import {
  AlertCircle,
  Download,
  ExternalLink,
  GitCommitHorizontal,
  Monitor,
  RefreshCw,
  Smartphone,
  Tablet
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import { buildBlueprintPreviewHtml } from '../utils/builderConfig.js'
import StatusBadge from './StatusBadge.jsx'

const VIEWPORTS = [
  { id: 'desktop', width: '100%', label: 'Desktop', icon: Monitor },
  { id: 'tablet', width: '768px', label: 'Tablet', icon: Tablet },
  { id: 'mobile', width: '390px', label: 'Mobile', icon: Smartphone }
]

export default function BuilderPreviewPanel({ deployedUrl, deployedRepo, onEdited }) {
  const { builderDraft, notify } = useStudio()
  const [viewport, setViewport] = useState('desktop')
  const [mode, setMode] = useState(deployedUrl ? 'live' : 'blueprint')
  const [iframeKey, setIframeKey] = useState(0)
  const [quickPrompt, setQuickPrompt] = useState('')
  const [editing, setEditing] = useState(false)
  const [editError, setEditError] = useState('')

  const effectiveMode = mode === 'live' && deployedUrl ? 'live' : 'blueprint'
  const blueprintHtml = useMemo(() => buildBlueprintPreviewHtml(builderDraft), [builderDraft])
  const activeVp = VIEWPORTS.find(v => v.id === viewport) || VIEWPORTS[0]
  const totalSections = builderDraft.pages.reduce((sum, p) => sum + (p.sections?.length || 0), 0)

  async function handleQuickEdit(e) {
    e.preventDefault()
    if (!deployedRepo || !quickPrompt.trim() || editing) return
    setEditing(true)
    setEditError('')
    try {
      const data = await api.updateProject({
        repo: deployedRepo,
        prompt: quickPrompt.trim()
      })
      setQuickPrompt('')
      setIframeKey(k => k + 1)
      notify(`Updated ${deployedRepo}.`, 'success', 'Edit submitted')
      onEdited?.(data)
    } catch (err) {
      setEditError(err.message || 'Quick edit failed.')
      notify(err.message || 'Quick edit failed.', 'error')
    } finally {
      setEditing(false)
    }
  }

  function handleDownloadHtml() {
    const slug = (builderDraft.name || 'website')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'website'
    const blob = new Blob([blueprintHtml], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${slug}.html`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    notify(`Downloaded ${slug}.html`, 'success')
  }

  return (
    <aside className="builder-preview-panel" aria-label="Live preview panel">
      <div className="preview-panel-head">
        <div className="preview-mode-switch">
          <button
            type="button"
            className={`vp-btn ${effectiveMode === 'blueprint' ? 'is-active' : ''}`}
            onClick={() => setMode('blueprint')}
          >
            Blueprint
          </button>
          <button
            type="button"
            className={`vp-btn ${effectiveMode === 'live' ? 'is-active' : ''}`}
            disabled={!deployedUrl}
            onClick={() => setMode('live')}
          >
            Live site
          </button>
        </div>

        <div className="viewport-switcher" role="group" aria-label="Preview size">
          {VIEWPORTS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`vp-btn ${viewport === id ? 'is-active' : ''}`}
              title={label}
              aria-label={label}
              onClick={() => setViewport(id)}
            >
              <Icon size={14} strokeWidth={1.5} />
            </button>
          ))}
        </div>
      </div>

      <div className="preview-panel-body">
        <div className="builder-iframe-wrap" style={{ width: activeVp.width }}>
          {effectiveMode === 'live' && deployedUrl ? (
            <iframe
              key={`${deployedUrl}-${iframeKey}`}
              src={deployedUrl}
              title="Deployed website preview"
              className="builder-iframe"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              loading="lazy"
            />
          ) : (
            <iframe
              srcDoc={blueprintHtml}
              title="Live blueprint preview"
              className="builder-iframe"
              sandbox="allow-same-origin"
            />
          )}
        </div>
      </div>

      <div className="preview-panel-meta">
        <div className="preview-stats is-mono">
          <span>{builderDraft.pages.length} pages</span>
          <span>{totalSections} sections</span>
          <span>{builderDraft.images.length} images</span>
          <span>{builderDraft.features.length} features</span>
        </div>

        <div className="button-row">
          {effectiveMode === 'live' && deployedUrl ? (
            <>
              <button
                type="button"
                className="icon-button"
                title="Reload preview"
                aria-label="Reload preview"
                onClick={() => setIframeKey(k => k + 1)}
              >
                <RefreshCw size={14} strokeWidth={1.5} />
              </button>
              <a
                className="btn-secondary btn-sm"
                href={deployedUrl}
                target="_blank"
                rel="noreferrer"
              >
                <span>Open</span>
                <ExternalLink size={14} strokeWidth={1.5} />
              </a>
            </>
          ) : (
            <button
              type="button"
              className="btn-secondary btn-sm"
              title="Download standalone HTML blueprint"
              onClick={handleDownloadHtml}
            >
              <Download size={14} strokeWidth={1.5} />
              <span>Export HTML</span>
            </button>
          )}
        </div>
      </div>

      {deployedRepo && (
        <form className="preview-quick-edit" onSubmit={handleQuickEdit}>
          <label htmlFor="builder-quick-edit" className="field-label">
            Edit deployed project ({deployedRepo})
          </label>
          <div className="form-inline">
            <input
              id="builder-quick-edit"
              type="text"
              className="input flex-1"
              value={quickPrompt}
              onChange={e => setQuickPrompt(e.target.value)}
              placeholder="e.g., Make the hero text larger and darken cards"
            />
            <button
              type="submit"
              className="btn-primary btn-sm"
              disabled={!quickPrompt.trim() || editing}
            >
              <GitCommitHorizontal size={14} strokeWidth={1.5} />
              <span>{editing ? 'Sending' : 'Apply'}</span>
            </button>
          </div>
          {editError && (
            <p className="field-error">
              <AlertCircle size={12} strokeWidth={1.5} /> {editError}
            </p>
          )}
        </form>
      )}
    </aside>
  )
}
