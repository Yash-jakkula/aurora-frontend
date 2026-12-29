import { describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider, useAuth } from './AuthContext'
import { ToastProvider } from '../context/ToastContext'
import { platformApi } from '../api/aurora'
import {
  SESSION_STORAGE_KEY,
  UNAUTHORIZED_EVENT,
  getStoredSession,
  setStoredSession,
} from '../api/client'
import type { AuthResponse, RoleResponse, UserResponse } from '../api/types'
import { ApiError } from '../api/client'

const ADMIN_USER: UserResponse = {
  id: 'user-1',
  organisationId: 'tenant-1',
  organisationName: 'Acme',
  businessArea: 'Consulting',
  organisationEmail: 'org@acme.test',
  isOrganisationEmailVerified: true,
  username: 'admin',
  email: 'admin@acme.test',
  isEmailVerified: true,
  firstName: 'Ada',
  lastName: 'Lovelace',
  roleId: 'role-admin',
  role: 'Admin',
}

const AUTH_RESPONSE: AuthResponse = {
  accessToken: 'token-123',
  expiresAt: '2099-01-01T00:00:00Z',
  user: ADMIN_USER,
}

const ROLES: RoleResponse[] = [
  { name: 'Admin', permissions: ['*'] },
  { name: 'Finance', permissions: ['invoices.*'] },
  { name: 'Employee', permissions: ['records.read'] },
]

function Probe() {
  const auth = useAuth()
  return (
    <div>
      <span data-testid="authenticated">{String(auth.isAuthenticated)}</span>
      <span data-testid="loading">{String(auth.isLoadingIdentity)}</span>
      <span data-testid="roles">{auth.roleNames.join(',')}</span>
      <span data-testid="permissions">{auth.permissions.join(',')}</span>
      <span data-testid="tenant">{auth.tenantId ?? 'none'}</span>
      <span data-testid="portal">{String(auth.isPortalUser)}</span>
      <span data-testid="can-invoice">{String(auth.can('invoices.read'))}</span>
      <span data-testid="can-any">{String(auth.canAny(['records.write', 'records.read']))}</span>
      <span data-testid="user">{auth.user?.firstName ?? 'none'}</span>
      <button type="button" onClick={() => auth.login(AUTH_RESPONSE)}>
        login
      </button>
      <button type="button" onClick={() => auth.logout()}>
        logout
      </button>
      <button type="button" onClick={() => void auth.refreshIdentity()}>
        refresh
      </button>
    </div>
  )
}

function renderAuth(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>,
  )
  return client
}

