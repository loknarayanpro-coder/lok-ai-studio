import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Activity,
  AlertCircle,
  ExternalLink,
  FolderGit2,
  GitCommitHorizontal,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Trash2
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import EmptyState from '../components/EmptyState.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { extractRepoUrl, formatDateTime, normalizeSlug, safeUrl } from '../utils/format.js'

function normalizeReposPayload(data) {
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.repos)
      ? data.repos
      : Array.isArray(data?.repositories)
        ? data.repositories
        : Array.isArray(data?.data)
          ? data.data
          : []

  return list
    .filter(item => item && typeof item === 'object')
    .map(item => {
      const name = typeof item.name === 'string' ? item.name : ''
      const fullName = typeof item.full_name === 'string'
        ? item.full_name
        : typeof item.fullName === 'string'
          ? item.fullName
          : name
      const isPrivate = typeof item.private === 'boolean'
        ? item.private
        : String(item.visibility || '').toLowerCase() === 'private'
      const visibility = typeof item.visibility === 'string' && item.visibility.trim()
        ? item.visibility.trim()
        : isPrivate ? 'private' : 'public'

      return {
        id: item.id ?? fullName,
        name: name || fullName,
        fullName,
        description: typeof item.description === 'string' ? item.description.trim() : '',
        visibility: visibility.charAt(0).toUpperCase() + visibility.slice(1).toLowerCase(),
        isPrivate,
        updatedAt: item.updated_at || item.updatedAt || item.pushed_at || item.pushedAt || null,
        htmlUrl: safeUrl(item.html_url || item.htmlUrl || item.url) || extractRepoUrl(fullName),
        defaultBranch: typeof item.default_branch === 'string' ? item.default_branch : null
      }
    })
    .filter(item => item.name)
}

