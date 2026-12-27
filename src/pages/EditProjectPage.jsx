import { useState } from 'react'
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileCode2,
  GitCommitHorizontal,
  Lock,
  Rocket
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import JsonInspector from '../components/JsonInspector.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { firstValue, normalizeFilesList, normalizeSlug, safeUrl } from '../utils/format.js'

export default function EditProjectPage() {
  const {
    trackedProjects,
    selectedRepo,
    setSelectedRepo,
    isAuthenticated,
    adminKeyConfigured,
    setAuthModalOpen,
    openProjectIn,
    lastEditResult,
    setLastEditResult,
    notify
  } = useStudio()

  const [repo, setRepo] = useState(selectedRepo || '')
  const [instruction, setInstruction] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    const cleanRepo = normalizeSlug(repo)
    if (!cleanRepo || !instruction.trim() || submitting) return

    if (!isAuthenticated) {
      setAuthModalOpen(true)
      return
    }

    setSubmitting(true)
    setError('')
    setSelectedRepo(cleanRepo)

    try {
      const data = await api.updateProject({
        repo: cleanRepo,
        instruction: instruction.trim()
      })
      setLastEditResult({
        repo: cleanRepo,
        instruction: instruction.trim(),
        data,
        requestedAt: new Date().toISOString()
      })
      notify(`Edit submitted for ${cleanRepo}.`, 'success', 'Project updated')
    } catch (err) {
      setError(err.message || 'Project update failed.')
      if (err.code === 'AUTH_REQUIRED') setAuthModalOpen(true)
      notify(err.message || 'Update failed.', 'error', 'Update error')
    } finally {
      setSubmitting(false)
    }
  }

  const res = lastEditResult?.data || null
  const updatedFiles = normalizeFilesList(firstValue(res, ['updatedFiles', 'updated_files', 'files', 'changedFiles', 'changed_files']))
  const commitSha = firstValue(res, ['commit', 'commitSha', 'commit_sha', 'sha'])
  const commitUrl = safeUrl(firstValue(res, ['commitUrl', 'commit_url', 'html_url']))
  const buildStatus = firstValue(res, ['buildStatus', 'build_status', 'workflow_status', 'workflowStatus'])
  const deployStatus = firstValue(res, ['deploymentStatus', 'deployment_status', 'vercelStatus'])
  const liveUrl = safeUrl(firstValue(res, ['liveUrl', 'live_url', 'deploymentUrl', 'deployment_url', 'url']))

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Edit Existing Project</h1>
          <p className="page-subtitle">
            Apply AI edits to an existing GitHub repository via <code>POST /update-project</code> without creating a new repository.
          </p>
        </div>
        <StatusBadge
          tone={isAuthenticated ? 'success' : 'warning'}
          label={isAuthenticated ? 'Admin unlocked' : 'Admin lock active'}
          mono
        />
      </div>

      {!isAuthenticated && (
        <div className="alert is-warning">
          <Lock size={16} strokeWidth={1.5} />
          <div className="alert-body">
            <strong>{adminKeyConfigured ? 'Admin session required' : 'LOK_ADMIN_KEY not configured on Vercel'}</strong>
            <p>
              Editing repositories commits directly to GitHub and requires a verified server-side admin session.
            </p>
          </div>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setAuthModalOpen(true)}>
            {adminKeyConfigured ? 'Unlock admin' : 'Setup details'}
          </button>
        </div>
      )}

      <form className="panel" onSubmit={handleSubmit}>
        <div className="panel-header">
          <h2 className="panel-title">Edit instruction</h2>
          <span className="meta-chip is-mono">POST /api/update-project</span>
        </div>

        <div className="field">
          <label htmlFor="edit-repo" className="field-label">Target repository</label>
          <input
            id="edit-repo"
            type="text"
            className="input is-mono"
            list="tracked-repos-list"
            value={repo}
            onChange={e => setRepo(e.target.value)}
            placeholder="owner/repo or repo-name"
            required
          />
          <datalist id="tracked-repos-list">
            {trackedProjects.map(p => (
              <option key={p.repo} value={p.repo} />
            ))}
          </datalist>
        </div>

        <div className="field">
          <label htmlFor="edit-instruction" className="field-label">What should change</label>
          <textarea
            id="edit-instruction"
            className="textarea"
            rows={4}
            value={instruction}
            onChange={e => setInstruction(e.target.value)}
            placeholder="Example: Change my portfolio into a matte black and red theme and improve mobile navigation"
            required
          />
        </div>

        {error && (
          <div className="alert is-danger">
            <AlertCircle size={16} strokeWidth={1.5} />
            <span>{error}</span>
          </div>
        )}

        <div className="panel-actions">
          <button
            type="submit"
            className="btn-primary"
            disabled={!repo.trim() || !instruction.trim() || submitting}
          >
            <GitCommitHorizontal size={16} strokeWidth={1.5} />
            <span>{submitting ? 'Applying edits via backend' : 'Apply changes'}</span>
          </button>
        </div>
      </form>

      {res && (
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title-row">
              <CheckCircle2 size={16} strokeWidth={1.5} className="text-positive" />
              <h2 className="panel-title">Update response</h2>
            </div>
            <div className="button-row">
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => openProjectIn('builds', lastEditResult.repo)}
              >
                <Activity size={16} strokeWidth={1.5} />
                <span>Monitor build</span>
              </button>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => openProjectIn('deployments', lastEditResult.repo, lastEditResult.repo.split('/').pop())}
              >
                <Rocket size={16} strokeWidth={1.5} />
                <span>Monitor deploy</span>
              </button>
            </div>
          </div>

          <div className="kv-grid">
            <div className="kv-item">
              <span className="kv-label">Repository</span>
              <span className="kv-value is-mono">{lastEditResult.repo}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Commit</span>
              <span className="kv-value is-mono">
                {commitUrl ? (
                  <a href={commitUrl} target="_blank" rel="noreferrer" className="inline-link">
                    <span>{typeof commitSha === 'string' ? commitSha.slice(0, 10) : 'View commit'}</span>
                    <ExternalLink size={16} strokeWidth={1.5} />
                  </a>
                ) : (
                  typeof commitSha === 'string' ? commitSha : commitSha?.sha || 'Not returned'
                )}
              </span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Build result</span>
              <span className="kv-value is-mono">{buildStatus ? String(buildStatus) : 'Not returned'}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Deployment result</span>
              <span className="kv-value is-mono">
                {liveUrl ? (
                  <a href={liveUrl} target="_blank" rel="noreferrer" className="inline-link">
                    <span>{deployStatus ? String(deployStatus) : liveUrl}</span>
                    <ExternalLink size={16} strokeWidth={1.5} />
                  </a>
                ) : (
                  deployStatus ? String(deployStatus) : 'Not returned'
                )}
              </span>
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

          <JsonInspector data={res} title="Raw /update-project response" />
        </div>
      )}
    </div>
  )
}
