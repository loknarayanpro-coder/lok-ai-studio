import { StudioProvider, useStudio } from './context/StudioContext.jsx'
import Sidebar from './components/Sidebar.jsx'
import Topbar from './components/Topbar.jsx'
import Notifications from './components/Notifications.jsx'
import AdminAuthModal from './components/AdminAuthModal.jsx'
import WorkspacePage from './pages/WorkspacePage.jsx'
import CreateWebsitePage from './pages/CreateWebsitePage.jsx'
import ProjectsPage from './pages/ProjectsPage.jsx'
import EditProjectPage from './pages/EditProjectPage.jsx'
import BuildMonitorPage from './pages/BuildMonitorPage.jsx'
import DeploymentsPage from './pages/DeploymentsPage.jsx'
import RepairCenterPage from './pages/RepairCenterPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'

const PAGE_MAP = {
  workspace: WorkspacePage,
  create: CreateWebsitePage,
  projects: ProjectsPage,
  edit: EditProjectPage,
  builds: BuildMonitorPage,
  deployments: DeploymentsPage,
  repair: RepairCenterPage,
  settings: SettingsPage
}

function StudioShell() {
  const { activeRoute } = useStudio()
  const ActivePage = PAGE_MAP[activeRoute] || WorkspacePage

  return (
    <div className="app">
      <Sidebar />
      <div className="main">
        <Topbar />
        <main className="main-content">
          <ActivePage />
        </main>
      </div>
      <AdminAuthModal />
      <Notifications />
    </div>
  )
}

export default function App() {
  return (
    <StudioProvider>
      <StudioShell />
    </StudioProvider>
  )
}
