import { expect, test } from '@playwright/test'
import {
  apiPost,
  createTenantWithUiSession,
  expectToast,
  uniqueSuffix,
} from './helpers'

test.describe('Billing runs', () => {
  test('billing source, run review, exclude/include and invoice generation work end to end', async ({
    page,
    request,
  }) => {
    const suffix = uniqueSuffix()
    const { auth } = await createTenantWithUiSession(page, request, 'bill')
    await apiPost(request, auth.accessToken, '/api/v1/engine/seed', {})
    await apiPost(request, auth.accessToken, '/api/v1/engine/records/project', {
      name: `Billing Project ${suffix}`,
      status: 'active',
      customer: `Customer ${suffix}`,
      budget: 100,
    })

    await page.goto('/billing')
    await expect(page.getByRole('heading', { name: 'Billing runs', level: 1 })).toBeVisible()

    // Create a billing source.
    await page.getByRole('button', { name: /new source/i }).first().click()
    const sourceDialog = page.getByRole('dialog')
    await sourceDialog.locator('#bs-dev').fill(`billing-source-${suffix}`)
    await sourceDialog.locator('#bs-label').fill(`Billing Source ${suffix}`)
    await sourceDialog.locator('#bs-object').fill('project')
    await sourceDialog.locator('#bs-amount').fill('budget')
    await sourceDialog.locator('#bs-customer').fill('customer')
    await sourceDialog.locator('#bs-description').fill('name')
    await sourceDialog.getByRole('button', { name: /save source/i }).click()
    await expectToast(page, 'Billing source saved')

    // Start a billing run for December 2026.
    await page.getByRole('button', { name: /new run/i }).first().click()
    const runDialog = page.getByRole('dialog')
    await runDialog.locator('#br-start').fill('2026-12-01')
    await runDialog.locator('#br-end').fill('2026-12-31')
    await runDialog.getByRole('checkbox', { name: new RegExp(`Billing Source ${suffix}`) }).check()
    await runDialog.getByRole('button', { name: /start run/i }).click()
    await expectToast(page, 'Billing run created')

    // Starting a run opens its detail page.
    await expect(page).toHaveURL(/\/billing\/runs\/[0-9a-f-]+$/, { timeout: 15_000 })
    await expect(page.getByRole('heading', { name: 'Billing run', level: 1 })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('Run items')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(`Billing Project ${suffix}`)).toBeVisible({ timeout: 15_000 })

    // Exclude the staged item with a reason.
    await page.getByLabel(/^Select item Billing Project/).first().check()
    await page.locator('#review-reason').fill('Not billable under contract')
    await page.getByRole('button', { name: /exclude selected/i }).click()
    await expectToast(page, 'Items excluded')

    // Re-include it.
    await page.getByRole('button', { name: /^include \(/i }).click()
    await page.getByLabel(/^Select item Billing Project/).first().check()
    await page.getByRole('button', { name: /include selected/i }).click()
    await expectToast(page, 'Items included')

    // Generate draft invoices after review.
    await page.getByRole('button', { name: /generate invoices/i }).first().click()
    const confirmDialog = page.getByRole('dialog', { name: /generate draft invoices/i })
    await confirmDialog.getByRole('button', { name: /generate invoices/i }).click()
    await expectToast(page, 'Invoices generated')
    await expect(page.getByRole('heading', { name: 'Generated invoices', level: 2 })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(`Customer ${suffix}`).first()).toBeVisible({ timeout: 15_000 })
    await page.getByRole('link', { name: /open invoices/i }).click()
    await expect(page).toHaveURL(/\/finance\/invoices$/)
    await expect(page.locator('tbody tr').filter({ hasText: `Customer ${suffix}` }).first()).toBeVisible({ timeout: 15_000 })
  })
})

test.describe('Content, sites and media', () => {
  test('documents, sites and media flows work end to end', async ({ page, request }) => {
    const suffix = uniqueSuffix()
    await createTenantWithUiSession(page, request, 'content')

    // Documents: save draft, publish, preview, and check history.
    await page.goto('/content')
    await expect(page.getByRole('heading', { name: 'Documents', level: 1 })).toBeVisible()
    await page.locator('#doc-space').fill('kb')
    await page.locator('#doc-key').fill(`article-${suffix}`)
    await page.locator('#doc-content').fill(`# Hello ${suffix}\n\nPublished body.`)
    await page.getByRole('button', { name: /save draft/i }).click()
    await expectToast(page, 'Draft saved')
    await page.getByRole('button', { name: /publish document/i }).click()
    await expect(page.getByText(/Published .* version/i).first()).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('cell', { name: new RegExp(`v1|1`) }).first()).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: /preview published/i }).click()
    const previewDialog = page.getByRole('dialog', { name: 'Published document' })
    await expect(previewDialog).toBeVisible({ timeout: 15_000 })
    await expect(previewDialog).toContainText(`Hello ${suffix}`)
    await previewDialog.getByRole('button', { name: /^close$/i }).click()

    // Save a second draft and load history via publish version action.
    await page.locator('#doc-content').fill(`# Hello ${suffix} v2\n\nUpdated body.`)
    await page.getByRole('button', { name: /save draft/i }).click()
    await expectToast(page, 'Draft saved')
    await expect(page.getByRole('button', { name: /publish v2/i })).toBeVisible({ timeout: 15_000 })

    // Sites: create a draft, preview it, then publish it.
    await page.goto('/sites')
    await expect(page.getByRole('heading', { name: 'Sites', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: /new site/i }).first().click()
    const siteDialog = page.getByRole('dialog')
    await siteDialog.locator('#site-dev').fill(`site-${suffix}`)
    await siteDialog.locator('#site-name').fill(`Site ${suffix}`)
    await siteDialog.locator('#site-domains').fill(`www.${suffix}.example.com`)
    await siteDialog.locator('#site-theme').fill('{"primary":"#4f46e5"}')
    await siteDialog.getByRole('button', { name: /create site draft/i }).click()
    await expectToast(page, 'Site created')
    await expect(page.getByText(`Site ${suffix}`).first()).toBeVisible({ timeout: 15_000 })

    const siteCard = page.locator('section.card').filter({ hasText: `site-${suffix}` }).first()
    await siteCard.getByRole('button', { name: /^preview$/i }).click()
    const sitePreview = page.getByRole('dialog', { name: new RegExp(`Preview: Site ${suffix}`) })
    await expect(sitePreview).toBeVisible({ timeout: 15_000 })
    await expect(sitePreview).toContainText('Welcome')
    await sitePreview.getByRole('button', { name: /^close$/i }).click()

    await siteCard.getByRole('button', { name: /^publish$/i }).click()
    await expectToast(page, 'Site published')
    await expect(siteCard.getByText('Published').first()).toBeVisible({ timeout: 15_000 })

    // Media: upload, then delete with confirmation.
    await page.goto('/media')
    await expect(page.getByRole('heading', { name: 'Media', level: 1 })).toBeVisible()
    await page.getByLabel('Media file').setInputFiles({
      name: `logo-${suffix}.txt`,
      mimeType: 'text/plain',
      buffer: Buffer.from('media bytes'),
    })
    await page.getByRole('button', { name: /^upload$/i }).click()
    await expectToast(page, 'Media uploaded')
    await expect(page.getByText(`logo-${suffix}.txt`, { exact: true })).toBeVisible({ timeout: 15_000 })
    await page.locator('.media-card').filter({ hasText: `logo-${suffix}.txt` }).getByRole('button', { name: /^delete$/i }).click()
    await page.getByRole('dialog').getByRole('button', { name: /delete media/i }).click()
    await expectToast(page, 'Media deleted')
    await expect(page.getByText(`logo-${suffix}.txt`, { exact: true })).toHaveCount(0)
  })
})
