import { expect, test } from '@playwright/test'
import { apiPost, createTenantWithUiSession, expectToast, uniqueSuffix } from './helpers'

test.describe('Workflows and approvals', () => {
  test('definition create/edit, run start, approval inbox decisions and run tracking work end to end', async ({
    page,
    request,
  }) => {
    const suffix = uniqueSuffix()
    const { auth } = await createTenantWithUiSession(page, request, 'wf')
    await apiPost(request, auth.accessToken, '/api/v1/engine/seed', {})
    const customer = await apiPost<{ id: string }>(
      request,
      auth.accessToken,
      '/api/v1/engine/records/customer',
      { name: `Workflow Customer ${suffix}`, email: `wf_${suffix}@example.com`, status: 'active' },
    )

    const definitionName = `approval_${suffix}`
    const definitionLabel = `Approval ${suffix}`

    // Create a workflow definition.
    await page.goto('/workflows')
    await expect(page.getByRole('heading', { name: 'Workflows', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: /new definition/i }).first().click()
    const definitionDialog = page.getByRole('dialog', { name: 'New workflow definition' })
    await definitionDialog.locator('#wf-name').fill(definitionName)
    await definitionDialog.locator('#wf-label').fill(definitionLabel)
    await definitionDialog.locator('#wf-object').selectOption('customer')
    await definitionDialog.locator('#wf-trigger').fill('submit')
    await definitionDialog.locator('input[id^="step-name-"]').first().fill('Manager approval')
    await definitionDialog.locator('select[id^="step-role-"]').first().selectOption('Finance')
    await definitionDialog.locator('input[id^="step-actions-"]').first().fill('notify')
    await definitionDialog.getByRole('button', { name: /save definition/i }).click()
    await expectToast(page, 'Workflow saved')

    const card = page.locator('.card').filter({ hasText: definitionLabel }).first()
    await expect(card).toBeVisible({ timeout: 15_000 })
    await expect(card).toContainText('Manager approval')

    // Edit the definition (change the label).
    await card.getByRole('button', { name: /^edit$/i }).click()
    const editDialog = page.getByRole('dialog', { name: `Edit workflow: ${definitionName}` })
    await editDialog.locator('#wf-label').fill(`${definitionLabel} edited`)
    await editDialog.getByRole('button', { name: /save definition/i }).click()
    await expectToast(page, 'Workflow saved')
    await expect(page.getByText(`${definitionLabel} edited`).first()).toBeVisible({ timeout: 15_000 })

    // Start a workflow run for the customer record.
    const editedCard = page.locator('.card').filter({ hasText: `${definitionLabel} edited` }).first()
    await editedCard.getByRole('button', { name: /^run$/i }).click()
    const runDialog = page.getByRole('dialog', { name: 'Start workflow run' })
    await runDialog.locator('#run-definition').selectOption(definitionName)
    await runDialog.locator('#run-record').fill(customer.id)
    await runDialog.getByRole('button', { name: /^start run$/i }).click()
    await expectToast(page, 'Workflow run started')
    await expect(page).toHaveURL(/\/workflows\/runs\/[0-9a-f-]+$/, { timeout: 15_000 })
    const firstRunUrl = page.url()

    // Run detail shows the pending approval.
    await expect(page.getByRole('heading', { name: 'Workflow run', level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Run details', level: 2 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Manager approval' })).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('.approval-card').first()).toContainText(/pending/i)

    // Approve from the approvals inbox with a comment.
    await page.getByRole('link', { name: /approvals inbox/i }).click()
    await expect(page).toHaveURL(/\/approvals$/)
    await expect(page.getByRole('heading', { name: 'Approvals', level: 1 })).toBeVisible()
    const approvalCard = page.locator('.approval-card').filter({ hasText: 'Manager approval' }).first()
    await expect(approvalCard).toBeVisible({ timeout: 15_000 })
    await page.getByRole('checkbox', { name: /only show steps for my roles/i }).check()
    await expect(page.locator('.approval-card, .empty-state').first()).toBeVisible({ timeout: 15_000 })
    await page.getByRole('checkbox', { name: /only show steps for my roles/i }).uncheck()
    await expect(approvalCard).toBeVisible({ timeout: 15_000 })
    await approvalCard.getByLabel('Comment for Manager approval').fill('Approved by E2E')
    await approvalCard.getByRole('button', { name: /^approve$/i }).click()
    await expectToast(page, 'Approval approved')
    await expect(page.getByRole('heading', { name: 'No approvals waiting' })).toBeVisible({ timeout: 15_000 })

    // Run detail now reports completion.
    await page.goto(firstRunUrl)
    await expect(page.locator('.detail-list')).toContainText(/completed/i, { timeout: 15_000 })
    await expect(page.locator('.approval-card').first()).toContainText(/approved/i, { timeout: 15_000 })

    // Start a second run and reject it from the run detail page.
    await page.goto('/workflows')
    await expect(page.getByText('Recent runs')).toBeVisible()
    await expect(page.locator('.recent-row').filter({ hasText: definitionName }).first()).toBeVisible({
      timeout: 15_000,
    })
    await page
      .locator('.card')
      .filter({ hasText: `${definitionLabel} edited` })
      .first()
      .getByRole('button', { name: /^run$/i })
      .click()
    const secondRunDialog = page.getByRole('dialog', { name: 'Start workflow run' })
    await secondRunDialog.locator('#run-definition').selectOption(definitionName)
    await secondRunDialog.locator('#run-record').fill(customer.id)
    await secondRunDialog.getByRole('button', { name: /^start run$/i }).click()
    await expectToast(page, 'Workflow run started')
    await expect(page).toHaveURL(/\/workflows\/runs\/[0-9a-f-]+$/, { timeout: 15_000 })
    const secondRunCard = page.locator('.approval-card').filter({ hasText: 'Manager approval' }).first()
    await expect(secondRunCard).toBeVisible({ timeout: 15_000 })
    await secondRunCard.getByRole('button', { name: /^reject$/i }).click()
    await expectToast(page, 'Approval rejected')
    await expect(page.locator('.detail-list')).toContainText(/rejected/i, { timeout: 15_000 })

    // Look up a run by id from the workflows page.
    await page.goto('/workflows')
    await page.getByLabel('Workflow run id').fill(firstRunUrl.split('/').pop() ?? '')
    await page.getByRole('button', { name: /open run/i }).click()
    await expect(page).toHaveURL(/\/workflows\/runs\/[0-9a-f-]+$/, { timeout: 15_000 })
    await expect(page.getByRole('heading', { name: 'Workflow run', level: 1 })).toBeVisible()
  })
})
