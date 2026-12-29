import type { RoleResponse } from '../api/types'

export const PRIVILEGED_ROLES = ['Owner', 'Admin', 'System'] as const

/** All permission keys used by the backend API plus common wildcard families. */
export const KNOWN_PERMISSIONS: string[] = [
  '*',
  'manage_metadata',
  'records.read',
  'records.create',
  'records.update',
  'records.delete',
  'platform.roles.manage',
  'platform.sharing.manage',
  'workflows.manage',
  'workflows.approve',
  'proposals.create',
  'proposals.review',
  'proposals.publish',
  'invoices.create',
  'invoices.read',
  'invoices.update',
  'invoices.send',
  'payments.create',
  'payments.read',
  'expenses.create',
  'expenses.read',
  'vendors.create',
  'vendors.read',
  'bills.create',
  'bills.read',
  'finance.dashboard',
  'manage_billing',
  'manage_content',
  'connect.integrations.manage',
  'connect.payments.manage',
  'portal.invite',
  'portal.read',
]

export const ROLE_NAMES: string[] = [
  'Owner',
  'Admin',
  'Finance',
  'Marketing',
  'Sales',
  'Project Manager',
  'Employee',
  'User',
  'PortalUser',
]

export function isPrivileged(roles: string[]): boolean {
  return roles.some((role) => (PRIVILEGED_ROLES as readonly string[]).includes(role))
}

/**
 * Checks whether any of the given roles grants the required permission.
 * Supports exact permissions, `*` and prefix wildcards such as `invoices.*`.
 */
export function roleHasPermission(permissions: string[], required: string): boolean {
  for (const permission of permissions) {
    if (permission === '*' || permission === required) return true
    if (permission.endsWith('.*')) {
      const prefix = permission.slice(0, -1) // keep trailing dot
      if (required.startsWith(prefix)) return true
    }
  }
  return false
}

export function resolvePermissions(roles: string[], roleDefinitions: RoleResponse[]): string[] {
  if (isPrivileged(roles)) return ['*']
  const byName = new Map(roleDefinitions.map((role) => [role.name, role.permissions]))
  const merged = new Set<string>()
  for (const role of roles) {
    for (const permission of byName.get(role) ?? []) merged.add(permission)
  }
  return [...merged]
}

export function hasPermission(permissions: string[], required: string): boolean {
  return roleHasPermission(permissions, required)
}

export function hasAnyPermission(permissions: string[], required: string[]): boolean {
  return required.some((permission) => roleHasPermission(permissions, permission))
}
