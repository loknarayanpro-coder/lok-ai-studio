import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Activity,
  AlertCircle,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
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
  Trash2,
  X
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import JsonInspector from '../components/JsonInspector.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import {
  compileAgentEditPrompt,
  compileAgentGenerationPrompt,
  deriveProjectSlug,
  EXAMPLE_PROMPTS,
  extractImageSearchQuery,
  humanizeAgentError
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

const STAGE_LABELS = [
  { id: 'analyzing', label: 'Analyzing' },
  { id: 'assets', label: 'Adding Assets' },
  { id: 'generating', label: 'Coding' },
  { id: 'building', label: 'Building' },
  { id: 'repairing', label: 'Repairing' },
  { id: 'ready', label: 'Ready' }
]

const MAX_POLL_CYCLES = 10
const POLL_INTERVAL_MS = 8000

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
  const [rightTab, setRightTab] = useState('preview') // 'preview' | 'files' | 'history'
  const [viewport, setViewport] = useState('desktop') // 'desktop' | 'tablet' | 'mobile'
  const [iframeKey, setIframeKey] = useState(0)
  const [mobilePane, setMobilePane] = useState('chat') // 'chat' | 'preview'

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

  // Clear pending attachments when switching projects so contexts never mix
  useEffect(() => {
    setPendingAttachments([])
    setPrompt('')
  }, [projectId])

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
    if (abortRef.current) {
      abortRef.current.abort()
    }
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current)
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
        ? `Applying changes to ${project.repo}...`
        : 'Starting autonomous build...',
      status: 'running',
      stages: {
        analyzing: 'active',
        assets: isEditMode ? 'skipped' : 'pending',
        generating: 'pending',
        building: 'pending',
        repairing: 'pending',
        ready: 'pending'
      },
      files: [],
      stockImages: [],
      raw: null,
      error: '',
      createdAt: new Date().toISOString()
    }

    setPrompt('')
    setPendingAttachments([])
    setRunningProjectId(targetProjId)
    setRunningLabel(isEditMode ? 'Editing repo...' : 'Finding assets...')

    updateAgentProject(targetProjId, curr => ({
      ...curr,
      name: !isEditMode && curr.name === 'Untitled project'
        ? deriveProjectSlug(trimmed)
        : curr.name,
      messages: [...(curr.messages || []), userMsg, assistantMsg]
    }))

    const controller = new AbortController()
    abortRef.current = controller

    try {
      if (!isEditMode) {
        // --- NEW WEBSITE GENERATION ---
        let stockImages = []
        patchAssistantMessage(targetProjId, assistantMsgId, {
          stages: {
            analyzing: 'done',
            assets: 'active',
            generating: 'pending',
            building: 'pending',
            repairing: 'pending',
            ready: 'pending'
          }
        })

        try {
          const searchQuery = extractImageSearchQuery(trimmed)
          const stockRes = await api.searchStockImages(searchQuery, 5, controller.signal)
          if (Array.isArray(stockRes?.images)) {
            stockImages = stockRes.images
          }
        } catch {
          // Graceful fallback if image provider times out
        }

        const compiledPrompt = compileAgentGenerationPrompt({
          userPrompt: trimmed,
          framework: project.framework || 'react-vite',
          stockImages,
          uploadedAssets: attachmentsToSend
        })

        setRunningLabel('Generating website...')
        patchAssistantMessage(targetProjId, assistantMsgId, {
          content: stockImages.length > 0
            ? `Found ${stockImages.length} real reference photos. Generating project files via Worker...`
            : 'Generating project files via Worker...',
          stockImages,
          stages: {
            analyzing: 'done',
            assets: stockImages.length > 0 ? 'done' : 'skipped',
            generating: 'active',
            building: 'pending',
            repairing: 'pending',
            ready: 'pending'
          }
        })

        const slug = deriveProjectSlug(trimmed)
        const data = await api.generateWebsite(
          {
            prompt: compiledPrompt,
            projectName: slug,
            framework: project.framework || 'react-vite'
          },
          controller.signal
        )

        const returnedRepo = String(firstValue(data, ['repo', 'repository', 'fullName', 'full_name', 'github.repo']) || '').trim()
        const returnedRepoUrl = safeUrl(firstValue(data, ['repoUrl', 'repo_url', 'githubUrl', 'github_url', 'github.url'])) || extractRepoUrl(returnedRepo) || ''
        const returnedVercel = String(firstValue(data, ['vercelProject', 'vercel_project', 'project', 'projectName', 'project_name']) || (returnedRepo.includes('/') ? returnedRepo.split('/')[1] : returnedRepo || slug)).trim()
        const returnedLiveUrl = safeUrl(firstValue(data, ['liveUrl', 'live_url', 'deploymentUrl', 'deployment_url', 'url'])) || ''
        const returnedFiles = normalizeFilesList(firstValue(data, ['files', 'generatedFiles', 'generated_files', 'createdFiles']))
        const summaryText = firstValue(data, ['summary', 'message']) || (
          returnedRepo
            ? `Generated and pushed ${returnedFiles.length > 0 ? `${returnedFiles.length} files` : 'project'} to ${returnedRepo}.`
            : 'Website generation completed.'
        )

        let uploadedAssets = []
        if (returnedRepo && attachmentsToSend.length > 0) {
          setRunningLabel('Uploading assets...')
          uploadedAssets = await uploadAttachmentsToRepo(returnedRepo, attachmentsToSend)
        }

        if (returnedRepo) {
          addTrackedProject({
            repo: returnedRepo,
            vercelProject: returnedVercel,
            githubUrl: returnedRepoUrl,
            liveUrl: returnedLiveUrl
          })
        }

        updateAgentProject(targetProjId, curr => ({
          ...curr,
          name: returnedVercel || curr.name,
          repo: returnedRepo || curr.repo,
          repoUrl: returnedRepoUrl || curr.repoUrl,
          vercelProject: returnedVercel || curr.vercelProject,
          liveUrl: returnedLiveUrl || curr.liveUrl,
          files: mergeProjectFiles(curr.files, returnedFiles, 'created'),
          assets: [
            ...uploadedAssets.map(({ contentBase64, svgText, ...rest }) => rest),
            ...(curr.assets || [])
          ],
          buildHistory: [
            {
              id: makeMsgId('hist'),
              timestamp: new Date().toISOString(),
              action: 'generate',
              repo: returnedRepo,
              buildStatus: firstValue(data, ['buildStatus', 'build_status']) || 'pending',
              deployStatus: firstValue(data, ['deploymentStatus', 'deployment_status']) || (returnedLiveUrl ? 'READY' : 'pending'),
              url: returnedLiveUrl
            },
            ...(curr.buildHistory || [])
          ].slice(0, 30)
        }))

        patchAssistantMessage(targetProjId, assistantMsgId, {
          status: 'done',
          content: String(summaryText),
          repo: returnedRepo,
          repoUrl: returnedRepoUrl,
          liveUrl: returnedLiveUrl,
          files: returnedFiles,
          raw: data,
          stages: {
            analyzing: 'done',
            assets: stockImages.length > 0 || uploadedAssets.length > 0 ? 'done' : 'skipped',
            generating: 'done',
            building: returnedRepo ? 'active' : 'skipped',
            repairing: 'pending',
            ready: returnedLiveUrl ? 'done' : 'pending'
          }
        })

        if (returnedLiveUrl) {
          setIframeKey(k => k + 1)
        }

        if (returnedRepo) {
          notify(`Project created: ${returnedRepo}`, 'success', 'Website generated')
          await checkLiveStatus({
            targetProjId,
            repo: returnedRepo,
            vercelProject: returnedVercel,
            msgId: assistantMsgId,
            silent: true
          })
          pollUntilSettled(targetProjId, returnedRepo, returnedVercel, assistantMsgId, 1)
        } else {
          notify('Generation finished.', 'success', 'Website generated')
        }
      } else {
        // --- TARGETED CHAT EDIT ON EXISTING REPO ---
        let uploadedAssets = []
        if (attachmentsToSend.length > 0) {
          setRunningLabel('Uploading assets...')
          uploadedAssets = await uploadAttachmentsToRepo(project.repo, attachmentsToSend)
        }

        setRunningLabel('Applying edits...')
        patchAssistantMessage(targetProjId, assistantMsgId, {
          stages: {
            analyzing: 'done',
            assets: uploadedAssets.length > 0 ? 'done' : 'skipped',
            generating: 'active',
            building: 'pending',
            repairing: 'pending',
            ready: 'pending'
          }
        })

        const editPrompt = compileAgentEditPrompt({
          userPrompt: trimmed,
          uploadedAssets
        })

        const data = await api.updateProject(
          {
            repo: project.repo,
            prompt: editPrompt
          },
          controller.signal
        )

        const updatedFiles = normalizeFilesList(firstValue(data, ['updatedFiles', 'updated_files', 'files', 'changedFiles', 'changed_files']))
        const commitSha = firstValue(data, ['commit', 'commitSha', 'commit_sha', 'sha'])
        const commitStr = typeof commitSha === 'string' ? commitSha : commitSha?.sha || ''
        const commitUrl = safeUrl(firstValue(data, ['commitUrl', 'commit_url', 'html_url'])) || ''
        const returnedLiveUrl = safeUrl(firstValue(data, ['liveUrl', 'live_url', 'deploymentUrl', 'deployment_url', 'url'])) || ''
        const summaryText = firstValue(data, ['summary', 'message']) || (
          updatedFiles.length > 0
            ? `Updated ${updatedFiles.length} file${updatedFiles.length === 1 ? '' : 's'} in ${project.repo}.`
            : `Committed changes to ${project.repo}.`
        )

        updateAgentProject(targetProjId, curr => ({
          ...curr,
          liveUrl: returnedLiveUrl || curr.liveUrl || '',
          files: mergeProjectFiles(curr.files, updatedFiles, 'updated'),
          assets: [
            ...uploadedAssets.map(({ contentBase64, svgText, ...rest }) => rest),
            ...(curr.assets || [])
          ],
          buildHistory: [
            {
              id: makeMsgId('hist'),
              timestamp: new Date().toISOString(),
              action: 'edit',
              repo: project.repo,
              commit: commitStr,
              buildStatus: firstValue(data, ['buildStatus', 'build_status']) || 'pending',
              deployStatus: firstValue(data, ['deploymentStatus', 'deployment_status']) || '',
              url: returnedLiveUrl || curr.liveUrl || ''
            },
            ...(curr.buildHistory || [])
          ].slice(0, 30)
        }))

        patchAssistantMessage(targetProjId, assistantMsgId, {
          status: 'done',
          content: String(summaryText),
          repo: project.repo,
          repoUrl: project.repoUrl || extractRepoUrl(project.repo),
          liveUrl: returnedLiveUrl || project.liveUrl,
          commit: commitStr,
          commitUrl,
          files: updatedFiles,
          raw: data,
          stages: {
            analyzing: 'done',
            assets: uploadedAssets.length > 0 ? 'done' : 'skipped',
            generating: 'done',
            building: 'active',
            repairing: 'pending',
            ready: returnedLiveUrl ? 'done' : 'pending'
          }
        })

        notify(`Edits pushed to ${project.repo}.`, 'success', 'Changes applied')
        await checkLiveStatus({
          targetProjId,
          repo: project.repo,
          vercelProject: project.vercelProject,
          msgId: assistantMsgId,
          silent: true
        })
        pollUntilSettled(targetProjId, project.repo, project.vercelProject, assistantMsgId, 1)
      }
    } catch (err) {
      const cancelled = err?.code === 'ABORTED'
      const msg = cancelled ? 'Request cancelled.' : humanizeAgentError(err)
      patchAssistantMessage(targetProjId, assistantMsgId, {
        status: cancelled ? 'cancelled' : 'error',
        content: cancelled ? 'Generation cancelled before completion.' : `Failed: ${msg}`,
        error: cancelled ? '' : msg,
        raw: err?.data || null,
        stages: {
          analyzing: 'done',
          assets: isEditMode ? 'skipped' : 'done',
          generating: 'failed',
          building: 'pending',
          repairing: 'pending',
          ready: 'pending'
        }
      })
      if (!cancelled) {
        notify(msg, 'error', isEditMode ? 'Edit failed' : 'Generation failed')
      }
    } finally {
      abortRef.current = null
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
  const isProtectedVercelPreview = Boolean(
    previewUrl && /-[a-z0-9]{9}-[a-z0-9-]+-projects\.vercel\.app/i.test(previewUrl)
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
                      return (
                        <span key={stage.id} className={`agent-stage is-${stage.status}`}>
                          {stage.status === 'active' && <Loader2 size={11} strokeWidth={2} className="is-spinning" />}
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

      {/* RIGHT PANEL: LIVE PREVIEW / FILES / HISTORY */}
      <section className="agent-preview-pane" aria-label="Live preview and files">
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
            previewUrl ? (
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

          {rightTab === 'files' && (
            <div className="agent-list-pane">
              {projectFiles.length === 0 && (project.assets || []).length === 0 ? (
                <div className="agent-repo-empty">No files recorded in this session yet.</div>
              ) : (
                <>
                  {projectFiles.length > 0 && (
                    <div className="agent-list-section">
                      <h3 className="agent-list-heading is-mono">Source files ({projectFiles.length})</h3>
                      <div className="agent-file-list">
                        {projectFiles.map(f => (
                          <div key={f.path} className="agent-file-row">
                            <FileCode2 size={14} strokeWidth={1.5} />
                            <span className="is-mono agent-file-path">{f.path}</span>
                            <span className={`agent-file-action is-${f.action}`}>{f.action}</span>
                          </div>
                        ))}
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
