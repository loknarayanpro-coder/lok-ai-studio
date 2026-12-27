import { useState } from 'react'
import {
  Activity,
  AlertCircle,
  ExternalLink,
  FolderGit2,
  GitCommitHorizontal,
  Plus,
  Rocket,
  Trash2
} from 'lucide-react'
import { useStudio } from '../context/StudioContext.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { extractRepoUrl, formatDateTime, normalizeSlug, safeUrl } from '../utils/format.js'

export default function ProjectsPage() {
  const {
    trackedProjects,
    addTrackedProject,
    removeTrackedProject,
    openProjectIn,
    notify
  } = useStudio()

  const [repoInput, setRepoInput] = useState('')
  const [vercelInput, setVercelInput] = useState('')
  const [liveInput, setLiveInput] = useState('')
  const [showSpec, setShowSpec] = useState(false)

  function handleAdd(e) {
    e.preventDefault()
    const clean = normalizeSlug(repoInput)
    if (!clean) return
    addTrackedProject({
      repo: clean,
      vercelProject: vercelInput.trim(),
      githubUrl: extractRepoUrl(clean) || '',
      liveUrl: safeUrl(liveInput) || ''
    })
    setRepoInput('')
    setVercelInput('')
    setLiveInput('')
    notify(`Added ${clean} to workspace tracker.`, 'success')
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">My Projects</h1>
          <p className="page-subtitle">
            Track repositories you manage with LOK AI and jump straight into editing, build monitoring, or deployment checks.
          </p>
        </div>
      </div>

      <div className="alert is-info">
        <AlertCircle size={16} strokeWidth={1.5} />
        <div className="alert-body">
          <strong>Backend repository listing endpoint not yet implemented</strong>
          <p>
            Verified directly against the live Worker: <code>GET /repos</code> and <code>GET /projects</code> return <code>405 Method Not Allowed</code>. No fake repositories are shown. You can track real repository names locally below, or add the missing endpoint to the Worker.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => setShowSpec(prev => !prev)}
        >
          {showSpec ? 'Hide backend spec' : 'View backend spec'}
        </button>
      </div>

      {showSpec && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Required Cloudflare Worker addition</h2>
            <span className="meta-chip is-mono">GET /repos</span>
          </div>
          <p className="panel-desc">
            Add an admin-protected route to the Worker that calls GitHub REST API (<code>GET /user/repos?sort=updated&amp;per_page=50</code>) using the Worker's existing GitHub token, then expose <code>GET /api/repos</code> through the Vercel proxy.
          </p>
          <pre className="json-pre">
            <code>{`// Expected response (protected by X-LOK-ADMIN-KEY)
{
  "success": true,
  "repos": [
    {
      "name": "repo-name",
      "full_name": "owner/repo-name",
      "html_url": "https://github.com/owner/repo-name",
      "default_branch": "main",
      "private": false,
      "updated_at": "2026-12-27T00:00:00Z"
    }
  ]
}`}</code>
          </pre>
        </div>
      )}

      <form className="panel" onSubmit={handleAdd}>
        <div className="panel-header">
          <h2 className="panel-title">Add repository to tracker</h2>
          <span className="meta-chip">Stored locally (names only)</span>
        </div>

        <div className="form-row-3">
          <div className="field">
            <label htmlFor="track-repo" className="field-label">GitHub repository</label>
            <input
              id="track-repo"
              type="text"
              className="input is-mono"
              value={repoInput}
              onChange={e => setRepoInput(e.target.value)}
              placeholder="owner/repo or repo-name"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="track-vercel" className="field-label">
              Vercel project <span className="field-optional">optional</span>
            </label>
            <input
              id="track-vercel"
              type="text"
              className="input is-mono"
              value={vercelInput}
              onChange={e => setVercelInput(e.target.value)}
              placeholder="Defaults to repo name"
            />
          </div>
          <div className="field">
            <label htmlFor="track-live" className="field-label">
              Live URL <span className="field-optional">optional</span>
            </label>
            <input
              id="track-live"
              type="text"
              className="input is-mono"
              value={liveInput}
              onChange={e => setLiveInput(e.target.value)}
              placeholder="https://example.vercel.app"
            />
          </div>
        </div>

        <div className="panel-actions">
          <button type="submit" className="btn-primary btn-sm" disabled={!repoInput.trim()}>
            <Plus size={16} strokeWidth={1.5} />
            <span>Add project</span>
          </button>
        </div>
      </form>

      {trackedProjects.length === 0 ? (
        <EmptyState
          icon={FolderGit2}
          title="No tracked repositories yet"
          description="Add a real GitHub repository above, or generate a new project in Create Website to start tracking it here."
          action={
            <button type="button" className="btn-secondary btn-sm" onClick={() => openProjectIn('create')}>
              Go to Create Website
            </button>
          }
        />
      ) : (
        <div className="project-grid">
          {trackedProjects.map(project => {
            const ghUrl = safeUrl(project.githubUrl) || extractRepoUrl(project.repo)
            const liveUrl = safeUrl(project.liveUrl)
            return (
              <article className="panel project-card" key={project.repo}>
                <div className="project-card-head">
                  <div className="project-card-title-group">
                    <span className="project-icon" aria-hidden="true">
                      <FolderGit2 size={16} strokeWidth={1.5} />
                    </span>
                    <div>
                      <h3 className="project-name is-mono">{project.repo}</h3>
                      <span className="project-meta">
                        Vercel: <span className="is-mono">{project.vercelProject || project.repo}</span>
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove ${project.repo}`}
                    title="Remove from tracker"
                    onClick={() => removeTrackedProject(project.repo)}
                  >
                    <Trash2 size={16} strokeWidth={1.5} />
                  </button>
                </div>

                <div className="project-card-meta">
                  <span>Updated {formatDateTime(project.updatedAt || project.addedAt)}</span>
                  <div className="inline-links">
                    {ghUrl && (
                      <a href={ghUrl} target="_blank" rel="noreferrer" className="inline-link">
                        <span>GitHub</span>
                        <ExternalLink size={16} strokeWidth={1.5} />
                      </a>
                    )}
                    {liveUrl && (
                      <a href={liveUrl} target="_blank" rel="noreferrer" className="inline-link">
                        <span>Live site</span>
                        <ExternalLink size={16} strokeWidth={1.5} />
                      </a>
                    )}
                  </div>
                </div>

                <div className="project-card-actions">
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => openProjectIn('edit', project.repo, project.vercelProject)}
                  >
                    <GitCommitHorizontal size={16} strokeWidth={1.5} />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => openProjectIn('builds', project.repo, project.vercelProject)}
                  >
                    <Activity size={16} strokeWidth={1.5} />
                    <span>Builds</span>
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => openProjectIn('deployments', project.repo, project.vercelProject)}
                  >
                    <Rocket size={16} strokeWidth={1.5} />
                    <span>Deploy</span>
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
