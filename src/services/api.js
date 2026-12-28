const DEFAULT_TIMEOUT_MS = 30000
const RETRYABLE_CODES = new Set(['TIMEOUT', 'NETWORK_ERROR'])

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

let unauthorizedHandler = null

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === 'function' ? fn : null
}

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR', data = null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.data = data
  }
}

async function request(path, options = {}) {
  const {
    method = 'GET',
    body,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal,
    retries = method === 'GET' ? 1 : 0
  } = options

  let lastErr
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await requestOnce(path, { method, body, timeoutMs, signal })
    } catch (err) {
      lastErr = err
      const canRetry = attempt < retries && RETRYABLE_CODES.has(err?.code) && !signal?.aborted
      if (!canRetry) throw err
      await sleep(450)
    }
  }
  throw lastErr
}

async function requestOnce(path, options = {}) {
  const {
    method = 'GET',
    body,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal
  } = options

  const controller = new AbortController()
  const onExternalAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) {
      throw new ApiError('Request cancelled', { code: 'ABORTED' })
    }
    signal.addEventListener('abort', onExternalAbort, { once: true })
  }

  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const headers = { Accept: 'application/json' }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
    }

    const res = await fetch(path, {
      method,
      headers,
      credentials: 'same-origin',
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal
    })

    const rawText = await res.text()
    let data = null
    if (rawText) {
      try {
        data = JSON.parse(rawText)
      } catch {
        data = { raw: rawText }
      }
    }

    if (!res.ok) {
      const msg =
        (data && typeof data === 'object' && (data.error || data.message)) ||
        `Request failed with status ${res.status}`
      const code = (data && data.code) || (res.status === 401 ? 'AUTH_REQUIRED' : 'HTTP_ERROR')
      if (res.status === 401 && path !== '/api/auth/login' && path !== '/api/auth/session' && unauthorizedHandler) {
        unauthorizedHandler(msg)
      }
      throw new ApiError(msg, {
        status: res.status,
        code,
        data
      })
    }

    return data ?? {}
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (error?.name === 'AbortError') {
      if (signal?.aborted) {
        throw new ApiError('Request cancelled', { code: 'ABORTED' })
      }
      throw new ApiError('Request timed out. The backend took too long to respond.', {
        status: 504,
        code: 'TIMEOUT'
      })
    }
    throw new ApiError('Network error. Unable to reach the Studio API.', {
      status: 0,
      code: 'NETWORK_ERROR'
    })
  } finally {
    clearTimeout(timer)
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort)
    }
  }
}

export const api = {
  getHealth(signal) {
    return request('/api/health', { method: 'GET', timeoutMs: 20000, signal, retries: 1 })
  },

  getSession(signal) {
    return request('/api/auth/session', { method: 'GET', timeoutMs: 15000, signal, retries: 1 })
  },

  login(password) {
    return request('/api/auth/login', {
      method: 'POST',
      body: { password },
      timeoutMs: 15000
    })
  },

  logout() {
    return request('/api/auth/logout', { method: 'POST', timeoutMs: 10000 })
  },

  sendChat(message, signal) {
    return request('/api/chat', {
      method: 'POST',
      body: { message },
      timeoutMs: 65000,
      signal
    })
  },

  generateWebsite(payload, signal) {
    return request('/api/generate', {
      method: 'POST',
      body: { ...payload, action: 'legacy' },
      timeoutMs: 185000,
      signal
    })
  },

  createJob(payload, signal) {
    return request('/api/generate', {
      method: 'POST',
      body: { ...payload, action: 'create' },
      timeoutMs: 25000,
      signal
    })
  },

  listJobs(signal) {
    return request('/api/generate', {
      method: 'GET',
      timeoutMs: 20000,
      signal,
      retries: 1
    })
  },

  getJob(jobId, includeFiles = false, signal) {
    const qs = new URLSearchParams({ jobId })
    if (includeFiles) qs.set('includeFiles', '1')
    return request(`/api/generate?${qs.toString()}`, {
      method: 'GET',
      timeoutMs: 20000,
      signal,
      retries: 1
    })
  },

  stepJob(jobId, signal) {
    return request('/api/generate', {
      method: 'POST',
      body: { action: 'step', jobId },
      timeoutMs: 150000,
      signal
    })
  },

  retryJob(jobId, signal) {
    return request('/api/generate', {
      method: 'POST',
      body: { action: 'retry', jobId },
      timeoutMs: 25000,
      signal
    })
  },

  cancelJob(jobId, signal) {
    return request('/api/generate', {
      method: 'POST',
      body: { action: 'cancel', jobId },
      timeoutMs: 20000,
      signal
    })
  },

  updateProject(payload, signal) {
    return request('/api/update-project', {
      method: 'POST',
      body: payload,
      timeoutMs: 185000,
      signal
    })
  },

  getBuildStatus(repo, signal) {
    return request(`/api/status?repo=${encodeURIComponent(repo)}`, {
      method: 'GET',
      timeoutMs: 65000,
      signal
    })
  },

  getDeploymentStatus(project, signal) {
    return request(`/api/deployment-status?project=${encodeURIComponent(project)}`, {
      method: 'GET',
      timeoutMs: 35000,
      signal
    })
  },

  getRepos(signal) {
    return request('/api/repos', {
      method: 'GET',
      timeoutMs: 30000,
      signal
    })
  },

  deleteRepo(repo, { target = 'both', project = '' } = {}, signal) {
    const qs = new URLSearchParams({ repo, target })
    if (project) qs.set('project', project)
    return request(`/api/repos?${qs.toString()}`, {
      method: 'DELETE',
      timeoutMs: 30000,
      signal
    })
  },

  getAssets(repo, signal) {
    return request(`/api/assets?repo=${encodeURIComponent(repo)}`, {
      method: 'GET',
      timeoutMs: 25000,
      signal
    })
  },

  uploadAsset(payload, signal) {
    return request('/api/assets', {
      method: 'POST',
      body: payload,
      timeoutMs: 45000,
      signal
    })
  },

  deleteAsset(repo, filename, signal) {
    return request(`/api/assets?repo=${encodeURIComponent(repo)}&filename=${encodeURIComponent(filename)}`, {
      method: 'DELETE',
      timeoutMs: 30000,
      signal
    })
  },

  runQaCheck(url, signal) {
    return request('/api/qa-check', {
      method: 'POST',
      body: { url },
      timeoutMs: 30000,
      signal
    })
  },

  searchStockImages(query, limit = 6, signal) {
    return request(`/api/assets?q=${encodeURIComponent(query)}&limit=${limit}`, {
      method: 'GET',
      timeoutMs: 15000,
      signal
    })
  }
}
