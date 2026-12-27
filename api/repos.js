import {
  forwardToWorker,
  isValidRepoName,
  jsonResponse,
  requireAdminAccess
} from './_lib/proxy.js'

export async function GET(request) {
  const denied = requireAdminAccess(request)
  if (denied) return denied

  return forwardToWorker('/repos', {
    method: 'GET',
    includeAdminKey: true,
    timeoutMs: 30000
  })
}

export async function DELETE(request) {
  const denied = requireAdminAccess(request)
  if (denied) return denied

  const url = new URL(request.url)
  const repo = (url.searchParams.get('repo') || '').trim()

  if (!isValidRepoName(repo)) {
    return jsonResponse({ error: 'Provide a valid repository name (?repo=owner/name).' }, 400)
  }

  const res = await forwardToWorker(`/repos?repo=${encodeURIComponent(repo)}`, {
    method: 'DELETE',
    includeAdminKey: true,
    timeoutMs: 30000
  })

  if (res.status === 404 || res.status === 405) {
    return jsonResponse(
      {
        error: 'Your Cloudflare Worker does not yet implement DELETE /repos. Delete the repository on GitHub Settings or add the DELETE /repos route to the Worker.',
        code: 'DELETE_REPO_ENDPOINT_MISSING'
      },
      501
    )
  }

  return res
}
