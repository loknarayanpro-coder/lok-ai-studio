import { forwardToWorker, isValidRepoName, jsonResponse, requireAdminAccess } from './_lib/proxy.js'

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
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''

  if (!repo || !isValidRepoName(repo)) {
    return jsonResponse(
      { error: 'A valid repository name is required (for example: owner/repo-name).' },
      400
    )
  }
  if (!prompt) {
    return jsonResponse(
      { error: 'A non-empty update prompt is required.' },
      400
    )
  }

  return forwardToWorker('/update-project', {
    method: 'POST',
    body: { repo, prompt },
    includeAdminKey: true,
    timeoutMs: 180000
  })
}
