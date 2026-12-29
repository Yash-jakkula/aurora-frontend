import { expect, test } from '@playwright/test'
import { createTenantWithUiSession, expectToast, uniqueSuffix } from './helpers'

test.describe('Finance', () => {
  test('overview, invoices, payments, expenses and vendors/bills work end to end', async ({
    page,
    request,
  }) => {
    const suffix = uniqueSuffix()
    await createTenantWithUiSession(page, request, 'fin')

    // Overview seeds finance objects and shows dashboard metrics.
    await page.goto('/finance')
    await expect(page.getByRole('heading', { name: 'Finance', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: /seed finance objects/i }).click()
    await expectToast(page, 'Finance objects installed')
    await expect(page.locator('.metric-card').first()).toBeVisible({ timeout: 15_000 })

    // Create a draft invoice with one line.
    await page.goto('/finance/invoices')
    await expect(page.getByRole('heading', { name: 'Invoices', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: /new invoice/i }).first().click()
    const createDialog = page.getByRole('dialog')
    await createDialog.locator('#inv-customer').fill(`Acme ${suffix}`)
    await createDialog.getByLabel('Line 1 description').fill('Consulting')
    await createDialog.getByLabel('Line 1 quantity').fill('2')
    await createDialog.getByLabel('Line 1 unit price').fill('500')
    await createDialog.getByRole('button', { name: /create draft invoice/i }).click()
    await expectToast(page, 'Invoice created')

    const row = page.locator('tbody tr').filter({ hasText: `Acme ${suffix}` }).first()
    await expect(row).toBeVisible({ timeout: 15_000 })
    await expect(row).toContainText(/draft/i)

    // View invoice modal.
    await row.getByRole('button', { name: /^view /i }).click()
    const viewDialog = page.getByRole('dialog')
    await expect(viewDialog.getByRole('heading', { name: /^invoice /i })).toBeVisible({ timeout: 15_000 })
    await expect(viewDialog.getByText('Balance', { exact: true })).toBeVisible({ timeout: 15_000 })
    await viewDialog.getByRole('button', { name: /^close$/i }).click()

    // Send invoice.
    await row.getByRole('button', { name: /^send /i }).click()
    await expectToast(page, 'Invoice sent')
    await expect(row).toContainText(/sent/i, { timeout: 15_000 })

    // Create hosted checkout.
    await row.getByRole('button', { name: /^create checkout for /i }).click()
    await expectToast(page, 'Checkout created')
    await page.getByRole('dialog', { name: /hosted payment checkout/i }).getByRole('button', { name: /^close$/i }).click()

    // Record partial payment from the invoice row.
    await row.getByRole('button', { name: /^record payment for /i }).click()
    const payDialog = page.getByRole('dialog')
    await payDialog.locator('#pay-amount').fill('100')
    await payDialog.getByRole('button', { name: /^record payment$/i }).click()
    await expectToast(page, 'Payment recorded')

    // Payments page lists the payment and records another via its modal.
    await page.goto('/finance/payments')
    await expect(page.getByRole('heading', { name: 'Payments', level: 1 })).toBeVisible()
    await expect(page.locator('tbody tr').filter({ hasText: 'bank-transfer' }).first()).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: /^record payment$/i }).first().click()
    const dialog = page.getByRole('dialog')
    const invoiceSelect = dialog.locator('#payment-invoice')
    const options = await invoiceSelect.locator('option').allTextContents()
    const target = options.find((option) => option.includes(`Acme ${suffix}`))
    expect(target).toBeTruthy()
    await invoiceSelect.selectOption({ label: target! })
    await dialog.locator('#payment-amount').fill('25')
    await dialog.getByRole('button', { name: /^record payment$/i }).click()
    await expectToast(page, 'Payment recorded')

    // Expenses page.
    await page.goto('/finance/expenses')
    await expect(page.getByRole('heading', { name: 'Expenses', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: /new expense/i }).first().click()
    const expenseDialog = page.getByRole('dialog')
    await expenseDialog.locator('#expense-title').fill(`Travel ${suffix}`)
    await expenseDialog.locator('#expense-amount').fill('75')
    await expenseDialog.getByRole('button', { name: /submit expense/i }).click()
    await expectToast(page, 'Expense submitted')
    await expect(page.locator('tbody tr').filter({ hasText: `Travel ${suffix}` }).first()).toBeVisible({ timeout: 15_000 })

    // Vendors and vendor bills.
    await page.goto('/finance/vendors')
    await expect(page.getByRole('heading', { name: 'Vendors & bills', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: /new vendor/i }).first().click()
    const vendorDialog = page.getByRole('dialog')
    await vendorDialog.locator('#vendor-name').fill(`Vendor ${suffix}`)
    await vendorDialog.locator('#vendor-email').fill(`vendor_${suffix}@example.com`)
    await vendorDialog.getByRole('button', { name: /create vendor/i }).click()
    await expectToast(page, 'Vendor created')
    const vendorRow = page.locator('tbody tr').filter({ hasText: `Vendor ${suffix}` }).first()
    await expect(vendorRow).toBeVisible({ timeout: 15_000 })
    await vendorRow.getByRole('button', { name: /create bill/i }).click()
    const billDialog = page.getByRole('dialog')
    await billDialog.locator('#bill-number').fill(`BILL-${suffix}`)
    await billDialog.locator('#bill-amount').fill('400')
    await billDialog.getByRole('button', { name: /create bill/i }).click()
    await expectToast(page, 'Vendor bill created')
    await expect(page.getByText(`BILL-${suffix}`, { exact: true })).toBeVisible({ timeout: 15_000 })
  })
})
