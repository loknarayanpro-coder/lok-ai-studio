import {
  buildSessionCookie,
  getAdminKey,
  getStudioPassword,
  jsonResponse,
  safeEqual,
  signSessionToken
} from '../_lib/proxy.js'

export async function POST(request) {
  const studioPassword = getStudioPassword()
  if (!studioPassword) {
    return jsonResponse(
      {
        error: 'LOK_STUDIO_PASSWORD is not configured in Vercel Production environment variables.',
        code: 'STUDIO_PASSWORD_MISSING'
      },
      503
    )
  }

  const adminKey = getAdminKey()
  if (!adminKey) {
    return jsonResponse(
      {
        error: 'LOK_ADMIN_KEY is not configured in Vercel Production environment variables.',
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

  const rawInput =
    typeof body?.password === 'string'
      ? body.password
      : typeof body?.passphrase === 'string'
        ? body.passphrase
        : ''
  const submitted = rawInput.trim()

  if (!submitted) {
    return jsonResponse({ error: 'Studio password is required.' }, 400)
  }

  if (!safeEqual(submitted, studioPassword)) {
    return jsonResponse({ error: 'Incorrect password.' }, 401)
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
