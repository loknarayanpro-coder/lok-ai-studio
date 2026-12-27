import { useEffect } from 'react'
import { RefreshCw } from 'lucide-react'
import { StudioProvider, useStudio } from './context/StudioContext.jsx'
import Sidebar from './components/Sidebar.jsx'
import Topbar from './components/Topbar.jsx'
import Notifications from './components/Notifications.jsx'
import BrandMark from './components/BrandMark.jsx'
import LoginPage from './pages/LoginPage.jsx'
import WorkspacePage from './pages/WorkspacePage.jsx'
import AgentBuilderPage from './pages/AgentBuilderPage.jsx'
import AssetsPage from './pages/AssetsPage.jsx'
import ProjectsPage from './pages/ProjectsPage.jsx'
import EditProjectPage from './pages/EditProjectPage.jsx'
import PreviewPage from './pages/PreviewPage.jsx'
import BuildMonitorPage from './pages/BuildMonitorPage.jsx'
import DeploymentsPage from './pages/DeploymentsPage.jsx'
import RepairCenterPage from './pages/RepairCenterPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'

const PAGE_MAP = {
  create: AgentBuilderPage,
  workspace: WorkspacePage,
  assets: AssetsPage,
  projects: ProjectsPage,
  edit: EditProjectPage,
  preview: PreviewPage,
  builds: BuildMonitorPage,
  deployments: DeploymentsPage,
  repair: RepairCenterPage,
  settings: SettingsPage
}

function AuthLoadingScreen() {
  return (
    <div className="auth-screen">
      <div className="auth-loading" role="status" aria-live="polite">
        <span className="brand-mark">
          <BrandMark />
        </span>
        <div className="auth-loading-row">
          <RefreshCw size={16} strokeWidth={1.5} className="is-spinning" />
          <span>Checking session</span>
        </div>
      </div>
    </div>
  )
}

function StudioGate() {
  const { authStatus, activeRoute, visitedRoutes } = useStudio()

  useEffect(() => {
    const active = document.activeElement
    if (active && typeof active.blur === 'function' && active.closest('.route-panel[hidden]')) {
      active.blur()
    }
  }, [activeRoute])

  // Never render the dashboard before authentication is verified
  if (authStatus === 'checking') {
    return (
      <>
        <AuthLoadingScreen />
        <Notifications />
      </>
    )
  }

  if (authStatus !== 'authenticated') {
    return (
      <>
        <LoginPage />
        <Notifications />
      </>
    )
  }

  return (
    <div className="app">
      <Sidebar />
      <div className="main">
        <Topbar />
        <main className="main-content">
          {Object.entries(PAGE_MAP).map(([id, PageComponent]) => {
            if (!visitedRoutes.includes(id)) return null
            const isActive = activeRoute === id
            return (
              <div
                key={id}
                className="route-panel"
                hidden={!isActive}
                aria-hidden={!isActive}
              >
                <PageComponent />
              </div>
            )
          })}
        </main>
      </div>
      <Notifications />
    </div>
  )
}

export default function App() {
  return (
    <StudioProvider>
      <StudioGate />
    </StudioProvider>
  )
}
