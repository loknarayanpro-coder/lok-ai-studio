import { useMemo, useState } from 'react'
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileCode2,
  FolderGit2,
  Globe,
  Image as ImageIcon,
  Rocket,
  Video
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import JsonInspector from '../components/JsonInspector.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import {
  composeGenerationPrompt,
  detectWebsiteCategory,
  WEBSITE_CATEGORIES
} from '../utils/designIntelligence.js'
import { firstValue, normalizeFilesList, safeUrl } from '../utils/format.js'

const FRAMEWORKS = [
  { id: 'html', label: 'HTML / CSS / JS', hint: 'Static site without build step' },
  { id: 'react-vite', label: 'React + Vite', hint: 'Component app with Vite bundler' }
]

export default function CreateWebsitePage() {
  const {
    addTrackedProject,
    openProjectIn,
    lastGenerationResult,
    setLastGenerationResult,
    stagedAssets,
    stagedVideos,
    notify
  } = useStudio()

  const [prompt, setPrompt] = useState('')
  const [projectName, setProjectName] = useState('')
  const [framework, setFramework] = useState('react-vite')
  const [selectedCategoryId, setSelectedCategoryId] = useState('auto')
  const [includeDesignSystem, setIncludeDesignSystem] = useState(true)
  const [showCompiledPrompt, setShowCompiledPrompt] = useState(false)
  const [selectedAssetIds, setSelectedAssetIds] = useState([])
  const [selectedVideoIds, setSelectedVideoIds] = useState([])
  const [stage, setStage] = useState('idle') // idle | submitting | succeeded | failed
  const [error, setError] = useState('')
  const [errorData, setErrorData] = useState(null)

  const detectedCategory = useMemo(() => detectWebsiteCategory(prompt), [prompt])
  const activeCategory = useMemo(() => {
    if (selectedCategoryId === 'auto') return detectedCategory
    return WEBSITE_CATEGORIES.find(c => c.id === selectedCategoryId) || detectedCategory
  }, [selectedCategoryId, detectedCategory])

  const availableAssets = useMemo(
    () => stagedAssets.filter(a => a.projectKey === 'global'),
    [stagedAssets]
  )
  const availableVideos = useMemo(
    () => stagedVideos.filter(v => v.projectKey === 'global'),
    [stagedVideos]
  )

  const attachedAssets = useMemo(
    () => availableAssets.filter(a => selectedAssetIds.includes(a.id)),
    [availableAssets, selectedAssetIds]
  )
  const attachedVideos = useMemo(
    () => availableVideos.filter(v => selectedVideoIds.includes(v.id)),
    [availableVideos, selectedVideoIds]
  )

  const compiledPrompt = useMemo(
    () =>
      composeGenerationPrompt({
        userPrompt: prompt,
        category: activeCategory,
        framework,
        includeDesignSystem,
        attachedAssets,
        attachedVideos
      }),
    [prompt, activeCategory, framework, includeDesignSystem, attachedAssets, attachedVideos]
  )

  function toggleId(setter, id) {
    setter(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!prompt.trim() || stage === 'submitting') return

    setStage('submitting')
    setError('')
    setErrorData(null)

    const payload = { prompt: compiledPrompt, framework }
    if (projectName.trim()) {
      payload.projectName = projectName.trim()
      payload.repoName = projectName.trim()
    }

    try {
      const data = await api.generateWebsite(payload)
      setLastGenerationResult({
        data,
        requestedAt: new Date().toISOString(),
        prompt: prompt.trim(),
        category: activeCategory.label
      })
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
      setErrorData(err.data || null)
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
            Generate distinct, agency-grade websites using category-specific design systems, your uploaded assets, and external videos via <code>POST /generate</code>.
          </p>
        </div>
        <StatusBadge
          tone="muted"
          label={activeCategory.label}
        />
      </div>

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
              placeholder="Describe the brand, audience, goals, pages, tone, and key features"
              required
            />
          </div>

          <div className="form-row-2">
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
              <label htmlFor="gen-category" className="field-label">Design direction</label>
              <select
                id="gen-category"
                className="select"
                value={selectedCategoryId}
                onChange={e => setSelectedCategoryId(e.target.value)}
              >
                <option value="auto">Auto-detect ({detectedCategory.label})</option>
                {WEBSITE_CATEGORIES.map(cat => (
                  <option key={cat.id} value={cat.id}>{cat.label}</option>
                ))}
              </select>
            </div>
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

          {(availableAssets.length > 0 || availableVideos.length > 0) && (
            <div className="field">
              <span className="field-label">Attach media from Asset Library</span>
              <div className="attach-chips">
                {availableAssets.map(asset => (
                  <button
                    key={asset.id}
                    type="button"
                    className={`attach-chip ${selectedAssetIds.includes(asset.id) ? 'is-selected' : ''}`}
                    onClick={() => toggleId(setSelectedAssetIds, asset.id)}
                  >
                    <ImageIcon size={16} strokeWidth={1.5} />
                    <span className="is-mono">{asset.filename}</span>
                  </button>
                ))}
                {availableVideos.map(video => (
                  <button
                    key={video.id}
                    type="button"
                    className={`attach-chip ${selectedVideoIds.includes(video.id) ? 'is-selected' : ''}`}
                    onClick={() => toggleId(setSelectedVideoIds, video.id)}
                  >
                    <Video size={16} strokeWidth={1.5} />
                    <span>{video.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="toggle-row">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={includeDesignSystem}
                onChange={e => setIncludeDesignSystem(e.target.checked)}
              />
              <span>Include design system, SEO & accessibility spec</span>
            </label>
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => setShowCompiledPrompt(prev => !prev)}
            >
              {showCompiledPrompt ? 'Hide prompt preview' : 'Preview prompt'}
            </button>
          </div>

          {showCompiledPrompt && (
            <pre className="json-pre"><code>{compiledPrompt || 'Enter a brief above to preview the compiled prompt.'}</code></pre>
          )}

          {error && (
            <div className="alert is-danger" role="alert">
              <AlertCircle size={16} strokeWidth={1.5} />
              <span>{error}</span>
            </div>
          )}

          {errorData && <JsonInspector data={errorData} title="Backend error response" />}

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

        <div className="stack-col">
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Design system blueprint</h2>
              <span className="meta-chip">{activeCategory.direction}</span>
            </div>

            <div className="swatch-row" aria-label="Color palette">
              {activeCategory.palette.map(hex => (
                <div className="swatch-item" key={hex}>
                  <span className="swatch-color" style={{ backgroundColor: hex }} />
                  <span className="swatch-hex is-mono">{hex}</span>
                </div>
              ))}
            </div>

            <div className="kv-stack">
              <div className="kv-row">
                <span className="kv-label">Typography</span>
                <span className="kv-value">{activeCategory.typography}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Hero</span>
                <span className="kv-value">{activeCategory.heroStyle}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Navigation</span>
                <span className="kv-value">{activeCategory.navigation}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Motion</span>
                <span className="kv-value">{activeCategory.animation}</span>
              </div>
            </div>

            <div className="section-flow">
              <span className="kv-label">Section cadence</span>
              <div className="flow-pills">
                {activeCategory.sections.map((s, idx) => (
                  <span className="flow-pill" key={s}>
                    <span className="is-mono">{String(idx + 1).padStart(2, '0')}</span> {s}
                  </span>
                ))}
              </div>
            </div>
          </div>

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
                  stage === 'succeeded' ? 'Confirmed'
                    : stage === 'failed' ? 'Failed'
                      : stage === 'submitting' ? 'In flight'
                        : 'Idle'
                }
              />
            </div>

            <ul className="stage-list">
              <li className={`stage-item ${stage !== 'idle' ? 'is-done' : ''}`}>
                <span className="stage-dot" />
                <div>
                  <strong>1. Submit design brief</strong>
                  <span>Forwards to <code>/generate</code> via Vercel proxy</span>
                </div>
              </li>
              <li className={`stage-item ${stage === 'submitting' ? 'is-active' : stage === 'succeeded' ? 'is-done' : stage === 'failed' ? 'is-error' : ''}`}>
                <span className="stage-dot" />
                <div>
                  <strong>2. Worker generation & GitHub upload</strong>
                  <span>
                    {stage === 'submitting'
                      ? 'Awaiting backend response'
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
                  <span>{resBuildStatus ? String(resBuildStatus) : 'Verify in Build Monitor'}</span>
                </div>
              </li>
              <li className={`stage-item ${resLiveUrl || resDeployStatus ? 'is-done' : ''}`}>
                <span className="stage-dot" />
                <div>
                  <strong>4. Vercel deployment</strong>
                  <span>{resDeployStatus ? String(resDeployStatus) : 'Verify in Deployments or Preview & QA'}</span>
                </div>
              </li>
            </ul>
          </div>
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
                <>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => openProjectIn('preview', resRepo ? String(resRepo) : '', resProjectName ? String(resProjectName) : '')}
                  >
                    <Eye size={16} strokeWidth={1.5} />
                    <span>Preview & QA</span>
                  </button>
                  <a className="btn-primary btn-sm" href={resLiveUrl} target="_blank" rel="noreferrer">
                    <span>Open live site</span>
                    <ExternalLink size={16} strokeWidth={1.5} />
                  </a>
                </>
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
