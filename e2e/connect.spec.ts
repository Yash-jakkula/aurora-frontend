import { expect, test } from '@playwright/test'
import { createTenantWithUiSession, expectToast, uniqueSuffix } from './helpers'

test.describe('Connect', () => {
  test('connections, webhooks, API clients and payment checkouts work end to end', async ({
    page,
    request,
  }) => {
    const suffix = uniqueSuffix()
    await createTenantWithUiSession(page, request, 'conn')

    // Connections: register and test an external system.
    await page.goto('/connect/connections')
    await expect(page.getByRole('heading', { name: 'Connections', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: /new connection/i }).first().click()
    const connDialog = page.getByRole('dialog')
    await connDialog.locator('#conn-name').fill(`CRM ${suffix}`)
    await connDialog.locator('#conn-url').fill('https://example.com')
    await connDialog.locator('#conn-auth').selectOption('api-key')
    await connDialog.locator('#conn-hosts').fill('example.com')
    await connDialog.locator('#conn-secret').fill('s3cret-value')
    await connDialog.getByRole('button', { name: /register connection/i }).click()
    await expectToast(page, 'Connection registered')
    const connRow = page.locator('tbody tr').filter({ hasText: `CRM ${suffix}` }).first()
    await expect(connRow).toBeVisible({ timeout: 15_000 })
    await connRow.getByRole('button', { name: /^test$/i }).click()
    await expectToast(page, 'Connection reachable')
    await expect(page.getByRole('heading', { name: 'Connection test result' })).toBeVisible({ timeout: 15_000 })

    // Webhooks: create, pause, resume, enqueue a delivery.
    await page.goto('/connect/webhooks')
    await expect(page.getByRole('heading', { name: 'Webhooks', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: /new subscription/i }).first().click()
    const whDialog = page.getByRole('dialog')
    await whDialog.locator('#wh-name').fill(`Hook ${suffix}`)
    await whDialog.locator('#wh-object').fill('customer')
    await whDialog.locator('#wh-events').fill('customer.created')
    await whDialog.locator('#wh-path').fill('/hook')
    await whDialog.getByRole('button', { name: /create subscription/i }).click()
    await expectToast(page, 'Webhook subscription created')
    await expect(page.getByRole('heading', { name: /signing secret/i, level: 2 })).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('#webhook-secret')).not.toHaveValue('')
    const whRow = page.locator('tbody tr').filter({ hasText: `Hook ${suffix}` }).first()
    await expect(whRow).toBeVisible({ timeout: 15_000 })

    await whRow.getByRole('button', { name: /^pause$/i }).click()
    await expectToast(page, 'Webhook paused')
    await expect(whRow.getByRole('button', { name: /^resume$/i })).toBeVisible({ timeout: 15_000 })
    await whRow.getByRole('button', { name: /^resume$/i }).click()
    await expectToast(page, 'Webhook resumed')

    await whRow.getByRole('button', { name: /^enqueue$/i }).click()
    const deliveryDialog = page.getByRole('dialog')
    await deliveryDialog.locator('#wh-delivery-event').selectOption('customer.created')
    await deliveryDialog.locator('#wh-delivery-payload').fill('{"id":"1"}')
    await deliveryDialog.getByRole('button', { name: /enqueue delivery/i }).click()
    await expectToast(page, 'Delivery queued')
    await expect(page.locator('tbody tr').filter({ hasText: 'customer.created' }).first()).toBeVisible({
      timeout: 15_000,
    })

    // API clients: create credentials, then revoke.
    await page.goto('/connect/api-clients')
    await expect(page.getByRole('heading', { name: 'API clients', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: /new api client/i }).first().click()
    const clientDialog = page.getByRole('dialog')
    await clientDialog.locator('#api-client-name').fill(`Client ${suffix}`)
    await clientDialog.locator('#api-client-role').selectOption('Admin')
    await clientDialog.locator('#api-client-ips').fill('127.0.0.1')
    await clientDialog.getByRole('button', { name: /create client/i }).click()
    await expectToast(page, 'API client created')
    await expect(page.getByRole('heading', { name: /api client credentials/i, level: 2 })).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('#api-client-id')).not.toHaveValue('')
    const clientRow = page.locator('tbody tr').filter({ hasText: `Client ${suffix}` }).first()
    await expect(clientRow).toBeVisible({ timeout: 15_000 })
    await clientRow.getByRole('button', { name: /^revoke$/i }).click()
    await page.getByRole('dialog').getByRole('button', { name: /revoke client/i }).click()
    await expectToast(page, 'API client revoked')
    await expect(clientRow.getByText(/revoked/i).first()).toBeVisible({ timeout: 15_000 })

    // Payment checkouts: create then look up by id.
    await page.goto('/connect/checkouts')
    await expect(page.getByRole('heading', { name: 'Payment checkouts', level: 1 })).toBeVisible()
    await page.locator('#checkout-ref').fill(`ref-${suffix}`)
    await page.locator('#checkout-amount').fill('1500')
    await page.locator('#checkout-description').fill(`Payment ${suffix}`)
    await page.getByRole('button', { name: /^create checkout$/i }).click()
    await expectToast(page, 'Checkout created')
    await expect(page.getByRole('heading', { name: 'Checkout created', level: 2 })).toBeVisible({
      timeout: 15_000,
    })
    await page.getByRole('button', { name: /look up checkout/i }).click()
    await expect(page.getByRole('heading', { name: 'Checkout status' })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(`ref-${suffix}`).first()).toBeVisible()
  })
})
