import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../services/api.js'
import { readStorage, STORAGE_KEYS, writeStorage } from '../utils/storage.js'

const StudioContext = createContext(null)

export const NAV_ROUTES = [
  { id: 'workspace', label: 'AI Workspace', path: '/' },
  { id: 'create', label: 'Create Website', path: '/create' },
  { id: 'projects', label: 'My Projects', path: '/projects' },
  { id: 'edit', label: 'Edit Existing Project', path: '/edit' },
  { id: 'builds', label: 'Build Monitor', path: '/builds' },
  { id: 'deployments', label: 'Deployments', path: '/deployments' },
  { id: 'repair', label: 'AI Repair Center', path: '/repair' },
  { id: 'settings', label: 'Settings', path: '/settings' }
]

function routeFromPath(pathname) {
  const match = NAV_ROUTES.find(r => r.path === pathname)
  return match ? match.id : 'workspace'
}

export function StudioProvider({ children }) {
  const [activeRoute, setActiveRoute] = useState(() => routeFromPath(window.location.pathname))
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    Boolean(readStorage(STORAGE_KEYS.sidebarCollapsed, false))
  )
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [theme, setThemeState] = useState(() => readStorage(STORAGE_KEYS.theme, 'graphite'))

  // Backend health & auth session
  const [health, setHealth] = useState(null)
  const [healthLoading, setHealthLoading] = useState(true)
  const [healthError, setHealthError] = useState(null)
  const [authModalOpen, setAuthModalOpen] = useState(false)

  // Non-secret user-managed repo tracker (never fake pre-populated repos)
  const [trackedProjects, setTrackedProjects] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.trackedProjects, [])
    return Array.isArray(saved) ? saved : []
  })

  // Selected project context shared across pages
  const [selectedRepo, setSelectedRepo] = useState('')
  const [selectedVercelProject, setSelectedVercelProject] = useState('')

  // Real latest responses cached in memory for cross-page inspection
  const [lastBuildResult, setLastBuildResult] = useState(null)
  const [lastDeploymentResult, setLastDeploymentResult] = useState(null)
  const [lastGenerationResult, setLastGenerationResult] = useState(null)
  const [lastEditResult, setLastEditResult] = useState(null)

  // Notifications
  const [notifications, setNotifications] = useState([])
  const notifCounter = useRef(0)

  const notify = useCallback((message, tone = 'info', title = '') => {
    const id = ++notifCounter.current
    const item = { id, message, tone, title, createdAt: new Date().toISOString() }
    setNotifications(prev => [...prev.slice(-4), item])
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id))
    }, tone === 'error' ? 7000 : 4500)
  }, [])

  const dismissNotification = useCallback(id => {
    setNotifications(prev => prev.filter(n => n.id !== id))
  }, [])

  const navigate = useCallback((routeId) => {
    const target = NAV_ROUTES.find(r => r.id === routeId) || NAV_ROUTES[0]
    setActiveRoute(target.id)
    setMobileNavOpen(false)
    if (window.location.pathname !== target.path) {
      window.history.pushState({}, '', target.path)
    }
  }, [])

  useEffect(() => {
    const onPopState = () => setActiveRoute(routeFromPath(window.location.pathname))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    writeStorage(STORAGE_KEYS.theme, theme)
  }, [theme])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.sidebarCollapsed, sidebarCollapsed)
  }, [sidebarCollapsed])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.trackedProjects, trackedProjects)
  }, [trackedProjects])

  const refreshHealth = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setHealthLoading(true)
    setHealthError(null)
    try {
      const data = await api.getHealth()
      setHealth(data)
      if (!data.worker_reachable) {
        setHealthError('Worker did not respond with a healthy status.')
      }
      return data
    } catch (err) {
      setHealthError(err.message || 'Unable to check backend health.')
      setHealth(null)
      return null
    } finally {
      setHealthLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshHealth()
  }, [refreshHealth])

  const loginAdmin = useCallback(async (passphrase) => {
    await api.login(passphrase)
    await refreshHealth({ silent: true })
    setAuthModalOpen(false)
    notify('Admin session unlocked for 12 hours.', 'success', 'Authenticated')
  }, [refreshHealth, notify])

  const logoutAdmin = useCallback(async () => {
    await api.logout()
    await refreshHealth({ silent: true })
    notify('Admin session ended.', 'info', 'Signed out')
  }, [refreshHealth, notify])

  const addTrackedProject = useCallback(({ repo, vercelProject = '', githubUrl = '', liveUrl = '' }) => {
    const cleanRepo = repo.trim()
    if (!cleanRepo) return
    setTrackedProjects(prev => {
      const exists = prev.some(p => p.repo.toLowerCase() === cleanRepo.toLowerCase())
      if (exists) {
        return prev.map(p =>
          p.repo.toLowerCase() === cleanRepo.toLowerCase()
            ? {
                ...p,
                vercelProject: vercelProject.trim() || p.vercelProject,
                githubUrl: githubUrl || p.githubUrl,
                liveUrl: liveUrl || p.liveUrl,
                updatedAt: new Date().toISOString()
              }
            : p
        )
      }
      return [
        {
          repo: cleanRepo,
          vercelProject: vercelProject.trim() || cleanRepo.split('/').pop(),
          githubUrl: githubUrl || '',
          liveUrl: liveUrl || '',
          addedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        ...prev
      ]
    })
  }, [])

  const removeTrackedProject = useCallback((repo) => {
    setTrackedProjects(prev => prev.filter(p => p.repo !== repo))
  }, [])

  const openProjectIn = useCallback((routeId, repo, vercelProject) => {
    if (repo) setSelectedRepo(repo)
    if (vercelProject) setSelectedVercelProject(vercelProject)
    navigate(routeId)
  }, [navigate])

  const value = useMemo(() => ({
    activeRoute,
    navigate,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    theme,
    setTheme: setThemeState,
    health,
    healthLoading,
    healthError,
    refreshHealth,
    isAuthenticated: Boolean(health?.auth?.authenticated),
    adminKeyConfigured: Boolean(health?.auth?.admin_key_configured),
    authMode: health?.auth?.mode || 'unconfigured',
    modelName: health?.worker?.model || '@cf/google/gemma-4-26b-a4b-it',
    workerReachable: Boolean(health?.worker_reachable),
    authModalOpen,
    setAuthModalOpen,
    loginAdmin,
    logoutAdmin,
    trackedProjects,
    addTrackedProject,
    removeTrackedProject,
    selectedRepo,
    setSelectedRepo,
    selectedVercelProject,
    setSelectedVercelProject,
    openProjectIn,
    lastBuildResult,
    setLastBuildResult,
    lastDeploymentResult,
    setLastDeploymentResult,
    lastGenerationResult,
    setLastGenerationResult,
    lastEditResult,
    setLastEditResult,
    notifications,
    notify,
    dismissNotification
  }), [
    activeRoute, navigate, sidebarCollapsed, mobileNavOpen, theme,
    health, healthLoading, healthError, refreshHealth,
    authModalOpen, loginAdmin, logoutAdmin,
    trackedProjects, addTrackedProject, removeTrackedProject,
    selectedRepo, selectedVercelProject, openProjectIn,
    lastBuildResult, lastDeploymentResult, lastGenerationResult, lastEditResult,
    notifications, notify, dismissNotification
  ])

  return (
    <StudioContext.Provider value={value}>
      {children}
    </StudioContext.Provider>
  )
}

export function useStudio() {
  const ctx = useContext(StudioContext)
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider')
  return ctx
}
