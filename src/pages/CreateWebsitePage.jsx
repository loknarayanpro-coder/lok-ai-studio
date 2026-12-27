import { useState } from 'react'
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileCode2,
  FolderGit2,
  Globe,
  Lock,
  Rocket
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import JsonInspector from '../components/JsonInspector.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { firstValue, normalizeFilesList, safeUrl } from '../utils/format.js'

const FRAMEWORKS = [
  { id: 'html', label: 'HTML / CSS / JS', hint: 'Static site without build step' },
  { id: 'react-vite', label: 'React + Vite', hint: 'Component app with Vite bundler' }
]

export default function CreateWebsitePage() {
  const {
    isAuthenticated,
    adminKeyConfigured,
    setAuthModalOpen,
    addTrackedProject,
    openProjectIn,
    lastGenerationResult,
    setLastGenerationResult,
    notify
  } = useStudio()

  const [prompt, setPrompt] = useState('')
  const [projectName, setProjectName] = useState('')
  const [framework, setFramework] = useState('react-vite')
  const [stage, setStage] = useState('idle') // idle | submitting | succeeded | failed
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    if (!prompt.trim() || stage === 'submitting') return

    if (!isAuthenticated) {
      setAuthModalOpen(true)
      return
    }

    setStage('submitting')
    setError('')

    const payload = { prompt: prompt.trim(), framework }
    if (projectName.trim()) {
      payload.projectName = projectName.trim()
      payload.repoName = projectName.trim()
    }

    try {
      const data = await api.generateWebsite(payload)
      setLastGenerationResult({ data, requestedAt: new Date().toISOString(), prompt: prompt.trim() })
      setStage('succeeded')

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

      notify('Generation request completed by backend.', 'success', 'Website generated')
    } catch (err) {
      setStage('failed')
      setError(err.message || 'Generation request failed.')
      if (err.code === 'AUTH_REQUIRED') {
        setAuthModalOpen(true)
      }
      notify(err.message || 'Generation failed.', 'error', 'Generation error')
    }
  }

  const res = lastGenerationResult?.data || null
  const resProjectName = firstValue(res, ['projectName', 'project_name', 'project', 'name'])
  const resFramework = firstValue(res, ['framework', 'stack', 'template'])
  const resRepo = firstValue(res, ['repo', 'repository', 'repoName', 'repo_name', 'github.repo'])
  const resRepoUrl = safeUrl(firstValue(res, ['repoUrl', 'repo_url', 'repository_url', 'githubUrl', 'github_url', 'github.url']))
  const resBuildStatus = firstValue(res, ['buildStatus', 'build_status', 'workflow_status', 'workflowStatus'])
  const resDeployStatus = firstValue(res, ['deploymentStatus', 'deployment_status', 'vercelStatus', 'vercel_status'])
  const resLiveUrl = safeUrl(firstValue(res, ['liveUrl', 'live_url', 'deploymentUrl', 'deployment_url', 'vercelUrl', 'vercel_url', 'url']))
  const resFiles = normalizeFilesList(firstValue(res, ['files', 'generatedFiles', 'generated_files', 'uploadedFiles', 'uploaded_files']))

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Create Website</h1>
          <p className="page-subtitle">
            Submit a site brief to <code>POST /generate</code> via the secure proxy. The Worker plans, creates the repository, uploads files, and triggers deployment.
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
            <strong>{adminKeyConfigured ? 'Unlock admin session to generate websites' : 'LOK_ADMIN_KEY not configured on Vercel'}</strong>
            <p>
              {adminKeyConfigured
                ? 'POST /generate is protected by X-LOK-ADMIN-KEY on the Cloudflare Worker. Start a signed HttpOnly session to run generation.'
                : 'Configure LOK_ADMIN_KEY as a server-side Vercel environment variable and redeploy before invoking /api/generate.'}
            </p>
          </div>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setAuthModalOpen(true)}>
            {adminKeyConfigured ? 'Unlock admin' : 'Setup details'}
          </button>
        </div>
      )}

      <div className="split-grid">
        <form className="panel" onSubmit={handleSubmit}>
          <div className="panel-header">
            <h2 className="panel-title">Project brief</h2>
            <span className="meta-chip is-mono">POST /api/generate</span>
          </div>

          <div className="field">
            <label htmlFor="gen-prompt" className="field-label">Website idea and requirements</label>
            <textarea
              id="gen-prompt"
              className="textarea"
              rows={5}
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              placeholder="Describe the site structure, target audience, pages, color direction, and key sections"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="gen-name" className="field-label">
              Project name <span className="field-optional">optional</span>
            </label>
            <input
              id="gen-name"
              type="text"
              className="input is-mono"
              value={projectName}
              onChange={e => setProjectName(e.target.value)}
              placeholder="my-site-name"
            />
          </div>

          <div className="field">
            <span className="field-label">Framework</span>
            <div className="segmented-grid">
              {FRAMEWORKS.map(item => (
                <button
                  key={item.id}
                  type="button"
                  className={`segment-card ${framework === item.id ? 'is-selected' : ''}`}
                  onClick={() => setFramework(item.id)}
                >
                  <span className="segment-title">{item.label}</span>
                  <span className="segment-hint">{item.hint}</span>
                </button>
              ))}
            </div>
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
              disabled={!prompt.trim() || stage === 'submitting'}
            >
              <Globe size={16} strokeWidth={1.5} />
              <span>{stage === 'submitting' ? 'Generating via backend' : 'Generate website'}</span>
            </button>
          </div>
        </form>

        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Pipeline state</h2>
            <StatusBadge
              tone={
                stage === 'succeeded' ? 'success'
                  : stage === 'failed' ? 'danger'
                    : stage === 'submitting' ? 'warning'
                      : 'muted'
              }
              label={
                stage === 'succeeded' ? 'Backend confirmed'
                  : stage === 'failed' ? 'Request failed'
                    : stage === 'submitting' ? 'In flight'
                      : 'Idle'
              }
            />
          </div>

          <ul className="stage-list">
            <li className={`stage-item ${stage !== 'idle' ? 'is-done' : ''}`}>
              <span className="stage-dot" />
              <div>
                <strong>1. Submit brief to proxy</strong>
                <span>Forwards request server-side to <code>/generate</code></span>
              </div>
            </li>
            <li className={`stage-item ${stage === 'submitting' ? 'is-active' : stage === 'succeeded' ? 'is-done' : stage === 'failed' ? 'is-error' : ''}`}>
              <span className="stage-dot" />
              <div>
                <strong>2. Worker generation & repository upload</strong>
                <span>
                  {stage === 'submitting'
                    ? 'Awaiting response from Cloudflare Worker'
                    : stage === 'succeeded'
                      ? 'Backend returned generation payload'
                      : stage === 'failed'
                        ? 'Backend returned an error'
                        : 'Not started'}
                </span>
              </div>
            </li>
            <li className={`stage-item ${resBuildStatus ? 'is-done' : ''}`}>
              <span className="stage-dot" />
              <div>
                <strong>3. GitHub Actions build</strong>
                <span>{resBuildStatus ? String(resBuildStatus) : 'Monitor in Build Monitor after repo creation'}</span>
              </div>
            </li>
            <li className={`stage-item ${resLiveUrl || resDeployStatus ? 'is-done' : ''}`}>
              <span className="stage-dot" />
              <div>
                <strong>4. Vercel deployment</strong>
                <span>{resDeployStatus ? String(resDeployStatus) : 'Monitor in Deployments once linked'}</span>
              </div>
            </li>
          </ul>

          <p className="muted-note">
            Stages only mark complete when confirmed by an actual backend response. No intermediate progress is simulated.
          </p>
        </div>
      </div>

      {res && (
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title-row">
              <CheckCircle2 size={16} strokeWidth={1.5} className="text-positive" />
              <h2 className="panel-title">Generation result</h2>
            </div>
            <div className="button-row">
              {resRepo && (
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => openProjectIn('builds', String(resRepo), resProjectName ? String(resProjectName) : '')}
                >
                  <Activity size={16} strokeWidth={1.5} />
                  <span>Check build</span>
                </button>
              )}
              {(resProjectName || resRepo) && (
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => openProjectIn('deployments', resRepo ? String(resRepo) : '', String(resProjectName || resRepo))}
                >
                  <Rocket size={16} strokeWidth={1.5} />
                  <span>Check deployment</span>
                </button>
              )}
              {resLiveUrl && (
                <a className="btn-primary btn-sm" href={resLiveUrl} target="_blank" rel="noreferrer">
                  <span>Open live site</span>
                  <ExternalLink size={16} strokeWidth={1.5} />
                </a>
              )}
            </div>
          </div>

          <div className="kv-grid">
            <div className="kv-item">
              <span className="kv-label">Project name</span>
              <span className="kv-value is-mono">{resProjectName ? String(resProjectName) : 'Not returned'}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Framework</span>
              <span className="kv-value is-mono">{resFramework ? String(resFramework) : 'Not returned'}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">GitHub repository</span>
              <span className="kv-value is-mono">
                {resRepoUrl ? (
                  <a href={resRepoUrl} target="_blank" rel="noreferrer" className="inline-link">
                    <FolderGit2 size={16} strokeWidth={1.5} />
                    <span>{resRepo ? String(resRepo) : resRepoUrl}</span>
                    <ExternalLink size={16} strokeWidth={1.5} />
                  </a>
                ) : (
                  resRepo ? String(resRepo) : 'Not returned'
                )}
              </span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Live website URL</span>
              <span className="kv-value is-mono">
                {resLiveUrl ? (
                  <a href={resLiveUrl} target="_blank" rel="noreferrer" className="inline-link">
                    <span>{resLiveUrl}</span>
                    <ExternalLink size={16} strokeWidth={1.5} />
                  </a>
                ) : (
                  'Not returned'
                )}
              </span>
            </div>
          </div>

          {resFiles.length > 0 && (
            <div className="file-list-block">
              <div className="field-label">Files returned ({resFiles.length})</div>
              <ul className="file-list">
                {resFiles.map(file => (
                  <li key={file} className="file-item">
                    <FileCode2 size={16} strokeWidth={1.5} />
                    <span className="is-mono">{file}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <JsonInspector data={res} title="Raw /generate response" />
        </div>
      )}
    </div>
  )
}
