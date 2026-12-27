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

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
  if (!prompt) {
    return jsonResponse({ error: 'A website description (prompt) is required.' }, 400)
  }

  const payload = { ...body, prompt }
  return forwardToWorker('/generate', {
    method: 'POST',
    body: payload,
    includeAdminKey: true,
    timeoutMs: 180000
  })
}
