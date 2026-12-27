import {
  forwardToWorker,
  getAdminKey,
  getAuthMode,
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

  return jsonResponse(
    {
      proxy_ok: true,
      worker_reachable: upstreamRes.ok,
      worker_status_code: upstreamRes.status,
      worker_host: workerHost,
      checked_at: new Date().toISOString(),
      auth: {
        admin_key_configured: Boolean(getAdminKey()),
        authenticated: isSessionAuthenticated(request),
        mode: getAuthMode()
      },
      worker
    },
    200
  )
}
