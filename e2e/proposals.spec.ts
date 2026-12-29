import { expect, test } from '@playwright/test'
import { apiPost, createTenantWithUiSession, expectToast, uniqueSuffix } from './helpers'

test.describe('Proposals and configuration snapshots', () => {
  test('proposal create, approve, publish, reject, inspect snapshot and rollback work end to end', async ({
    page,
    request,
  }) => {
    const suffix = uniqueSuffix()
    const { auth } = await createTenantWithUiSession(page, request, 'prop')
    await apiPost(request, auth.accessToken, '/api/v1/engine/seed', {})

    const objectName = `widget_${suffix}`
    const publishedTitle = `Add widget object ${suffix}`
    const rejectedTitle = `Reject widget change ${suffix}`

    await page.goto('/proposals')
    await expect(page.getByRole('heading', { name: 'Proposals', level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Configuration snapshots', level: 2 })).toBeVisible()

    // Create a proposal using the object definition example.
    await page.getByRole('button', { name: /new proposal/i }).first().click()
    const createDialog = page.getByRole('dialog', { name: 'New configuration proposal' })
    await createDialog.locator('#proposal-title').fill(publishedTitle)
    await createDialog.locator('#proposal-description').fill('Adds a custom widget object definition.')
    await createDialog.locator('input[id^="change-name-"]').first().fill(objectName)
    await createDialog.getByRole('button', { name: /fill example/i }).click()
    await expect(createDialog.locator('textarea[id^="change-doc-"]').first()).toHaveValue(new RegExp(objectName))
    await createDialog.getByRole('button', { name: /create proposal/i }).click()
    await expectToast(page, 'Proposal created')

    const pendingRow = page.locator('tbody tr').filter({ hasText: publishedTitle }).first()
    await expect(pendingRow).toBeVisible({ timeout: 15_000 })
    await expect(pendingRow).toContainText(/pending/i)

    // Review and approve the proposal.
    await pendingRow.getByRole('button', { name: /^review$/i }).click()
    const reviewDialog = page.getByRole('dialog', { name: `Review proposal: ${publishedTitle}` })
    await reviewDialog.locator('#review-comment').fill('Approved in E2E test')
    await reviewDialog.getByRole('button', { name: /^approve$/i }).click()
    await expectToast(page, 'Proposal approved')
    await expect(pendingRow).toContainText(/approved/i, { timeout: 15_000 })

    // Publish the approved proposal and confirm a snapshot is created.
    await pendingRow.getByRole('button', { name: /^publish$/i }).click()
    const publishDialog = page.getByRole('dialog', { name: 'Publish proposal?' })
    await publishDialog.getByRole('button', { name: /^publish$/i }).click()
    await expectToast(page, 'Proposal published')
    await expect(pendingRow).toContainText(/published/i, { timeout: 15_000 })
    const viewSnapshotButton = page.getByRole('button', { name: /^view snapshot \d+$/i }).first()
    await expect(viewSnapshotButton).toBeVisible({ timeout: 15_000 })
    const snapshotVersion = Number(
      (await viewSnapshotButton.getAttribute('aria-label'))?.match(/(\d+)$/)?.[1] ?? '0',
    )
    expect(snapshotVersion).toBeGreaterThan(0)

    // Open the snapshot JSON viewer.
    await viewSnapshotButton.click()
    const snapshotDialog = page.getByRole('dialog', { name: 'Configuration snapshot' })
    await expect(snapshotDialog).toBeVisible({ timeout: 15_000 })
    await expect(snapshotDialog.locator('.json-block')).toContainText('customer')
    await snapshotDialog.getByRole('button', { name: /^close$/i }).click()

    // Reject a second proposal.
    await page.getByRole('button', { name: /new proposal/i }).first().click()
    const secondDialog = page.getByRole('dialog', { name: 'New configuration proposal' })
    await secondDialog.locator('#proposal-title').fill(rejectedTitle)
    await secondDialog.locator('#proposal-description').fill('This one should be rejected.')
    await secondDialog.locator('input[id^="change-name-"]').first().fill(`other_${suffix}`)
    await secondDialog.getByRole('button', { name: /fill example/i }).click()
    await secondDialog.getByRole('button', { name: /create proposal/i }).click()
    await expectToast(page, 'Proposal created')

    const rejectRow = page.locator('tbody tr').filter({ hasText: rejectedTitle }).first()
    await expect(rejectRow).toBeVisible({ timeout: 15_000 })
    await rejectRow.getByRole('button', { name: /^review$/i }).click()
    const rejectDialog = page.getByRole('dialog', { name: `Review proposal: ${rejectedTitle}` })
    await rejectDialog.getByRole('button', { name: /^reject$/i }).click()
    await expectToast(page, 'Proposal rejected')
    await expect(rejectRow).toContainText(/rejected/i, { timeout: 15_000 })

    // Roll back to the first snapshot and confirm a new snapshot version is recorded.
    await page.getByRole('button', { name: `Roll back to snapshot ${snapshotVersion}` }).click()
    const rollbackDialog = page.getByRole('dialog', { name: 'Roll back configuration?' })
    await rollbackDialog.getByRole('button', { name: /^roll back$/i }).click()
    await expectToast(page, 'Configuration rolled back')
    await expect(
      page.getByRole('button', { name: `View snapshot ${snapshotVersion + 1}` }),
    ).toBeVisible({ timeout: 15_000 })
  })
})
