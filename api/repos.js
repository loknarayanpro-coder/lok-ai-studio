import {
  forwardToWorker,
  isValidProjectName,
  isValidRepoName,
  jsonResponse,
  requireAdminAccess
} from './_lib/proxy.js'

const VALID_DELETE_TARGETS = new Set(['github', 'vercel', 'both'])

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
  const rawTarget = (url.searchParams.get('target') || 'both').trim().toLowerCase()
  const target = VALID_DELETE_TARGETS.has(rawTarget) ? rawTarget : ''
  const project = (url.searchParams.get('project') || '').trim()

  if (!target) {
    return jsonResponse({ error: 'Invalid delete target. Use github, vercel, or both.' }, 400)
  }

  if ((target === 'github' || target === 'both') && !isValidRepoName(repo)) {
    return jsonResponse({ error: 'Provide a valid repository name (?repo=owner/name).' }, 400)
  }

  if ((target === 'vercel' || target === 'both') && project && !isValidProjectName(project)) {
    return jsonResponse({ error: 'Provide a valid Vercel project name (?project=name).' }, 400)
  }

  const effectiveRepo = repo || project
  if (!effectiveRepo) {
    return jsonResponse({ error: 'Repository or Vercel project name is required.' }, 400)
  }

  const qs = new URLSearchParams({
    repo: effectiveRepo,
    target
  })
  if (project) qs.set('project', project)

  const res = await forwardToWorker(`/repos?${qs.toString()}`, {
    method: 'DELETE',
    includeAdminKey: true,
    timeoutMs: 30000
  })

  if (res.status === 405) {
    return jsonResponse(
      {
        error: 'Your Cloudflare Worker does not yet implement DELETE /repos (with target=github|vercel|both). Add the route to your Worker or delete directly in GitHub/Vercel settings.',
        code: 'DELETE_REPO_ENDPOINT_MISSING'
      },
      501
    )
  }

  if (res.status === 404) {
    const clone = res.clone()
    const payload = await clone.json().catch(() => null)
    const errText = String(payload?.error || '').toLowerCase()
    if (errText.includes('endpoint not found')) {
      return jsonResponse(
        {
          error: 'Your Cloudflare Worker does not yet implement DELETE /repos (with target=github|vercel|both). Add the route to your Worker or delete directly in GitHub/Vercel settings.',
          code: 'DELETE_REPO_ENDPOINT_MISSING'
        },
        501
      )
    }
  }

  return res
}
