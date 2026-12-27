import { forwardToWorker, requireAdminAccess } from './_lib/proxy.js'

export async function GET(request) {
  const denied = requireAdminAccess(request)
  if (denied) return denied

  return forwardToWorker('/repos', {
    method: 'GET',
    includeAdminKey: true,
    timeoutMs: 30000
  })
}
