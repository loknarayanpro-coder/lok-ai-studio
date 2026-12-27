import {
  forwardToWorker,
  isValidProjectName,
  jsonResponse,
  requireAdminAccess
} from './_lib/proxy.js'

export async function GET(request) {
  const denied = requireAdminAccess(request)
  if (denied) return denied

  const url = new URL(request.url)
  const project = (url.searchParams.get('project') || '').trim()

  if (!isValidProjectName(project)) {
    return jsonResponse({ error: 'Provide a valid Vercel project name (?project=name).' }, 400)
  }

  return forwardToWorker(`/deployment-status?project=${encodeURIComponent(project)}`, {
    method: 'GET',
    includeAdminKey: true,
    timeoutMs: 30000
  })
}
