import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileCode2,
  GitCommitHorizontal,
  Image as ImageIcon,
  Rocket,
  Video
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import JsonInspector from '../components/JsonInspector.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { CONVERSATIONAL_PRESETS } from '../utils/editPresets.js'
import { firstValue, formatDateTime, normalizeFilesList, normalizeSlug, safeUrl } from '../utils/format.js'

export default function EditProjectPage() {
  const {
    trackedProjects,
    selectedRepo,
    setSelectedRepo,
    openProjectIn,
    lastEditResult,
    setLastEditResult,
    stagedAssets,
    stagedVideos,
    editHistory,
    addEditHistoryEntry,
    notify
  } = useStudio()

  const [repo, setRepo] = useState(selectedRepo || '')
  const [prompt, setPrompt] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [errorData, setErrorData] = useState(null)

  useEffect(() => {
    if (selectedRepo) {
      setRepo(selectedRepo)
    }
  }, [selectedRepo])

  const trimmedRepo = normalizeSlug(repo)
  const trimmedPrompt = prompt.trim()

  const projectAssets = useMemo(
    () => stagedAssets.filter(a => a.projectKey === trimmedRepo || a.projectKey === 'global'),
    [stagedAssets, trimmedRepo]
  )
  const projectVideos = useMemo(
    () => stagedVideos.filter(v => v.projectKey === trimmedRepo || v.projectKey === 'global'),
    [stagedVideos, trimmedRepo]
  )
  const repoHistory = useMemo(
    () => editHistory.filter(h => !trimmedRepo || h.repo === trimmedRepo).slice(0, 6),
    [editHistory, trimmedRepo]
  )

  function appendToPrompt(text) {
    setPrompt(prev => (prev.trim() ? `${prev.trim()}\n${text}` : text))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return

    if (!trimmedRepo) {
      setError('Enter a target GitHub repository (for example: loknarayanpro-coder/nova-studio-landing).')
      setErrorData(null)
      return
    }
    if (!trimmedPrompt) {
      setError('Enter a non-empty update prompt describing the changes to make.')
      setErrorData(null)
      return
    }

    setSubmitting(true)
    setError('')
    setErrorData(null)
    setSelectedRepo(trimmedRepo)

    try {
      const data = await api.updateProject({
        repo: trimmedRepo,
        prompt: trimmedPrompt
      })
      const requestedAt = new Date().toISOString()
      setLastEditResult({
        repo: trimmedRepo,
        prompt: trimmedPrompt,
        data,
        requestedAt
      })
      addEditHistoryEntry({
        id: `edit:${Date.now()}`,
        repo: trimmedRepo,
        prompt: trimmedPrompt,
        status: 'success',
        requestedAt
      })
      notify(`Edit submitted for ${trimmedRepo}.`, 'success', 'Project updated')
    } catch (err) {
      const backendMsg =
        (err.data && typeof err.data === 'object' && (err.data.error || err.data.message || err.data.details)) ||
        err.message ||
        'Project update failed.'
      const message = typeof backendMsg === 'string' ? backendMsg : JSON.stringify(backendMsg)
      setError(message)
      setErrorData(err.data || null)
      addEditHistoryEntry({
        id: `edit:${Date.now()}`,
        repo: trimmedRepo,
        prompt: trimmedPrompt,
        status: 'error',
        error: message,
        requestedAt: new Date().toISOString()
      })
      notify(message, 'error', 'Update error')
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
            Iteratively update any GitHub repository using natural-language instructions, quick presets, and your uploaded media via <code>POST /update-project</code>.
          </p>
        </div>
        <StatusBadge tone="muted" label="repo + prompt" mono />
      </div>

      <form className="panel" onSubmit={handleSubmit} noValidate>
        <div className="panel-header">
          <h2 className="panel-title">Conversational edit</h2>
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
            placeholder="loknarayanpro-coder/nova-studio-landing"
            required
          />
          <datalist id="tracked-repos-list">
            {trackedProjects.map(p => (
              <option key={p.repo} value={p.repo} />
            ))}
          </datalist>
        </div>

        <div className="field">
          <span className="field-label">Quick actions</span>
          <div className="attach-chips">
            {CONVERSATIONAL_PRESETS.map(preset => (
              <button
                key={preset.id}
                type="button"
                className="attach-chip"
                onClick={() => appendToPrompt(preset.template)}
              >
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>

        {(projectAssets.length > 0 || projectVideos.length > 0) && (
          <div className="field">
            <span className="field-label">Insert uploaded media into prompt</span>
            <div className="attach-chips">
              {projectAssets.map(asset => (
                <button
                  key={asset.id}
                  type="button"
                  className="attach-chip"
                  onClick={() =>
                    appendToPrompt(
                      `Use my uploaded ${asset.role} asset at ${asset.repoPath} (alt: "${asset.alt || asset.filename}").`
                    )
                  }
                >
                  <ImageIcon size={16} strokeWidth={1.5} />
                  <span className="is-mono">{asset.repoPath}</span>
                </button>
              ))}
              {projectVideos.map(video => (
                <button
                  key={video.id}
                  type="button"
                  className="attach-chip"
                  onClick={() =>
                    appendToPrompt(
                      `Embed my ${video.provider} ${video.usage} video "${video.title}": ${video.usage === 'background' ? video.backgroundUrl : video.embedUrl}` +
                      (video.posterUrl ? ` (poster: ${video.posterUrl})` : '')
                    )
                  }
                >
                  <Video size={16} strokeWidth={1.5} />
                  <span>{video.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="edit-prompt" className="field-label">Update prompt</label>
          <textarea
            id="edit-prompt"
            className="textarea"
            rows={5}
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            placeholder="Describe the exact change (for example: Replace the hero image with /assets/hero.webp and redesign the pricing section)"
            required
          />
        </div>

        {error && (
          <div className="alert is-danger" role="alert">
            <AlertCircle size={16} strokeWidth={1.5} />
            <div className="alert-body">
              <strong>Update failed</strong>
              <p>{error}</p>
            </div>
          </div>
        )}

        {errorData && (
          <JsonInspector data={errorData} title="Backend error response" defaultOpen />
        )}

        <div className="panel-actions">
          <button
            type="submit"
            className="btn-primary"
            disabled={!trimmedRepo || !trimmedPrompt || submitting}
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
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => openProjectIn('preview', lastEditResult.repo, lastEditResult.repo.split('/').pop())}
              >
                <Eye size={16} strokeWidth={1.5} />
                <span>Preview & QA</span>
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

      {repoHistory.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Recent edit requests</h2>
            <span className="meta-chip is-mono">{repoHistory.length}</span>
          </div>
          <div className="history-list">
            {repoHistory.map(item => (
              <div className="history-item" key={item.id}>
                <div className="history-head">
                  <span className="is-mono history-repo">{item.repo}</span>
                  <div className="button-row">
                    <StatusBadge
                      tone={item.status === 'success' ? 'success' : 'danger'}
                      label={item.status === 'success' ? 'Submitted' : 'Failed'}
                    />
                    <span className="muted-inline is-mono">{formatDateTime(item.requestedAt)}</span>
                  </div>
                </div>
                <p className="history-prompt">{item.prompt}</p>
                {item.error && <p className="history-error">{item.error}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
