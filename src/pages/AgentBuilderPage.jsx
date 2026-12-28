import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Activity,
  AlertCircle,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FolderGit2,
  GitBranch,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Monitor,
  Paperclip,
  Plus,
  RefreshCw,
  Rocket,
  Smartphone,
  Square,
  Tablet,
  Terminal,
  Trash2,
  X
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import JsonInspector from '../components/JsonInspector.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import {
  auditGeneratedFiles,
  buildInstantHtmlPreview,
  compileAgentEditPrompt,
  compileAgentGenerationPrompt,
  deriveProjectSlug,
  EXAMPLE_PROMPTS,
  extractImageSearchQuery,
  formatAgentToolCall,
  humanizeAgentError,
  JOB_STAGE_SEQUENCE,
  mapJobStatusToStages,
  TERMINAL_JOB_STATUSES
} from '../utils/agentHelpers.js'
import {
  deriveRepairState,
  extractBuildInfo,
  extractDeploymentInfo,
  extractRepoUrl,
  firstValue,
  formatDateTime,
  isTerminalBuildStatus,
  isTerminalDeploymentStatus,
  normalizeFilesList,
  safeUrl
} from '../utils/format.js'
import {
  formatFileSize,
  readFileAsDataUrl,
  readFileAsText,
  sanitizeFilename,
  sanitizeSvg,
  validateImageFile
} from '../utils/media.js'

const STAGE_LABELS = JOB_STAGE_SEQUENCE

const MAX_POLL_CYCLES = 10
const POLL_INTERVAL_MS = 8000
const MAX_JOB_STEPS = 45

function formatElapsed(sec) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function makeMsgId(prefix = 'msg') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
}

function base64FromDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return ''
  const idx = dataUrl.indexOf(',')
  return idx >= 0 ? dataUrl.slice(idx + 1) : ''
}

function mergeProjectFiles(existing = [], incoming = [], action = 'created') {
  const map = new Map()
  for (const item of existing) {
    if (typeof item === 'string') {
      map.set(item, { path: item, action: 'created' })
    } else if (item?.path) {
      map.set(item.path, item)
    }
  }
  const now = new Date().toISOString()
  for (const file of incoming) {
    const path = typeof file === 'string' ? file : file?.path
    if (!path) continue
    map.set(path, {
      path,
      action: map.has(path) ? 'updated' : action,
      updatedAt: now
    })
  }
  return Array.from(map.values())
}

function buildStageStates(stageState) {
  if (!stageState) return null
  return STAGE_LABELS.map(stage => ({
    ...stage,
    status: stageState[stage.id] || 'pending'
  }))
}

