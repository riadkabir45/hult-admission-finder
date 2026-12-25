import { authHeaders } from './ui'

// Thin API client for the backend.
async function get(path, opts = {}) {
  const res = await fetch(path, opts)
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return res.json()
}

export async function getFormConfig() {
  return get('/api/form/config')
}

export async function submitMatch(payload) {
  const res = await fetch('/api/match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.detail || `${res.status} ${res.statusText}`)
  }
  return res.json()
}

export async function getResult(resultId) {
  return get(`/api/results/${resultId}`)
}

export async function getMyResults() {
  return get('/api/results', { headers: authHeaders() })
}

export async function claimResult(resultId) {
  const res = await fetch(`/api/results/${resultId}/claim`, {
    method: 'POST',
    headers: authHeaders(),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.detail || `${res.status} ${res.statusText}`)
  }
  return res.json()
}

export async function getUniversities() {
  return get('/api/universities')
}

export async function getStories(secondTimer) {
  const qs = secondTimer === undefined ? '' : `?second_timer=${secondTimer}`
  return get(`/api/stories${qs}`)
}
