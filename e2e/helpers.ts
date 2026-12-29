import { expect, type APIRequestContext, type Page } from '@playwright/test'

export const DEFAULT_PASSWORD = 'Password123!'

export interface TenantCredentials {
  username: string
  email: string
  password: string
  firstName: string
  lastName: string
  organisationName: string
}

export interface AuthSession {
  accessToken: string
  expiresAt: string
  refreshToken?: string
  user: {
    id: string
    username: string
    email: string
    firstName: string
    lastName: string
    role: string
    organisationId: string
  }
}

export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

export function makeCredentials(prefix: string, suffix = uniqueSuffix()): TenantCredentials {
  const slug = `${prefix}${suffix}`.toLowerCase().replace(/[^a-z0-9]/g, '')
  return {
    username: `user_${slug}`,
    email: `user_${slug}@example.com`,
    password: DEFAULT_PASSWORD,
    firstName: 'Test',
    lastName: 'Owner',
    organisationName: `Org ${slug}`,
  }
}

export async function registerTenant(
  request: APIRequestContext,
  prefix = 'e2e',
  overrides: Partial<TenantCredentials> = {},
): Promise<{ creds: TenantCredentials; auth: AuthSession }> {
  const suffix = uniqueSuffix()
  const creds = { ...makeCredentials(prefix, suffix), ...overrides }
  const response = await request.post('/auth/register', {
    data: {
      username: creds.username,
      email: creds.email,
      password: creds.password,
      firstName: creds.firstName,
      lastName: creds.lastName,
      organisationName: creds.organisationName,
      businessArea: 'Consulting',
      organisationEmail: `org_${suffix}@example.com`,
      isOrganisationEmailVerified: true,
      isEmailVerified: true,
      role: 'Admin',
    },
  })
  expect(response.ok(), `register failed: ${response.status()} ${await response.text()}`).toBeTruthy()
  const auth = (await response.json()) as AuthSession
  return { creds, auth }
}

export async function apiLogin(
  request: APIRequestContext,
  usernameOrEmail: string,
  password: string,
): Promise<AuthSession> {
  const response = await request.post('/auth/login', {
    data: { usernameOrEmail, password },
  })
  expect(response.ok(), `login failed: ${response.status()} ${await response.text()}`).toBeTruthy()
  return (await response.json()) as AuthSession
}

export function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` }
}

export async function apiPost<T = unknown>(
  request: APIRequestContext,
  token: string,
  path: string,
  data: unknown = {},
): Promise<T> {
  const response = await request.post(path, { data, headers: authHeaders(token) })
  expect(response.ok(), `POST ${path} failed: ${response.status()} ${await response.text()}`).toBeTruthy()
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}

export async function apiGet<T = unknown>(
  request: APIRequestContext,
  token: string,
  path: string,
): Promise<T> {
  const response = await request.get(path, { headers: authHeaders(token) })
  expect(response.ok(), `GET ${path} failed: ${response.status()} ${await response.text()}`).toBeTruthy()
  return (await response.json()) as T
}

export async function uiLogin(page: Page, username: string, password = DEFAULT_PASSWORD): Promise<void> {
  await page.goto('/login')
  await page.locator('#login-username').fill(username)
  await page.locator('#login-password').fill(password)
  await page.getByRole('button', { name: /^sign in$/i }).click()
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 })
}

export async function createTenantWithUiSession(
  page: Page,
  request: APIRequestContext,
  prefix = 'e2e',
): Promise<{ creds: TenantCredentials; auth: AuthSession }> {
  const result = await registerTenant(request, prefix)
  await uiLogin(page, result.creds.username, result.creds.password)
  return result
}

export function todayIso(offsetDays = 0): string {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() + offsetDays)
  return date.toISOString().slice(0, 10)
}

export async function expectToast(page: Page, text: string | RegExp): Promise<void> {
  await expect(page.locator('.toast').filter({ hasText: text }).first()).toBeVisible({ timeout: 15_000 })
}
