import { useState } from 'react'
import {
  AlertCircle,
  ExternalLink,
  FileCode2,
  Info,
  Lock,
  RefreshCw,
  Wrench
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import EmptyState from '../components/EmptyState.jsx'
import JsonInspector from '../components/JsonInspector.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import {
  deriveRepairState,
  extractBuildInfo,
  firstValue,
  formatTime,
  normalizeFilesList,
  normalizeSlug,
  safeUrl
} from '../utils/format.js'

const REPAIR_STATES = [
  { code: 'not_needed', label: 'Repair not needed' },
  { code: 'triggered', label: 'Repair triggered' },
  { code: 'in_progress', label: 'Repair in progress' },
  { code: 'successful', label: 'Repair successful' },
  { code: 'failed', label: 'Repair failed' },
  { code: 'limit_reached', label: 'Repair limit reached' }
]

export default function RepairCenterPage() {
  const {
    trackedProjects,
    selectedRepo,
    setSelectedRepo,
    isAuthenticated,
    adminKeyConfigured,
    setAuthModalOpen,
    lastBuildResult,
    setLastBuildResult,
    notify
  } = useStudio()

  const [repo, setRepo] = useState(selectedRepo || lastBuildResult?.repo || '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleCheck(e) {
    e.preventDefault()
    const clean = normalizeSlug(repo)
    if (!clean || loading) return
    if (!isAuthenticated) {
      setAuthModalOpen(true)
      return
    }
    setLoading(true)
    setError('')
    setSelectedRepo(clean)

    try {
      const data = await api.getBuildStatus(clean)
      setLastBuildResult({
        repo: clean,
        info: extractBuildInfo(data),
        data,
        checkedAt: new Date().toISOString()
      })
      notify(`Checked repair state for ${clean}.`, 'info')
    } catch (err) {
      setError(err.message || 'Unable to check repair status.')
      if (err.code === 'AUTH_REQUIRED') setAuthModalOpen(true)
      notify(err.message || 'Repair check failed.', 'error')
    } finally {
      setLoading(false)
    }
  }

  const data = lastBuildResult?.data || null
  const repairState = deriveRepairState(data)
  const attempts = firstValue(data, ['repair_attempts', 'repairAttempts', 'repair.attempts', 'attempts'])
  const repairCommit = firstValue(data, ['repair_commit', 'repairCommit', 'repair.commit', 'commit', 'sha'])
  const repairCommitUrl = safeUrl(firstValue(data, ['repair_commit_url', 'repairCommitUrl', 'repair.commitUrl']))
  const updatedFiles = normalizeFilesList(firstValue(data, ['repair.updatedFiles', 'repair.updated_files', 'updatedFiles', 'updated_files']))
  const latestBuild = firstValue(data, ['conclusion', 'build_conclusion', 'workflow_status', 'status'])
  const deployResult = firstValue(data, ['deployment_status', 'deploymentStatus', 'deployment.state', 'deployment.status'])

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">AI Repair Center</h1>
          <p className="page-subtitle">
            Review automated build repair results returned by the Worker's <code>GET /status</code> endpoint.
          </p>
        </div>
        <StatusBadge tone={repairState.tone} label={repairState.label} />
      </div>

      <div className="alert is-info">
        <Info size={16} strokeWidth={1.5} />
        <div className="alert-body">
          <strong>Triggered during status polling</strong>
          <p>
            Automatic repair runs through the backend <code>/status</code> polling flow when a failed build is checked. It does not operate continuously in the background. Avoid spamming refreshes unnecessarily.
          </p>
        </div>
      </div>

      {!isAuthenticated && (
        <div className="alert is-warning">
          <Lock size={16} strokeWidth={1.5} />
          <div className="alert-body">
            <strong>{adminKeyConfigured ? 'Admin session required' : 'LOK_ADMIN_KEY not configured on Vercel'}</strong>
            <p>
              Unlock admin access to query <code>GET /status</code> and inspect repair state.
            </p>
          </div>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setAuthModalOpen(true)}>
            {adminKeyConfigured ? 'Unlock admin' : 'Setup details'}
          </button>
        </div>
      )}

      <form className="panel" onSubmit={handleCheck}>
        <div className="form-inline">
          <div className="field flex-1">
            <label htmlFor="repair-repo" className="field-label">GitHub repository</label>
            <input
              id="repair-repo"
              type="text"
              className="input is-mono"
              list="repair-repos-list"
              value={repo}
              onChange={e => setRepo(e.target.value)}
              placeholder="owner/repo or repo-name"
              required
            />
            <datalist id="repair-repos-list">
              {trackedProjects.map(p => (
                <option key={p.repo} value={p.repo} />
              ))}
            </datalist>
          </div>
          <div className="form-inline-actions">
            <button type="submit" className="btn-primary" disabled={!repo.trim() || loading}>
              <RefreshCw size={16} strokeWidth={1.5} className={loading ? 'is-spinning' : ''} />
              <span>{loading ? 'Checking' : 'Check repair status'}</span>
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

      <div className="state-legend" role="list" aria-label="Possible repair states">
        {REPAIR_STATES.map(item => (
          <div
            key={item.code}
            role="listitem"
            className={`state-chip ${repairState.code === item.code ? 'is-current' : ''}`}
          >
            <span className="state-chip-dot" aria-hidden="true" />
            <span>{item.label}</span>
          </div>
        ))}
      </div>

      {!lastBuildResult ? (
        <EmptyState
          icon={Wrench}
          title="No repair check yet"
          description="Check a repository's build status above to display actual repair activity reported by the backend."
        />
      ) : (
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title-row">
              <h2 className="panel-title is-mono">{lastBuildResult.repo}</h2>
              <StatusBadge tone={repairState.tone} label={repairState.label} />
            </div>
            <span className="meta-chip is-mono">Checked {formatTime(lastBuildResult.checkedAt)}</span>
          </div>

          <div className="kv-grid">
            <div className="kv-item">
              <span className="kv-label">Repair status</span>
              <span className="kv-value">{repairState.label}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Repair attempts</span>
              <span className="kv-value is-mono">{attempts !== undefined ? String(attempts) : 'Not returned'}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Repair commit</span>
              <span className="kv-value is-mono">
                {repairCommitUrl ? (
                  <a href={repairCommitUrl} target="_blank" rel="noreferrer" className="inline-link">
                    <span>{typeof repairCommit === 'string' ? repairCommit.slice(0, 10) : 'View commit'}</span>
                    <ExternalLink size={16} strokeWidth={1.5} />
                  </a>
                ) : (
                  repairCommit ? String(repairCommit) : 'Not returned'
                )}
              </span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Latest build result</span>
              <span className="kv-value is-mono">{latestBuild ? String(latestBuild) : 'Not returned'}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Deployment result</span>
              <span className="kv-value is-mono">{deployResult ? String(deployResult) : 'Not returned'}</span>
            </div>
          </div>

          {updatedFiles.length > 0 && (
            <div className="file-list-block">
              <div className="field-label">Updated files ({updatedFiles.length})</div>
              <ul className="file-list">
                {updatedFiles.map(file => (
                  <li key={file} className="file-item">
                    <FileCode2 size={16} strokeWidth={1.5} />
                    <span className="is-mono">{file}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <JsonInspector data={data} title="Raw /status payload" />
        </div>
      )}
    </div>
  )
}
