import { expect, test } from '@playwright/test'
import {
  apiPost,
  createTenantWithUiSession,
  expectToast,
  uniqueSuffix,
} from './helpers'

test.describe('Administration', () => {
  test('team, roles, sharing, audit and notifications work end to end', async ({ page, request }) => {
    const suffix = uniqueSuffix()
    const { auth } = await createTenantWithUiSession(page, request, 'admin')

    // Seed an object/record so sharing and audit have data to work with.
    await apiPost(request, auth.accessToken, '/api/v1/engine/seed', {})
    const customer = await apiPost<{ id: string }>(
      request,
      auth.accessToken,
      '/api/v1/engine/records/customer',
      { name: `Admin Customer ${suffix}`, email: `admin_${suffix}@example.com`, status: 'active' },
    )

    // Team: onboard a new staff member.
    await page.goto('/team')
    await expect(page.getByRole('heading', { name: 'Team', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: /onboard user/i }).first().click()
    const teamDialog = page.getByRole('dialog')
    await teamDialog.locator('#onboard-first').fill('Casey')
    await teamDialog.locator('#onboard-last').fill('Member')
    await teamDialog.locator('#onboard-username').fill(`member_${suffix}`)
    await teamDialog.locator('#onboard-email').fill(`member_${suffix}@example.com`)
    await teamDialog.locator('#onboard-password').fill('Password123!')
    await teamDialog.locator('#onboard-role').selectOption('Project Manager')
    await teamDialog.getByRole('checkbox', { name: /mark email as verified/i }).check()
    await teamDialog.getByRole('button', { name: /onboard user/i }).click()
    await expectToast(page, 'Team member onboarded')
    await expect(page.getByText(`member_${suffix}`).first()).toBeVisible({ timeout: 15_000 })
    await page.getByLabel('Filter team members').fill(suffix)
    await expect(page.locator('tbody tr').filter({ hasText: `member_${suffix}` })).toBeVisible()
    await page.getByLabel('Filter team members').fill('')

    // Roles: add a custom permission to Employee and save.
    await page.goto('/roles')
    await expect(page.getByRole('heading', { name: 'Roles & permissions', level: 1 })).toBeVisible()
    const employeeRole = page.locator('.role-list-item').filter({ hasText: /Employee/ }).first()
    await expect(employeeRole).toBeVisible({ timeout: 15_000 })
    await employeeRole.click()
    await page.locator('#custom-permission').fill(`custom.${suffix}`)
    await page.getByRole('button', { name: /add permission/i }).click()
    await page.getByRole('button', { name: /save changes/i }).click()
    const confirmDialog = page.getByRole('dialog')
    await expect(confirmDialog).toContainText(/Save permissions for Employee/i)
    await confirmDialog.getByRole('button', { name: /save permissions/i }).click()
    await expectToast(page, 'Role permissions saved')
    await expect(page.getByRole('checkbox', { name: `custom.${suffix}` })).toBeChecked()

    // Sharing: defaults, record grant, condition rule, field permission and explain.
    await page.goto('/sharing')
    await expect(page.getByRole('heading', { name: 'Sharing & access', level: 1 })).toBeVisible()
    await expect(page.locator('#share-default-object')).toBeVisible({ timeout: 15_000 })
    await page.locator('#share-default-object').selectOption('customer')
    await page.locator('#share-default-access').selectOption('private')
    await page.getByRole('button', { name: /save default access/i }).click()
    await expectToast(page, 'Sharing default saved')

    await page.getByRole('tab', { name: 'Record grants' }).click()
    await page.locator('#share-grant-object').selectOption('customer')
    await page.locator('#share-grant-record').fill(customer.id)
    await page.locator('#share-grant-type').selectOption('role')
    await page.locator('#share-grant-grantee').fill('Finance')
    await page.locator('#share-grant-access').selectOption('read')
    await page.getByRole('button', { name: /save record grant/i }).click()
    await expectToast(page, 'Record grant saved')

    await page.getByRole('tab', { name: 'Sharing rules' }).click()
    await page.locator('#share-rule-object').selectOption('customer')
    await page.locator('#share-rule-grantee').selectOption('Sales')
    await page.locator('#share-rule-conditions').fill('{"status":"active"}')
    await page.getByRole('button', { name: /create sharing rule/i }).click()
    await expectToast(page, 'Sharing rule created')

    await page.getByRole('tab', { name: 'Field permissions' }).click()
    await page.locator('#share-field-object').selectOption('customer')
    await page.locator('#share-field-role').selectOption('Employee')
    await page.locator('#share-field-name').fill('email')
    await page.getByRole('checkbox', { name: 'Can read' }).uncheck()
    await page.getByRole('button', { name: /save field permission/i }).click()
    await expectToast(page, 'Field permission saved')

    await page.getByRole('tab', { name: 'Explain access' }).click()
    await page.locator('#share-explain-object').selectOption('customer')
    await page.locator('#share-explain-record').fill(customer.id)
    await page.getByRole('button', { name: /explain access/i }).click()
    await expect(page.getByRole('heading', { name: 'Decision', level: 2 })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(/Allowed|Denied/).first()).toBeVisible({ timeout: 15_000 })

    // Audit: shows record creation and supports text filtering.
    await page.goto('/audit')
    await expect(page.getByRole('heading', { name: 'Audit log', level: 1 })).toBeVisible()
    await expect(page.locator('tbody tr').first()).toBeVisible({ timeout: 15_000 })
    await page.getByLabel('Filter audit events').fill('record.created')
    await expect(page.locator('tbody tr').filter({ hasText: 'record.created' }).first()).toBeVisible({
      timeout: 15_000,
    })
    await page.getByLabel('Filter audit events').fill('')

    // Notifications: always renders with either cards or an empty state.
    await page.goto('/notifications')
    await expect(page.getByRole('heading', { name: 'Notifications', level: 1 })).toBeVisible()
    await expect(page.locator('.notification-card, .empty-state').first()).toBeVisible({ timeout: 15_000 })
  })
})
