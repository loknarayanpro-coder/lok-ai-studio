import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  Copy,
  Film,
  Image as ImageIcon,
  Info,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Video
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import EmptyState from '../components/EmptyState.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import {
  ASSET_ROLES,
  buildAssetSnippet,
  buildVideoSnippet,
  formatFileSize,
  getImageDimensions,
  parseVideoUrl,
  readFileAsDataUrl,
  readFileAsText,
  sanitizeFilename,
  sanitizeSvg,
  validateImageFile
} from '../utils/media.js'

const WORKER_ASSETS_SPEC = `// Add to your Cloudflare Worker (protected by X-LOK-ADMIN-KEY):
// GET  /assets?repo=owner/name              -> list files in public/assets
// POST /assets { repo, filename, contentBase64 } -> PUT GitHub Contents API (public/assets/<filename>)
// DELETE /assets?repo=owner/name&filename=x -> DELETE GitHub Contents API`

export default function AssetsPage() {
  const {
    selectedRepo,
    setSelectedRepo,
    stagedAssets,
    upsertStagedAsset,
    removeStagedAsset,
    stagedVideos,
    addStagedVideo,
    removeStagedVideo,
    notify
  } = useStudio()

  const [tab, setTab] = useState('images') // images | videos | stock
  const [repos, setRepos] = useState([])
  const [projectKey, setProjectKey] = useState(selectedRepo || 'global')
  const [uploadRole, setUploadRole] = useState('general')
  const [dragActive, setDragActive] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [workerMissing, setWorkerMissing] = useState(false)
  const [showWorkerSpec, setShowWorkerSpec] = useState(false)
  const [copiedId, setCopiedId] = useState(null)
  const [syncingId, setSyncingId] = useState(null)
  const fileInputRef = useRef(null)
  const replaceTargetRef = useRef(null)

  // Stock image search state
  const [stockQuery, setStockQuery] = useState('')
  const [stockResults, setStockResults] = useState([])
  const [stockLoading, setStockLoading] = useState(false)
  const [stockError, setStockError] = useState('')

  // Video form state
  const [videoUrl, setVideoUrl] = useState('')
  const [videoTitle, setVideoTitle] = useState('')
  const [videoPoster, setVideoPoster] = useState('')
  const [videoUsage, setVideoUsage] = useState('showcase')
  const [videoError, setVideoError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api.getRepos(controller.signal)
      .then(data => {
        const list = Array.isArray(data?.repos) ? data.repos : Array.isArray(data) ? data : []
        setRepos(list.map(r => r.full_name || r.name).filter(Boolean))
      })
      .catch(() => {})
    async function handleStockSearch(e) {
    e.preventDefault()
    const q = stockQuery.trim()
    if (!q || stockLoading) return
    setStockLoading(true)
    setStockError('')
    try {
      const data = await api.searchStockImages(q, 9)
      const list = Array.isArray(data?.images) ? data.images : []
      setStockResults(list)
      if (list.length === 0) {
        setStockError(`No real photos returned for "${q}". Try broader keywords.`)
      }
    } catch (err) {
      setStockError(err.message || 'Stock image search failed.')
      setStockResults([])
    } finally {
      setStockLoading(false)
    }
  }

  return () => controller.abort()
  }, [])

  useEffect(() => {
    if (selectedRepo) setProjectKey(selectedRepo)
  }, [selectedRepo])

  const [remoteAssetsLoading, setRemoteAssetsLoading] = useState(false)

  useEffect(() => {
    if (!projectKey || projectKey === 'global') return
    const controller = new AbortController()
    setRemoteAssetsLoading(true)
    api.getAssets(projectKey, controller.signal)
      .then(data => {
        const list = Array.isArray(data?.assets) ? data.assets : []
        for (const item of list) {
          const filename = item.filename || item.name
          if (!filename) continue
          upsertStagedAsset({
            id: `${projectKey}:gh:${filename}`,
            projectKey,
            filename,
            repoPath: item.repoPath || `/assets/${filename}`,
            gitPath: item.path || `public/assets/${filename}`,
            role: 'general',
            sizeBytes: item.sizeBytes ?? item.size ?? 0,
            alt: filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
            dataUrl: item.downloadUrl || item.download_url || '',
            warnings: [],
            status: 'committed',
            sha: item.sha || '',
            htmlUrl: item.htmlUrl || item.html_url || '',
            updatedAt: new Date().toISOString()
          })
        }
        setWorkerMissing(false)
      })
      .catch(err => {
        if (err?.code === 'ABORTED') return
        if (err?.status === 501 || err?.code === 'ASSETS_ENDPOINT_MISSING') {
          setWorkerMissing(true)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setRemoteAssetsLoading(false)
      })
    async function handleStockSearch(e) {
    e.preventDefault()
    const q = stockQuery.trim()
    if (!q || stockLoading) return
    setStockLoading(true)
    setStockError('')
    try {
      const data = await api.searchStockImages(q, 9)
      const list = Array.isArray(data?.images) ? data.images : []
      setStockResults(list)
      if (list.length === 0) {
        setStockError(`No real photos returned for "${q}". Try broader keywords.`)
      }
    } catch (err) {
      setStockError(err.message || 'Stock image search failed.')
      setStockResults([])
    } finally {
      setStockLoading(false)
    }
  }

  return () => controller.abort()
  }, [projectKey, upsertStagedAsset])

  const projectAssets = stagedAssets.filter(a => a.projectKey === projectKey)
  const projectVideos = stagedVideos.filter(v => v.projectKey === projectKey)

  async function processFiles(fileList, replaceAsset = null) {
    const files = Array.from(fileList || [])
    if (files.length === 0) return

    setProcessing(true)
    setUploadError('')

    for (const file of files) {
      const check = validateImageFile(file)
      if (!check.valid) {
        setUploadError(check.error)
        notify(check.error, 'error', 'Invalid file')
        continue
      }

      try {
        const safeName = replaceAsset ? replaceAsset.filename : sanitizeFilename(file.name)
        let dataUrl = ''
        let base64 = ''
        let svgText = ''
        let warnings = []
        let sizeBytes = file.size

        if (check.isSvg) {
          const rawText = await readFileAsText(file)
          const sanitized = sanitizeSvg(rawText)
          if (!sanitized.safe) {
            const msg = sanitized.warnings[0] || 'SVG failed security validation.'
            setUploadError(msg)
            notify(msg, 'error', 'Unsafe SVG rejected')
            continue
          }
          svgText = sanitized.content
          warnings = sanitized.warnings
          const utf8Bytes = new TextEncoder().encode(svgText)
          let binary = ''
          for (let i = 0; i < utf8Bytes.length; i++) {
            binary += String.fromCharCode(utf8Bytes[i])
          }
          sizeBytes = utf8Bytes.length
          dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`
          base64 = btoa(binary)
        } else {
          dataUrl = await readFileAsDataUrl(file)
          const comma = dataUrl.indexOf(',')
          base64 = comma !== -1 ? dataUrl.slice(comma + 1) : ''
        }

        const dims = await getImageDimensions(dataUrl)
        const id = replaceAsset ? replaceAsset.id : `${projectKey}:${safeName}:${Date.now()}`

        const asset = {
          id,
          projectKey,
          filename: safeName,
          repoPath: `/assets/${safeName}`,
          gitPath: `public/assets/${safeName}`,
          role: replaceAsset ? replaceAsset.role : uploadRole,
          mimeType: check.isSvg ? 'image/svg+xml' : file.type || `image/${check.ext}`,
          sizeBytes,
          width: dims.width,
          height: dims.height,
          alt: replaceAsset ? replaceAsset.alt : safeName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
          dataUrl,
          base64,
          svgText,
          warnings,
          status: 'staged',
          updatedAt: new Date().toISOString()
        }

        upsertStagedAsset(asset)
        notify(
          warnings.length > 0
            ? `Added ${safeName} (sanitized: ${warnings.join(', ')}).`
            : `Staged ${safeName} at public/assets/${safeName}.`,
          'success'
        )
      } catch (err) {
        setUploadError(err.message || 'Unable to process file.')
      }
    }

    setProcessing(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
    replaceTargetRef.current = null
  }

  async function handleSyncToGitHub(asset) {
    if (projectKey === 'global') {
      notify('Select a GitHub repository first to commit assets to public/assets.', 'error')
      return
    }
    if (!asset.base64 && !asset.svgText) {
      notify('Re-upload this file to commit it (preview bytes were cleared from local cache).', 'error')
      return
    }
    setSyncingId(asset.id)
    try {
      await api.uploadAsset({
        repo: projectKey,
        filename: asset.filename,
        role: asset.role,
        contentBase64: asset.base64,
        svgText: asset.svgText
      })
      upsertStagedAsset({
        ...asset,
        status: 'committed',
        updatedAt: new Date().toISOString()
      })
      setWorkerMissing(false)
      notify(`Committed ${asset.gitPath} to ${projectKey}.`, 'success', 'GitHub synced')
    } catch (err) {
      if (err.status === 501 || err.code === 'ASSETS_ENDPOINT_MISSING') {
        setWorkerMissing(true)
        setShowWorkerSpec(true)
        upsertStagedAsset({ ...asset, status: 'worker_pending' })
      } else {
        upsertStagedAsset({ ...asset, status: 'error', lastError: err.message })
      }
      notify(err.message || 'GitHub upload failed.', 'error', 'Upload failed')
    } finally {
      setSyncingId(null)
    }
  }

  async function handleDeleteAsset(asset) {
    if (asset.status === 'committed' && projectKey !== 'global') {
      try {
        await api.deleteAsset(projectKey, asset.filename)
      } catch (err) {
        notify(`Removed locally; GitHub delete failed: ${err.message}`, 'error')
      }
    }
    removeStagedAsset(asset.id)
    notify(`Deleted ${asset.filename}.`, 'info')
  }

  async function handleCopy(text, id) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 1600)
    } catch {
      notify('Clipboard unavailable.', 'error')
    }
  }

  function handleAddVideo(e) {
    e.preventDefault()
    setVideoError('')
    const parsed = parseVideoUrl(videoUrl)
    if (!parsed.valid) {
      setVideoError(parsed.error)
      return
    }
    const cleanPoster = videoPoster.trim()
    if (cleanPoster) {
      try {
        const p = new URL(cleanPoster)
        if (p.protocol !== 'https:') {
          setVideoError('Poster image URL must use https://.')
          return
        }
      } catch {
        setVideoError('Poster image URL is invalid.')
        return
      }
    }

    const entry = {
      id: `vid:${Date.now()}`,
      projectKey,
      ...parsed,
      title: videoTitle.trim() || `${parsed.provider} video`,
      posterUrl: cleanPoster,
      usage: videoUsage,
      addedAt: new Date().toISOString()
    }
    addStagedVideo(entry)
    setVideoUrl('')
    setVideoTitle('')
    setVideoPoster('')
    notify(`Added ${entry.provider} video (${entry.usage}).`, 'success')
  }

  async function handleStockSearch(e) {
    e.preventDefault()
    const q = stockQuery.trim()
    if (!q || stockLoading) return
    setStockLoading(true)
    setStockError('')
    try {
      const data = await api.searchStockImages(q, 9)
      const list = Array.isArray(data?.images) ? data.images : []
      setStockResults(list)
      if (list.length === 0) {
        setStockError(`No real photos returned for "${q}". Try broader keywords.`)
      }
    } catch (err) {
      setStockError(err.message || 'Stock image search failed.')
      setStockResults([])
    } finally {
      setStockLoading(false)
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Asset Library</h1>
          <p className="page-subtitle">
            Upload images, logos, and sanitized SVGs for <code>public/assets</code>, or manage YouTube, Vimeo, and external HTTPS videos per repository.
          </p>
        </div>

        <div className="field-inline-compact">
          <label htmlFor="asset-project" className="sr-only">Project</label>
          <select
            id="asset-project"
            className="select is-mono"
            value={projectKey}
            onChange={e => {
              const val = e.target.value
              setProjectKey(val)
              if (val !== 'global') setSelectedRepo(val)
            }}
          >
            <option value="global">Global (new projects)</option>
            {repos.map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="tabs-bar" role="tablist" aria-label="Media type">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'images'}
          className={`tab-btn ${tab === 'images' ? 'is-active' : ''}`}
          onClick={() => setTab('images')}
        >
          <ImageIcon size={16} strokeWidth={1.5} />
          <span>Images & SVGs ({projectAssets.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'videos'}
          className={`tab-btn ${tab === 'videos' ? 'is-active' : ''}`}
          onClick={() => setTab('videos')}
        >
          <Video size={16} strokeWidth={1.5} />
          <span>Videos ({projectVideos.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'stock'}
          className={`tab-btn ${tab === 'stock' ? 'is-active' : ''}`}
          onClick={() => setTab('stock')}
        >
          <Search size={16} strokeWidth={1.5} />
          <span>Stock Photos</span>
        </button>
      </div>

      {workerMissing && (
        <div className="alert is-info">
          <Info size={16} strokeWidth={1.5} />
          <div className="alert-body">
            <strong>Cloudflare Worker /assets endpoint not deployed yet</strong>
            <p>
              Assets are validated, sanitized, and staged here so you can attach their exact paths to AI Builder and Manual Edit prompts. To commit binary files directly to GitHub <code>public/assets/</code>, add the <code>/assets</code> route to your Worker.
            </p>
            {showWorkerSpec && (
              <pre className="json-pre mt-12"><code>{WORKER_ASSETS_SPEC}</code></pre>
            )}
          </div>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setShowWorkerSpec(prev => !prev)}
          >
            {showWorkerSpec ? 'Hide spec' : 'View spec'}
          </button>
        </div>
      )}

      {tab === 'images' ? (
        <>
          <div
            className={`dropzone ${dragActive ? 'is-active' : ''}`}
            onDragOver={e => { e.preventDefault(); setDragActive(true) }}
            onDragLeave={() => setDragActive(false)}
            onDrop={e => {
              e.preventDefault()
              setDragActive(false)
              processFiles(e.dataTransfer.files)
            }}
          >
            <input
              ref={fileInputRef}
              id="asset-file-input"
              name="assetFiles"
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.gif,.ico,.svg,image/*"
              multiple
              className="sr-only"
              onChange={e => processFiles(e.target.files, replaceTargetRef.current)}
            />

            <div className="dropzone-inner">
              <span className="empty-state-icon" aria-hidden="true">
                <Upload size={16} strokeWidth={1.5} />
              </span>
              <strong>{processing ? 'Validating and sanitizing…' : 'Drop images, logos, or SVGs here'}</strong>
              <p>
                PNG, JPEG, WebP, GIF, ICO up to 2 MB · SVG up to 250 KB (automatically sanitized). Stored for <code>public/assets/</code>.
              </p>

              <div className="dropzone-controls">
                <select
                  id="asset-role-select"
                  name="assetRole"
                  className="select select-sm"
                  aria-label="Asset role"
                  value={uploadRole}
                  onChange={e => setUploadRole(e.target.value)}
                >
                  {ASSET_ROLES.map(r => (
                    <option key={r.id} value={r.id}>{r.label}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  disabled={processing}
                  onClick={() => {
                    replaceTargetRef.current = null
                    fileInputRef.current?.click()
                  }}
                >
                  <Upload size={16} strokeWidth={1.5} />
                  <span>Choose files</span>
                </button>
              </div>
            </div>
          </div>

          {uploadError && (
            <div className="alert is-danger" role="alert">
              <AlertCircle size={16} strokeWidth={1.5} />
              <span>{uploadError}</span>
            </div>
          )}

          {remoteAssetsLoading && (
            <div className="panel loading-panel" role="status" aria-live="polite">
              <RefreshCw size={16} strokeWidth={1.5} className="is-spinning" />
              <span>Syncing existing assets from GitHub…</span>
            </div>
          )}

          {projectAssets.length === 0 && !remoteAssetsLoading ? (
            <EmptyState
              icon={ImageIcon}
              title="No assets for this project"
              description="Upload a logo, hero photo, or SVG icon above to reuse it in AI Builder and Manual Edit."
            />
          ) : (
            <div className="asset-grid">
              {projectAssets.map(asset => (
                <article className="panel asset-card" key={asset.id}>
                  <div className="asset-preview">
                    {asset.dataUrl ? (
                      <img src={asset.dataUrl} alt={asset.alt || asset.filename} />
                    ) : (
                      <span className="asset-preview-empty is-mono">Re-upload for preview</span>
                    )}
                  </div>

                  <div className="asset-body">
                    <div className="asset-head">
                      <span className="asset-name is-mono" title={asset.filename}>{asset.filename}</span>
                      <StatusBadge
                        tone={
                          asset.status === 'committed' ? 'success'
                            : asset.status === 'error' ? 'danger'
                              : asset.status === 'worker_pending' ? 'warning'
                                : 'muted'
                        }
                        label={
                          asset.status === 'committed' ? 'In GitHub'
                            : asset.status === 'error' ? 'Failed'
                              : asset.status === 'worker_pending' ? 'Worker pending'
                                : 'Staged'
                        }
                        mono
                      />
                    </div>

                    <div className="asset-meta is-mono">
                      <span>{formatFileSize(asset.sizeBytes)}</span>
                      {asset.width && asset.height && <span>{asset.width}×{asset.height}</span>}
                      <span>{asset.role}</span>
                    </div>

                    {asset.warnings?.length > 0 && (
                      <div className="asset-warning">{asset.warnings.join(' · ')}</div>
                    )}

                    <div className="asset-actions">
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => handleCopy(buildAssetSnippet(asset), asset.id)}
                      >
                        {copiedId === asset.id ? <Check size={16} strokeWidth={1.5} /> : <Copy size={16} strokeWidth={1.5} />}
                        <span>{copiedId === asset.id ? 'Copied' : 'Copy tag'}</span>
                      </button>

                      {projectKey !== 'global' && (
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          disabled={syncingId === asset.id}
                          onClick={() => handleSyncToGitHub(asset)}
                        >
                          <RefreshCw size={16} strokeWidth={1.5} className={syncingId === asset.id ? 'is-spinning' : ''} />
                          <span>Commit</span>
                        </button>
                      )}

                      <button
                        type="button"
                        className="icon-button"
                        title="Replace file"
                        aria-label={`Replace ${asset.filename}`}
                        onClick={() => {
                          replaceTargetRef.current = asset
                          fileInputRef.current?.click()
                        }}
                      >
                        <Upload size={16} strokeWidth={1.5} />
                      </button>

                      <button
                        type="button"
                        className="icon-button"
                        title="Delete asset"
                        aria-label={`Delete ${asset.filename}`}
                        onClick={() => handleDeleteAsset(asset)}
                      >
                        <Trash2 size={16} strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      ) : tab === 'videos' ? (
        <>
          <div className="alert is-info">
            <Info size={16} strokeWidth={1.5} />
            <div className="alert-body">
              <strong>Why videos use external hosting</strong>
              <p>
                GitHub repositories and Vercel Serverless Functions enforce strict payload limits (4.5 MB request cap). Host large videos on YouTube, Vimeo, Cloudflare Stream, or an external HTTPS CDN and embed them here with optional poster images.
              </p>
            </div>
          </div>

          <form className="panel" onSubmit={handleAddVideo}>
            <div className="panel-header">
              <h2 className="panel-title">Add video embed or external URL</h2>
              <span className="meta-chip">YouTube · Vimeo · HTTPS MP4/WebM</span>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="video-url" className="field-label">Video URL</label>
                <input
                  id="video-url"
                  type="url"
                  className="input is-mono"
                  value={videoUrl}
                  onChange={e => setVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="video-title" className="field-label">Title</label>
                <input
                  id="video-title"
                  type="text"
                  className="input"
                  value={videoTitle}
                  onChange={e => setVideoTitle(e.target.value)}
                  placeholder="Product demo reel"
                />
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="video-poster" className="field-label">
                  Poster image URL <span className="field-optional">optional HTTPS</span>
                </label>
                <input
                  id="video-poster"
                  type="url"
                  className="input is-mono"
                  value={videoPoster}
                  onChange={e => setVideoPoster(e.target.value)}
                  placeholder="https://example.com/poster.jpg"
                />
              </div>
              <div className="field">
                <label htmlFor="video-usage" className="field-label">Placement mode</label>
                <select
                  id="video-usage"
                  className="select"
                  value={videoUsage}
                  onChange={e => setVideoUsage(e.target.value)}
                >
                  <option value="showcase">Showcase player (responsive 16:9)</option>
                  <option value="background">Background video (muted, looped)</option>
                </select>
              </div>
            </div>

            {videoError && (
              <div className="alert is-danger" role="alert">
                <AlertCircle size={16} strokeWidth={1.5} />
                <span>{videoError}</span>
              </div>
            )}

            <div className="panel-actions">
              <button type="submit" className="btn-primary btn-sm" disabled={!videoUrl.trim()}>
                <Film size={16} strokeWidth={1.5} />
                <span>Add video</span>
              </button>
            </div>
          </form>

          {projectVideos.length === 0 ? (
            <EmptyState
              icon={Video}
              title="No videos attached"
              description="Add a YouTube, Vimeo, or HTTPS video URL above to preview it and include it in generated or edited websites."
            />
          ) : (
            <div className="video-grid">
              {projectVideos.map(video => (
                <article className="panel video-card" key={video.id}>
                  <div className="video-preview-frame">
                    {video.provider === 'external' ? (
                      <video
                        src={video.originalUrl}
                        poster={video.posterUrl || undefined}
                        controls
                        preload="metadata"
                      />
                    ) : (
                      <iframe
                        src={video.embedUrl}
                        title={video.title}
                        loading="lazy"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    )}
                  </div>

                  <div className="video-body">
                    <div className="asset-head">
                      <span className="asset-name">{video.title}</span>
                      <StatusBadge tone="muted" label={`${video.provider} · ${video.usage}`} mono />
                    </div>
                    <div className="asset-actions">
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => handleCopy(buildVideoSnippet(video), video.id)}
                      >
                        {copiedId === video.id ? <Check size={16} strokeWidth={1.5} /> : <Copy size={16} strokeWidth={1.5} />}
                        <span>{copiedId === video.id ? 'Copied' : 'Copy embed'}</span>
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Remove ${video.title}`}
                        onClick={() => {
                          removeStagedVideo(video.id)
                          notify('Video removed.', 'info')
                        }}
                      >
                        <Trash2 size={16} strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <form className="panel" onSubmit={handleStockSearch}>
            <div className="panel-header">
              <h2 className="panel-title">Search real stock photography</h2>
              <span className="meta-chip is-mono">Openverse · Wikimedia fallback</span>
            </div>
            <div className="form-inline">
              <div className="field flex-1">
                <label htmlFor="stock-search-input" className="sr-only">Search stock photos</label>
                <input
                  id="stock-search-input"
                  name="stockQuery"
                  type="search"
                  className="input"
                  value={stockQuery}
                  onChange={e => setStockQuery(e.target.value)}
                  placeholder="Try: modern restaurant interior, minimalist workspace, architecture..."
                />
              </div>
              <button
                type="submit"
                className="btn-primary btn-sm"
                disabled={!stockQuery.trim() || stockLoading}
              >
                <Search size={16} strokeWidth={1.5} />
                <span>{stockLoading ? 'Searching…' : 'Search'}</span>
              </button>
            </div>
          </form>

          {stockError && (
            <div className="alert is-warning" role="status">
              <AlertCircle size={16} strokeWidth={1.5} />
              <span>{stockError}</span>
            </div>
          )}

          {stockResults.length === 0 && !stockLoading ? (
            <EmptyState
              icon={Search}
              title="Find real HTTPS photographs"
              description="Search above to preview real photos via Openverse and copy ready-to-use image URLs or HTML tags into your AI prompts."
            />
          ) : (
            <div className="asset-grid">
              {stockResults.map(img => {
                const escAlt = String(img.title || 'Photo').replace(/"/g, '&quot;')
                const imgTag = `<img src="${img.url}" alt="${escAlt}" loading="lazy" />`
                return (
                  <article className="panel asset-card" key={img.id || img.url}>
                    <div className="asset-preview is-cover">
                      <img
                        src={img.url}
                        alt={img.title || 'Stock photo'}
                        width={img.width || 600}
                        height={img.height || 400}
                        loading="lazy"
                      />
                    </div>
                    <div className="asset-body">
                      <div className="asset-head">
                        <span className="asset-name" title={img.title}>{img.title}</span>
                        <StatusBadge tone="muted" label={img.source || 'Openverse'} mono />
                      </div>
                      <div className="asset-meta is-mono">
                        <span>{img.width}×{img.height}</span>
                      </div>
                      <div className="asset-actions">
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => handleCopy(img.url, `url:${img.id}`)}
                        >
                          {copiedId === `url:${img.id}` ? <Check size={16} strokeWidth={1.5} /> : <Copy size={16} strokeWidth={1.5} />}
                          <span>{copiedId === `url:${img.id}` ? 'Copied' : 'Copy URL'}</span>
                        </button>
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => handleCopy(imgTag, `tag:${img.id}`)}
                        >
                          {copiedId === `tag:${img.id}` ? <Check size={16} strokeWidth={1.5} /> : <Copy size={16} strokeWidth={1.5} />}
                          <span>{copiedId === `tag:${img.id}` ? 'Copied' : 'Copy tag'}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
