import { useCallback, useState } from 'react'
import {
  Activity,
  AlertCircle,
  ExternalLink,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Wrench
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import { usePolling } from '../hooks/usePolling.js'
import EmptyState from '../components/EmptyState.jsx'
import JsonInspector from '../components/JsonInspector.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { extractBuildInfo, formatTime, isTerminalBuildStatus, normalizeSlug } from '../utils/format.js'

export default function BuildMonitorPage() {
  const {
    trackedProjects,
    selectedRepo,
    setSelectedRepo,
    isAuthenticated,
    adminKeyConfigured,
    setAuthModalOpen,
    lastBuildResult,
    setLastBuildResult,
    openProjectIn,
    notify
  } = useStudio()

  const [repo, setRepo] = useState(selectedRepo || lastBuildResult?.repo || '')
  const [loading, setLoading] = useState(false)
  const [polling, setPolling] = useState(false)
  const [error, setError] = useState('')

  const fetchStatus = useCallback(async (targetRepo) => {
    const clean = normalizeSlug(targetRepo ?? repo)
    if (!clean) return
    if (!isAuthenticated) {
      setAuthModalOpen(true)
      return
    }
    setLoading(true)
    setError('')
    setSelectedRepo(clean)

    try {
      const data = await api.getBuildStatus(clean)
      const info = extractBuildInfo(data)
      setLastBuildResult({
        repo: clean,
        info,
        data,
        checkedAt: new Date().toISOString()
      })
      if (isTerminalBuildStatus(info)) {
        setPolling(false)
      }
    } catch (err) {
      setError(err.message || 'Unable to fetch build status.')
      setPolling(false)
      if (err.code === 'AUTH_REQUIRED') setAuthModalOpen(true)
      notify(err.message || 'Build status check failed.', 'error')
    } finally {
      setLoading(false)
    }
  }, [repo, isAuthenticated, setAuthModalOpen, setSelectedRepo, setLastBuildResult, notify])

  usePolling(() => fetchStatus(repo), {
    enabled: polling && Boolean(repo.trim()) && isAuthenticated,
    intervalMs: 8000
  })

  function handleSubmit(e) {
    e.preventDefault()
    fetchStatus(repo)
  }

  const info = lastBuildResult?.info || null
  const conclusion = (info?.conclusion || '').toLowerCase()
  const badgeTone = conclusion === 'success'
    ? 'success'
    : conclusion === 'failure' || conclusion === 'cancelled' || conclusion === 'timed_out'
      ? 'danger'
      : info?.status
        ? 'warning'
        : 'muted'

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Build Monitor</h1>
          <p className="page-subtitle">
            Inspect live GitHub Actions workflow state via <code>GET /status?repo=...</code>. Polling automatically stops once a build finishes or the tab is hidden.
          </p>
        </div>
        <StatusBadge
          tone={polling ? 'warning' : 'muted'}
          label={polling ? 'Polling every 8s' : 'Manual refresh'}
          mono
        />
      </div>

      {!isAuthenticated && (
        <div className="alert is-warning">
          <Lock size={16} strokeWidth={1.5} />
          <div className="alert-body">
            <strong>{adminKeyConfigured ? 'Admin session required' : 'LOK_ADMIN_KEY not configured on Vercel'}</strong>
            <p>
              <code>GET /status</code> is protected by <code>X-LOK-ADMIN-KEY</code> on the Cloudflare Worker.
            </p>
          </div>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setAuthModalOpen(true)}>
            {adminKeyConfigured ? 'Unlock admin' : 'Setup details'}
          </button>
        </div>
      )}

      <form className="panel" onSubmit={handleSubmit}>
        <div className="form-inline">
          <div className="field flex-1">
            <label htmlFor="build-repo" className="field-label">GitHub repository</label>
            <input
              id="build-repo"
              type="text"
              className="input is-mono"
              list="build-repos-list"
              value={repo}
              onChange={e => setRepo(e.target.value)}
              placeholder="owner/repo or repo-name"
              required
            />
            <datalist id="build-repos-list">
              {trackedProjects.map(p => (
                <option key={p.repo} value={p.repo} />
              ))}
            </datalist>
          </div>

          <div className="form-inline-actions">
            <button
              type="submit"
              className="btn-primary"
              disabled={!repo.trim() || loading}
            >
              <RefreshCw size={16} strokeWidth={1.5} className={loading ? 'is-spinning' : ''} />
              <span>{loading ? 'Checking' : 'Refresh status'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={!repo.trim() || !isAuthenticated}
              onClick={() => setPolling(prev => !prev)}
            >
              {polling ? <Pause size={16} strokeWidth={1.5} /> : <Play size={16} strokeWidth={1.5} />}
              <span>{polling ? 'Stop polling' : 'Auto-poll'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="alert is-danger mt-12">
            <AlertCircle size={16} strokeWidth={1.5} />
            <span>{error}</span>
          </div>
        )}
      </form>

      {!lastBuildResult ? (
        <EmptyState
          icon={Activity}
          title="No build status loaded"
          description="Enter a repository name and refresh status to query the live Worker endpoint."
        />
      ) : (
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title-row">
              <h2 className="panel-title is-mono">{lastBuildResult.repo}</h2>
              <StatusBadge
                tone={badgeTone}
                label={info?.conclusion || info?.status || 'Response received'}
                mono
              />
            </div>

            <div className="button-row">
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => openProjectIn('repair', lastBuildResult.repo)}
              >
                <Wrench size={16} strokeWidth={1.5} />
                <span>AI Repair Center</span>
              </button>
              {info?.runUrl && (
                <a className="btn-secondary btn-sm" href={info.runUrl} target="_blank" rel="noreferrer">
                  <span>Open GitHub Actions</span>
                  <ExternalLink size={16} strokeWidth={1.5} />
                </a>
              )}
            </div>
          </div>

          <div className="kv-grid">
            <div className="kv-item">
              <span className="kv-label">Repository</span>
              <span className="kv-value is-mono">{info?.repo || lastBuildResult.repo}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Workflow status</span>
              <span className="kv-value is-mono">{info?.status || 'Not returned'}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Build conclusion</span>
              <span className="kv-value is-mono">{info?.conclusion || 'Not returned'}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Last checked</span>
              <span className="kv-value is-mono">{formatTime(lastBuildResult.checkedAt)}</span>
            </div>
          </div>

          <JsonInspector data={lastBuildResult.data} title="Raw /status response" />
        </div>
      )}
    </div>
  )
}
