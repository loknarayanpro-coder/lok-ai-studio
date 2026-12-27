import {
  forwardToWorker,
  isValidRepoName,
  jsonResponse,
  requireAdminAccess
} from './_lib/proxy.js'

export async function GET(request) {
  const denied = requireAdminAccess(request)
  if (denied) return denied

  const url = new URL(request.url)
  const repo = (url.searchParams.get('repo') || '').trim()

  if (!isValidRepoName(repo)) {
    return jsonResponse({ error: 'Provide a valid repository name (?repo=name or owner/name).' }, 400)
  }

  return forwardToWorker(`/status?repo=${encodeURIComponent(repo)}`, {
    method: 'GET',
    includeAdminKey: true,
    timeoutMs: 60000
  })
}
