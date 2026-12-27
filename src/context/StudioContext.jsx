import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api, setUnauthorizedHandler } from '../services/api.js'
import { createEmptyAgentProject } from '../utils/agentHelpers.js'
import { createInitialBuilderDraft } from '../utils/builderConfig.js'
import { readStorage, STORAGE_KEYS, writeStorage } from '../utils/storage.js'

const StudioContext = createContext(null)

export const NAV_ROUTES = [
  { id: 'create', label: 'AI Builder', path: '/' },
  { id: 'workspace', label: 'AI Chat', path: '/chat' },
  { id: 'projects', label: 'My Projects', path: '/projects' },
  { id: 'assets', label: 'Asset Library', path: '/assets' },
  { id: 'preview', label: 'Preview & QA', path: '/preview' },
  { id: 'builds', label: 'Build Monitor', path: '/builds' },
  { id: 'deployments', label: 'Deployments', path: '/deployments' },
  { id: 'repair', label: 'AI Repair Center', path: '/repair' },
  { id: 'edit', label: 'Manual Edit', path: '/edit' },
  { id: 'settings', label: 'Settings', path: '/settings' }
]

function routeFromPath(pathname) {
  if (pathname === '/create') return 'create'
  const match = NAV_ROUTES.find(r => r.path === pathname)
  return match ? match.id : 'create'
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

  // Non-secret persistent Website Builder draft + undo/redo stack
  const [builderDraft, setBuilderDraft] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.builderDraft, null)
    if (saved && typeof saved === 'object' && Array.isArray(saved.pages)) {
      return { ...createInitialBuilderDraft(), ...saved }
    }
    return createInitialBuilderDraft()
  })
  const [builderStep, setBuilderStep] = useState(() => {
    const saved = Number(readStorage(STORAGE_KEYS.builderStep, 1))
    return saved >= 1 && saved <= 8 ? saved : 1
  })
  const [builderUndoStack, setBuilderUndoStack] = useState([])
  const [builderRedoStack, setBuilderRedoStack] = useState([])
  const [builderSaveStatus, setBuilderSaveStatus] = useState('saved')

  // Track which routes have been visited so they stay mounted (zero refresh/state loss!)
  const [visitedRoutes, setVisitedRoutes] = useState(() => [routeFromPath(window.location.pathname)])

  // Isolated multi-project Agent Builder memory
  const [agentProjects, setAgentProjects] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.agentProjects, [])
    if (Array.isArray(saved) && saved.length > 0) return saved
    return [createEmptyAgentProject()]
  })
  const [activeAgentProjectId, setActiveAgentProjectId] = useState(() => {
    const savedId = readStorage(STORAGE_KEYS.activeAgentProjectId, '')
    return savedId || ''
  })

  // Ensure activeAgentProjectId always points to a valid project
  const effectiveActiveProjectId = useMemo(() => {
    if (agentProjects.some(p => p.id === activeAgentProjectId)) return activeAgentProjectId
    return agentProjects[0]?.id || ''
  }, [agentProjects, activeAgentProjectId])

  const activeAgentProject = useMemo(
    () => agentProjects.find(p => p.id === effectiveActiveProjectId) || agentProjects[0],
    [agentProjects, effectiveActiveProjectId]
  )

  useEffect(() => {
    const compact = agentProjects.slice(0, 30).map(p => ({
      ...p,
      messages: (p.messages || []).slice(-60).map(m => ({
        ...m,
        // Keep metadata; drop huge inline image dataUrls if needed
        assets: (m.assets || []).map(({ dataUrl, base64, svgText, ...rest }) => rest)
      })),
      assets: (p.assets || []).map(({ base64, svgText, ...rest }) =>
        rest.dataUrl && rest.dataUrl.length > 100000 ? { ...rest, dataUrl: '' } : rest
      )
    }))
    try {
      window.localStorage.setItem(STORAGE_KEYS.agentProjects, JSON.stringify(compact))
    } catch {
      const ultraCompact = compact.map(p => ({ ...p, assets: [] }))
      writeStorage(STORAGE_KEYS.agentProjects, ultraCompact)
    }
  }, [agentProjects])

  useEffect(() => {
    if (effectiveActiveProjectId) {
      writeStorage(STORAGE_KEYS.activeAgentProjectId, effectiveActiveProjectId)
    }
  }, [effectiveActiveProjectId])

  const createAgentProject = useCallback((overrides = {}) => {
    const hasOverrides = Object.keys(overrides).length > 0
    if (!hasOverrides) {
      const existingEmpty = agentProjects.find(
        p => !p.repo && (p.messages || []).length === 0 && p.name === 'Untitled project'
      )
      if (existingEmpty) {
        setActiveAgentProjectId(existingEmpty.id)
        return existingEmpty
      }
    }
    const fresh = createEmptyAgentProject(overrides)
    setAgentProjects(prev => [fresh, ...prev].slice(0, 30))
    setActiveAgentProjectId(fresh.id)
    return fresh
  }, [agentProjects])

  const updateAgentProject = useCallback((projectId, updater) => {
    setAgentProjects(prev =>
      prev.map(p => {
        if (p.id !== projectId) return p
        const next = typeof updater === 'function' ? updater(p) : { ...p, ...updater }
        return { ...next, updatedAt: new Date().toISOString() }
      })
    )
  }, [])

  const selectAgentProject = useCallback((projectId) => {
    setActiveAgentProjectId(projectId)
  }, [])

  const removeAgentProject = useCallback((projectId) => {
    setAgentProjects(prev => {
      const filtered = prev.filter(p => p.id !== projectId)
      if (filtered.length === 0) {
        const fresh = createEmptyAgentProject()
        setActiveAgentProjectId(fresh.id)
        return [fresh]
      }
      if (effectiveActiveProjectId === projectId) {
        setActiveAgentProjectId(filtered[0].id)
      }
      return filtered
    })
  }, [effectiveActiveProjectId])

  const navigate = useCallback((routeId) => {
    const target = NAV_ROUTES.find(r => r.id === routeId) || NAV_ROUTES[0]
    setActiveRoute(target.id)
    setVisitedRoutes(prev => (prev.includes(target.id) ? prev : [...prev, target.id]))
    setMobileNavOpen(false)
    if (window.location.pathname !== target.path) {
      window.history.pushState({}, '', target.path)
    }
  }, [])

  const openRepoInAgent = useCallback((repoFullName, vercelProject = '', repoUrl = '') => {
    const cleanRepo = (repoFullName || '').trim()
    if (!cleanRepo) return
    const existing = agentProjects.find(
      p => p.repo && p.repo.toLowerCase() === cleanRepo.toLowerCase()
    )
    if (existing) {
      setActiveAgentProjectId(existing.id)
    } else {
      const shortName = cleanRepo.includes('/') ? cleanRepo.split('/')[1] : cleanRepo
      const fresh = createEmptyAgentProject({
        name: shortName,
        repo: cleanRepo,
        vercelProject: vercelProject || shortName,
        repoUrl: repoUrl || (cleanRepo.includes('/') ? `https://github.com/${cleanRepo}` : '')
      })
      setAgentProjects(prev => [fresh, ...prev].slice(0, 30))
      setActiveAgentProjectId(fresh.id)
    }
    setSelectedRepo(cleanRepo)
    if (vercelProject) setSelectedVercelProject(vercelProject)
    navigate('create')
  }, [agentProjects, navigate])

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

  useEffect(() => {
    const onPopState = () => {
      const next = routeFromPath(window.location.pathname)
      setActiveRoute(next)
      setVisitedRoutes(prev => (prev.includes(next) ? prev : [...prev, next]))
    }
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

  useEffect(() => {
    setBuilderSaveStatus('saving')
    const timer = setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEYS.builderDraft, JSON.stringify(builderDraft))
      } catch {
        // Strip oversized inline upload dataUrls if storage quota reached
        const compact = {
          ...builderDraft,
          images: (builderDraft.images || []).map(img =>
            img.isUpload && img.dataUrl?.length > 120000 ? { ...img, dataUrl: '' } : img
          )
        }
        writeStorage(STORAGE_KEYS.builderDraft, compact)
      }
      writeStorage(STORAGE_KEYS.builderStep, builderStep)
      setBuilderSaveStatus('saved')
    }, 250)
    return () => clearTimeout(timer)
  }, [builderDraft, builderStep])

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
    setActiveRoute('create')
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

  const updateBuilderDraft = useCallback((updater, { recordHistory = true } = {}) => {
    setBuilderDraft(prev => {
      const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }
      if (recordHistory) {
        setBuilderUndoStack(stack => [...stack.slice(-29), prev])
        setBuilderRedoStack([])
      }
      return next
    })
  }, [])

  const builderUndo = useCallback(() => {
    setBuilderUndoStack(stack => {
      if (stack.length === 0) return stack
      const previous = stack[stack.length - 1]
      setBuilderDraft(curr => {
        setBuilderRedoStack(r => [...r.slice(-29), curr])
        return previous
      })
      return stack.slice(0, -1)
    })
  }, [])

  const builderRedo = useCallback(() => {
    setBuilderRedoStack(stack => {
      if (stack.length === 0) return stack
      const nextState = stack[stack.length - 1]
      setBuilderDraft(curr => {
        setBuilderUndoStack(u => [...u.slice(-29), curr])
        return nextState
      })
      return stack.slice(0, -1)
    })
  }, [])

  const resetBuilderProject = useCallback(() => {
    setBuilderDraft(createInitialBuilderDraft())
    setBuilderStep(1)
    setBuilderUndoStack([])
    setBuilderRedoStack([])
    setLastGenerationResult(null)
    notify('Started a new website project.', 'info', 'New project')
  }, [notify])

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
    builderDraft,
    updateBuilderDraft,
    builderStep,
    setBuilderStep,
    builderUndo,
    builderRedo,
    canUndo: builderUndoStack.length > 0,
    canRedo: builderRedoStack.length > 0,
    builderSaveStatus,
    resetBuilderProject,
    agentProjects,
    activeAgentProject,
    activeAgentProjectId: effectiveActiveProjectId,
    createAgentProject,
    updateAgentProject,
    selectAgentProject,
    removeAgentProject,
    openRepoInAgent,
    visitedRoutes,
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
    builderDraft, updateBuilderDraft, builderStep,
    builderUndo, builderRedo, builderUndoStack.length, builderRedoStack.length,
    builderSaveStatus, resetBuilderProject,
    agentProjects, activeAgentProject, effectiveActiveProjectId,
    createAgentProject, updateAgentProject, selectAgentProject,
    removeAgentProject, openRepoInAgent, visitedRoutes,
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
