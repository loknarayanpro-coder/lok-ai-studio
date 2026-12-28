import {
  CheckCircle2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  XCircle
} from 'lucide-react'
import { useStudio } from '../context/StudioContext.jsx'
import JsonInspector from '../components/JsonInspector.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { formatDateTime } from '../utils/format.js'

const THEMES = [
  { id: 'graphite', label: 'Graphite dark', desc: 'Matte dark surfaces with subtle depth' },
  { id: 'obsidian', label: 'Obsidian', desc: 'Higher-contrast near-black canvas' },
  { id: 'light', label: 'Slate light', desc: 'Light neutral surface palette' }
]

const CAPABILITY_ROWS = [
  { key: 'github_configured', label: 'GitHub integration' },
  { key: 'vercel_configured', label: 'Vercel integration' },
  { key: 'admin_configured', label: 'Worker admin key configured' },
  { key: 'generation_enabled', label: 'Website generation (/generate)' },
  { key: 'editing_enabled', label: 'Project editing (/update-project)' },
  { key: 'build_status_enabled', label: 'Build monitor (/status)' },
  { key: 'automatic_repair_enabled', label: 'Automatic repair flow' },
  { key: 'deployment_status_enabled', label: 'Deployment status (/deployment-status)' },
  { key: 'repository_listing_enabled', label: 'Repository listing (/repos)' },
  { key: 'repository_deletion_enabled', label: 'Repository deletion (DELETE /repos)' },
  { key: 'asset_library_enabled', label: 'Asset library (/assets)' },
  { key: 'async_jobs_enabled', label: 'Async D1 job engine (/jobs)' },
  { key: 'gemini_fallback_configured', label: 'Gemini fallback (GEMINI_API_KEY)' },
  { key: 'groq_fallback_configured', label: 'Groq fallback (GROQ_API_KEY)' },
  { key: 'video_embed_support', label: 'Video embed support' }
]

export default function SettingsPage() {
  const {
    health,
    healthLoading,
    healthError,
    refreshHealth,
    isAuthenticated,
    adminKeyConfigured,
    studioPasswordConfigured,
    authMode,
    logoutAdmin,
    theme,
    setTheme
  } = useStudio()

  const worker = health?.worker || null

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Inspect live backend health flags, manage your server-side admin session, and configure workspace appearance.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => refreshHealth()}
          disabled={healthLoading}
        >
          <RefreshCw size={16} strokeWidth={1.5} className={healthLoading ? 'is-spinning' : ''} />
          <span>Run health check</span>
        </button>
      </div>

      {healthError && (
        <div className="alert is-danger">
          <XCircle size={16} strokeWidth={1.5} />
          <span>{healthError}</span>
        </div>
      )}

      <div className="split-grid">
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Connection & model</h2>
            <StatusBadge
              tone={healthLoading ? 'muted' : health?.worker_reachable ? 'success' : 'danger'}
              label={healthLoading ? 'Checking' : health?.worker_reachable ? 'Connected' : 'Unreachable'}
              mono
            />
          </div>

          <div className="kv-stack">
            <div className="kv-row">
              <span className="kv-label">Worker host</span>
              <span className="kv-value is-mono">{health?.worker_host || '—'}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Chat & fallback model</span>
              <span className="kv-value is-mono">{worker?.model || '—'}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Fast coding model</span>
              <span className="kv-value is-mono">{worker?.code_model || '—'}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Worker status</span>
              <span className="kv-value is-mono">{worker?.status || '—'}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Last checked</span>
              <span className="kv-value is-mono">{formatDateTime(health?.checked_at)}</span>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Admin proxy authentication</h2>
            <StatusBadge
              tone={isAuthenticated ? 'success' : adminKeyConfigured ? 'warning' : 'danger'}
              label={isAuthenticated ? 'Unlocked' : adminKeyConfigured ? 'Locked' : 'Unconfigured'}
              mono
            />
          </div>

          <div className="kv-stack">
            <div className="kv-row">
              <span className="kv-label">Server LOK_STUDIO_PASSWORD</span>
              <span className="kv-value is-mono">
                {studioPasswordConfigured ? 'Configured (hidden)' : 'Missing'}
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Server LOK_ADMIN_KEY</span>
              <span className="kv-value is-mono">
                {adminKeyConfigured ? 'Configured (hidden)' : 'Missing'}
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Auth mode</span>
              <span className="kv-value is-mono">{authMode}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Browser secrets stored</span>
              <span className="kv-value is-mono">None (HttpOnly cookie)</span>
            </div>
          </div>

          <div className="panel-actions">
            <button type="button" className="btn-secondary btn-sm" onClick={logoutAdmin}>
              <LogOut size={16} strokeWidth={1.5} />
              <span>Log out</span>
            </button>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Backend capability flags</h2>
          <span className="meta-chip is-mono">GET /api/health</span>
        </div>

        <div className="cap-grid">
          {CAPABILITY_ROWS.map(({ key, label }) => {
            const val = worker ? Boolean(worker[key]) : null
            return (
              <div className="cap-item" key={key}>
                <span className="cap-label">{label}</span>
                <span className={`cap-value ${val === true ? 'is-ok' : val === false ? 'is-off' : ''}`}>
                  {val === true ? (
                    <>
                      <CheckCircle2 size={16} strokeWidth={1.5} />
                      <span>Enabled</span>
                    </>
                  ) : val === false ? (
                    <>
                      <XCircle size={16} strokeWidth={1.5} />
                      <span>Disabled</span>
                    </>
                  ) : (
                    <span>Unknown</span>
                  )}
                </span>
              </div>
            )
          })}
        </div>

        <JsonInspector data={health} title="Raw /api/health response" />
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Appearance</h2>
          <span className="meta-chip">Saved locally</span>
        </div>

        <div className="segmented-grid-3">
          {THEMES.map(item => (
            <button
              key={item.id}
              type="button"
              className={`segment-card ${theme === item.id ? 'is-selected' : ''}`}
              onClick={() => setTheme(item.id)}
            >
              <span className="segment-title">{item.label}</span>
              <span className="segment-hint">{item.desc}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title-row">
            <ShieldCheck size={16} strokeWidth={1.5} className="text-positive" />
            <h2 className="panel-title">Security boundary</h2>
          </div>
        </div>
        <p className="panel-desc">
          The browser only communicates with same-origin <code>/api/*</code> routes hosted on Vercel Functions. Secret values (<code>LOK_ADMIN_KEY</code>, GitHub tokens, Vercel tokens) are never bundled into Vite assets, never returned in API responses, and never persisted in <code>localStorage</code>. Admin actions require a signed <code>HttpOnly; SameSite=Strict</code> cookie issued after server-side verification.
        </p>
      </div>
    </div>
  )
}
