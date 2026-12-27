import {
  forwardToWorker,
  getAdminKey,
  getAuthMode,
  getStudioPassword,
  getWorkerUrl,
  isSessionAuthenticated,
  jsonResponse
} from './_lib/proxy.js'

export async function GET(request) {
  const upstreamRes = await forwardToWorker('/', {
    method: 'GET',
    includeAdminKey: false,
    timeoutMs: 12000
  })

  let worker = null
  try {
    worker = await upstreamRes.json()
  } catch {
    worker = null
  }

  let workerHost = ''
  try {
    workerHost = new URL(getWorkerUrl()).host
  } catch {
    workerHost = 'configured'
  }

  const studioPasswordConfigured = Boolean(getStudioPassword())
  const adminKeyConfigured = Boolean(getAdminKey())

  return jsonResponse(
    {
      proxy_ok: true,
      worker_reachable: upstreamRes.ok,
      worker_status_code: upstreamRes.status,
      worker_host: workerHost,
      checked_at: new Date().toISOString(),
      auth: {
        studio_password_configured: studioPasswordConfigured,
        admin_key_configured: adminKeyConfigured,
        authenticated:
          studioPasswordConfigured && adminKeyConfigured && isSessionAuthenticated(request),
        mode: getAuthMode()
      },
      worker
    },
    200
  )
}
