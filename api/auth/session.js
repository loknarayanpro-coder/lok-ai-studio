import { getAdminKey, getAuthMode, isSessionAuthenticated, jsonResponse } from '../_lib/proxy.js'

export async function GET(request) {
  return jsonResponse({
    authenticated: isSessionAuthenticated(request),
    admin_key_configured: Boolean(getAdminKey()),
    mode: getAuthMode()
  })
}
