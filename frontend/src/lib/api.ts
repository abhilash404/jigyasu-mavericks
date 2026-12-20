import { get as idbGet, set as idbSet } from 'idb-keyval'
// Small fetch wrapper for the FastAPI backend.

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? ''
const TOKEN_KEY = 'jc.token'

export class ApiError extends Error {
  status: number
  body: any
  constructor(status: number, body: any) {
    super(typeof body?.detail === 'string' ? body.detail : `Request failed (${status})`)
    this.status = status
    this.body = body
  }
}

/** Thrown when the server can't be reached at all (offline, no signal). */
export class NetworkError extends Error {}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* storage blocked */
  }
}

export function apiUrl(path: string): string {
  return path.startsWith('http') ? path : `${BASE}${path}`
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; form?: FormData; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token && opts.auth !== false) headers.Authorization = `Bearer ${token}`
  let body: BodyInit | undefined
  if (opts.form) body = opts.form
  else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(opts.body)
  }
  let res: Response
  try {
    res = await fetch(apiUrl(`/api${path}`), { method: opts.method ?? (body ? 'POST' : 'GET'), headers, body })
  } catch {
    throw new NetworkError('No connection')
  }
  const text = await res.text()
  let data: any = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = { detail: text }
  }
  if (!res.ok) throw new ApiError(res.status, data)
  return data as T
}

/**
 * Show-then-refresh: calls `onData` with the copy saved on this phone first
 * (if any), then again with fresh data from the server, and saves that copy.
 * Throws only when there is neither a saved copy nor a connection.
 */
export async function cachedApi<T>(
  path: string,
  onData: (data: T, fromCache: boolean) => unknown,
): Promise<void> {
  const key = `api:${path}`
  let hadCache = false
  let fresh: T
  try {
    const saved = await idbGet<T>(key)
    if (saved !== undefined) {
      hadCache = true
      await onData(saved, true)
    }
  } catch {
    /* storage blocked */
  }
  try {
    fresh = await api<T>(path)
  } catch (e) {
    if (!hadCache) throw e
    return
  }
  // wait for the page to finish using the fresh data before saying we're done
  await onData(fresh, false)
  try {
    idbSet(key, fresh).catch(() => {})
  } catch {
    /* storage blocked (e.g. private mode): fine, just no saved copy */
  }
}