describe('AuthProvider', () => {
  it('starts unauthenticated when no session exists', () => {
    renderAuth()
    expect(screen.getByTestId('authenticated')).toHaveTextContent('false')
    expect(screen.getByTestId('roles')).toHaveTextContent('')
    expect(screen.getByTestId('tenant')).toHaveTextContent('none')
    expect(screen.getByTestId('can-invoice')).toHaveTextContent('false')
  })

  it('restores a valid stored session and resolves identity, roles and permissions', async () => {
    setStoredSession({
      accessToken: 'token-123',
      expiresAt: '2099-01-01T00:00:00Z',
      user: { ...ADMIN_USER, role: 'Employee' },
    })
    const meSpy = vi.spyOn(platformApi, 'me').mockResolvedValue({
      tenantId: 'tenant-1',
      slug: 'acme',
      userId: 'user-1',
      roles: ['Employee'],
      isPortalUser: false,
    })
    const rolesSpy = vi.spyOn(platformApi, 'roles').mockResolvedValue(ROLES)
    renderAuth()

    expect(screen.getByTestId('authenticated')).toHaveTextContent('true')
    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'))
    await waitFor(() => expect(screen.getByTestId('roles')).toHaveTextContent('Employee'))
    expect(meSpy).toHaveBeenCalled()
    expect(rolesSpy).toHaveBeenCalled()
    expect(screen.getByTestId('tenant')).toHaveTextContent('tenant-1')
    expect(screen.getByTestId('permissions')).toHaveTextContent('records.read')
    expect(screen.getByTestId('can-invoice')).toHaveTextContent('false')
    expect(screen.getByTestId('can-any')).toHaveTextContent('true')
    expect(screen.getByTestId('user')).toHaveTextContent('Ada')
    expect(screen.getByTestId('portal')).toHaveTextContent('false')
  })

  it('grants wildcard permissions to privileged roles', async () => {
    setStoredSession({
      accessToken: 'token-123',
      expiresAt: '2099-01-01T00:00:00Z',
      user: ADMIN_USER,
    })
    vi.spyOn(platformApi, 'me').mockResolvedValue({
      tenantId: 'tenant-1',
      slug: 'acme',
      userId: 'user-1',
      roles: ['Admin'],
      isPortalUser: false,
    })
    vi.spyOn(platformApi, 'roles').mockResolvedValue(ROLES)
    renderAuth()
    await waitFor(() => expect(screen.getByTestId('permissions')).toHaveTextContent('*'))
    expect(screen.getByTestId('can-invoice')).toHaveTextContent('true')
  })

  it('detects portal users from identity or role', async () => {
    setStoredSession({
      accessToken: 'token-123',
      expiresAt: '2099-01-01T00:00:00Z',
      user: { ...ADMIN_USER, role: 'PortalUser' },
    })
    vi.spyOn(platformApi, 'me').mockRejectedValue(new ApiError(403, 'Forbidden'))
    vi.spyOn(platformApi, 'roles').mockResolvedValue(ROLES)
    renderAuth()
    await waitFor(() => expect(screen.getByTestId('portal')).toHaveTextContent('true'))
    expect(screen.getByTestId('roles')).toHaveTextContent('PortalUser')
  })

  it('clears an expired session found at startup', () => {
    setStoredSession({ accessToken: 'expired', expiresAt: '2000-01-01T00:00:00Z', user: ADMIN_USER })
    renderAuth()
    expect(screen.getByTestId('authenticated')).toHaveTextContent('false')
    expect(getStoredSession()).toBeNull()
  })

  it('logs in, stores the session, clears cached queries and logs out', async () => {
    const client = renderAuth()
    client.setQueryData(['stale'], 'value')

    await userEvent.click(screen.getByRole('button', { name: 'login' }))
    expect(screen.getByTestId('authenticated')).toHaveTextContent('true')
    expect(getStoredSession()?.accessToken).toBe('token-123')
    expect(getStoredSession()?.expiresAt).toBe('2099-01-01T00:00:00Z')
    expect(client.getQueryData(['stale'])).toBeUndefined()

    client.setQueryData(['stale'], 'value')
    await userEvent.click(screen.getByRole('button', { name: 'logout' }))
    expect(screen.getByTestId('authenticated')).toHaveTextContent('false')
    expect(getStoredSession()).toBeNull()
    expect(window.localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
    expect(client.getQueryData(['stale'])).toBeUndefined()
  })

  it('logs out and notifies when the client emits an unauthorized event', async () => {
    setStoredSession({
      accessToken: 'token-123',
      expiresAt: '2099-01-01T00:00:00Z',
      user: ADMIN_USER,
    })
    vi.spyOn(platformApi, 'me').mockResolvedValue({
      tenantId: 'tenant-1',
      slug: 'acme',
      userId: 'user-1',
      roles: ['Admin'],
      isPortalUser: false,
    })
    vi.spyOn(platformApi, 'roles').mockResolvedValue(ROLES)
    const client = renderAuth()
    await waitFor(() => expect(screen.getByTestId('roles')).toHaveTextContent('Admin'))
    client.setQueryData(['cached'], 'data')

    act(() => {
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT))
    })

    expect(screen.getByTestId('authenticated')).toHaveTextContent('false')
    expect(getStoredSession()).toBeNull()
    expect(client.getQueryData(['cached'])).toBeUndefined()
    expect(await screen.findByText('Session expired')).toBeInTheDocument()
    expect(screen.getByText('Please sign in again to continue.')).toBeInTheDocument()
  })

  it('refreshes identity on demand', async () => {
    setStoredSession({
      accessToken: 'token-123',
      expiresAt: '2099-01-01T00:00:00Z',
      user: ADMIN_USER,
    })
    const meSpy = vi.spyOn(platformApi, 'me').mockResolvedValue({
      tenantId: 'tenant-1',
      slug: 'acme',
      userId: 'user-1',
      roles: ['Admin'],
      isPortalUser: false,
    })
    vi.spyOn(platformApi, 'roles').mockResolvedValue(ROLES)
    renderAuth()
    await waitFor(() => expect(screen.getByTestId('roles')).toHaveTextContent('Admin'))
    const callsBefore = meSpy.mock.calls.length
    await userEvent.click(screen.getByRole('button', { name: 'refresh' }))
    await waitFor(() => expect(meSpy.mock.calls.length).toBeGreaterThan(callsBefore))
  })

  it('logs out automatically when the session expires while mounted', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false })
    const expiresAt = new Date(Date.now() + 1000).toISOString()
    setStoredSession({ accessToken: 'token-123', expiresAt, user: ADMIN_USER })
    vi.spyOn(platformApi, 'me').mockResolvedValue({
      tenantId: 'tenant-1',
      slug: 'acme',
      userId: 'user-1',
      roles: ['Admin'],
      isPortalUser: false,
    })
    vi.spyOn(platformApi, 'roles').mockResolvedValue(ROLES)
    renderAuth()
    expect(screen.getByTestId('authenticated')).toHaveTextContent('true')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500)
    })
    expect(screen.getByTestId('authenticated')).toHaveTextContent('false')
    expect(getStoredSession()).toBeNull()
  })
})
