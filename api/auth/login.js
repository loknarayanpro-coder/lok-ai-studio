import {
  buildSessionCookie,
  getAdminKey,
  getStudioPassword,
  jsonResponse,
  safeEqual,
  signSessionToken
} from '../_lib/proxy.js'

export async function POST(request) {
  const adminKey = getAdminKey()
  if (!adminKey) {
    return jsonResponse(
      {
        error: 'LOK_ADMIN_KEY is not configured in Vercel environment variables.',
        code: 'ADMIN_KEY_MISSING'
      },
      503
    )
  }

  let body
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400)
  }

  const submitted = typeof body?.passphrase === 'string' ? body.passphrase.trim() : ''
  if (!submitted) {
    return jsonResponse({ error: 'Passphrase is required.' }, 400)
  }

  const expected = getStudioPassword() || adminKey
  if (!safeEqual(submitted, expected)) {
    return jsonResponse({ error: 'Invalid passphrase.' }, 401)
  }

  const token = signSessionToken()
  if (!token) {
    return jsonResponse({ error: 'Unable to create session token.' }, 500)
  }

  return jsonResponse(
    { authenticated: true },
    200,
    { 'Set-Cookie': buildSessionCookie(token) }
  )
}
