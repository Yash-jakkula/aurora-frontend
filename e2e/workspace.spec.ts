import { expect, test } from '@playwright/test'
import {
  apiPost,
  createTenantWithUiSession,
  expectToast,
  uniqueSuffix,
} from './helpers'

test.describe('Workspace, dashboard and engine', () => {
  test('dashboard, assistant, search and command palette work end to end', async ({ page, request }) => {
    const { auth } = await createTenantWithUiSession(page, request, 'dash')

    // Dashboard renders live metrics and tabs.
    await expect(page.getByRole('heading', { name: /good (morning|afternoon|evening)/i })).toBeVisible()
    await expect(page.locator('.metric-card').first()).toBeVisible({ timeout: 15_000 })
    await page.getByRole('tab', { name: 'Finance' }).click()
    await expect(page.locator('.metric-card').first()).toBeVisible()
    await page.getByRole('tab', { name: 'Sales' }).click()
    await expect(page.locator('.metric-card').first()).toBeVisible()
    await page.getByRole('tab', { name: 'Management' }).click()

    // Ask Aurora from the dashboard panel.
    await page.getByLabel('Ask Aurora a business question').fill('What are my receivables?')
    await page.getByRole('button', { name: /^ask$/i }).click()
    await expect(page.locator('.answer-card')).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('.answer-card')).toContainText(/receivable/i)

    // Assistant deep link auto-asks.
    await page.goto('/assistant?q=Which%20invoices%20are%20overdue%3F')
    await expect(page.locator('.answer-card')).toBeVisible({ timeout: 15_000 })

    // Topbar universal search navigates to the search page with results or empty state.
    await page.getByLabel('Universal search').fill('acme')
    await page.getByLabel('Universal search').press('Enter')
    await expect(page).toHaveURL(/\/search\?q=acme/)
    await expect(page.getByText('Results for')).toBeVisible()
    await expect(page.locator('.search-results, .empty-state').first()).toBeVisible({ timeout: 15_000 })
    await page.getByLabel('Search query').fill('')
    await page.getByLabel('Search query').fill('active projects')
    await page.getByRole('button', { name: /^search$/i }).click()
    await expect(page).toHaveURL(/q=active\+projects|q=active%20projects/)

    // Command palette routes without executing mutations.
    await page.getByRole('button', { name: /open universal command/i }).click()
    const dialog = page.getByRole('dialog', { name: 'Universal command' })
    await expect(dialog).toBeVisible()
    await dialog.getByLabel('Command text').fill('Show finance dashboard')
    await dialog.getByRole('button', { name: /^run$/i }).click()
    await expect(dialog.getByText('Executed: no')).toBeVisible({ timeout: 15_000 })
    await expect(dialog.locator('.command-summary')).toBeVisible()
    const openBtn = dialog.getByRole('button', { name: /open suggested screen/i })
    if (await openBtn.isVisible().catch(() => false)) {
      await openBtn.click()
      await expect(page).toHaveURL(/\/(finance|dashboard)/)
    } else {
      await page.keyboard.press('Escape')
    }

    // Configuration-changing command asks for confirmation and never executes.
    await page.keyboard.press('Control+k')
    const dialog2 = page.getByRole('dialog', { name: 'Universal command' })
    await expect(dialog2).toBeVisible()
    await dialog2.getByLabel('Command text').fill('create invoice for Acme')
    await dialog2.getByRole('button', { name: /^run$/i }).click()
    await expect(dialog2.getByText('Executed: no')).toBeVisible({ timeout: 15_000 })
    await dialog2.getByRole('button', { name: /close dialog/i }).click()

    // Notifications page renders (empty state is valid for a fresh tenant).
    await page.goto('/notifications')
    await expect(page.getByRole('heading', { name: 'Notifications', level: 1 })).toBeVisible()
    await expect(page.locator('.empty-state, .notification-card').first()).toBeVisible({ timeout: 15_000 })
  })

  test('engine records: create, filter, detail, actions, attachments, edit and archive', async ({ page, request }) => {
    const suffix = uniqueSuffix()
    const { auth } = await createTenantWithUiSession(page, request, 'eng')
    await apiPost(request, auth.accessToken, '/api/v1/engine/seed', {})

    // Objects page lists seeded objects and lets users create a draft.
    await page.goto('/objects')
    await expect(page.getByRole('heading', { name: 'Objects', level: 1 })).toBeVisible()
    await expect(page.getByText('Customer', { exact: true }).first()).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: /new object/i }).first().click()
    const createDialog = page.getByRole('dialog')
    await createDialog.locator('#obj-dev-name').fill(`ticket_${suffix}`)
    await createDialog.locator('#obj-label').fill(`Ticket ${suffix}`)
    await createDialog.getByLabel('Field name').fill('title')
    await createDialog.getByRole('button', { name: /save draft/i }).click()
    await expectToast(page, 'Object draft saved')

    // Records list and creation via modal.
    await page.goto('/records/customer')
    await expect(page.getByRole('heading', { name: 'Customer', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: /new customer/i }).first().click()
    const recordDialog = page.getByRole('dialog')
    await recordDialog.locator('#record-field-name').fill(`Acme ${suffix}`)
    await recordDialog.locator('#record-field-email').fill(`acme_${suffix}@example.com`)
    await recordDialog.locator('#record-field-status').selectOption('active')
    await recordDialog.getByRole('button', { name: /create customer/i }).click()
    await expectToast(page, 'Record created')
    await expect(page.getByRole('link', { name: `Acme ${suffix}` })).toBeVisible({ timeout: 15_000 })

    // Filter by name contains.
    await page.getByLabel('Filter field').selectOption('name')
    await page.getByLabel('Filter operator').selectOption('contains')
    await page.getByLabel('Filter value').fill(suffix)
    await page.getByRole('button', { name: /apply filters/i }).click()
    await expect(page.getByText(/1 filter\(s\) active/)).toBeVisible()
    await expect(page.getByRole('link', { name: `Acme ${suffix}` })).toBeVisible()
    await page.getByRole('button', { name: /^clear$/i }).click()

    // Open detail page.
    await page.getByRole('link', { name: `Acme ${suffix}` }).click()
    await expect(page).toHaveURL(/\/records\/customer\/[0-9a-f-]+$/)
    await expect(page.getByRole('heading', { name: `Acme ${suffix}`, level: 1 })).toBeVisible()
    await page.getByRole('button', { name: /explain access/i }).click()
    await expect(page.locator('.notice').filter({ hasText: /access (allowed|denied)/i })).toBeVisible({ timeout: 15_000 })

    // Run declared action.
    const submitAction = page.getByRole('button', { name: /^submit$/i })
    if (await submitAction.isVisible().catch(() => false)) {
      await submitAction.click()
      await expect(page.locator('.toast').filter({ hasText: /action .* (accepted|not accepted)/i })).toBeVisible({ timeout: 15_000 })
    }

    // Attachment upload and delete.
    await page.getByLabel('Attachment file').setInputFiles({
      name: `contract-${suffix}.txt`,
      mimeType: 'text/plain',
      buffer: Buffer.from('contract body'),
    })
    await page.locator('#attachment-blob-name').fill(`contract-${suffix}`)
    await page.getByRole('button', { name: /^upload$/i }).click()
    await expectToast(page, 'Attachment uploaded')
    await expect(page.getByText(`contract-${suffix}.txt`)).toBeVisible()
    await page.getByRole('button', { name: `Delete contract-${suffix}.txt` }).click()
    await page.getByRole('dialog').getByRole('button', { name: /delete attachment/i }).click()
    await expectToast(page, 'Attachment deleted')
    await expect(page.getByText(`contract-${suffix}.txt`)).toHaveCount(0)

    // Edit record.
    await page.getByRole('button', { name: /^edit$/i }).click()
    await page.getByRole('dialog').locator('#record-field-phone').fill('555-0100')
    await page.getByRole('dialog').getByRole('button', { name: /save changes/i }).click()
    await expectToast(page, 'Record updated')
    await expect(page.getByText('555-0100', { exact: true })).toBeVisible({ timeout: 15_000 })

    // Archive record and return to list.
    await page.getByRole('button', { name: /^archive$/i }).first().click()
    await page.getByRole('dialog').getByRole('button', { name: /archive record/i }).click()
    await expect(page).toHaveURL(/\/records\/customer$/, { timeout: 15_000 })
    await expectToast(page, 'Record archived')
    await expect(page.getByText('No records yet')).toBeVisible({ timeout: 15_000 })
  })
})
