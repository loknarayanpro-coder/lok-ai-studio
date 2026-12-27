import {
  getAdminKey,
  getAuthMode,
  getStudioPassword,
  isSessionAuthenticated,
  jsonResponse
} from '../_lib/proxy.js'

export async function GET(request) {
  const studioPasswordConfigured = Boolean(getStudioPassword())
  const adminKeyConfigured = Boolean(getAdminKey())
  const authenticated =
    studioPasswordConfigured && adminKeyConfigured && isSessionAuthenticated(request)

  return jsonResponse({
    authenticated,
    studio_password_configured: studioPasswordConfigured,
    admin_key_configured: adminKeyConfigured,
    mode: getAuthMode()
  })
}
