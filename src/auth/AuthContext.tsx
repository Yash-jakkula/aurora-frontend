import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  UNAUTHORIZED_EVENT,
  clearStoredSession,
  getStoredSession,
  isSessionExpired,
  setStoredSession,
  type StoredSession,
} from '../api/client'
import { platformApi } from '../api/aurora'
import type { AuthResponse, PlatformMe, RoleResponse, UserResponse } from '../api/types'
import { useToast } from '../context/ToastContext'
import { hasAnyPermission, hasPermission, resolvePermissions } from '../lib/permissions'

interface AuthContextValue {
  session: StoredSession | null
  user: UserResponse | null
  token: string | null
  me: PlatformMe | null
  roles: RoleResponse[]
  roleNames: string[]
  permissions: string[]
  tenantId: string | null
  isPortalUser: boolean
  isLoadingIdentity: boolean
  isAuthenticated: boolean
  login: (auth: AuthResponse) => void
  logout: () => void
  can: (permission: string) => boolean
  canAny: (permissions: string[]) => boolean
  refreshIdentity: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [session, setSession] = useState<StoredSession | null>(() => {
    const stored = getStoredSession()
    if (stored && isSessionExpired(stored)) {
      clearStoredSession()
      return null
    }
    return stored
  })

  const token = session?.accessToken ?? null
  const storedUser =
    session?.user && typeof session.user === 'object' && 'id' in (session.user as Record<string, unknown>)
      ? (session.user as UserResponse)
      : null

  const logout = useCallback(() => {
    clearStoredSession()
    setSession(null)
    queryClient.clear()
  }, [queryClient])

  useEffect(() => {
    const onUnauthorized = () => {
      logout()
      toast.error('Session expired', 'Please sign in again to continue.')
    }
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
  }, [logout, toast])

  useEffect(() => {
    if (!session?.expiresAt) return
    const expiresAt = Date.parse(session.expiresAt)
    if (Number.isNaN(expiresAt)) return
    const remaining = expiresAt - Date.now()
    if (remaining <= 0) {
      logout()
      return
    }
    // setTimeout limit is ~24.8 days; tokens are short-lived so this is safe.
    const timer = window.setTimeout(() => {
      logout()
      toast.warning('Session expired', 'Your session timed out. Please sign in again.')
    }, Math.min(remaining, 2_147_000_000))
    return () => window.clearTimeout(timer)
  }, [session?.expiresAt, logout, toast])

  const meQuery = useQuery({
    queryKey: ['platform', 'me', token],
    queryFn: () => platformApi.me(),
    enabled: Boolean(token),
    retry: false,
    staleTime: 30_000,
  })

  const rolesQuery = useQuery({
    queryKey: ['platform', 'roles', token],
    queryFn: () => platformApi.roles(),
    enabled: Boolean(token) && Boolean(meQuery.data),
    retry: false,
    staleTime: 30_000,
  })

  const me = meQuery.data ?? null
  const roles = rolesQuery.data ?? []

  const roleNames = useMemo(() => {
    if (me?.roles?.length) return me.roles
    if (storedUser?.role) return [storedUser.role]
    return []
  }, [me?.roles, storedUser?.role])

  const permissions = useMemo(() => resolvePermissions(roleNames, roles), [roleNames, roles])

  const login = useCallback(
    (auth: AuthResponse) => {
      const next: StoredSession = {
        accessToken: auth.accessToken,
        expiresAt: auth.expiresAt,
        user: auth.user,
      }
      setStoredSession(next)
      setSession(next)
      queryClient.clear()
    },
    [queryClient],
  )

  const refreshIdentity = useCallback(async () => {
    await Promise.all([meQuery.refetch(), rolesQuery.refetch()])
  }, [meQuery, rolesQuery])

  const can = useCallback((permission: string) => hasPermission(permissions, permission), [permissions])
  const canAny = useCallback(
    (required: string[]) => hasAnyPermission(permissions, required),
    [permissions],
  )

  const isPortalUser = Boolean(me?.isPortalUser) || roleNames.includes('PortalUser')

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: storedUser,
      token,
      me,
      roles,
      roleNames,
      permissions,
      tenantId: me?.tenantId ?? storedUser?.organisationId ?? null,
      isPortalUser,
      isLoadingIdentity: Boolean(token) && (meQuery.isLoading || (!meQuery.data && meQuery.isFetching)),
      isAuthenticated: Boolean(token),
      login,
      logout,
      can,
      canAny,
      refreshIdentity,
    }),
    [
      session,
      storedUser,
      token,
      me,
      roles,
      roleNames,
      permissions,
      isPortalUser,
      meQuery.isLoading,
      meQuery.data,
      meQuery.isFetching,
      login,
      logout,
      can,
      canAny,
      refreshIdentity,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}
