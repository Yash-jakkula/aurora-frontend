import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  SESSION_STORAGE_KEY,
  UNAUTHORIZED_EVENT,
  buildQuery,
  clearStoredSession,
  encodeKeyPath,
  encodeSegment,
  errorMessage,
  getStoredSession,
  getToken,
  isSessionExpired,
  request,
  setStoredSession,
} from './client'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function jsonResponse(body: unknown, init?: ResponseInit) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  })
}

describe('session storage', () => {
  it('stores, reads and clears a session', () => {
    expect(getStoredSession()).toBeNull()
    expect(getToken()).toBeNull()
    const session = { accessToken: 'abc', expiresAt: '2099-01-01T00:00:00Z', user: { id: 'u1' } }
    setStoredSession(session)
    expect(getStoredSession()).toEqual(session)
    expect(getToken()).toBe('abc')
    clearStoredSession()
    expect(getStoredSession()).toBeNull()
  })

  it('ignores malformed stored sessions', () => {
    window.localStorage.setItem(SESSION_STORAGE_KEY, '{bad')
    expect(getStoredSession()).toBeNull()
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ expiresAt: 'x' }))
    expect(getStoredSession()).toBeNull()
  })

  it('detects expired sessions', () => {
    expect(isSessionExpired(null)).toBe(true)
    expect(isSessionExpired({ accessToken: 'a', expiresAt: '2000-01-01T00:00:00Z' })).toBe(true)
    expect(isSessionExpired({ accessToken: 'a', expiresAt: '2099-01-01T00:00:00Z' })).toBe(false)
    expect(isSessionExpired({ accessToken: 'a', expiresAt: 'not-a-date' })).toBe(false)
  })
})

describe('query and encoding helpers', () => {
  it('builds query strings while skipping empty values', () => {
    expect(buildQuery({})).toBe('')
    expect(buildQuery({ a: 1, b: 'x', c: true, d: null, e: undefined, f: '' })).toBe('?a=1&b=x&c=true')
  })

  it('encodes path segments safely', () => {
    expect(encodeSegment('a b/c')).toBe('a%20b%2Fc')
    expect(encodeKeyPath('/a b/c/d')).toBe('a%20b/c/d')
  })
})

describe('request', () => {
  it('attaches the bearer token and parses JSON', async () => {
    setStoredSession({ accessToken: 'token-1', expiresAt: '2099-01-01T00:00:00Z' })
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }))
    const result = await request<{ ok: boolean }>('/api/v1/test', {
      method: 'POST',
      body: { hello: 'world' },
      query: { page: 2 },
    })
    expect(result).toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/v1/test?page=2')
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('Bearer token-1')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(init.body).toBe(JSON.stringify({ hello: 'world' }))
  })

  it('omits auth when requested and supports text and blob responses', async () => {
    setStoredSession({ accessToken: 'token-1', expiresAt: '2099-01-01T00:00:00Z' })
    fetchMock.mockResolvedValueOnce(new Response('plain text', { status: 200 }))
    await expect(request<string>('/text', { auth: false, responseType: 'text' })).resolves.toBe('plain text')
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined()

    fetchMock.mockResolvedValueOnce(new Response('blob-data', { status: 200 }))
    const blob = await request<Blob>('/blob', { responseType: 'blob' })
    expect(blob).toBeInstanceOf(Blob)
    expect(await blob.text()).toBe('blob-data')
  })

  it('returns undefined for 204 and empty bodies', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))
    await expect(request('/empty')).resolves.toBeUndefined()
    fetchMock.mockResolvedValueOnce(new Response('', { status: 200 }))
    await expect(request('/empty-json')).resolves.toBeUndefined()
  })

  it('handles FormData without setting content type', async () => {
    const form = new FormData()
    form.append('file', 'value')
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }))
    await request('/upload', { method: 'POST', body: form })
    const init = fetchMock.mock.calls[0][1]
    expect(init.headers['Content-Type']).toBeUndefined()
    expect(init.body).toBe(form)
  })

  it('extracts API error messages and dispatches unauthorized events', async () => {
    setStoredSession({ accessToken: 'token-1', expiresAt: '2099-01-01T00:00:00Z' })
    const listener = vi.fn()
    window.addEventListener(UNAUTHORIZED_EVENT, listener)
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: 'Bad credentials' }, { status: 401, statusText: 'Unauthorized' }),
    )
    await expect(request('/secure')).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      message: 'Bad credentials',
    })
    expect(listener).toHaveBeenCalledTimes(1)
    window.removeEventListener(UNAUTHORIZED_EVENT, listener)
  })

  it('does not dispatch unauthorized for unauthenticated requests or 403 responses', async () => {
    const listener = vi.fn()
    window.addEventListener(UNAUTHORIZED_EVENT, listener)
    fetchMock.mockResolvedValueOnce(jsonResponse({ title: 'Forbidden' }, { status: 403 }))
    await expect(request('/forbidden')).rejects.toMatchObject({ status: 403, message: 'Forbidden' })
    fetchMock.mockResolvedValueOnce(new Response('', { status: 401 }))
    await expect(request('/login', { method: 'POST', auth: false })).rejects.toMatchObject({ status: 401 })
    expect(listener).not.toHaveBeenCalled()
    window.removeEventListener(UNAUTHORIZED_EVENT, listener)
  })

  it('uses fallback messages and supports array errors', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ errors: ['First problem', 'Second'] }, { status: 400, statusText: 'Bad Request' }),
    )
    await expect(request('/bad')).rejects.toMatchObject({ status: 400, message: 'First problem' })

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500, statusText: 'Server Error' }))
    await expect(request('/fail')).rejects.toMatchObject({ status: 500, message: 'Server Error' })

    fetchMock.mockResolvedValueOnce(new Response('text error', { status: 400 }))
    await expect(request('/text-fail')).rejects.toMatchObject({ message: 'text error' })
  })

  it('wraps network failures in ApiError status 0', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const error = await request('/network').catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(0)
    expect((error as ApiError).message).toContain('Unable to reach')
  })

  it('propagates abort errors', async () => {
    const abort = new DOMException('Aborted', 'AbortError')
    fetchMock.mockRejectedValue(abort)
    await expect(request('/abort')).rejects.toBe(abort)
  })

  it('formats error messages for arbitrary values', () => {
    expect(errorMessage(new ApiError(400, 'Known'))).toBe('Known')
    expect(errorMessage(new Error('Oops'))).toBe('Oops')
    expect(errorMessage('weird')).toBe('Something went wrong. Please try again.')
  })
})
