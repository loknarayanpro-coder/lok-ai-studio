export function safeUrl(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    const parsed = new URL(candidate)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString()
    }
    return null
  } catch {
    return null
  }
}

export function formatTime(isoOrMs) {
  if (!isoOrMs) return '—'
  const date = new Date(isoOrMs)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function formatDateTime(isoOrMs) {
  if (!isoOrMs) return '—'
  const date = new Date(isoOrMs)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function firstValue(obj, keys) {
  if (!obj || typeof obj !== 'object') return undefined
  for (const key of keys) {
    if (key.includes('.')) {
      const val = key.split('.').reduce((acc, part) => (acc && typeof acc === 'object' ? acc[part] : undefined), obj)
      if (val !== undefined && val !== null && val !== '') return val
    } else if (obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
      return obj[key]
    }
  }
  return undefined
}

export function normalizeFilesList(value) {
  if (!value) return []
  if (Array.isArray(value)) {
    return value
      .map(item => {
        if (typeof item === 'string') return item
        if (item && typeof item === 'object') return item.path || item.name || item.file || null
        return null
      })
      .filter(Boolean)
  }
  if (typeof value === 'object') {
    return Object.keys(value)
  }
  return []
}

export function extractBuildInfo(data) {
  if (!data || typeof data !== 'object') return null
  const repo = firstValue(data, ['repo', 'repository', 'name', 'github.repo'])
  const status = firstValue(data, ['workflow_status', 'workflowStatus', 'build_status', 'buildStatus', 'status', 'state', 'build.status', 'latestRun.status'])
  const conclusion = firstValue(data, ['conclusion', 'build_conclusion', 'buildConclusion', 'result', 'build.conclusion', 'latestRun.conclusion'])
  const runUrl = safeUrl(firstValue(data, ['run_url', 'runUrl', 'html_url', 'htmlUrl', 'url', 'build.url', 'latestRun.html_url']))
  const commit = firstValue(data, ['commit', 'commit_sha', 'commitSha', 'sha', 'head_sha', 'repair_commit', 'repairCommit'])
  const branch = firstValue(data, ['branch', 'head_branch'])
  const deployment = firstValue(data, ['deployment', 'vercel'])
  return {
    repo,
    status: status !== undefined ? String(status) : null,
    conclusion: conclusion !== undefined ? String(conclusion) : null,
    runUrl,
    commit: typeof commit === 'string' ? commit : commit?.sha || null,
    branch: branch !== undefined ? String(branch) : null,
    deployment: deployment && typeof deployment === 'object' ? deployment : null,
    raw: data
  }
}

export function extractDeploymentInfo(data) {
  if (!data || typeof data !== 'object') return null
  const project = firstValue(data, ['project', 'project_name', 'projectName', 'name'])
  const state = firstValue(data, ['readyState', 'ready_state', 'state', 'status', 'deployment_status', 'deploymentStatus'])
  const url = safeUrl(firstValue(data, ['deployment_url', 'deploymentUrl', 'live_url', 'liveUrl', 'url', 'inspectorUrl']))
  const liveUrl = safeUrl(firstValue(data, ['live_url', 'liveUrl', 'production_url', 'productionUrl', 'alias', 'url']))
  const id = firstValue(data, ['deployment_id', 'deploymentId', 'id', 'uid'])
  const dashboardUrl = safeUrl(firstValue(data, ['inspector_url', 'inspectorUrl', 'dashboard_url', 'dashboardUrl']))
  const ready = typeof data.ready === 'boolean'
    ? data.ready
    : typeof state === 'string'
      ? state.toUpperCase() === 'READY'
      : null

  return {
    project: project !== undefined ? String(project) : null,
    state: state !== undefined ? String(state) : null,
    url,
    liveUrl,
    id: id !== undefined ? String(id) : null,
    dashboardUrl,
    ready,
    raw: data
  }
}

export function deriveRepairState(data) {
  if (!data || typeof data !== 'object') {
    return { code: 'unknown', label: 'No data yet', tone: 'muted' }
  }

  const repairObj = typeof data.repair === 'object' && data.repair !== null ? data.repair : null
  const rawRepairStatus = firstValue(data, [
    'repair_status',
    'repairStatus',
    'repair.status',
    'repair.state',
    'auto_repair_status'
  ])
  const conclusion = String(
    firstValue(data, ['conclusion', 'build_conclusion', 'buildConclusion', 'result', 'latestRun.conclusion']) || ''
  ).toLowerCase()
  const statusStr = String(rawRepairStatus || '').toLowerCase()

  if (statusStr.includes('limit') || statusStr.includes('max_attempts') || statusStr.includes('exhausted')) {
    return { code: 'limit_reached', label: 'Repair limit reached', tone: 'danger', detail: repairObj }
  }
  if (statusStr.includes('success') || statusStr.includes('fixed') || statusStr.includes('resolved') || statusStr.includes('repaired')) {
    return { code: 'successful', label: 'Repair successful', tone: 'success', detail: repairObj }
  }
  if (statusStr.includes('fail') || statusStr.includes('error')) {
    return { code: 'failed', label: 'Repair failed', tone: 'danger', detail: repairObj }
  }
  if (statusStr.includes('progress') || statusStr.includes('running') || statusStr.includes('repairing')) {
    return { code: 'in_progress', label: 'Repair in progress', tone: 'warning', detail: repairObj }
  }
  if (statusStr.includes('trigger') || statusStr.includes('started') || statusStr.includes('queued') || data.repair_triggered === true || data.repairTriggered === true) {
    return { code: 'triggered', label: 'Repair triggered', tone: 'warning', detail: repairObj }
  }
  if (statusStr.includes('not_needed') || statusStr.includes('none') || conclusion === 'success') {
    return { code: 'not_needed', label: 'Repair not needed', tone: 'success', detail: repairObj }
  }
  if (conclusion === 'failure' || conclusion === 'failed' || conclusion === 'error') {
    return { code: 'failed_build', label: 'Build failed — no repair reported', tone: 'danger', detail: repairObj }
  }
  return { code: 'not_needed', label: 'Repair not needed', tone: 'muted', detail: repairObj }
}

export function isTerminalBuildStatus(info) {
  if (!info) return false
  const status = (info.status || '').toLowerCase()
  const conclusion = (info.conclusion || '').toLowerCase()
  if (conclusion && ['success', 'failure', 'cancelled', 'timed_out', 'skipped'].includes(conclusion)) {
    return true
  }
  if (status === 'completed') return true
  return false
}

export function isTerminalDeploymentStatus(info) {
  if (!info) return false
  const state = (info.state || '').toUpperCase()
  return ['READY', 'ERROR', 'CANCELED', 'CANCELLED'].includes(state)
}

export function extractRepoUrl(repoOrUrl) {
  if (!repoOrUrl) return null
  const direct = safeUrl(repoOrUrl)
  if (direct && direct.includes('github.com')) return direct
  if (typeof repoOrUrl === 'string' && repoOrUrl.includes('/')) {
    return `https://github.com/${repoOrUrl.replace(/^\/+/, '')}`
  }
  return null
}

export function normalizeSlug(name) {
  if (!name || typeof name !== 'string') return ''
  return name.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '')
}