export default function ProjectsPage() {
  const {
    trackedProjects,
    addTrackedProject,
    removeTrackedProject,
    openProjectIn,
    openRepoInAgent,
    notify
  } = useStudio()

  const [repos, setRepos] = useState([])
  const [reposLoading, setReposLoading] = useState(true)
  const [reposError, setReposError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [lastLoadedAt, setLastLoadedAt] = useState(null)

  // Local tracker fallback state
  const [showTrackerForm, setShowTrackerForm] = useState(false)
  const [repoInput, setRepoInput] = useState('')
  const [vercelInput, setVercelInput] = useState('')
  const [liveInput, setLiveInput] = useState('')

  // Delete project confirmation state
  const [deleteTarget, setDeleteTarget] = useState(null) // { repo, fullName, htmlUrl, kind: 'github' | 'local' }
  const [deleteScope, setDeleteScope] = useState('both') // 'github' | 'vercel' | 'both'
  const [deleteVercelProject, setDeleteVercelProject] = useState('')
  const [deleteConfirmText, setDeleteConfirmText] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [workerDeleteMissing, setWorkerDeleteMissing] = useState(false)

  const loadRepos = useCallback(async (signal) => {
    setReposLoading(true)
    setReposError('')
    try {
      const data = await api.getRepos(signal)
      const normalized = normalizeReposPayload(data)
      setRepos(normalized)
      setLastLoadedAt(new Date().toISOString())
    } catch (err) {
      if (err?.code === 'ABORTED') return
      setReposError(err.message || 'Unable to load GitHub repositories.')
      setRepos([])
    } finally {
      if (!signal?.aborted) {
        setReposLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    loadRepos(controller.signal)
    return () => controller.abort()
  }, [loadRepos])

  const filteredRepos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return repos
    return repos.filter(r =>
      r.fullName.toLowerCase().includes(q) ||
      r.name.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q)
    )
  }, [repos, searchQuery])

  function openDeleteModal(target) {
    setDeleteTarget(target)
    setDeleteScope('both')
    setDeleteVercelProject(target.vercelProject || target.repo)
    setDeleteConfirmText('')
    setDeleteError('')
    setWorkerDeleteMissing(false)
  }

  function closeDeleteModal() {
    if (deleting) return
    setDeleteTarget(null)
    setDeleteConfirmText('')
    setDeleteError('')
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return

    if (deleteTarget.kind === 'local') {
      removeTrackedProject(deleteTarget.repo)
      notify(`Removed ${deleteTarget.repo} from local tracker.`, 'info')
      closeDeleteModal()
      return
    }

    if (deleteConfirmText.trim() !== deleteTarget.repo) {
      setDeleteError(`Type "${deleteTarget.repo}" to confirm deletion.`)
      return
    }

    const projectName = (deleteVercelProject || deleteTarget.repo).trim()
    setDeleting(true)
    setDeleteError('')
    try {
      const resp = await api.deleteRepo(deleteTarget.fullName || deleteTarget.repo, {
        target: deleteScope,
        project: deleteScope === 'github' ? '' : projectName
      })

      if (deleteScope === 'github' || deleteScope === 'both') {
        setRepos(prev => prev.filter(r => r.fullName !== deleteTarget.fullName && r.name !== deleteTarget.repo))
        removeTrackedProject(deleteTarget.fullName || deleteTarget.repo)
        removeTrackedProject(deleteTarget.repo)
      }

      const parts = []
      if (resp?.results?.github) parts.push(`GitHub: ${resp.results.github}`)
      if (resp?.results?.vercel) parts.push(`Vercel: ${resp.results.vercel}`)
      const summary = parts.length > 0
        ? parts.join(' · ')
        : deleteScope === 'both'
          ? 'GitHub and Vercel'
          : deleteScope === 'github'
            ? 'GitHub'
            : 'Vercel'
      notify(`Processed ${deleteTarget.repo} (${summary}).`, 'success', 'Delete complete')
      closeDeleteModal()
    } catch (err) {
      if (err.status === 501 || err.code === 'DELETE_REPO_ENDPOINT_MISSING') {
        setWorkerDeleteMissing(true)
      }
      setDeleteError(err.message || 'Unable to delete project.')
      notify(err.message || 'Delete failed.', 'error')
    } finally {
      setDeleting(false)
    }
  }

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
    setShowTrackerForm(false)
    notify(`Added ${clean} to local tracker.`, 'success')
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">My Projects</h1>
          <p className="page-subtitle">
            Live GitHub repositories loaded securely via <code>GET /api/repos</code>. Jump directly into editing, build monitoring, or deployment checks.
          </p>
        </div>

        <div className="button-row">
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setShowTrackerForm(prev => !prev)}
          >
            <Plus size={16} strokeWidth={1.5} />
            <span>{showTrackerForm ? 'Close tracker form' : 'Track manually'}</span>
          </button>
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={() => loadRepos()}
            disabled={reposLoading}
          >
            <RefreshCw size={16} strokeWidth={1.5} className={reposLoading ? 'is-spinning' : ''} />
            <span>{reposLoading ? 'Loading' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {showTrackerForm && (
        <form className="panel" onSubmit={handleAdd}>
          <div className="panel-header">
            <h2 className="panel-title">Add repository to local tracker</h2>
            <span className="meta-chip">Fallback · stored locally</span>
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
              <span>Save to tracker</span>
            </button>
          </div>
        </form>
      )}

      <div className="repo-toolbar">
        <div className="search-field">
          <Search size={16} strokeWidth={1.5} className="search-icon" aria-hidden="true" />
          <input
            id="repo-filter"
            name="repoFilter"
            type="search"
            className="input search-input"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Filter repositories"
            aria-label="Filter repositories"
          />
        </div>
        <div className="repo-meta-summary">
          <span className="meta-chip is-mono">
            {reposLoading ? 'Fetching…' : `${filteredRepos.length} ${filteredRepos.length === 1 ? 'repo' : 'repos'}`}
          </span>
          {lastLoadedAt && !reposLoading && (
            <span className="muted-inline is-mono">
              Synced {formatDateTime(lastLoadedAt)}
            </span>
          )}
        </div>
      </div>

      {reposError && (
        <div className="alert is-danger" role="alert">
          <AlertCircle size={16} strokeWidth={1.5} />
          <div className="alert-body">
            <strong>Failed to load GitHub repositories</strong>
            <p>{reposError}</p>
          </div>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => loadRepos()}
            disabled={reposLoading}
          >
            <RefreshCw size={16} strokeWidth={1.5} />
            <span>Retry</span>
          </button>
        </div>
      )}

      {reposLoading ? (
        <div className="panel loading-panel" role="status" aria-live="polite">
          <RefreshCw size={16} strokeWidth={1.5} className="is-spinning" />
          <span>Loading repositories from GitHub…</span>
        </div>
      ) : !reposError && repos.length === 0 ? (
        <EmptyState
          icon={FolderGit2}
          title="No GitHub repositories returned"
          description="The Worker returned an empty repository list. Create a new project in Create Website or add one manually to the local tracker below."
          action={
            <div className="button-row">
              <button type="button" className="btn-secondary btn-sm" onClick={() => loadRepos()}>
                <RefreshCw size={16} strokeWidth={1.5} />
                <span>Retry</span>
              </button>
              <button type="button" className="btn-primary btn-sm" onClick={() => openProjectIn('create')}>
                Create Website
              </button>
            </div>
          }
        />
      ) : !reposError && filteredRepos.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching repositories"
          description={`No repositories matched "${searchQuery}".`}
          action={
            <button type="button" className="btn-secondary btn-sm" onClick={() => setSearchQuery('')}>
              Clear filter
            </button>
          }
        />
      ) : (
        <div className="project-grid">
          {filteredRepos.map(repo => (
            <article className="panel project-card" key={repo.id}>
              <div className="project-card-head">
                <div className="project-card-title-group">
                  <span className="project-icon" aria-hidden="true">
                    <FolderGit2 size={16} strokeWidth={1.5} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="project-name is-mono">{repo.name}</h3>
                    <span className="project-meta is-mono">{repo.fullName}</span>
                  </div>
                </div>
                <div className="button-row">
                  <StatusBadge
                    tone={repo.isPrivate ? 'warning' : 'muted'}
                    label={repo.visibility}
                    mono
                  />
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Delete project ${repo.name}`}
                    title="Delete project"
                    onClick={() =>
                      openDeleteModal({
                        repo: repo.name,
                        fullName: repo.fullName,
                        htmlUrl: repo.htmlUrl,
                        kind: 'github'
                      })
                    }
                  >
                    <Trash2 size={15} strokeWidth={1.5} />
                  </button>
                </div>
              </div>

              <p className="repo-desc">
                {repo.description || 'No description'}
              </p>

              <div className="project-card-meta">
                <span>
                  {repo.updatedAt ? `Updated ${formatDateTime(repo.updatedAt)}` : 'Update time unavailable'}
                </span>
                {repo.htmlUrl && (
                  <a href={repo.htmlUrl} target="_blank" rel="noreferrer" className="inline-link">
                    <span>GitHub</span>
                    <ExternalLink size={16} strokeWidth={1.5} />
                  </a>
                )}
              </div>

              <div className="project-card-actions">
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  onClick={() => openRepoInAgent(repo.fullName || repo.name, repo.name, repo.htmlUrl)}
                >
                  <GitCommitHorizontal size={16} strokeWidth={1.5} />
                  <span>Open in AI</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => openProjectIn('builds', repo.name, repo.name)}
                >
                  <Activity size={16} strokeWidth={1.5} />
                  <span>Builds</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => openProjectIn('deployments', repo.name, repo.name)}
                >
                  <Rocket size={16} strokeWidth={1.5} />
                  <span>Deploy</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {trackedProjects.length > 0 && (
        <section className="tracker-section">
          <div className="section-head">
            <h2 className="panel-title">Local tracker fallback</h2>
            <span className="meta-chip is-mono">{trackedProjects.length} saved locally</span>
          </div>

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
                      <div className="min-w-0">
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
                      title="Delete from local tracker"
                      onClick={() =>
                        openDeleteModal({
                          repo: project.repo,
                          fullName: project.repo,
                          htmlUrl: ghUrl,
                          kind: 'local'
                        })
                      }
                    >
                      <Trash2 size={16} strokeWidth={1.5} />
                    </button>
                  </div>

                  <div className="project-card-meta">
                    <span>Saved {formatDateTime(project.updatedAt || project.addedAt)}</span>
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
        </section>
      )}
      {deleteTarget && createPortal(
        <div className="modal-backdrop" role="presentation" onClick={closeDeleteModal}>
          <div className="modal" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <h2 className="modal-title">
              {deleteTarget.kind === 'local' ? 'Remove tracked project?' : 'Delete project'}
            </h2>
            {deleteTarget.kind === 'local' ? (
              <p className="modal-desc">
                This removes <code>{deleteTarget.repo}</code> from your local tracker only. Nothing is deleted on GitHub or Vercel.
              </p>
            ) : (
              <>
                <div className="field">
                  <span className="field-label">Where should it be deleted?</span>
                  <div className="segmented-grid-3">
                    <button
                      type="button"
                      className={`segment-card ${deleteScope === 'github' ? 'is-selected' : ''}`}
                      onClick={() => setDeleteScope('github')}
                    >
                      <span className="segment-title">GitHub</span>
                      <span className="segment-hint">Repo only</span>
                    </button>
                    <button
                      type="button"
                      className={`segment-card ${deleteScope === 'vercel' ? 'is-selected' : ''}`}
                      onClick={() => setDeleteScope('vercel')}
                    >
                      <span className="segment-title">Vercel</span>
                      <span className="segment-hint">Deployment only</span>
                    </button>
                    <button
                      type="button"
                      className={`segment-card ${deleteScope === 'both' ? 'is-selected' : ''}`}
                      onClick={() => setDeleteScope('both')}
                    >
                      <span className="segment-title">Both</span>
                      <span className="segment-hint">GitHub + Vercel</span>
                    </button>
                  </div>
                </div>

                {(deleteScope === 'vercel' || deleteScope === 'both') && (
                  <div className="field">
                    <label htmlFor="delete-vercel-name" className="field-label">Vercel project name</label>
                    <input
                      id="delete-vercel-name"
                      type="text"
                      className="input is-mono"
                      value={deleteVercelProject}
                      onChange={e => setDeleteVercelProject(e.target.value)}
                      placeholder={deleteTarget.repo}
                    />
                  </div>
                )}

                <p className="modal-desc">
                  {deleteScope === 'github' && (
                    <>Deletes GitHub repository <code>{deleteTarget.fullName}</code> only. The Vercel project stays untouched.</>
                  )}
                  {deleteScope === 'vercel' && (
                    <>Deletes Vercel project <code>{deleteVercelProject || deleteTarget.repo}</code> only. The GitHub repository stays untouched.</>
                  )}
                  {deleteScope === 'both' && (
                    <>Deletes GitHub repository <code>{deleteTarget.fullName}</code> and Vercel project <code>{deleteVercelProject || deleteTarget.repo}</code>.</>
                  )}
                  {' '}Type <code>{deleteTarget.repo}</code> to confirm.
                </p>

                <div className="field">
                  <label htmlFor="delete-confirm-input" className="field-label">Confirm project name</label>
                  <input
                    id="delete-confirm-input"
                    type="text"
                    className="input is-mono"
                    value={deleteConfirmText}
                    onChange={e => setDeleteConfirmText(e.target.value)}
                    placeholder={deleteTarget.repo}
                  />
                </div>
              </>
            )}

            {deleteError && (
              <div className="alert is-danger" role="alert">
                <AlertCircle size={16} strokeWidth={1.5} />
                <div className="alert-body">
                  <p>{deleteError}</p>
                  {workerDeleteMissing && (
                    <div className="inline-links mt-12">
                      {(deleteScope === 'github' || deleteScope === 'both') && deleteTarget.htmlUrl && (
                        <a
                          href={`${deleteTarget.htmlUrl}/settings`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-link"
                        >
                          <span>GitHub Settings</span>
                          <ExternalLink size={14} strokeWidth={1.5} />
                        </a>
                      )}
                      {(deleteScope === 'vercel' || deleteScope === 'both') && (
                        <a
                          href={`https://vercel.com/dashboard`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-link"
                        >
                          <span>Vercel Dashboard</span>
                          <ExternalLink size={14} strokeWidth={1.5} />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={closeDeleteModal} disabled={deleting}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-danger"
                onClick={confirmDelete}
                disabled={deleting || (deleteTarget.kind === 'github' && deleteConfirmText.trim() !== deleteTarget.repo)}
              >
                <Trash2 size={15} strokeWidth={1.5} />
                <span>
                  {deleting
                    ? 'Deleting…'
                    : deleteTarget.kind === 'local'
                      ? 'Remove'
                      : deleteScope === 'both'
                        ? 'Delete from both'
                        : deleteScope === 'github'
                          ? 'Delete from GitHub'
                          : 'Delete from Vercel'}
                </span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
