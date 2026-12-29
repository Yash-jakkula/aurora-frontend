import { expect, test } from '@playwright/test'
import { apiPost, createTenantWithUiSession, expectToast, uniqueSuffix } from './helpers'

test.describe('Import and templates', () => {
  test('templates preview/patches and CSV import preview/commit work end to end', async ({ page, request }) => {
    const suffix = uniqueSuffix()
    const { auth } = await createTenantWithUiSession(page, request, 'imp')
    await apiPost(request, auth.accessToken, '/api/v1/engine/seed', {})

    // Templates: select a catalog template, inspect tabs and preview installation.
    await page.goto('/templates')
    await expect(page.getByRole('heading', { name: 'Templates', level: 1 })).toBeVisible()
    const firstTemplate = page.locator('.template-card').first()
    await expect(firstTemplate).toBeVisible({ timeout: 15_000 })
    await firstTemplate.click()
    await expect(page.getByRole('heading', { name: 'Software Consulting Company', level: 2 })).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByRole('tab', { name: /metadata patches/i })).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('.patch-card').first()).toBeVisible({ timeout: 15_000 })

    await page.getByRole('tab', { name: /manifest yaml/i }).click()
    await expect(page.locator('.patch-yaml').first()).toBeVisible()
    await page.getByRole('tab', { name: /^installation$/i }).click()
    await expect(page.locator('.notice-title').filter({ hasText: 'Installation guidance' })).toBeVisible()

    await page.getByRole('button', { name: /preview installation/i }).click()
    const previewDialog = page.getByRole('dialog').filter({ hasText: /idempotent procedure/i })
    await expect(previewDialog).toBeVisible({ timeout: 15_000 })
    await expect(previewDialog.getByText(/no changes were/i)).toBeVisible({ timeout: 15_000 })
    await previewDialog.getByRole('button', { name: /^close$/i }).click()

    // Import: upload a CSV, preview mappings and commit records.
    await page.goto('/import')
    await expect(page.getByRole('heading', { name: 'Import records', level: 1 })).toBeVisible()
    await page.locator('#import-object').selectOption('customer')
    const csv = [
      'name,email,status',
      `Import Alpha ${suffix},alpha_${suffix}@example.com,active`,
      `Import Beta ${suffix},beta_${suffix}@example.com,inactive`,
    ].join('\n')
    await page.locator('#import-file').setInputFiles({
      name: `customers-${suffix}.csv`,
      mimeType: 'text/csv',
      buffer: Buffer.from(csv, 'utf8'),
    })
    await page.getByRole('button', { name: /preview import/i }).click()
    await expect(page.getByRole('heading', { name: `Preview: customers-${suffix}.csv`, level: 2 })).toBeVisible({
      timeout: 15_000,
    })
    // Confirm explicit mapping in case suggestions differ.
    await page.getByLabel('Map column name').selectOption('name')
    await page.getByLabel('Map column email').selectOption('email')
    await page.getByLabel('Map column status').selectOption('status')

    await page.getByRole('button', { name: /commit import/i }).click()
    await expectToast(page, 'Import committed')
    await expect(page.getByRole('heading', { name: 'Commit result', level: 2 })).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('.stat-pill').filter({ hasText: 'Imported' })).toContainText('2')

    await page.getByRole('link', { name: /open customer records/i }).click()
    await expect(page).toHaveURL(/\/records\/customer$/, { timeout: 15_000 })
    await expect(page.getByText(`Import Alpha ${suffix}`, { exact: true }).first()).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(`Import Beta ${suffix}`, { exact: true }).first()).toBeVisible({ timeout: 15_000 })
  })
})
