import { forwardToWorker, jsonResponse, requireAdminAccess } from './_lib/proxy.js'

export const maxDuration = 300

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

  const repo = typeof body.repo === 'string' ? body.repo.trim() : ''
  const instruction = typeof body.instruction === 'string' ? body.instruction.trim() : ''
  if (!repo) {
    return jsonResponse({ error: 'Repository name is required.' }, 400)
  }
  if (!instruction) {
    return jsonResponse({ error: 'Edit instruction is required.' }, 400)
  }

  return forwardToWorker('/update-project', {
    method: 'POST',
    body: { ...body, repo, instruction },
    includeAdminKey: true,
    timeoutMs: 180000
  })
}