export default function AgentBuilderPage() {
  const {
    agentProjects,
    activeAgentProject,
    createAgentProject,
    updateAgentProject,
    selectAgentProject,
    removeAgentProject,
    addTrackedProject,
    openProjectIn,
    health,
    notify
  } = useStudio()

  const project = activeAgentProject
  const projectId = project?.id || ''

  const [prompt, setPrompt] = useState('')
  const [pendingAttachments, setPendingAttachments] = useState([])
  const [runningProjectId, setRunningProjectId] = useState('')
  const [runningLabel, setRunningLabel] = useState('')
  const [elapsedSec, setElapsedSec] = useState(0)

  // Right pane UI state
  const [rightTab, setRightTab] = useState('preview') // 'preview' | 'code' | 'files' | 'history'
  const [viewport, setViewport] = useState('desktop') // 'desktop' | 'tablet' | 'mobile'
  const [iframeKey, setIframeKey] = useState(0)
  const [mobilePane, setMobilePane] = useState('chat') // 'chat' | 'preview'

  // Live D1 code viewer & instant preview state
  const [jobFiles, setJobFiles] = useState([])
  const [jobFilesLoading, setJobFilesLoading] = useState(false)
  const [selectedCodePath, setSelectedCodePath] = useState('')
  const [codeCopied, setCodeCopied] = useState(false)

  // Status refresh state
  const [checkingStatus, setCheckingStatus] = useState(false)

  // Modals (portaled to document.body)
  const [repoPickerOpen, setRepoPickerOpen] = useState(false)
  const [repoList, setRepoList] = useState([])
  const [repoListLoading, setRepoListLoading] = useState(false)
  const [repoListError, setRepoListError] = useState('')
  const [repoQuery, setRepoQuery] = useState('')
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)

  const fileInputRef = useRef(null)
  const textareaRef = useRef(null)
  const messagesEndRef = useRef(null)
  const abortRef = useRef(null)
  const pollTimerRef = useRef(null)
  const timerRef = useRef(null)
  const mountedRef = useRef(true)
  const resumedJobsRef = useRef(new Set())
  const activeJobIdRef = useRef('')

  const isRunning = Boolean(runningProjectId && runningProjectId === projectId)
  const isAnyRunning = Boolean(runningProjectId)
  const hasMessages = (project?.messages || []).length > 0
  const isWorkspaceActive = hasMessages || Boolean(project?.repo)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (abortRef.current) abortRef.current.abort()
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current)
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  // Auto-scroll chat timeline on new messages
  useEffect(() => {
    if (isWorkspaceActive && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [project?.messages?.length, isWorkspaceActive])

  // Keep elapsed timer ticking during active request
  useEffect(() => {
    if (!isAnyRunning) {
      if (timerRef.current) clearInterval(timerRef.current)
      setElapsedSec(0)
      return
    }
    const startedAt = Date.now()
    setElapsedSec(0)
    timerRef.current = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000))
    }, 1000)
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [isAnyRunning])

  // Clear pending attachments & code cache when switching projects so contexts never mix
  useEffect(() => {
    setPendingAttachments([])
    setPrompt('')
    setJobFiles([])
    setSelectedCodePath('')
  }, [projectId])

  const latestJobId = useMemo(() => {
    if (project?.activeJobId) return project.activeJobId
    const msgs = project?.messages || []
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i]?.jobId) return msgs[i].jobId
    }
    const hist = project?.buildHistory || []
    const withJob = hist.find(h => h?.jobId)
    return withJob?.jobId || ''
  }, [project?.activeJobId, project?.messages, project?.buildHistory])

  const loadJobFiles = useCallback(async (targetJobId) => {
    if (!targetJobId) return []
    setJobFilesLoading(true)
    try {
      const data = await api.getJob(targetJobId, true)
      const list = Array.isArray(data?.files) ? data.files : []
      setJobFiles(list)
      if (list.length > 0) {
        setSelectedCodePath(prev => (list.some(f => f.path === prev) ? prev : list[0].path))
      }
      return list
    } catch {
      return []
    } finally {
      setJobFilesLoading(false)
    }
  }, [])

  // Auto-load real generated file contents from D1 whenever a job has files
  const latestFilesCount = useMemo(() => {
    const msgs = project?.messages || []
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (Array.isArray(msgs[i]?.files) && msgs[i].files.length > 0) {
        return msgs[i].files.length
      }
    }
    return 0
  }, [project?.messages])

  // Auto-hydrate latest D1 job for an opened repo across devices/browsers
  const hydratedReposRef = useRef(new Set())
  useEffect(() => {
    if (!project?.repo || latestJobId || hydratedReposRef.current.has(project.id)) return
    hydratedReposRef.current.add(project.id)
    api.listJobs()
      .then(data => {
        const list = Array.isArray(data?.jobs) ? data.jobs : []
        const match = list.find(j => j.repo && j.repo.toLowerCase() === project.repo.toLowerCase())
        if (!match || !mountedRef.current) return
        const msgId = makeMsgId('ast')
        updateAgentProject(project.id, curr => {
          if ((curr.messages || []).some(m => m.jobId === match.job_id)) return curr
          return {
            ...curr,
            messages: [
              ...(curr.messages || []),
              {
                id: msgId,
                role: 'assistant',
                jobId: match.job_id,
                jobStatus: match.status,
                progress: Number(match.progress || 0),
                status: match.status === 'completed' ? 'done' : match.status === 'failed' ? 'error' : 'paused',
                mode: match.type === 'update' ? 'edit' : 'generate',
                content: match.status === 'failed'
                  ? `Failed at ${match.error_stage || match.status}: ${match.error || 'Unknown error.'}`
                  : (match.summary || match.step || match.status),
                error: match.error || '',
                expired: Boolean(match.expired),
                repo: match.repo,
                repoUrl: match.repo_url || extractRepoUrl(match.repo),
                liveUrl: match.live_url || '',
                commit: match.commit_sha || '',
                commitUrl: match.commit_url || '',
                buildStatus: match.build_conclusion || match.build_status || '',
                files: Array.isArray(match.files_list) ? match.files_list : [],
                logs: Array.isArray(match.logs) ? match.logs : [],
                stages: mapJobStatusToStages(match.status, match.error_stage, Number(match.repair_attempts || 0)),
                raw: match,
                createdAt: match.created_at || new Date().toISOString()
              }
            ]
          }
        })
      })
      .catch(() => {})
  }, [project?.id, project?.repo, latestJobId, updateAgentProject])

  useEffect(() => {
    if (!latestJobId || latestFilesCount === 0) return
    if (jobFiles.length === latestFilesCount) return
    loadJobFiles(latestJobId)
  }, [latestJobId, latestFilesCount, jobFiles.length, loadJobFiles])

  const instantPreviewHtml = useMemo(() => buildInstantHtmlPreview(jobFiles), [jobFiles])
  const qaAudit = useMemo(() => auditGeneratedFiles(jobFiles), [jobFiles])
  const activeCodeFile = useMemo(
    () => jobFiles.find(f => f.path === selectedCodePath) || jobFiles[0] || null,
    [jobFiles, selectedCodePath]
  )

  const workerCodeModel = health?.worker?.code_model || ''
  const hasGeminiFallback = Boolean(health?.worker?.gemini_fallback_configured)
  const hasGroqFallback = Boolean(health?.worker?.groq_fallback_configured)
  const fallbackSuffix = [
    hasGroqFallback ? 'Groq' : '',
    hasGeminiFallback ? 'Gemini' : ''
  ].filter(Boolean).join(' · ')
  const modelPillLabel = workerCodeModel
    ? `Qwen Coder 32B${fallbackSuffix ? ` · ${fallbackSuffix}` : ' · Gemma 4'}`
    : 'Gemma 4 · D1 Async'

  function handleDownloadFile(file) {
    if (!file?.content) return
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = file.path.split('/').pop() || 'file.txt'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  function handleExportInstantHtml() {
    if (!instantPreviewHtml) return
    const blob = new Blob([instantPreviewHtml], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${project?.name || 'lok-site'}.html`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    notify('Exported single-file HTML bundle.', 'success')
  }

  async function handleCopyActiveCode() {
    if (!activeCodeFile?.content) return
    try {
      await navigator.clipboard.writeText(activeCodeFile.content)
      setCodeCopied(true)
      setTimeout(() => setCodeCopied(false), 1600)
    } catch {
      notify('Clipboard unavailable.', 'error')
    }
  }

  const patchAssistantMessage = useCallback((targetProjId, msgId, patch) => {
    updateAgentProject(targetProjId, curr => ({
      ...curr,
      messages: (curr.messages || []).map(m =>
        m.id === msgId ? { ...m, ...(typeof patch === 'function' ? patch(m) : patch) } : m
      )
    }))
  }, [updateAgentProject])

  const checkLiveStatus = useCallback(async ({ targetProjId, repo, vercelProject, msgId = null, silent = false } = {}) => {
    const cleanRepo = (repo || '').trim()
    const cleanVercel = (vercelProject || (cleanRepo.includes('/') ? cleanRepo.split('/')[1] : cleanRepo)).trim()
    if (!cleanRepo) return { buildInfo: null, deployInfo: null, repairState: null }

    if (!silent) setCheckingStatus(true)
    let buildInfo = null
    let deployInfo = null
    let repairState = null
    let statusError = ''

    try {
      const [buildRes, deployRes] = await Promise.allSettled([
        api.getBuildStatus(cleanRepo),
        cleanVercel ? api.getDeploymentStatus(cleanVercel) : Promise.resolve(null)
      ])

      if (buildRes.status === 'fulfilled' && buildRes.value) {
        buildInfo = extractBuildInfo(buildRes.value)
        repairState = deriveRepairState(buildRes.value)
      }
      if (deployRes.status === 'fulfilled' && deployRes.value) {
        deployInfo = extractDeploymentInfo(deployRes.value)
      }
      if (buildRes.status === 'rejected' && deployRes.status === 'rejected') {
        statusError = humanizeAgentError(buildRes.reason) || humanizeAgentError(deployRes.reason)
      }
    } catch (err) {
      statusError = humanizeAgentError(err)
    } finally {
      if (!silent && mountedRef.current) setCheckingStatus(false)
    }

    const foundLiveUrl = deployInfo?.liveUrl || deployInfo?.url || ''
    const buildLabel = buildInfo?.conclusion || buildInfo?.status || ''
    const deployLabel = deployInfo?.state || ''
    const repairError = buildInfo?.raw?.automatic_repair?.error || ''
    const quotaHit = /4006|10,000 neurons/i.test(repairError)
    const repairHint = quotaHit
      ? 'Cloudflare Workers AI free daily quota (10,000 neurons) reached — resets daily at 00:00 UTC.'
      : repairError

    if (repairHint && !silent) {
      notify(repairHint, 'warning', 'Auto-repair paused')
    }

    updateAgentProject(targetProjId, curr => {
      const nextHistory = [
        {
          id: makeMsgId('hist'),
          timestamp: new Date().toISOString(),
          action: 'status_check',
          repo: cleanRepo,
          buildStatus: buildLabel || (statusError ? 'error' : 'unknown'),
          deployStatus: deployLabel || '',
          repairLabel: repairState?.label || '',
          repairError: repairHint || '',
          url: foundLiveUrl || curr.liveUrl || ''
        },
        ...(curr.buildHistory || [])
      ].slice(0, 30)

      return {
        ...curr,
        liveUrl: foundLiveUrl || curr.liveUrl || '',
        lastBuildStatus: buildLabel || curr.lastBuildStatus || '',
        lastDeployStatus: deployLabel || curr.lastDeployStatus || '',
        buildHistory: nextHistory
      }
    })

    if (foundLiveUrl) {
      setIframeKey(k => k + 1)
    }

    if (msgId) {
      const isRepairing = repairState?.code === 'triggered' || repairState?.code === 'in_progress'
      const isDeployReady = deployInfo?.ready === true || String(deployLabel).toUpperCase() === 'READY'
      const isDeployFailed = ['ERROR', 'CANCELED', 'CANCELLED'].includes(String(deployLabel).toUpperCase())
      patchAssistantMessage(targetProjId, msgId, prev => ({
        ...prev,
        buildStatus: buildLabel || prev.buildStatus,
        deployStatus: deployLabel || prev.deployStatus,
        repairLabel: repairState?.label || prev.repairLabel,
        liveUrl: foundLiveUrl || prev.liveUrl,
        stages: {
          ...prev.stages,
          building: buildInfo
            ? isTerminalBuildStatus(buildInfo)
              ? (buildInfo.conclusion === 'failure' ? 'failed' : 'done')
              : 'active'
            : prev.stages?.building || 'done',
          repairing: isRepairing
            ? 'active'
            : repairState?.code === 'successful'
              ? 'done'
              : repairState?.code === 'failed' || repairState?.code === 'limit_reached'
                ? 'failed'
                : 'skipped',
          ready: isDeployReady ? 'done' : isDeployFailed ? 'failed' : (prev.stages?.ready || 'pending')
        }
      }))
    }

    return { buildInfo, deployInfo, repairState, statusError }
  }, [patchAssistantMessage, updateAgentProject])

  const pollUntilSettled = useCallback((targetProjId, repo, vercelProject, msgId, attempt = 1) => {
    if (!mountedRef.current || attempt > MAX_POLL_CYCLES) return
    pollTimerRef.current = setTimeout(async () => {
      if (!mountedRef.current) return
      const { buildInfo, deployInfo } = await checkLiveStatus({
        targetProjId,
        repo,
        vercelProject,
        msgId,
        silent: true
      })
      const buildDone = !buildInfo || isTerminalBuildStatus(buildInfo) || buildInfo.status === 'not_started'
      const deployDone = deployInfo && isTerminalDeploymentStatus(deployInfo)
      if (!deployDone && (!buildDone || attempt < 6)) {
        pollUntilSettled(targetProjId, repo, vercelProject, msgId, attempt + 1)
      }
    }, POLL_INTERVAL_MS)
  }, [checkLiveStatus])

  async function handleFileSelect(e) {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return

    const added = []
    for (const file of files) {
      const check = validateImageFile(file)
      if (!check.valid) {
        notify(check.error, 'error', 'Invalid asset')
        continue
      }
      const cleanName = sanitizeFilename(file.name)
      try {
        if (check.isSvg) {
          const rawSvg = await readFileAsText(file)
          const sanitized = sanitizeSvg(rawSvg)
          if (!sanitized.safe) {
            notify(sanitized.warnings[0] || 'SVG failed security check.', 'error', 'Blocked SVG')
            continue
          }
          if (sanitized.warnings.length > 0) {
            notify(sanitized.warnings.join('; '), 'warning', `Sanitized ${cleanName}`)
          }
          const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sanitized.content)}`
          added.push({
            id: makeMsgId('att'),
            filename: cleanName,
            repoPath: `/assets/${cleanName}`,
            size: file.size,
            isSvg: true,
            svgText: sanitized.content,
            dataUrl,
            role: 'general',
            status: 'staged'
          })
        } else {
          const dataUrl = await readFileAsDataUrl(file)
          added.push({
            id: makeMsgId('att'),
            filename: cleanName,
            repoPath: `/assets/${cleanName}`,
            size: file.size,
            isSvg: false,
            contentBase64: base64FromDataUrl(dataUrl),
            dataUrl,
            role: 'general',
            status: 'staged'
          })
        }
      } catch (err) {
        notify(err.message || `Failed to read ${file.name}.`, 'error', 'Read error')
      }
    }

    if (added.length > 0) {
      setPendingAttachments(prev => [...prev, ...added].slice(0, 6))
    }
  }

  function removePendingAttachment(id) {
    setPendingAttachments(prev => prev.filter(a => a.id !== id))
  }

  function handleCancelRun() {
    const jid = activeJobIdRef.current || project?.activeJobId
    if (abortRef.current) {
      abortRef.current.abort()
    }
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current)
    }
    if (jid) {
      api.cancelJob(jid).catch(() => {})
    }
  }

  const syncJobSnapshotToProject = useCallback((targetProjId, msgId, job, { isEditMode = false } = {}) => {
    if (!job || !job.job_id) return
    const returnedRepo = String(job.repo || '').trim()
    const returnedRepoUrl = safeUrl(job.repo_url) || extractRepoUrl(returnedRepo) || ''
    const returnedVercel = String(job.vercel_project || (returnedRepo.includes('/') ? returnedRepo.split('/')[1] : returnedRepo) || '').trim()
    const returnedLiveUrl = safeUrl(job.live_url) || ''
    const rawDeployStatus = String(job.deployment_status || job.deploy_status || '').trim().toLowerCase()
    const stepSaysPending = /deployment has not started|vercel pending|not started/i.test(String(job.step || ''))
    const isVerifiedLive = Boolean(returnedLiveUrl) && !stepSaysPending && (!rawDeployStatus || rawDeployStatus === 'ready')
    const verifiedLiveUrl = isVerifiedLive ? returnedLiveUrl : ''
    const derivedDeployStatus = isVerifiedLive
      ? 'READY'
      : rawDeployStatus
        ? rawDeployStatus.toUpperCase()
        : (stepSaysPending ? 'PENDING' : '')
    const filesList = Array.isArray(job.files_list) ? job.files_list : []
    const isCompleted = job.status === 'completed'
    const isFailed = job.status === 'failed'

    updateAgentProject(targetProjId, curr => ({
      ...curr,
      activeJobId: isCompleted || isFailed ? '' : job.job_id,
      name: !isEditMode && (returnedVercel || job.project_name) && curr.name === 'Untitled project'
        ? (returnedVercel || job.project_name)
        : (returnedVercel || curr.name),
      repo: returnedRepo || curr.repo,
      repoUrl: returnedRepoUrl || curr.repoUrl,
      vercelProject: returnedVercel || curr.vercelProject,
      liveUrl: verifiedLiveUrl || curr.liveUrl,
      lastBuildStatus: job.build_conclusion || job.build_status || curr.lastBuildStatus,
      lastDeployStatus: derivedDeployStatus || curr.lastDeployStatus,
      files: filesList.length > 0 ? mergeProjectFiles(curr.files, filesList, isEditMode ? 'updated' : 'created') : curr.files,
      buildHistory: isCompleted || isFailed
        ? [
            {
              id: makeMsgId('hist'),
              timestamp: new Date().toISOString(),
              action: job.type || (isEditMode ? 'edit' : 'generate'),
              jobId: job.job_id,
              repo: returnedRepo,
              commit: job.commit_sha || '',
              buildStatus: job.build_conclusion || job.build_status || (isCompleted ? 'completed' : 'failed'),
              deployStatus: derivedDeployStatus,
              url: verifiedLiveUrl
            },
            ...(curr.buildHistory || []).filter(h => h.jobId !== job.job_id)
          ].slice(0, 30)
        : curr.buildHistory
    }))

    if (isCompleted && returnedRepo) {
      addTrackedProject({
        repo: returnedRepo,
        vercelProject: returnedVercel,
        githubUrl: returnedRepoUrl,
        liveUrl: verifiedLiveUrl
      })
      if (verifiedLiveUrl) {
        setIframeKey(k => k + 1)
      }
    }

    const stages = mapJobStatusToStages(job.status, job.error_stage, Number(job.repair_attempts || 0))
    const statusText = isCompleted
      ? (job.summary || (returnedRepo ? `Completed and saved to ${returnedRepo}.` : 'Job completed.'))
      : isFailed
        ? `Failed at ${job.error_stage || job.status}: ${job.error || 'Unknown error.'}`
        : (job.step || job.status)

    patchAssistantMessage(targetProjId, msgId, prev => ({
      ...prev,
      jobId: job.job_id,
      jobStatus: job.status,
      progress: Number(job.progress || 0),
      status: isCompleted ? 'done' : isFailed ? 'error' : 'running',
      content: statusText,
      error: isFailed ? (job.error || 'Job failed.') : '',
      expired: Boolean(job.expired),
      repo: returnedRepo || prev.repo,
      repoUrl: returnedRepoUrl || prev.repoUrl,
      liveUrl: verifiedLiveUrl || prev.liveUrl,
      commit: job.commit_sha || prev.commit,
      commitUrl: safeUrl(job.commit_url) || prev.commitUrl,
      buildStatus: job.build_conclusion || job.build_status || prev.buildStatus,
      deployStatus: derivedDeployStatus || prev.deployStatus,
      repairLabel: Number(job.repair_attempts || 0) > 0
        ? `Repair attempt ${job.repair_attempts}`
        : prev.repairLabel,
      files: filesList.length > 0 ? filesList : prev.files,
      logs: Array.isArray(job.logs) ? job.logs : prev.logs,
      stages,
      raw: job
    }))
  }, [addTrackedProject, patchAssistantMessage, updateAgentProject])

  const runJobLoop = useCallback(async ({ targetProjId, msgId, jobId, isEditMode = false, attachmentsToUpload = [] }) => {
    const controller = new AbortController()
    abortRef.current = controller
    activeJobIdRef.current = jobId
    setRunningProjectId(targetProjId)
    setRunningLabel('Processing job...')

    let assetsUploaded = false
    let stepCount = 0
    let transientRetries = 0

    try {
      while (mountedRef.current && stepCount < MAX_JOB_STEPS) {
        if (controller.signal.aborted) break
        stepCount += 1

        let job
        try {
          job = await api.stepJob(jobId, controller.signal)
          transientRetries = 0
        } catch (stepErr) {
          const isTransient = stepErr?.code === 'TIMEOUT' || stepErr?.code === 'NETWORK_ERROR'
          if (isTransient && transientRetries < 1 && !controller.signal.aborted) {
            transientRetries += 1
            setRunningLabel('Reconnecting to job...')
            await new Promise(r => setTimeout(r, 1500))
            continue
          }
          throw stepErr
        }
        if (!mountedRef.current) break

        syncJobSnapshotToProject(targetProjId, msgId, job, { isEditMode })
        setRunningLabel(job.step || job.status)

        // Upload attached images once the GitHub repo exists
        if (!assetsUploaded && attachmentsToUpload.length > 0 && job.repo) {
          assetsUploaded = true
          const uploaded = await uploadAttachmentsToRepo(job.repo, attachmentsToUpload)
          if (uploaded.length > 0) {
            updateAgentProject(targetProjId, curr => ({
              ...curr,
              assets: [
                ...uploaded.map(({ contentBase64, svgText, ...rest }) => rest),
                ...(curr.assets || [])
              ]
            }))
          }
        }

        if (TERMINAL_JOB_STATUSES.has(job.status)) {
          if (job.status === 'completed') {
            notify(
              job.live_url && !/deployment has not started|vercel pending|not started/i.test(String(job.step || ''))
                ? `Live at ${job.live_url}`
                : `${job.repo || 'Project'} ready on GitHub (check Deployments for live URL).`,
              'success',
              isEditMode ? 'Edit completed' : 'Website generated'
            )
          } else {
            notify(job.error || 'Job failed.', 'error', 'Generation failed')
          }
          break
        }

        const waitMs = Math.max(150, Math.min(Number(job.poll_after_ms || 1200), 8000))
        await new Promise((resolve, reject) => {
          const t = setTimeout(resolve, waitMs)
          controller.signal.addEventListener('abort', () => {
            clearTimeout(t)
            reject(Object.assign(new Error('Request cancelled'), { code: 'ABORTED' }))
          }, { once: true })
        })
      }
    } catch (err) {
      const cancelled = err?.code === 'ABORTED'
      if (!cancelled) {
        const msg = humanizeAgentError(err)
        // Fetch durable state from D1 so UI reflects true persisted status
        try {
          const snapshot = await api.getJob(jobId)
          syncJobSnapshotToProject(targetProjId, msgId, snapshot, { isEditMode })
          if (!TERMINAL_JOB_STATUSES.has(snapshot.status)) {
            patchAssistantMessage(targetProjId, msgId, prev => ({
              ...prev,
              status: 'paused',
              error: msg,
              content: `Paused: ${msg}. Progress is saved in Cloudflare D1 — click Resume job to continue.`
            }))
          }
        } catch {
          patchAssistantMessage(targetProjId, msgId, prev => ({
            ...prev,
            status: 'paused',
            error: msg,
            content: `Connection interrupted: ${msg}. Your job is persisted on Cloudflare D1 — click Resume job to continue.`
          }))
        }
        notify(msg, 'error', 'Job interrupted')
      } else {
        patchAssistantMessage(targetProjId, msgId, prev => ({
          ...prev,
          status: 'cancelled',
          content: 'Job cancelled. Any generated files remain saved in D1.'
        }))
      }
    } finally {
      activeJobIdRef.current = ''
      abortRef.current = null
      if (mountedRef.current) {
        setRunningProjectId('')
        setRunningLabel('')
      }
    }
  }, [notify, patchAssistantMessage, syncJobSnapshotToProject, updateAgentProject])

  // Resume persisted active job automatically on page reload or project switch
  useEffect(() => {
    const activeJobId = project?.activeJobId
    if (!activeJobId || runningProjectId || resumedJobsRef.current.has(activeJobId)) return
    resumedJobsRef.current.add(activeJobId)

    let cancelled = false
    api.getJob(activeJobId)
      .then(job => {
        if (cancelled || !mountedRef.current || !job?.job_id) return
        const existingMsg = (project.messages || []).find(m => m.jobId === activeJobId)
        const targetMsgId = existingMsg?.id || makeMsgId('ast')
        if (!existingMsg) {
          updateAgentProject(project.id, curr => ({
            ...curr,
            messages: [
              ...(curr.messages || []),
              {
                id: targetMsgId,
                role: 'assistant',
                jobId: activeJobId,
                mode: job.type === 'update' ? 'edit' : 'generate',
                content: job.step || 'Resuming job...',
                status: 'running',
                stages: mapJobStatusToStages(job.status, job.error_stage, Number(job.repair_attempts || 0)),
                files: job.files_list || [],
                logs: job.logs || [],
                progress: Number(job.progress || 0),
                createdAt: job.created_at || new Date().toISOString()
              }
            ]
          }))
        }
        syncJobSnapshotToProject(project.id, targetMsgId, job, { isEditMode: job.type === 'update' })
        if (!TERMINAL_JOB_STATUSES.has(job.status) && !job.expired) {
          runJobLoop({
            targetProjId: project.id,
            msgId: targetMsgId,
            jobId: activeJobId,
            isEditMode: job.type === 'update'
          })
        }
      })
      .catch(() => {
        updateAgentProject(project.id, { activeJobId: '' })
      })
    return () => {
      cancelled = true
    }
  }, [project?.activeJobId, project?.id, project?.messages, runJobLoop, runningProjectId, syncJobSnapshotToProject, updateAgentProject])

  async function handleRetryFailedJob(msg) {
    if (!msg?.jobId || isAnyRunning || !project) return
    try {
      if (msg.jobStatus === 'failed' || msg.status === 'error') {
        const retried = await api.retryJob(msg.jobId)
        syncJobSnapshotToProject(project.id, msg.id, retried, { isEditMode: msg.mode === 'edit' })
      }
      runJobLoop({
        targetProjId: project.id,
        msgId: msg.id,
        jobId: msg.jobId,
        isEditMode: msg.mode === 'edit'
      })
    } catch (err) {
      notify(humanizeAgentError(err), 'error', 'Retry failed')
    }
  }

  async function uploadAttachmentsToRepo(repo, attachments) {
    const uploaded = []
    for (const att of attachments) {
      try {
        await api.uploadAsset({
          repo,
          filename: att.filename,
          role: att.role || 'general',
          ...(att.isSvg ? { svgText: att.svgText } : { contentBase64: att.contentBase64 })
        })
        uploaded.push({ ...att, status: 'uploaded' })
      } catch (err) {
        notify(`Could not upload ${att.filename}: ${humanizeAgentError(err)}`, 'warning', 'Asset upload')
      }
    }
    return uploaded
  }

  async function handleSend(e) {
    if (e) e.preventDefault()
    const trimmed = prompt.trim()
    if (!trimmed || isAnyRunning || !project) return

    const targetProjId = project.id
    const isEditMode = Boolean(project.repo)
    const attachmentsToSend = [...pendingAttachments]

    const userMsg = {
      id: makeMsgId('usr'),
      role: 'user',
      content: trimmed,
      framework: isEditMode ? undefined : project.framework,
      assets: attachmentsToSend.map(({ id, filename, repoPath, size, dataUrl, role }) => ({
        id, filename, repoPath, size, dataUrl, role
      })),
      createdAt: new Date().toISOString()
    }

    const assistantMsgId = makeMsgId('ast')
    const assistantMsg = {
      id: assistantMsgId,
      role: 'assistant',
      mode: isEditMode ? 'edit' : 'generate',
      content: isEditMode
        ? `Queuing edit job for ${project.repo}...`
        : 'Queuing autonomous build job...',
      status: 'running',
      progress: 2,
      stages: mapJobStatusToStages('queued'),
      files: [],
      stockImages: [],
      logs: [],
      raw: null,
      error: '',
      createdAt: new Date().toISOString()
    }

    setPrompt('')
    setPendingAttachments([])
    setRunningProjectId(targetProjId)
    setRunningLabel(isEditMode ? 'Queuing edit job...' : 'Finding assets...')

    updateAgentProject(targetProjId, curr => ({
      ...curr,
      name: !isEditMode && curr.name === 'Untitled project'
        ? deriveProjectSlug(trimmed)
        : curr.name,
      messages: [...(curr.messages || []), userMsg, assistantMsg]
    }))

    const idempotencyKey = `${targetProjId}:${trimmed.slice(0, 48).replace(/\s+/g, '_')}:${Date.now().toString(36)}`

    try {
      let stockImages = []
      let compiledPrompt = ''
      let slug = deriveProjectSlug(trimmed)

      if (!isEditMode) {
        try {
          const searchQuery = extractImageSearchQuery(trimmed)
          const stockRes = await api.searchStockImages(searchQuery, 6)
          if (Array.isArray(stockRes?.images)) {
            stockImages = stockRes.images
          }
        } catch {
          // Graceful fallback if image provider times out
        }

        compiledPrompt = compileAgentGenerationPrompt({
          userPrompt: trimmed,
          framework: project.framework || 'react-vite',
          stockImages,
          uploadedAssets: attachmentsToSend
        })

        patchAssistantMessage(targetProjId, assistantMsgId, {
          stockImages,
          content: stockImages.length > 0
            ? `Found ${stockImages.length} real reference photos. Creating persistent job...`
            : 'Creating persistent job...'
        })
      } else {
        compiledPrompt = compileAgentEditPrompt({
          userPrompt: trimmed,
          uploadedAssets: attachmentsToSend
        })
      }

      const job = await api.createJob({
        type: isEditMode ? 'update' : 'generate',
        prompt: compiledPrompt,
        ...(isEditMode ? { repo: project.repo } : { projectName: slug, framework: project.framework || 'react-vite' }),
        idempotencyKey
      })

      if (!job?.job_id) {
        throw new Error('Job engine did not return a job ID.')
      }

      resumedJobsRef.current.add(job.job_id)
      syncJobSnapshotToProject(targetProjId, assistantMsgId, job, { isEditMode })

      await runJobLoop({
        targetProjId,
        msgId: assistantMsgId,
        jobId: job.job_id,
        isEditMode,
        attachmentsToUpload: attachmentsToSend
      })
    } catch (err) {
      const msg = humanizeAgentError(err)
      patchAssistantMessage(targetProjId, assistantMsgId, {
        status: 'error',
        content: `Failed to queue job: ${msg}`,
        error: msg,
        raw: err?.data || null,
        stages: mapJobStatusToStages('failed', 'queued')
      })
      notify(msg, 'error', isEditMode ? 'Edit failed' : 'Generation failed')
      if (mountedRef.current) {
        setRunningProjectId('')
        setRunningLabel('')
      }
    }
  }

  function handleComposerKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  async function openRepoPicker() {
    setRepoPickerOpen(true)
    setRepoQuery('')
    if (repoList.length > 0) return
    setRepoListLoading(true)
    setRepoListError('')
    try {
      const data = await api.getRepos()
      const repos = Array.isArray(data?.repos) ? data.repos : Array.isArray(data) ? data : []
      setRepoList(repos)
    } catch (err) {
      setRepoListError(humanizeAgentError(err))
    } finally {
      setRepoListLoading(false)
    }
  }

  function handleSelectExistingRepo(repoItem) {
    const fullName = repoItem.full_name || repoItem.fullName || repoItem.name
    const shortName = repoItem.name || (fullName.includes('/') ? fullName.split('/')[1] : fullName)
    const htmlUrl = repoItem.html_url || repoItem.htmlUrl || extractRepoUrl(fullName) || ''

    const existing = agentProjects.find(p => p.repo && p.repo.toLowerCase() === fullName.toLowerCase())
    if (existing) {
      selectAgentProject(existing.id)
    } else {
      createAgentProject({
        name: shortName,
        repo: fullName,
        vercelProject: shortName,
        repoUrl: htmlUrl
      })
    }
    setRepoPickerOpen(false)
    setRightTab('preview')
  }

  const filteredRepos = useMemo(() => {
    const q = repoQuery.trim().toLowerCase()
    if (!q) return repoList
    return repoList.filter(r =>
      String(r.name || '').toLowerCase().includes(q) ||
      String(r.full_name || '').toLowerCase().includes(q) ||
      String(r.description || '').toLowerCase().includes(q)
    )
  }, [repoList, repoQuery])

  const projectFiles = project?.files || []
  const projectHistory = project?.buildHistory || []
  const latestStockImages = useMemo(() => {
    const imgs = []
    for (const msg of [...(project?.messages || [])].reverse()) {
      if (Array.isArray(msg.stockImages) && msg.stockImages.length > 0) {
        imgs.push(...msg.stockImages)
        break
      }
    }
    return imgs
  }, [project?.messages])

  const previewUrl = safeUrl(project?.liveUrl)
  const deployFailedState = ['ERROR', 'CANCELED', 'CANCELLED'].includes(String(project?.lastDeployStatus || '').toUpperCase())
  const isProtectedVercelPreview = Boolean(
    previewUrl && (
      deployFailedState ||
      /-[a-z0-9]{9}-[a-z0-9-]+-projects\.vercel\.app/i.test(previewUrl) ||
      /-[a-z0-9]{9}\.vercel\.app\/?$/i.test(previewUrl)
    )
  )
  const previewFrameWidth = viewport === 'mobile' ? '390px' : viewport === 'tablet' ? '768px' : '100%'

  const renderRepoPickerModal = () => {
    if (!repoPickerOpen) return null
    return createPortal(
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="repo-picker-title" onClick={() => setRepoPickerOpen(false)}>
        <div className="modal agent-repo-modal" onClick={e => e.stopPropagation()}>
          <div className="modal-header">
            <h2 id="repo-picker-title" className="modal-title">Open GitHub repository</h2>
            <button type="button" className="icon-button" onClick={() => setRepoPickerOpen(false)} aria-label="Close">
              <X size={16} strokeWidth={1.5} />
            </button>
          </div>
          <div className="field">
            <input
              id="agent-repo-filter"
              name="repoFilter"
              type="text"
              className="input"
              placeholder="Filter repositories..."
              value={repoQuery}
              onChange={e => setRepoQuery(e.target.value)}
              autoFocus
            />
          </div>
          <div className="agent-repo-list">
            {repoListLoading && (
              <div className="agent-repo-empty">
                <Loader2 size={16} strokeWidth={1.5} className="is-spinning" />
                <span>Loading repositories from GitHub...</span>
              </div>
            )}
            {repoListError && (
              <div className="alert is-danger" role="alert">
                <AlertCircle size={16} strokeWidth={1.5} />
                <div className="alert-body">{repoListError}</div>
              </div>
            )}
            {!repoListLoading && !repoListError && filteredRepos.length === 0 && (
              <div className="agent-repo-empty">No matching repositories found.</div>
            )}
            {!repoListLoading && filteredRepos.map(r => (
              <button
                key={r.id || r.full_name || r.name}
                type="button"
                className="agent-repo-row"
                onClick={() => handleSelectExistingRepo(r)}
              >
                <FolderGit2 size={16} strokeWidth={1.5} />
                <div className="agent-repo-meta">
                  <span className="is-mono agent-repo-name">{r.full_name || r.name}</span>
                  {r.description && <span className="agent-repo-desc">{r.description}</span>}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>,
      document.body
    )
  }

  const renderDeleteModal = () => {
    if (!deleteConfirmOpen || !project) return null
    return createPortal(
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="del-session-title" onClick={() => setDeleteConfirmOpen(false)}>
        <div className="modal" onClick={e => e.stopPropagation()}>
          <div className="modal-header">
            <h2 id="del-session-title" className="modal-title">Close local session?</h2>
            <button type="button" className="icon-button" onClick={() => setDeleteConfirmOpen(false)} aria-label="Close">
              <X size={16} strokeWidth={1.5} />
            </button>
          </div>
          <p className="modal-desc">
            This removes <strong>{project.name}</strong> from your local Studio workspace list only. It will <strong>not</strong> delete any GitHub repository or Vercel deployment.
          </p>
          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={() => setDeleteConfirmOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-danger"
              onClick={() => {
                removeAgentProject(project.id)
                setDeleteConfirmOpen(false)
                notify('Local session closed.', 'info')
              }}
            >
              <Trash2 size={16} strokeWidth={1.5} />
              <span>Remove session</span>
            </button>
          </div>
        </div>
      </div>,
      document.body
    )
  }

  // Hidden shared file input
  const fileInput = (
    <input
      ref={fileInputRef}
      id="agent-asset-upload"
      name="assetUpload"
      type="file"
      accept="image/png,image/jpeg,image/webp,image/gif,image/x-icon,image/svg+xml"
      multiple
      hidden
      onChange={handleFileSelect}
    />
  )

  // --- WELCOME / PROMPT-FIRST EMPTY STATE ---
  if (!isWorkspaceActive) {
    return (
      <div className="agent-shell is-welcome">
        {fileInput}
        <div className="agent-topbar">
          <div className="agent-topbar-left">
            <select
              id="agent-welcome-project-select"
              name="activeProject"
              aria-label="Active project session"
              className="agent-project-select"
              value={project?.id || ''}
              onChange={e => selectAgentProject(e.target.value)}
            >
              {agentProjects.map(p => (
                <option key={p.id} value={p.id}>
                  {p.repo ? `${p.name} (${p.repo.split('/').pop()})` : p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => createAgentProject()}
            >
              <Plus size={15} strokeWidth={1.6} />
              <span>New project</span>
            </button>
          </div>
          <div className="agent-topbar-right">
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={openRepoPicker}
            >
              <FolderGit2 size={15} strokeWidth={1.5} />
              <span>Open repo</span>
            </button>
          </div>
        </div>

        <div className="agent-welcome-inner">
          <h1 className="agent-welcome-title">What are we building?</h1>
          <p className="agent-welcome-sub">
            Describe a website or app in one prompt. LOK AI fetches assets, writes code, pushes to GitHub, and monitors your Vercel deployment.
          </p>

          <form className="agent-composer is-hero" onSubmit={handleSend}>
            {pendingAttachments.length > 0 && (
              <div className="agent-attachment-strip">
                {pendingAttachments.map(att => (
                  <div key={att.id} className="agent-attachment-chip">
                    <img src={att.dataUrl} alt={att.filename} className="agent-attachment-thumb" />
                    <span className="is-mono agent-attachment-name">{att.filename}</span>
                    <button
                      type="button"
                      className="agent-attachment-rm"
                      onClick={() => removePendingAttachment(att.id)}
                      aria-label={`Remove ${att.filename}`}
                    >
                      <X size={12} strokeWidth={2} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              ref={textareaRef}
              id="agent-welcome-prompt"
              name="prompt"
              className="agent-textarea"
              rows={4}
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              placeholder="Describe the website or application you want to build..."
              autoFocus
            />

            <div className="agent-composer-bar">
              <div className="agent-composer-tools">
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach images or SVG logo"
                >
                  <Paperclip size={15} strokeWidth={1.6} />
                  <span>Attach</span>
                </button>
                <select
                  id="agent-framework-select"
                  name="framework"
                  aria-label="Target framework"
                  className="agent-framework-select"
                  value={project?.framework || 'react-vite'}
                  onChange={e => updateAgentProject(project.id, { framework: e.target.value })}
                >
                  <option value="react-vite">React + Vite</option>
                  <option value="html">HTML / CSS / JS</option>
                </select>
              </div>
              <button
                type="submit"
                className="agent-send-btn"
                disabled={!prompt.trim() || isAnyRunning}
                aria-label="Generate website"
              >
                <ArrowUp size={16} strokeWidth={2} />
              </button>
            </div>
          </form>

          <div className="agent-examples">
            {EXAMPLE_PROMPTS.map((example, idx) => (
              <button
                key={idx}
                type="button"
                className="agent-example-pill"
                onClick={() => {
                  setPrompt(example)
                  textareaRef.current?.focus()
                }}
              >
                {example}
              </button>
            ))}
          </div>
        </div>

        {renderRepoPickerModal()}
        {renderDeleteModal()}
      </div>
    )
  }

  // --- SPLIT-SCREEN ACTIVE WORKSPACE ---
  return (
    <div className={`agent-shell is-split mobile-${mobilePane}`}>
      {fileInput}

      <div className="agent-mobile-tabs" role="tablist" aria-label="Workspace view">
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'chat'}
          className={`agent-mobile-tab ${mobilePane === 'chat' ? 'is-active' : ''}`}
          onClick={() => setMobilePane('chat')}
        >
          <span>Chat</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'preview'}
          className={`agent-mobile-tab ${mobilePane === 'preview' ? 'is-active' : ''}`}
          onClick={() => setMobilePane('preview')}
        >
          <span>Preview</span>
        </button>
      </div>

      {/* LEFT PANEL: CHAT & ACTIVITY */}
      <section className="agent-chat-pane" aria-label="AI coding chat">
        <header className="agent-pane-head">
          <div className="agent-pane-head-left">
            <select
              id="agent-split-project-select"
              name="switchProject"
              aria-label="Switch project"
              className="agent-project-select"
              value={project.id}
              onChange={e => selectAgentProject(e.target.value)}
            >
              {agentProjects.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="icon-button"
              onClick={() => createAgentProject()}
              title="New project"
              aria-label="New project"
            >
              <Plus size={15} strokeWidth={1.6} />
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={openRepoPicker}
              title="Open existing GitHub repo"
              aria-label="Open existing GitHub repo"
            >
              <FolderGit2 size={15} strokeWidth={1.5} />
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={() => setDeleteConfirmOpen(true)}
              title="Remove local session"
              aria-label="Remove local session"
            >
              <Trash2 size={15} strokeWidth={1.5} />
            </button>
          </div>
          {project.repo && (
            <a
              href={project.repoUrl || extractRepoUrl(project.repo)}
              target="_blank"
              rel="noreferrer"
              className="agent-repo-badge is-mono"
              title={project.repo}
            >
              <GitBranch size={12} strokeWidth={1.6} />
              <span>{project.repo.split('/').pop()}</span>
            </a>
          )}
        </header>

        <div className="agent-messages">
          {project.repo && !hasMessages && (
            <div className="agent-repo-ready">
              <div className="agent-repo-ready-title">Connected to {project.repo}</div>
              <p className="agent-repo-ready-sub">
                Ask for any edit below — colors, layout, new sections, images, or mobile fixes. Changes commit directly to this repository.
              </p>
              <div className="button-row">
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  disabled={checkingStatus}
                  onClick={() =>
                    checkLiveStatus({
                      targetProjId: project.id,
                      repo: project.repo,
                      vercelProject: project.vercelProject
                    })
                  }
                >
                  <RefreshCw size={14} strokeWidth={1.6} className={checkingStatus ? 'is-spinning' : ''} />
                  <span>Check build & deploy</span>
                </button>
              </div>
            </div>
          )}

          {(project.messages || []).map(msg => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="agent-msg is-user">
                  <div className="agent-user-bubble">
                    <p className="agent-msg-text">{msg.content}</p>
                    {Array.isArray(msg.assets) && msg.assets.length > 0 && (
                      <div className="agent-msg-assets">
                        {msg.assets.map(a => (
                          <span key={a.id || a.filename} className="agent-inline-asset is-mono">
                            <ImageIcon size={12} strokeWidth={1.6} />
                            <span>{a.filename}</span>
                          </span>
                        ))}
                      </div>
                    )}
                    {msg.framework && (
                      <div className="agent-msg-meta is-mono">
                        {msg.framework === 'html' ? 'HTML / CSS / JS' : 'React + Vite'}
                      </div>
                    )}
                  </div>
                </div>
              )
            }

            const stageItems = buildStageStates(msg.stages)
            return (
              <div key={msg.id} className="agent-msg is-assistant">
                {stageItems && (
                  <div className="agent-stages" aria-label="Build progress">
                    {stageItems.map(stage => {
                      if (stage.status === 'skipped') return null
                      const isActiveNow = stage.status === 'active' && isRunning
                      const displayStatus = stage.status === 'active' && !isRunning ? 'pending' : stage.status
                      return (
                        <span key={stage.id} className={`agent-stage is-${displayStatus}`}>
                          {isActiveNow && <Loader2 size={11} strokeWidth={2} className="is-spinning" />}
                          {stage.status === 'done' && <Check size={11} strokeWidth={2.2} />}
                          {stage.status === 'failed' && <AlertCircle size={11} strokeWidth={2} />}
                          <span>{stage.label}</span>
                        </span>
                      )
                    })}
                  </div>
                )}

                <p className={`agent-msg-text ${msg.status === 'error' ? 'is-error-text' : ''}`}>
                  {msg.content}
                </p>

                {Array.isArray(msg.stockImages) && msg.stockImages.length > 0 && (
                  <div className="agent-stock-strip">
                    {msg.stockImages.slice(0, 5).map(img => (
                      <a
                        key={img.id || img.url}
                        href={img.url}
                        target="_blank"
                        rel="noreferrer"
                        className="agent-stock-thumb"
                        title={img.title}
                      >
                        <img src={img.url} alt={img.title || 'Reference photo'} loading="lazy" />
                      </a>
                    ))}
                  </div>
                )}

                {Array.isArray(msg.files) && msg.files.length > 0 && (
                  <div className="agent-files-summary">
                    <div className="agent-files-label is-mono">
                      <FileCode2 size={13} strokeWidth={1.6} />
                      <span>{msg.files.length} file{msg.files.length === 1 ? '' : 's'} touched</span>
                    </div>
                    <div className="agent-file-chips">
                      {msg.files.slice(0, 12).map(f => (
                        <span key={f} className="agent-file-chip is-mono">{f}</span>
                      ))}
                      {msg.files.length > 12 && (
                        <button
                          type="button"
                          className="agent-file-chip is-more"
                          onClick={() => {
                            setRightTab('files')
                            setMobilePane('preview')
                          }}
                        >
                          +{msg.files.length - 12} more
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {(msg.buildStatus || msg.deployStatus || msg.repairLabel || msg.commitUrl || msg.liveUrl) && (
                  <div className="agent-result-row">
                    {msg.buildStatus && (
                      <StatusBadge
                        label={`Build: ${msg.buildStatus}`}
                        tone={msg.buildStatus === 'success' ? 'success' : msg.buildStatus === 'failure' ? 'danger' : 'muted'}
                        mono
                      />
                    )}
                    {msg.deployStatus && (
                      <StatusBadge
                        label={`Deploy: ${msg.deployStatus}`}
                        tone={String(msg.deployStatus).toUpperCase() === 'READY' ? 'success' : String(msg.deployStatus).toUpperCase() === 'ERROR' ? 'danger' : 'warning'}
                        mono
                      />
                    )}
                    {msg.repairLabel && msg.repairLabel !== 'Repair not needed' && (
                      <StatusBadge label={msg.repairLabel} tone="warning" />
                    )}
                    {msg.commitUrl && (
                      <a href={msg.commitUrl} target="_blank" rel="noreferrer" className="agent-inline-link is-mono">
                        <span>{msg.commit ? msg.commit.slice(0, 7) : 'Commit'}</span>
                        <ExternalLink size={11} strokeWidth={1.6} />
                      </a>
                    )}
                    {msg.liveUrl && (
                      <a href={msg.liveUrl} target="_blank" rel="noreferrer" className="agent-inline-link">
                        <span>Live site</span>
                        <ExternalLink size={11} strokeWidth={1.6} />
                      </a>
                    )}
                  </div>
                )}

                {Number.isFinite(msg.progress) && msg.progress > 0 && msg.progress < 100 && (
                  <div className="agent-progress-wrap" aria-label={`Progress ${msg.progress}%`}>
                    <div className="agent-progress-track">
                      <div className="agent-progress-fill" style={{ width: `${Math.min(100, Math.max(2, msg.progress))}%` }} />
                    </div>
                    <span className="agent-progress-pct is-mono">{msg.progress}%</span>
                  </div>
                )}

                {Array.isArray(msg.logs) && msg.logs.length > 0 && (
                  <details className="agent-job-logs" open={msg.status === 'running' || msg.status === 'error'}>
                    <summary className="is-mono">
                      <Terminal size={12} strokeWidth={1.6} />
                      <span>Agent trace ({msg.logs.length}) {msg.jobId ? `· ${msg.jobId.slice(0, 12)}` : ''}</span>
                    </summary>
                    <ul className="agent-tool-list is-mono">
                      {msg.logs.slice(-12).map((entry, i) => {
                        const call = formatAgentToolCall(entry)
                        return (
                          <li key={i} className={`agent-tool-row is-${entry.level || 'info'}`}>
                            <span className="agent-tool-name">{call.tool}</span>
                            <span className="agent-tool-detail">{call.detail}</span>
                          </li>
                        )
                      })}
                    </ul>
                  </details>
                )}

                {(msg.status === 'error' || msg.status === 'paused' || (msg.jobId && !isRunning && msg.jobStatus && msg.jobStatus !== 'completed')) && msg.jobId && !msg.expired && (
                  <div className="agent-retry-row">
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      disabled={isAnyRunning}
                      onClick={() => handleRetryFailedJob(msg)}
                    >
                      <RefreshCw size={13} strokeWidth={1.6} />
                      <span>{msg.status === 'error' || msg.jobStatus === 'failed' ? 'Retry from failed stage' : 'Resume job'}</span>
                    </button>
                  </div>
                )}

                {msg.raw && (
                  <div className="agent-raw-wrap">
                    <JsonInspector data={msg.raw} title="Raw backend response" />
                  </div>
                )}
              </div>
            )
          })}
          <div ref={messagesEndRef} />
        </div>

        <form className="agent-composer-dock" onSubmit={handleSend}>
          {pendingAttachments.length > 0 && (
            <div className="agent-attachment-strip">
              {pendingAttachments.map(att => (
                <div key={att.id} className="agent-attachment-chip">
                  <img src={att.dataUrl} alt={att.filename} className="agent-attachment-thumb" />
                  <span className="is-mono agent-attachment-name">{att.filename}</span>
                  <button
                    type="button"
                    className="agent-attachment-rm"
                    onClick={() => removePendingAttachment(att.id)}
                    aria-label={`Remove ${att.filename}`}
                  >
                    <X size={12} strokeWidth={2} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {project.repo && (
            <div className="agent-dock-actions">
              <button
                type="button"
                className="btn-ghost btn-sm"
                disabled={checkingStatus}
                onClick={() =>
                  checkLiveStatus({
                    targetProjId: project.id,
                    repo: project.repo,
                    vercelProject: project.vercelProject
                  })
                }
              >
                <Rocket size={13} strokeWidth={1.6} />
                <span>{checkingStatus ? 'Checking...' : 'Check deploy'}</span>
              </button>
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => openProjectIn('builds', project.repo, project.vercelProject)}
              >
                <Activity size={13} strokeWidth={1.6} />
                <span>Builds</span>
              </button>
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => openProjectIn('preview', project.repo, project.vercelProject)}
              >
                <CheckCircle2 size={13} strokeWidth={1.6} />
                <span>QA</span>
              </button>
            </div>
          )}

          <div className="agent-composer is-docked">
            <textarea
              ref={textareaRef}
              id="agent-chat-prompt"
              name="prompt"
              className="agent-textarea"
              rows={2}
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              placeholder={
                project.repo
                  ? 'Ask AI to change colors, sections, layout, or images...'
                  : 'Describe the website or application you want to build...'
              }
            />
            <div className="agent-composer-bar">
              <div className="agent-composer-tools">
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach image or SVG"
                >
                  <Paperclip size={15} strokeWidth={1.6} />
                  <span>Attach</span>
                </button>
                <span className="agent-model-chip is-mono" title="Hybrid Workers AI pipeline">
                  {modelPillLabel}
                </span>
                {isRunning && (
                  <span className="agent-running-label is-mono">
                    {runningLabel || 'Working...'} {formatElapsed(elapsedSec)}
                  </span>
                )}
              </div>

              {isRunning ? (
                <button
                  type="button"
                  className="agent-send-btn is-cancel"
                  onClick={handleCancelRun}
                  title="Cancel request"
                  aria-label="Cancel request"
                >
                  <Square size={12} fill="currentColor" strokeWidth={0} />
                </button>
              ) : (
                <button
                  type="submit"
                  className="agent-send-btn"
                  disabled={!prompt.trim() || isAnyRunning}
                  aria-label="Send instruction"
                >
                  <ArrowUp size={16} strokeWidth={2} />
                </button>
              )}
            </div>
          </div>
        </form>
      </section>

      {/* RIGHT PANEL: LIVE PREVIEW / CODE / FILES / HISTORY */}
      <section className="agent-preview-pane" aria-label="Live preview, code, and files">
        <header className="agent-pane-head agent-preview-head">
          <div className="agent-tab-group" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === 'preview'}
              className={`agent-tab ${rightTab === 'preview' ? 'is-active' : ''}`}
              onClick={() => setRightTab('preview')}
            >
              <Monitor size={14} strokeWidth={1.6} />
              <span>Preview</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === 'code'}
              className={`agent-tab ${rightTab === 'code' ? 'is-active' : ''}`}
              onClick={() => {
                setRightTab('code')
                if (latestJobId && jobFiles.length === 0) loadJobFiles(latestJobId)
              }}
            >
              <Code2 size={14} strokeWidth={1.6} />
              <span>Code</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === 'files'}
              className={`agent-tab ${rightTab === 'files' ? 'is-active' : ''}`}
              onClick={() => setRightTab('files')}
            >
              <Layers size={14} strokeWidth={1.6} />
              <span>Files{projectFiles.length > 0 ? ` (${projectFiles.length})` : ''}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === 'history'}
              className={`agent-tab ${rightTab === 'history' ? 'is-active' : ''}`}
              onClick={() => setRightTab('history')}
            >
              <History size={14} strokeWidth={1.6} />
              <span>History{projectHistory.length > 0 ? ` (${projectHistory.length})` : ''}</span>
            </button>
          </div>

          {rightTab === 'preview' && (
            <div className="agent-preview-controls">
              <div className="agent-vp-group" role="group" aria-label="Preview viewport">
                <button
                  type="button"
                  className={`icon-button ${viewport === 'desktop' ? 'is-active-tool' : ''}`}
                  onClick={() => setViewport('desktop')}
                  title="Desktop"
                  aria-label="Desktop viewport"
                >
                  <Monitor size={14} strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  className={`icon-button ${viewport === 'tablet' ? 'is-active-tool' : ''}`}
                  onClick={() => setViewport('tablet')}
                  title="Tablet (768px)"
                  aria-label="Tablet viewport"
                >
                  <Tablet size={14} strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  className={`icon-button ${viewport === 'mobile' ? 'is-active-tool' : ''}`}
                  onClick={() => setViewport('mobile')}
                  title="Mobile (390px)"
                  aria-label="Mobile viewport"
                >
                  <Smartphone size={14} strokeWidth={1.6} />
                </button>
              </div>

              <button
                type="button"
                className="icon-button"
                onClick={() => setIframeKey(k => k + 1)}
                disabled={!previewUrl}
                title="Refresh preview"
                aria-label="Refresh preview"
              >
                <RefreshCw size={14} strokeWidth={1.6} />
              </button>

              {previewUrl && (
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="icon-button"
                  title="Open live site in new tab"
                  aria-label="Open live site in new tab"
                >
                  <ExternalLink size={14} strokeWidth={1.6} />
                </a>
              )}
            </div>
          )}
        </header>

        <div className="agent-preview-body">
          {rightTab === 'preview' && (
            !previewUrl && instantPreviewHtml ? (
              <div className="agent-iframe-stage">
                <div className="agent-iframe-urlbar is-mono">
                  <span className="agent-url-dot" aria-hidden="true" />
                  <span className="agent-url-text">Instant preview from Cloudflare D1 ({jobFiles.length} file{jobFiles.length === 1 ? '' : 's'})</span>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={handleExportInstantHtml}
                    title="Export single-file HTML"
                  >
                    <Download size={13} strokeWidth={1.6} />
                    <span>Export</span>
                  </button>
                </div>
                <div className="agent-iframe-outer">
                  <iframe
                    key={`srcdoc-${iframeKey}-${jobFiles.length}`}
                    srcDoc={instantPreviewHtml}
                    title={`Instant preview of ${project.name}`}
                    className="agent-iframe"
                    style={{ width: previewFrameWidth }}
                    sandbox="allow-scripts allow-forms"
                  />
                </div>
              </div>
            ) : previewUrl ? (
              <div className="agent-iframe-stage">
                <div className="agent-iframe-urlbar is-mono">
                  <span className="agent-url-dot" aria-hidden="true" />
                  <span className="agent-url-text">{previewUrl}</span>
                  {project.lastDeployStatus && (
                    <StatusBadge
                      label={project.lastDeployStatus}
                      tone={String(project.lastDeployStatus).toUpperCase() === 'READY' ? 'success' : 'warning'}
                      mono
                    />
                  )}
                </div>
                <div className="agent-iframe-outer">
                  {isProtectedVercelPreview ? (
                    <div className="agent-preview-empty">
                      <div className="agent-preview-empty-card">
                        <ExternalLink size={24} strokeWidth={1.3} className="agent-empty-icon" />
                        <h2>Preview protected by Vercel SSO</h2>
                        <p>
                          This immutable deployment URL redirects to Vercel login, which blocks iframe embedding. Open it directly in a new tab, or use your project&apos;s public production alias.
                        </p>
                        <div className="button-row">
                          <a
                            href={previewUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn-primary btn-sm"
                          >
                            <span>Open live deployment</span>
                            <ExternalLink size={13} strokeWidth={1.6} />
                          </a>
                          {project.vercelProject && (
                            <a
                              href={`https://${project.vercelProject}.vercel.app`}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-secondary btn-sm"
                            >
                              <span>Try production alias</span>
                              <ExternalLink size={13} strokeWidth={1.6} />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <iframe
                      key={iframeKey}
                      src={previewUrl}
                      title={`Live preview of ${project.name}`}
                      className="agent-iframe"
                      style={{ width: previewFrameWidth }}
                      sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                    />
                  )}
                </div>
              </div>
            ) : (
              <div className="agent-preview-empty">
                <div className="agent-preview-empty-card">
                  <Rocket size={24} strokeWidth={1.3} className="agent-empty-icon" />
                  <h2>{isRunning ? runningLabel || 'Building your website...' : 'Preview will appear here'}</h2>
                  <p>
                    {project.repo
                      ? `Repository ${project.repo} is connected. Check deployment status once Vercel finishes building.`
                      : 'Once your Worker finishes generating and Vercel returns a live URL, it renders right here.'}
                  </p>
                  {project.repo && (
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      disabled={checkingStatus}
                      onClick={() =>
                        checkLiveStatus({
                          targetProjId: project.id,
                          repo: project.repo,
                          vercelProject: project.vercelProject
                        })
                      }
                    >
                      <RefreshCw size={14} strokeWidth={1.6} className={checkingStatus ? 'is-spinning' : ''} />
                      <span>{checkingStatus ? 'Checking Vercel...' : 'Check live URL'}</span>
                    </button>
                  )}
                  {latestStockImages.length > 0 && (
                    <div className="agent-empty-assets">
                      <span className="agent-files-label is-mono">Selected reference photos</span>
                      <div className="agent-stock-strip">
                        {latestStockImages.map(img => (
                          <a
                            key={img.id || img.url}
                            href={img.url}
                            target="_blank"
                            rel="noreferrer"
                            className="agent-stock-thumb"
                            title={img.title}
                          >
                            <img src={img.url} alt={img.title || 'Reference'} loading="lazy" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )
          )}

          {rightTab === 'code' && (
            <div className="agent-code-pane">
              {jobFilesLoading ? (
                <div className="agent-repo-empty">
                  <Loader2 size={16} strokeWidth={1.5} className="is-spinning" />
                  <span>Loading source files from Cloudflare D1...</span>
                </div>
              ) : jobFiles.length === 0 ? (
                <div className="agent-repo-empty">
                  <span>No generated file contents saved in D1 for this session yet.</span>
                  {latestJobId && (
                    <button type="button" className="btn-secondary btn-sm" onClick={() => loadJobFiles(latestJobId)}>
                      <RefreshCw size={13} strokeWidth={1.6} />
                      <span>Load from D1</span>
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="agent-code-bar">
                    <select
                      id="agent-code-file-select"
                      name="codeFile"
                      aria-label="Select generated file"
                      className="agent-project-select is-mono"
                      value={activeCodeFile?.path || ''}
                      onChange={e => setSelectedCodePath(e.target.value)}
                    >
                      {jobFiles.map(f => (
                        <option key={f.path} value={f.path}>{f.path}</option>
                      ))}
                    </select>
                    <div className="agent-code-actions">
                      <span className="agent-file-size is-mono">
                        {activeCodeFile ? `${activeCodeFile.content.split('\n').length} lines` : ''}
                      </span>
                      <button type="button" className="btn-ghost btn-sm" onClick={handleCopyActiveCode}>
                        {codeCopied ? <Check size={13} strokeWidth={1.8} /> : <Copy size={13} strokeWidth={1.6} />}
                        <span>{codeCopied ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button type="button" className="btn-ghost btn-sm" onClick={() => handleDownloadFile(activeCodeFile)}>
                        <Download size={13} strokeWidth={1.6} />
                        <span>Download</span>
                      </button>
                      {instantPreviewHtml && (
                        <button type="button" className="btn-secondary btn-sm" onClick={handleExportInstantHtml}>
                          <span>Export HTML</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <pre className="agent-code-pre is-mono">
                    <code>{activeCodeFile?.content || ''}</code>
                  </pre>
                </>
              )}
            </div>
          )}

          {rightTab === 'files' && (
            <div className="agent-list-pane">
              {jobFiles.length > 0 && (
                <div className={`agent-qa-panel ${qaAudit.issues.length === 0 ? 'is-clean' : qaAudit.issues.some(i => i.severity === 'error') ? 'is-error' : 'is-warn'}`}>
                  <div className="agent-qa-head">
                    <span className="is-mono agent-qa-title">
                      Self-QA Score: {qaAudit.score}/100
                      {qaAudit.totalClasses > 0 ? ` · ${qaAudit.totalClasses - qaAudit.missingClasses.length}/${qaAudit.totalClasses} CSS classes matched` : ''}
                    </span>
                    {qaAudit.issues.length > 0 && (
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => {
                          const fixList = qaAudit.issues.map(i => `- ${i.message}`).join('\n')
                          setPrompt(`Fix these static QA issues in the project without removing existing features:\n${fixList}`)
                          setMobilePane('chat')
                          textareaRef.current?.focus()
                        }}
                      >
                        Queue fix in chat
                      </button>
                    )}
                  </div>
                  {qaAudit.issues.length === 0 ? (
                    <p className="agent-qa-ok">All static checks passed (CSS coverage, reset, no orphan Tailwind, valid SVG viewBox, no mock stores).</p>
                  ) : (
                    <ul className="agent-qa-list">
                      {qaAudit.issues.map((issue, idx) => (
                        <li key={`${issue.code}-${idx}`} className={`agent-qa-item is-${issue.severity}`}>
                          {issue.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              {projectFiles.length === 0 && (project.assets || []).length === 0 ? (
                <div className="agent-repo-empty">No files recorded in this session yet.</div>
              ) : (
                <>
                  {projectFiles.length > 0 && (
                    <div className="agent-list-section">
                      <h3 className="agent-list-heading is-mono">Source files ({projectFiles.length})</h3>
                      <div className="agent-file-list">
                        {projectFiles.map(f => {
                          const hasCode = jobFiles.some(jf => jf.path === f.path)
                          return (
                            <button
                              key={f.path}
                              type="button"
                              className={`agent-file-row ${hasCode ? 'is-clickable' : ''}`}
                              onClick={() => {
                                if (hasCode) {
                                  setSelectedCodePath(f.path)
                                  setRightTab('code')
                                } else if (latestJobId) {
                                  loadJobFiles(latestJobId).then(list => {
                                    if (list.some(jf => jf.path === f.path)) {
                                      setSelectedCodePath(f.path)
                                      setRightTab('code')
                                    }
                                  })
                                }
                              }}
                            >
                              <FileCode2 size={14} strokeWidth={1.5} />
                              <span className="is-mono agent-file-path">{f.path}</span>
                              <span className={`agent-file-action is-${f.action}`}>{f.action}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                  {(project.assets || []).length > 0 && (
                    <div className="agent-list-section">
                      <h3 className="agent-list-heading is-mono">Uploaded assets ({project.assets.length})</h3>
                      <div className="agent-file-list">
                        {project.assets.map(a => (
                          <div key={a.id || a.filename} className="agent-file-row">
                            <ImageIcon size={14} strokeWidth={1.5} />
                            <span className="is-mono agent-file-path">{a.repoPath}</span>
                            <span className="agent-file-size is-mono">{formatFileSize(a.size)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {rightTab === 'history' && (
            <div className="agent-list-pane">
              {projectHistory.length === 0 ? (
                <div className="agent-repo-empty">No build or deployment checks yet.</div>
              ) : (
                <div className="agent-history-list">
                  {projectHistory.map(entry => (
                    <div key={entry.id} className="agent-history-item">
                      <div className="agent-history-top">
                        <span className="agent-history-action is-mono">{entry.action}</span>
                        <span className="agent-history-time is-mono">
                          <Clock size={11} strokeWidth={1.6} />
                          <span>{formatDateTime(entry.timestamp)}</span>
                        </span>
                      </div>
                      <div className="agent-history-badges">
                        {entry.buildStatus && (
                          <StatusBadge
                            label={`Build: ${entry.buildStatus}`}
                            tone={entry.buildStatus === 'success' ? 'success' : entry.buildStatus === 'failure' || entry.buildStatus === 'error' ? 'danger' : 'muted'}
                            mono
                          />
                        )}
                        {entry.deployStatus && (
                          <StatusBadge
                            label={`Deploy: ${entry.deployStatus}`}
                            tone={String(entry.deployStatus).toUpperCase() === 'READY' ? 'success' : String(entry.deployStatus).toUpperCase() === 'ERROR' ? 'danger' : 'warning'}
                            mono
                          />
                        )}
                        {entry.commit && (
                          <span className="agent-file-chip is-mono">{entry.commit.slice(0, 7)}</span>
                        )}
                        {entry.url && (
                          <a href={entry.url} target="_blank" rel="noreferrer" className="agent-inline-link">
                            <span>Open deployment</span>
                            <ExternalLink size={11} strokeWidth={1.6} />
                          </a>
                        )}
                      </div>
                      {entry.repairError && (
                        <p className="agent-msg-text is-error-text" style={{ fontSize: '12px' }}>
                          Auto-repair: {entry.repairError}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {renderRepoPickerModal()}
      {renderDeleteModal()}
    </div>
  )
}
