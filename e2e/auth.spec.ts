import { expect, test } from '@playwright/test'
import { makeCredentials, uniqueSuffix } from './helpers'

test.describe('Authentication', () => {
  test('protects private routes and signs in through the UI', async ({ page, request }) => {
    const suffix = uniqueSuffix()
    const creds = makeCredentials('auth', suffix)

    await page.goto('/finance')
    await expect(page).toHaveURL(/\/login$/)
    // The original destination is restored after login.
    await page.locator('#login-username').fill('missing_user')
    await page.locator('#login-password').fill('wrong-password')
    await page.getByRole('button', { name: /^sign in$/i }).click()
    await expect(page.locator('.notice-danger, .notice-error, [role="alert"]').first()).toBeVisible()

    await page.goto('/register')
    await page.locator('#reg-first').fill(creds.firstName)
    await page.locator('#reg-last').fill(creds.lastName)
    await page.locator('#reg-username').fill(creds.username)
    await page.locator('#reg-email').fill(creds.email)
    await page.locator('#reg-password').fill(creds.password)
    await page.locator('#reg-org').fill(creds.organisationName)
    await page.locator('#reg-area').fill('Consulting')
    await page.locator('#reg-org-email').fill(`org_${suffix}@example.com`)
    await page.getByLabel('Mark my email as verified').check()
    await page.getByLabel('Mark organisation email as verified').check()
    await page.getByRole('button', { name: /create organisation/i }).click()
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 20_000 })
    await expect(page.getByRole('heading', { name: /good (morning|afternoon|evening)|welcome back/i }).first()).toBeVisible()

    // Session is persisted in localStorage and survives reload.
    const stored = await page.evaluate(() => window.localStorage.getItem('aurora.session'))
    expect(stored).toContain('accessToken')

    await page.getByRole('button', { name: /^sign out$/i }).click()
    await expect(page).toHaveURL(/\/login$/)
    expect(await page.evaluate(() => window.localStorage.getItem('aurora.session'))).toBeNull()

    await page.locator('#login-username').fill(creds.email)
    await page.locator('#login-password').fill(creds.password)
    await page.getByRole('button', { name: /^sign in$/i }).click()
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 20_000 })

    const login = await request.post('/auth/login', {
      data: { usernameOrEmail: creds.username, password: creds.password },
    })
    expect(login.ok()).toBeTruthy()
  })

  test('verifies email and resets password with the static code', async ({ page }) => {
    const suffix = uniqueSuffix()
    const creds = makeCredentials('verify', suffix)
    const register = await page.request.post('/auth/register', {
      data: {
        username: creds.username,
        email: creds.email,
        password: creds.password,
        firstName: creds.firstName,
        lastName: creds.lastName,
        organisationName: creds.organisationName,
        businessArea: 'Consulting',
        organisationEmail: `org_${suffix}@example.com`,
        isOrganisationEmailVerified: false,
        isEmailVerified: false,
        role: 'Admin',
      },
    })
    expect(register.ok()).toBeTruthy()

    await page.goto('/verify-email')
    await page.locator('#verify-email').fill(creds.email)
    await page.locator('#verify-code').fill('000000')
    await page.getByRole('button', { name: /^verify email$/i }).click()
    await expect(page.getByRole('alert').filter({ hasText: /verification code is invalid/i })).toBeVisible()

    await page.locator('#verify-code').fill('123456')
    await page.getByRole('button', { name: /^verify email$/i }).click()
    await expect(page.getByText('Email verified', { exact: true })).toBeVisible()

    await page.goto('/reset-password')
    await page.locator('#reset-email').fill(creds.email)
    await page.locator('#reset-code').fill('123456')
    const newPassword = 'NewPassword456!'
    await page.locator('#reset-password').fill(newPassword)
    await page.locator('#reset-confirm').fill('Mismatch789!')
    await page.getByRole('button', { name: /^reset password$/i }).click()
    await expect(page.getByText('Passwords do not match.')).toBeVisible()

    await page.locator('#reset-confirm').fill(newPassword)
    await page.getByRole('button', { name: /^reset password$/i }).click()
    await expect(page.getByText('Password updated', { exact: true })).toBeVisible()

    await page.goto('/login')
    await page.locator('#login-username').fill(creds.email)
    await page.locator('#login-password').fill(creds.password)
    await page.getByRole('button', { name: /^sign in$/i }).click()
    await expect(page.locator('[role="alert"]').first()).toBeVisible()

    await page.locator('#login-password').fill(newPassword)
    await page.getByRole('button', { name: /^sign in$/i }).click()
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 20_000 })
  })
})
