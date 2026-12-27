import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api, setUnauthorizedHandler } from '../services/api.js'
import { readStorage, STORAGE_KEYS, writeStorage } from '../utils/storage.js'

const StudioContext = createContext(null)

export const NAV_ROUTES = [
  { id: 'workspace', label: 'AI Workspace', path: '/' },
  { id: 'create', label: 'Create Website', path: '/create' },
  { id: 'assets', label: 'Asset Library', path: '/assets' },
  { id: 'projects', label: 'My Projects', path: '/projects' },
  { id: 'edit', label: 'Edit Existing Project', path: '/edit' },
  { id: 'preview', label: 'Preview & QA', path: '/preview' },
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

  // Auth gate state: NEVER default to authenticated
  const [authStatus, setAuthStatus] = useState('checking') // 'checking' | 'authenticated' | 'unauthenticated'
  const [sessionInfo, setSessionInfo] = useState(null)
  const [authNotice, setAuthNotice] = useState('')
  const [authCheckError, setAuthCheckError] = useState('')

  // Backend health
  const [health, setHealth] = useState(null)
  const [healthLoading, setHealthLoading] = useState(false)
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

  // Real latest responses cached in memory (cleared on logout/expiry)
  const [lastBuildResult, setLastBuildResult] = useState(null)
  const [lastDeploymentResult, setLastDeploymentResult] = useState(null)
  const [lastGenerationResult, setLastGenerationResult] = useState(null)
  const [lastEditResult, setLastEditResult] = useState(null)

  // Non-secret staged media library (organized per project) & edit history
  const [stagedAssets, setStagedAssets] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.stagedAssets, [])
    return Array.isArray(saved) ? saved : []
  })
  const [stagedVideos, setStagedVideos] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.stagedVideos, [])
    return Array.isArray(saved) ? saved : []
  })
  const [editHistory, setEditHistory] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.editHistory, [])
    return Array.isArray(saved) ? saved : []
  })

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

  const clearCachedResults = useCallback(() => {
    setHealth(null)
    setHealthError(null)
    setLastBuildResult(null)
    setLastDeploymentResult(null)
    setLastGenerationResult(null)
    setLastEditResult(null)
    setAuthModalOpen(false)
  }, [])

  const handleSessionExpired = useCallback((msg) => {
    clearCachedResults()
    setAuthStatus('unauthenticated')
    setAuthNotice(msg || 'Your session expired. Please sign in again.')
  }, [clearCachedResults])

  useEffect(() => {
    setUnauthorizedHandler(handleSessionExpired)
    return () => setUnauthorizedHandler(null)
  }, [handleSessionExpired])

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

  useEffect(() => {
    // Store metadata safely; strip oversized preview strings if quota exceeded
    try {
      window.localStorage.setItem(STORAGE_KEYS.stagedAssets, JSON.stringify(stagedAssets))
    } catch {
      const compact = stagedAssets.map(({ dataUrl, ...rest }) => ({ ...rest, previewExpired: true }))
      writeStorage(STORAGE_KEYS.stagedAssets, compact)
    }
  }, [stagedAssets])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.stagedVideos, stagedVideos)
  }, [stagedVideos])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.editHistory, editHistory.slice(0, 40))
  }, [editHistory])

  const checkSession = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setAuthStatus('checking')
      setAuthCheckError('')
    }
    try {
      const data = await api.getSession()
      setSessionInfo(data)
      if (data?.authenticated === true) {
        setAuthStatus('authenticated')
        setAuthNotice('')
      } else {
        if (silent) {
          clearCachedResults()
          setAuthNotice('Your session expired. Please sign in again.')
        }
        setAuthStatus('unauthenticated')
      }
      return data
    } catch (err) {
      if (!silent) {
        setAuthCheckError(err.message || 'Unable to verify authentication status.')
        setAuthStatus('unauthenticated')
      }
      return null
    }
  }, [clearCachedResults])

  // Check session immediately on startup before rendering dashboard
  useEffect(() => {
    checkSession({ silent: false })
  }, [checkSession])

  // Re-verify session on tab focus / visibility return to catch expired cookies or cross-tab logout
  useEffect(() => {
    if (authStatus !== 'authenticated') return
    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        checkSession({ silent: true })
      }
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [authStatus, checkSession])

  const refreshHealth = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setHealthLoading(true)
    setHealthError(null)
    try {
      const data = await api.getHealth()
      setHealth(data)
      if (!data.worker_reachable) {
        setHealthError('Worker did not respond with a healthy status.')
      }
      if (data.auth) {
        setSessionInfo(data.auth)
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

  // Only load dashboard health after authentication is confirmed
  useEffect(() => {
    if (authStatus === 'authenticated') {
      refreshHealth()
    }
  }, [authStatus, refreshHealth])

  const loginAdmin = useCallback(async (password) => {
    await api.login(password)
    const session = await api.getSession()
    setSessionInfo(session)
    if (!session?.authenticated) {
      throw new Error('Login succeeded but session cookie was not persisted. Check HTTPS settings.')
    }
    setAuthNotice('')
    setAuthCheckError('')
    setAuthStatus('authenticated')
    setAuthModalOpen(false)
    notify('Signed in to LOK AI Studio.', 'success', 'Authenticated')
  }, [notify])

  const logoutAdmin = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      // Clear local state regardless
    }
    clearCachedResults()
    setSessionInfo(prev => (prev ? { ...prev, authenticated: false } : prev))
    setAuthNotice('')
    setAuthStatus('unauthenticated')
    setActiveRoute('workspace')
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/')
    }
    notify('Signed out.', 'info', 'Session ended')
  }, [clearCachedResults, notify])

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

  const upsertStagedAsset = useCallback((asset) => {
    setStagedAssets(prev => {
      const idx = prev.findIndex(
        a => a.projectKey === asset.projectKey && a.filename === asset.filename
      )
      if (idx !== -1) {
        const next = [...prev]
        next[idx] = { ...prev[idx], ...asset }
        return next
      }
      return [asset, ...prev]
    })
  }, [])

  const removeStagedAsset = useCallback((id) => {
    setStagedAssets(prev => prev.filter(a => a.id !== id))
  }, [])

  const addStagedVideo = useCallback((video) => {
    setStagedVideos(prev => [video, ...prev])
  }, [])

  const removeStagedVideo = useCallback((id) => {
    setStagedVideos(prev => prev.filter(v => v.id !== id))
  }, [])

  const addEditHistoryEntry = useCallback((entry) => {
    setEditHistory(prev => [entry, ...prev].slice(0, 40))
  }, [])

  const value = useMemo(() => ({
    activeRoute,
    navigate,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    theme,
    setTheme: setThemeState,
    authStatus,
    sessionInfo,
    authNotice,
    authCheckError,
    recheckSession: () => checkSession({ silent: false }),
    health,
    healthLoading,
    healthError,
    refreshHealth,
    isAuthenticated: authStatus === 'authenticated',
    adminKeyConfigured: Boolean(sessionInfo?.admin_key_configured ?? health?.auth?.admin_key_configured),
    studioPasswordConfigured: Boolean(
      sessionInfo?.studio_password_configured ?? health?.auth?.studio_password_configured
    ),
    authMode: sessionInfo?.mode || health?.auth?.mode || 'unconfigured',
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
    stagedAssets,
    upsertStagedAsset,
    removeStagedAsset,
    stagedVideos,
    addStagedVideo,
    removeStagedVideo,
    editHistory,
    addEditHistoryEntry,
    notifications,
    notify,
    dismissNotification
  }), [
    activeRoute, navigate, sidebarCollapsed, mobileNavOpen, theme,
    authStatus, sessionInfo, authNotice, authCheckError, checkSession,
    health, healthLoading, healthError, refreshHealth,
    authModalOpen, loginAdmin, logoutAdmin,
    trackedProjects, addTrackedProject, removeTrackedProject,
    selectedRepo, selectedVercelProject, openProjectIn,
    lastBuildResult, lastDeploymentResult, lastGenerationResult, lastEditResult,
    stagedAssets, upsertStagedAsset, removeStagedAsset,
    stagedVideos, addStagedVideo, removeStagedVideo,
    editHistory, addEditHistoryEntry,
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
