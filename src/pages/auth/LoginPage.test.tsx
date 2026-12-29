import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LoginPage } from './LoginPage'
import { AuthProvider } from '../../auth/AuthContext'
import { ToastProvider } from '../../context/ToastContext'
import { ApiError } from '../../api/client'
import { authApi, platformApi } from '../../api/aurora'
import type { AuthResponse, UserResponse } from '../../api/types'

const USER: UserResponse = {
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

const AUTH: AuthResponse = {
  accessToken: 'token-123',
  expiresAt: '2099-01-01T00:00:00Z',
  user: USER,
}

function renderLogin(initialEntry: string | { pathname: string; state?: unknown } = '/login') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/dashboard" element={<h1>Dashboard destination</h1>} />
              <Route path="/finance" element={<h1>Finance destination</h1>} />
              <Route path="/portal" element={<h1>Portal destination</h1>} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('LoginPage', () => {
  it('validates empty fields before calling the API', async () => {
    const loginSpy = vi.spyOn(authApi, 'login')
    renderLogin()
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))
    expect(loginSpy).not.toHaveBeenCalled()
    expect(screen.getByText('Enter your username or email.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
  })

  it('shows an error banner for invalid credentials', async () => {
    vi.spyOn(authApi, 'login').mockRejectedValue(new ApiError(401, 'Invalid credentials'))
    renderLogin()
    await userEvent.type(screen.getByLabelText(/username or email/i), 'admin')
    await userEvent.type(screen.getByLabelText(/^Password/), 'wrong-password')
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid credentials')
    expect(screen.queryByText('Dashboard destination')).not.toBeInTheDocument()
  })

  it('logs in a staff user, stores the session and navigates to the dashboard', async () => {
    const loginSpy = vi.spyOn(authApi, 'login').mockResolvedValue(AUTH)
    vi.spyOn(platformApi, 'me').mockResolvedValue({
      tenantId: 'tenant-1',
      slug: 'acme',
      userId: 'user-1',
      roles: ['Admin'],
      isPortalUser: false,
    })
    vi.spyOn(platformApi, 'roles').mockResolvedValue([{ name: 'Admin', permissions: ['*'] }])
    renderLogin()

    await userEvent.type(screen.getByLabelText(/username or email/i), '  admin  ')
    await userEvent.type(screen.getByLabelText(/^Password/), 'Password123!')
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))

    expect(loginSpy).toHaveBeenCalledWith({ usernameOrEmail: 'admin', password: 'Password123!' })
    expect(await screen.findByRole('heading', { name: 'Dashboard destination' })).toBeInTheDocument()
    expect(await screen.findByText('Welcome back, Ada')).toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem('aurora.session') ?? '{}').accessToken).toBe('token-123')
  })

  it('navigates portal users to the portal home', async () => {
    vi.spyOn(authApi, 'login').mockResolvedValue({
      ...AUTH,
      user: { ...USER, role: 'PortalUser' },
    })
    vi.spyOn(platformApi, 'me').mockResolvedValue({
      tenantId: 'tenant-1',
      slug: 'acme',
      userId: 'user-1',
      roles: ['PortalUser'],
      isPortalUser: true,
    })
    vi.spyOn(platformApi, 'roles').mockResolvedValue([{ name: 'PortalUser', permissions: ['portal.read'] }])
    renderLogin()

    await userEvent.type(screen.getByLabelText(/username or email/i), 'portal')
    await userEvent.type(screen.getByLabelText(/^Password/), 'Password123!')
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByRole('heading', { name: 'Portal destination' })).toBeInTheDocument()
  })

  it('returns to the originally requested route after login', async () => {
    vi.spyOn(authApi, 'login').mockResolvedValue(AUTH)
    vi.spyOn(platformApi, 'me').mockResolvedValue({
      tenantId: 'tenant-1',
      slug: 'acme',
      userId: 'user-1',
      roles: ['Admin'],
      isPortalUser: false,
    })
    vi.spyOn(platformApi, 'roles').mockResolvedValue([{ name: 'Admin', permissions: ['*'] }])
    renderLogin({ pathname: '/login', state: { from: { pathname: '/finance' } } })

    await userEvent.type(screen.getByLabelText(/username or email/i), 'admin')
    await userEvent.type(screen.getByLabelText(/^Password/), 'Password123!')
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByRole('heading', { name: 'Finance destination' })).toBeInTheDocument()
  })

  it('renders links to registration, password reset and verification', () => {
    renderLogin()
    expect(screen.getByRole('link', { name: /create an organisation/i })).toHaveAttribute('href', '/register')
    expect(screen.getByRole('link', { name: /forgot password/i })).toHaveAttribute('href', '/reset-password')
    expect(screen.getByRole('link', { name: /verify email/i })).toHaveAttribute('href', '/verify-email')
  })
})
