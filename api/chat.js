import { forwardToWorker, jsonResponse } from './_lib/proxy.js'

const MAX_MESSAGE_LENGTH = 16000

export async function POST(request) {
  let body
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400)
  }

  const message = typeof body?.message === 'string' ? body.message.trim() : ''
  if (!message) {
    return jsonResponse({ error: 'Message is required.' }, 400)
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return jsonResponse({ error: `Message exceeds ${MAX_MESSAGE_LENGTH} characters.` }, 400)
  }

  return forwardToWorker('/chat', {
    method: 'POST',
    body: { message },
    includeAdminKey: false,
    timeoutMs: 60000
  })
}
