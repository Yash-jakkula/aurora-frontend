import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App } from './App'
import { AuthProvider } from './auth/AuthContext'
import { ToastProvider } from './context/ToastContext'
import { analyticsApi, notificationsApi, platformApi, portalApi } from './api/aurora'
import { ApiError, setStoredSession } from './api/client'
import type { UserResponse } from './api/types'

const BASE_USER: UserResponse = {
  id: 'user-1',
  organisationId: 'tenant-1',
  organisationName: 'Acme',
  businessArea: 'Consulting',
  organisationEmail: 'org@acme.test',
  isOrganisationEmailVerified: true,
  username: 'user',
  email: 'user@acme.test',
  isEmailVerified: true,
  firstName: 'Ada',
  lastName: 'Lovelace',
  roleId: 'role-1',
  role: 'Employee',
}

function authenticate(role: string, permissions: string[], portal = false) {
  setStoredSession({
    accessToken: 'token-123',
    expiresAt: '2099-01-01T00:00:00Z',
    user: { ...BASE_USER, role },
  })
  vi.spyOn(platformApi, 'me').mockResolvedValue({
    tenantId: 'tenant-1',
    slug: 'acme',
    userId: 'user-1',
    roles: [role],
    isPortalUser: portal,
  })
  vi.spyOn(platformApi, 'roles').mockResolvedValue([{ name: role, permissions }])
  vi.spyOn(notificationsApi, 'list').mockResolvedValue([])
  vi.spyOn(analyticsApi, 'dashboard').mockResolvedValue({
    kind: 'management',
    tenantId: 'tenant-1',
    metrics: [],
    generatedAt: '2026-12-24T10:00:00Z',
  })
}

function renderApp(entry: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[entry]}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('App routing and guards', () => {
  it('redirects unauthenticated visitors to the login screen', async () => {
    renderApp('/dashboard')
    expect(await screen.findByRole('heading', { name: 'Sign in to Aurora' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument()
  })

  it('shows an access restricted screen when the role lacks the route permission', async () => {
    authenticate('Employee', ['records.read'])
    renderApp('/finance')
    expect(await screen.findByRole('heading', { name: 'Access restricted' })).toBeInTheDocument()
    expect(screen.getByText(/does not include the permission required/i)).toBeInTheDocument()
  })

  it('renders a 404 screen for unknown routes', async () => {
    authenticate('Employee', ['records.read'])
    renderApp('/does-not-exist')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByText('404')).toBeInTheDocument()
  })

  it('redirects portal users away from staff routes to the portal', async () => {
    authenticate('PortalUser', ['portal.read'], true)
    vi.spyOn(portalApi, 'me').mockRejectedValue(new ApiError(403, 'Portal access is not active'))
    vi.spyOn(portalApi, 'invoices').mockRejectedValue(new ApiError(403, 'Portal access is not active'))
    renderApp('/dashboard')
    expect(await screen.findByRole('heading', { name: 'Customer portal' })).toBeInTheDocument()
    expect((await screen.findAllByText('Portal access is not active')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('heading', { name: /good (morning|afternoon|evening)/i })).not.toBeInTheDocument()
  })

  it('redirects authenticated staff away from auth screens to the dashboard', async () => {
    authenticate('Admin', ['*'])
    renderApp('/login')
    expect(
      await screen.findByRole('heading', { name: /good (morning|afternoon|evening), Ada/i }),
    ).toBeInTheDocument()
  })

  it('renders the dashboard with permission-filtered quick links', async () => {
    authenticate('Finance', ['finance.dashboard', 'invoices.read'])
    renderApp('/dashboard')
    expect(
      await screen.findByRole('heading', { name: /good (morning|afternoon|evening), Ada/i }),
    ).toBeInTheDocument()
    // Finance can see invoices quick link, but not connect integrations.
    await waitFor(() => expect(screen.getAllByRole('link', { name: /invoices/i }).length).toBeGreaterThan(0))
    expect(screen.queryByRole('link', { name: /integrations/i })).not.toBeInTheDocument()
  })
})
