import { expect, test } from '@playwright/test'
import {
  DEFAULT_PASSWORD,
  apiPost,
  createTenantWithUiSession,
  expectToast,
  todayIso,
  uniqueSuffix,
} from './helpers'

test.describe('Customer portal', () => {
  test('staff invitation, portal user onboarding/acceptance, invoice visibility and checkout work end to end', async ({
    page,
    request,
    browser,
  }) => {
    const suffix = uniqueSuffix()
    const { auth } = await createTenantWithUiSession(page, request, 'portal')
    await apiPost(request, auth.accessToken, '/api/v1/engine/seed', {})
    await apiPost(request, auth.accessToken, '/api/v1/finance/objects/seed', {})

    const customer = await apiPost<{ id: string }>(
      request,
      auth.accessToken,
      '/api/v1/engine/records/customer',
      {
        name: `Portal Customer ${suffix}`,
        email: `customer_${suffix}@example.com`,
        status: 'active',
      },
    )
    const invoice = await apiPost<{ id: string; number: string }>(
      request,
      auth.accessToken,
      '/api/v1/finance/invoices',
      {
        customerId: customer.id,
        customerName: `Portal Customer ${suffix}`,
        issueDate: todayIso(),
        dueDate: todayIso(30),
        currency: 'INR',
        lines: [{ description: `Portal consulting ${suffix}`, quantity: 1, unitPrice: 250 }],
      },
    )

    // Staff creates a portal invitation and copies the acceptance link.
    await page.goto('/portal')
    await expect(page.getByRole('heading', { name: 'Customer portal', level: 1 })).toBeVisible()
    const customerSelect = page.locator('#portal-customer')
    await expect(customerSelect.locator(`option[value="${customer.id}"]`)).toBeAttached({ timeout: 15_000 })
    await customerSelect.selectOption(customer.id)
    const contactEmail = `portal_${suffix}@example.com`
    await page.locator('#portal-email').fill(contactEmail)
    await page.getByRole('button', { name: /create invitation/i }).click()
    await expectToast(page, 'Portal invite created')

    const inviteRow = page.locator('tbody tr').filter({ hasText: contactEmail }).first()
    await expect(inviteRow).toBeVisible({ timeout: 15_000 })
    await expect(inviteRow).toContainText(/pending/i)
    await inviteRow.getByRole('button', { name: /^link$/i }).click()
    const linkDialog = page.getByRole('dialog', { name: 'Invitation acceptance link' })
    await expect(linkDialog).toBeVisible({ timeout: 15_000 })
    const inviteUrl = await linkDialog.locator('#invite-link').inputValue()
    const inviteId = inviteUrl.split('/').pop() ?? ''
    expect(inviteId).not.toBe('')
    await linkDialog.getByRole('button', { name: /^close$/i }).click()

    // Onboard the contact as a PortalUser, then sign in as that user in a fresh browser context.
    const portalEmail = `portal_user_${suffix}@example.com`
    const portalUsername = `portal_${suffix}`
    await apiPost(request, auth.accessToken, '/auth/onboard-user', {
      username: portalUsername,
      email: portalEmail,
      password: DEFAULT_PASSWORD,
      firstName: 'Portal',
      lastName: 'Contact',
      isEmailVerified: true,
      role: 'PortalUser',
    })

    const portalContext = await browser.newContext()
    const portalPage = await portalContext.newPage()
    await portalPage.goto('/login')
    await portalPage.locator('#login-username').fill(portalUsername)
    await portalPage.locator('#login-password').fill(DEFAULT_PASSWORD)
    await portalPage.getByRole('button', { name: /^sign in$/i }).click()
    await expect(portalPage).toHaveURL(/\/portal$/, { timeout: 20_000 })

    // Before accepting the invitation, portal access is not active yet (errors are shown).
    await expect(portalPage.getByRole('heading', { name: 'Customer portal', level: 1 })).toBeVisible()
    await expect(portalPage.locator('.error-banner').first()).toBeVisible({ timeout: 15_000 })
    await expect(portalPage.getByText(`INV-`, { exact: false })).toHaveCount(0)

    // Accept the invitation from the deep link.
    await portalPage.goto(`/portal/invite/${inviteId}`)
    await expect(portalPage.getByRole('heading', { name: 'Accept portal invitation', level: 1 })).toBeVisible()
    await expect(portalPage.locator('#accept-invite-id')).toHaveValue(inviteId)
    await portalPage.getByRole('button', { name: /accept invitation/i }).click()
    await expectToast(portalPage, 'Invitation accepted')
    await expect(portalPage.locator('.notice-title').filter({ hasText: 'Invitation accepted' })).toBeVisible({
      timeout: 15_000,
    })
    await expect(portalPage.getByText(contactEmail).first()).toBeVisible()

    // Open the portal home: profile and only the customer's invoice are shown.
    await portalPage.getByRole('link', { name: /open customer portal/i }).click()
    await expect(portalPage).toHaveURL(/\/portal$/, { timeout: 15_000 })
    await expect(portalPage.getByRole('heading', { name: 'Your profile', level: 2 })).toBeVisible({
      timeout: 15_000,
    })
    await expect(portalPage.getByText(contactEmail).first()).toBeVisible({ timeout: 15_000 })
    const invoiceRow = portalPage.locator('tbody tr').filter({ hasText: invoice.number }).first()
    await expect(invoiceRow).toBeVisible({ timeout: 15_000 })
    await expect(invoiceRow).toContainText('250')

    // Start a hosted checkout for the outstanding balance.
    await invoiceRow.getByRole('button', { name: /^pay /i }).click()
    await expectToast(portalPage, 'Checkout started')
    const checkoutDialog = portalPage.getByRole('dialog', { name: 'Payment checkout' })
    await expect(checkoutDialog).toBeVisible({ timeout: 15_000 })
    await expect(checkoutDialog).toContainText('Razorpay')
    await expect(checkoutDialog.getByRole('link', { name: /checkout\.razorpay\.local/i })).toBeVisible()
    await checkoutDialog.getByRole('button', { name: /^close$/i }).click()
    await portalContext.close()

    // Staff can revoke an unused invitation; it disappears from the local list.
    const secondEmail = `revoke_${suffix}@example.com`
    await page.locator('#portal-customer').selectOption(customer.id)
    await page.locator('#portal-email').fill(secondEmail)
    await page.getByRole('button', { name: /create invitation/i }).click()
    await expectToast(page, 'Portal invite created')
    const revokeRow = page.locator('tbody tr').filter({ hasText: secondEmail }).first()
    await expect(revokeRow).toBeVisible({ timeout: 15_000 })
    await revokeRow.getByRole('button', { name: `Revoke invite for ${secondEmail}` }).click()
    const revokeDialog = page.getByRole('dialog', { name: 'Revoke portal invitation?' })
    await revokeDialog.getByRole('button', { name: /revoke invitation/i }).click()
    await expectToast(page, 'Portal invite revoked')
    await expect(page.locator('tbody tr').filter({ hasText: secondEmail })).toHaveCount(0)
  })
})
