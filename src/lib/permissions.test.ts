import { describe, expect, it } from 'vitest'
import {
  hasAnyPermission,
  hasPermission,
  isPrivileged,
  resolvePermissions,
  roleHasPermission,
} from './permissions'
import type { RoleResponse } from '../api/types'

const roles: RoleResponse[] = [
  { name: 'Admin', permissions: ['*'] },
  { name: 'Finance', permissions: ['finance.dashboard', 'invoices.*', 'payments.read'] },
  { name: 'Sales', permissions: ['records.read', 'invoices.read'] },
  { name: 'Employee', permissions: [] },
]

describe('permission utilities', () => {
  it('recognizes privileged roles', () => {
    expect(isPrivileged(['Owner'])).toBe(true)
    expect(isPrivileged(['Admin'])).toBe(true)
    expect(isPrivileged(['System'])).toBe(true)
    expect(isPrivileged(['Finance', 'Sales'])).toBe(false)
    expect(isPrivileged([])).toBe(false)
  })

  it('matches exact, wildcard and prefix permissions', () => {
    expect(roleHasPermission(['*'], 'anything.at.all')).toBe(true)
    expect(roleHasPermission(['records.read'], 'records.read')).toBe(true)
    expect(roleHasPermission(['records.read'], 'records.write')).toBe(false)
    expect(roleHasPermission(['invoices.*'], 'invoices.read')).toBe(true)
    expect(roleHasPermission(['invoices.*'], 'invoices.send')).toBe(true)
    expect(roleHasPermission(['invoices.*'], 'invoice.read')).toBe(false)
    expect(roleHasPermission([], 'records.read')).toBe(false)
  })

  it('resolves and merges permissions from multiple roles', () => {
    expect(resolvePermissions(['Owner'], roles)).toEqual(['*'])
    expect(resolvePermissions(['Admin'], roles)).toEqual(['*'])
    const resolved = resolvePermissions(['Finance', 'Sales'], roles)
    expect(resolved).toEqual(
      expect.arrayContaining(['finance.dashboard', 'invoices.*', 'payments.read', 'records.read']),
    )
    expect(resolved).toHaveLength(5)
  })

  it('ignores unknown roles and supports wildcard checks through resolved permissions', () => {
    expect(resolvePermissions(['Unknown'], roles)).toEqual([])
    const resolved = resolvePermissions(['Finance'], roles)
    expect(hasPermission(resolved, 'invoices.create')).toBe(true)
    expect(hasAnyPermission(resolved, ['records.read', 'payments.read'])).toBe(true)
    expect(hasAnyPermission(resolved, ['records.read', 'expenses.read'])).toBe(false)
    expect(hasAnyPermission(resolved, [])).toBe(false)
  })
})
