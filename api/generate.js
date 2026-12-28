import { forwardToWorker, isValidRepoName, jsonResponse, requireAdminAccess } from './_lib/proxy.js'

export const maxDuration = 300

const JOB_ID_REGEX = /^job_[a-zA-Z0-9-]+$/

function isValidJobId(value) {
  return typeof value === 'string' && JOB_ID_REGEX.test(value.trim())
}

export async function GET(request) {
  const denied = requireAdminAccess(request)
  if (denied) return denied

  const url = new URL(request.url)
  const jobId = (url.searchParams.get('jobId') || url.searchParams.get('id') || '').trim()

  if (!jobId) {
    return forwardToWorker('/jobs', {
      method: 'GET',
      includeAdminKey: true,
      timeoutMs: 20000
    })
  }

  if (!isValidJobId(jobId)) {
    return jsonResponse({ error: 'Invalid jobId format.' }, 400)
  }

  const includeFiles = url.searchParams.get('includeFiles') === '1' ? '?includeFiles=1' : ''
  return forwardToWorker(`/jobs/${encodeURIComponent(jobId)}${includeFiles}`, {
    method: 'GET',
    includeAdminKey: true,
    timeoutMs: 20000
  })
}

export async function POST(request) {
  const denied = requireAdminAccess(request)
  if (denied) return denied

  let body
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400)
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse({ error: 'Request payload must be a JSON object.' }, 400)
  }

  const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : 'create'

  // Resumable single-stage step execution (short bounded call, persisted in Cloudflare D1)
  if (action === 'step' || action === 'cancel' || action === 'retry') {
    const jobId = typeof body.jobId === 'string' ? body.jobId.trim() : ''
    if (!isValidJobId(jobId)) {
      return jsonResponse({ error: 'A valid jobId is required.' }, 400)
    }
    return forwardToWorker(`/jobs/${encodeURIComponent(jobId)}/${action}`, {
      method: 'POST',
      includeAdminKey: true,
      timeoutMs: action === 'step' ? 140000 : 20000
    })
  }

  // Legacy synchronous endpoint kept only if explicitly requested
  if (action === 'legacy') {
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
    if (!prompt) {
      return jsonResponse({ error: 'A website description (prompt) is required.' }, 400)
    }
    const { action: _a, ...rest } = body
    return forwardToWorker('/generate', {
      method: 'POST',
      body: { ...rest, prompt },
      includeAdminKey: true,
      timeoutMs: 180000
    })
  }

  // Default: create persistent async job in Cloudflare D1 (returns 202 immediately)
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
  if (!prompt) {
    return jsonResponse({ error: 'A website description (prompt) is required.' }, 400)
  }
  const type = body.type === 'update' ? 'update' : 'generate'
  if (type === 'update') {
    const repo = typeof body.repo === 'string' ? body.repo.trim() : ''
    if (!repo || !isValidRepoName(repo)) {
      return jsonResponse(
        { error: 'A valid repository name is required for update jobs (owner/repo-name).' },
        400
      )
    }
  }

  const payload = {
    type,
    prompt,
    ...(type === 'update' ? { repo: body.repo.trim() } : {}),
    ...(body.projectName ? { projectName: String(body.projectName).trim() } : {}),
    ...(body.framework ? { framework: body.framework === 'html' ? 'html' : 'react-vite' } : {}),
    ...(body.idempotencyKey ? { idempotencyKey: String(body.idempotencyKey).trim().slice(0, 120) } : {})
  }

  return forwardToWorker('/jobs', {
    method: 'POST',
    body: payload,
    includeAdminKey: true,
    timeoutMs: 20000
  })
}
