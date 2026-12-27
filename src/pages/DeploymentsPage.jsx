import { useCallback, useState } from 'react'
import {
  AlertCircle,
  ExternalLink,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Rocket
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import { usePolling } from '../hooks/usePolling.js'
import EmptyState from '../components/EmptyState.jsx'
import JsonInspector from '../components/JsonInspector.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { extractDeploymentInfo, formatTime, isTerminalDeploymentStatus } from '../utils/format.js'

export default function DeploymentsPage() {
  const {
    trackedProjects,
    selectedVercelProject,
    setSelectedVercelProject,
    isAuthenticated,
    adminKeyConfigured,
    setAuthModalOpen,
    lastDeploymentResult,
    setLastDeploymentResult,
    notify
  } = useStudio()

  const [project, setProject] = useState(selectedVercelProject || lastDeploymentResult?.project || '')
  const [loading, setLoading] = useState(false)
  const [polling, setPolling] = useState(false)
  const [error, setError] = useState('')

  const fetchDeployment = useCallback(async (targetProject) => {
    const clean = (targetProject ?? project).trim()
    if (!clean) return
    if (!isAuthenticated) {
      setAuthModalOpen(true)
      return
    }
    setLoading(true)
    setError('')
    setSelectedVercelProject(clean)

    try {
      const data = await api.getDeploymentStatus(clean)
      const info = extractDeploymentInfo(data)
      setLastDeploymentResult({
        project: clean,
        info,
        data,
        checkedAt: new Date().toISOString()
      })
      if (isTerminalDeploymentStatus(info)) {
        setPolling(false)
      }
    } catch (err) {
      setError(err.message || 'Unable to fetch deployment status.')
      setPolling(false)
      if (err.code === 'AUTH_REQUIRED') setAuthModalOpen(true)
      notify(err.message || 'Deployment check failed.', 'error')
    } finally {
      setLoading(false)
    }
  }, [project, isAuthenticated, setAuthModalOpen, setSelectedVercelProject, setLastDeploymentResult, notify])

  usePolling(() => fetchDeployment(project), {
    enabled: polling && Boolean(project.trim()) && isAuthenticated,
    intervalMs: 8000
  })

  function handleSubmit(e) {
    e.preventDefault()
    fetchDeployment(project)
  }

  const info = lastDeploymentResult?.info || null
  const upperState = (info?.state || '').toUpperCase()
  const tone = upperState === 'READY' || info?.ready === true
    ? 'success'
    : upperState === 'ERROR' || upperState === 'CANCELED' || upperState === 'CANCELLED'
      ? 'danger'
      : upperState
        ? 'warning'
        : 'muted'

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Deployments</h1>
          <p className="page-subtitle">
            Check live Vercel deployment readiness via <code>GET /deployment-status?project=...</code>.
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
              <code>GET /deployment-status</code> requires a valid server-side admin session.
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
            <label htmlFor="deploy-project" className="field-label">Vercel project name</label>
            <input
              id="deploy-project"
              type="text"
              className="input is-mono"
              list="vercel-projects-list"
              value={project}
              onChange={e => setProject(e.target.value)}
              placeholder="lok-ai-studio"
              required
            />
            <datalist id="vercel-projects-list">
              {trackedProjects.map(p => (
                <option key={p.repo} value={p.vercelProject || p.repo.split('/').pop()} />
              ))}
            </datalist>
          </div>

          <div className="form-inline-actions">
            <button
              type="submit"
              className="btn-primary"
              disabled={!project.trim() || loading}
            >
              <RefreshCw size={16} strokeWidth={1.5} className={loading ? 'is-spinning' : ''} />
              <span>{loading ? 'Checking' : 'Refresh deployment'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={!project.trim() || !isAuthenticated}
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

      {!lastDeploymentResult ? (
        <EmptyState
          icon={Rocket}
          title="No deployment status loaded"
          description="Enter a Vercel project name and refresh to inspect the latest deployment state."
        />
      ) : (
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title-row">
              <h2 className="panel-title is-mono">{info?.project || lastDeploymentResult.project}</h2>
              <StatusBadge tone={tone} label={info?.state || 'Response received'} mono />
            </div>
            <div className="button-row">
              {info?.liveUrl && (
                <a className="btn-primary btn-sm" href={info.liveUrl} target="_blank" rel="noreferrer">
                  <span>Open live website</span>
                  <ExternalLink size={16} strokeWidth={1.5} />
                </a>
              )}
              {info?.dashboardUrl && (
                <a className="btn-secondary btn-sm" href={info.dashboardUrl} target="_blank" rel="noreferrer">
                  <span>Open Vercel dashboard</span>
                  <ExternalLink size={16} strokeWidth={1.5} />
                </a>
              )}
            </div>
          </div>

          <div className="kv-grid">
            <div className="kv-item">
              <span className="kv-label">Project name</span>
              <span className="kv-value is-mono">{info?.project || lastDeploymentResult.project}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Deployment status</span>
              <span className="kv-value is-mono">{info?.state || 'Not returned'}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Deployment ID</span>
              <span className="kv-value is-mono">{info?.id || 'Not returned'}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Deployment readiness</span>
              <span className="kv-value is-mono">
                {info?.ready === true ? 'Ready' : info?.ready === false ? 'Not ready' : 'Not returned'}
              </span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Deployment URL</span>
              <span className="kv-value is-mono">
                {info?.url ? (
                  <a href={info.url} target="_blank" rel="noreferrer" className="inline-link">
                    <span>{info.url}</span>
                    <ExternalLink size={16} strokeWidth={1.5} />
                  </a>
                ) : (
                  'Not returned'
                )}
              </span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Last checked</span>
              <span className="kv-value is-mono">{formatTime(lastDeploymentResult.checkedAt)}</span>
            </div>
          </div>

          <JsonInspector data={lastDeploymentResult.data} title="Raw /deployment-status response" />
        </div>
      )}
    </div>
  )
}
