import { buildClearSessionCookie, jsonResponse } from '../_lib/proxy.js'

export async function POST() {
  return jsonResponse(
    { authenticated: false },
    200,
    { 'Set-Cookie': buildClearSessionCookie() }
  )
}
