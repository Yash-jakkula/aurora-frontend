import type { ApiErrorBody } from './types'

export const SESSION_STORAGE_KEY = 'aurora.session'
export const UNAUTHORIZED_EVENT = 'aurora:unauthorized'

export interface StoredSession {
  accessToken: string
  expiresAt: string
  user?: unknown
}

export class ApiError extends Error {
  readonly status: number
  readonly body: unknown

  constructor(status: number, message: string, body?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

function storageAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
  } catch {
    return false
  }
}

export function getStoredSession(): StoredSession | null {
  if (!storageAvailable()) return null
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'accessToken' in parsed &&
      typeof (parsed as { accessToken: unknown }).accessToken === 'string'
    ) {
      return parsed as StoredSession
    }
    return null
  } catch {
    return null
  }
}

export function setStoredSession(session: StoredSession): void {
  if (!storageAvailable()) return
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  } catch {
    // Storage may be full or blocked; the in-memory session still works.
  }
}

export function clearStoredSession(): void {
  if (!storageAvailable()) return
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Ignore storage errors.
  }
}

export function getToken(): string | null {
  return getStoredSession()?.accessToken ?? null
}

export function isSessionExpired(session: StoredSession | null): boolean {
  if (!session) return true
  const expiry = Date.parse(session.expiresAt)
  if (Number.isNaN(expiry)) return false
  return expiry <= Date.now()
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

export type QueryValue = string | number | boolean | null | undefined

export function buildQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    search.set(key, String(value))
  }
  const query = search.toString()
  return query ? `?${query}` : ''
}

export interface RequestOptions {
  method?: string
  body?: unknown
  query?: Record<string, QueryValue>
  headers?: Record<string, string>
  responseType?: 'json' | 'text' | 'blob'
  auth?: boolean
  signal?: AbortSignal
}

function extractErrorMessage(status: number, body: unknown, fallback: string): string {
  if (typeof body === 'string' && body.trim()) return body.trim()
  if (body && typeof body === 'object') {
    const record = body as ApiErrorBody
    const candidate = record.error ?? record.detail ?? record.title ?? record.message
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim()
    if (Array.isArray(record.errors)) {
      const first = record.errors.find((x): x is string => typeof x === 'string')
      if (first) return first
    }
  }
  if (status === 401) return 'Your email or password is incorrect, or your session has expired.'
  if (status === 403) return 'You do not have permission to perform this action.'
  if (status === 404) return 'The requested resource was not found.'
  return fallback || `Request failed with status ${status}.`
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, headers = {}, responseType = 'json', auth = true, signal } = options
  const url = `${API_BASE}${path}${query ? buildQuery(query) : ''}`
  const finalHeaders: Record<string, string> = { Accept: 'application/json, text/plain, */*', ...headers }

  const token = auth ? getToken() : null
  if (token) finalHeaders.Authorization = `Bearer ${token}`

  let requestBody: BodyInit | undefined
  if (body !== undefined && body !== null) {
    if (body instanceof FormData || body instanceof Blob || typeof body === 'string') {
      requestBody = body
    } else {
      finalHeaders['Content-Type'] = 'application/json'
      requestBody = JSON.stringify(body)
    }
  }

  let response: Response
  try {
    response = await fetch(url, { method, headers: finalHeaders, body: requestBody, signal })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, 'Unable to reach the Aurora API. Check your connection and try again.')
  }

  if (!response.ok) {
    let errorBody: unknown = null
    const contentType = response.headers.get('content-type') ?? ''
    try {
      if (contentType.includes('json') || contentType.includes('problem+json')) {
        errorBody = await response.json()
      } else {
        const text = await response.text()
        errorBody = text || null
      }
    } catch {
      errorBody = null
    }
    const message = extractErrorMessage(response.status, errorBody, response.statusText)
    if (response.status === 401 && auth && token) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT))
      }
    }
    throw new ApiError(response.status, message, errorBody)
  }

  if (response.status === 204) return undefined as T

  if (responseType === 'blob') return (await response.blob()) as T
  if (responseType === 'text') return (await response.text()) as T

  const text = await response.text()
  if (!text) return undefined as T
  try {
    return JSON.parse(text) as T
  } catch {
    return text as T
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}

export function encodeSegment(value: string): string {
  return encodeURIComponent(value)
}

export function encodeKeyPath(value: string): string {
  return value
    .split('/')
    .filter((part) => part.length > 0)
    .map((part) => encodeURIComponent(part))
    .join('/')
}
