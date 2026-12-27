import { Github, Lock, LogOut, Menu, RefreshCw, Unlock } from 'lucide-react'
import { NAV_ROUTES, useStudio } from '../context/StudioContext.jsx'
import StatusBadge from './StatusBadge.jsx'

const REPO_URL = 'https://github.com/loknarayanpro-coder/lok-ai-studio'

export default function Topbar() {
  const {
    activeRoute,
    setMobileNavOpen,
    mobileNavOpen,
    workerReachable,
    healthLoading,
    refreshHealth,
    isAuthenticated,
    setAuthModalOpen,
    logoutAdmin
  } = useStudio()

  const current = NAV_ROUTES.find(r => r.id === activeRoute) || NAV_ROUTES[0]

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="icon-button mobile-menu"
          aria-label="Open navigation"
          aria-expanded={mobileNavOpen}
          onClick={() => setMobileNavOpen(true)}
        >
          <Menu size={16} strokeWidth={1.5} />
        </button>

        <div className="breadcrumb">
          <span>Studio</span>
          <span className="breadcrumb-sep" aria-hidden="true">/</span>
          <span className="breadcrumb-current">{current.label}</span>
        </div>
      </div>

      <div className="topbar-right">
        <StatusBadge
          tone={healthLoading ? 'muted' : workerReachable ? 'success' : 'danger'}
          label={healthLoading ? 'Checking' : workerReachable ? 'Online' : 'Offline'}
          mono
        />

        <button
          type="button"
          className="icon-button"
          aria-label="Refresh backend health"
          title="Refresh backend health"
          onClick={() => refreshHealth()}
          disabled={healthLoading}
        >
          <RefreshCw size={16} strokeWidth={1.5} className={healthLoading ? 'is-spinning' : ''} />
        </button>

        {isAuthenticated ? (
          <button
            type="button"
            className="btn-ghost btn-sm topbar-auth"
            onClick={logoutAdmin}
            title="End admin session"
          >
            <Unlock size={16} strokeWidth={1.5} />
            <span className="hide-xs">Admin active</span>
            <LogOut size={16} strokeWidth={1.5} className="hide-xs" />
          </button>
        ) : (
          <button
            type="button"
            className="btn-secondary btn-sm topbar-auth"
            onClick={() => setAuthModalOpen(true)}
          >
            <Lock size={16} strokeWidth={1.5} />
            <span className="hide-xs">Unlock admin</span>
          </button>
        )}

        <a
          className="icon-button"
          href={REPO_URL}
          target="_blank"
          rel="noreferrer"
          aria-label="View source on GitHub"
          title="View source on GitHub"
        >
          <Github size={16} strokeWidth={1.5} />
        </a>
      </div>
    </header>
  )
}
