import { useEffect } from 'react'
import {
  Activity,
  Eye,
  FolderGit2,
  GitCommitHorizontal,
  Globe,
  Image,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Rocket,
  Settings,
  Wrench,
  X
} from 'lucide-react'
import { useStudio } from '../context/StudioContext.jsx'
import BrandMark from './BrandMark.jsx'

const GROUPS = [
  {
    label: 'Build',
    items: [
      { id: 'workspace', label: 'AI Workspace', icon: MessageSquare },
      { id: 'create', label: 'Website Builder', icon: Globe },
      { id: 'assets', label: 'Asset Library', icon: Image },
      { id: 'projects', label: 'My Projects', icon: FolderGit2 },
      { id: 'edit', label: 'Edit Existing Project', icon: GitCommitHorizontal }
    ]
  },
  {
    label: 'Operations',
    items: [
      { id: 'preview', label: 'Preview & QA', icon: Eye },
      { id: 'builds', label: 'Build Monitor', icon: Activity },
      { id: 'deployments', label: 'Deployments', icon: Rocket },
      { id: 'repair', label: 'AI Repair Center', icon: Wrench }
    ]
  }
]

export default function Sidebar() {
  const {
    activeRoute,
    navigate,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    workerReachable,
    healthLoading,
    isAuthenticated
  } = useStudio()

  useEffect(() => {
    if (!mobileNavOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileNavOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mobileNavOpen, setMobileNavOpen])

  const statusTone = healthLoading ? 'muted' : workerReachable ? 'online' : 'error'
  const statusText = healthLoading
    ? 'Checking backend'
    : workerReachable
      ? 'Worker online'
      : 'Worker unreachable'

  return (
    <>
      {mobileNavOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <aside
        className={`sidebar ${sidebarCollapsed ? 'is-collapsed' : ''} ${mobileNavOpen ? 'is-open' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="sidebar-header">
          <button
            type="button"
            className="brand"
            onClick={() => navigate('workspace')}
            title="LOK AI Studio"
          >
            <span className="brand-mark">
              <BrandMark />
            </span>
            {!sidebarCollapsed && (
              <span className="brand-name">
                <span className="brand-title">LOK AI</span>
                <span className="brand-subtitle">Studio</span>
              </span>
            )}
          </button>

          <button
            type="button"
            className="icon-button desktop-collapse"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setSidebarCollapsed(prev => !prev)}
          >
            {sidebarCollapsed
              ? <PanelLeftOpen size={16} strokeWidth={1.5} />
              : <PanelLeftClose size={16} strokeWidth={1.5} />}
          </button>

          <button
            type="button"
            className="icon-button mobile-close"
            aria-label="Close navigation"
            onClick={() => setMobileNavOpen(false)}
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Workspace sections">
          {GROUPS.map(group => (
            <div className="nav-group" key={group.label}>
              {!sidebarCollapsed && <div className="nav-label">{group.label}</div>}
              {group.items.map(({ id, label, icon: Icon }) => {
                const isActive = activeRoute === id
                return (
                  <button
                    key={id}
                    type="button"
                    className={`nav-item ${isActive ? 'is-active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                    title={sidebarCollapsed ? label : undefined}
                    onClick={() => navigate(id)}
                  >
                    <span className="nav-icon" aria-hidden="true">
                      <Icon size={16} strokeWidth={1.5} />
                    </span>
                    {!sidebarCollapsed && <span className="nav-text">{label}</span>}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className={`sidebar-status is-${statusTone}`} title={statusText}>
            <span className="status-dot" aria-hidden="true" />
            {!sidebarCollapsed && <span className="status-label">{statusText}</span>}
          </div>

          <button
            type="button"
            className={`nav-item ${activeRoute === 'settings' ? 'is-active' : ''}`}
            aria-current={activeRoute === 'settings' ? 'page' : undefined}
            title={sidebarCollapsed ? 'Settings' : undefined}
            onClick={() => navigate('settings')}
          >
            <span className="nav-icon" aria-hidden="true">
              <Settings size={16} strokeWidth={1.5} />
            </span>
            {!sidebarCollapsed && <span className="nav-text">Settings</span>}
          </button>

          <div className="profile" title="LOK Workspace">
            <span className="avatar" aria-hidden="true">L</span>
            {!sidebarCollapsed && (
              <span className="profile-meta">
                <span className="profile-name">LOK Workspace</span>
                <span className="profile-plan">
                  {isAuthenticated ? 'Authenticated' : 'Signed out'}
                </span>
              </span>
            )}
          </div>
        </div>
      </aside>
    </>
  )
}
