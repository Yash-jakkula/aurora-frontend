import { describe, expect, it } from 'vitest'
import { searchResultRoute, toAppRoute } from './links'

describe('link mapping', () => {
  it('returns frontend routes and rejects empty or api links', () => {
    expect(toAppRoute(null)).toBeNull()
    expect(toAppRoute('')).toBeNull()
    expect(toAppRoute('   ')).toBeNull()
    expect(toAppRoute('/dashboard')).toBe('/dashboard')
    expect(toAppRoute('/portal')).toBe('/portal')
    expect(toAppRoute('/api/v1/unmapped')).toBeNull()
    expect(toAppRoute('https://example.com')).toBeNull()
  })

  it('maps backend API links to frontend routes', () => {
    expect(toAppRoute('/api/v1/finance/invoices/123')).toBe('/finance/invoices')
    expect(toAppRoute('/api/v1/finance/invoices')).toBe('/finance/invoices')
    expect(toAppRoute('/api/v1/finance/payments/1')).toBe('/finance/payments')
    expect(toAppRoute('/api/v1/finance/expenses')).toBe('/finance/expenses')
    expect(toAppRoute('/api/v1/finance/vendors/1')).toBe('/finance/vendors')
    expect(toAppRoute('/api/v1/finance/dashboard')).toBe('/finance')
    expect(toAppRoute('/api/v1/dashboards/finance')).toBe('/dashboard')
    expect(toAppRoute('/api/v1/engine/records/customer/abc')).toBe('/records/customer')
    expect(toAppRoute('/api/v1/engine/objects')).toBe('/objects')
    expect(toAppRoute('/api/v1/workflows/approvals')).toBe('/approvals')
    expect(toAppRoute('/api/v1/workflows/definitions')).toBe('/workflows')
    expect(toAppRoute('/api/v1/workflows/runs/1')).toBe('/workflows')
    expect(toAppRoute('/api/v1/billing/runs/1')).toBe('/billing')
    expect(toAppRoute('/api/v1/proposals/1')).toBe('/proposals')
    expect(toAppRoute('/api/v1/portal/invoices')).toBe('/portal')
    expect(toAppRoute('/api/v1/notifications')).toBe('/notifications')
    expect(toAppRoute('/api/v1/connect/connections')).toBe('/connect/connections')
    expect(toAppRoute('/api/v1/content/documents/1')).toBe('/content')
    expect(toAppRoute('/api/v1/sites/1')).toBe('/sites')
    expect(toAppRoute('/api/v1/media/1')).toBe('/media')
    expect(toAppRoute('/api/v1/attachments/1')).toBe('/records')
    expect(toAppRoute('/api/v1/templates')).toBe('/templates')
    expect(toAppRoute('/api/v1/imports')).toBe('/import')
  })

  it('maps search results using link or object fallback', () => {
    expect(
      searchResultRoute({
        objectName: 'customer',
        recordId: 'abc',
        link: '/api/v1/engine/records/customer/abc',
      }),
    ).toBe('/records/customer')
    expect(
      searchResultRoute({ objectName: 'invoice', recordId: '1', link: '/api/v1/unknown' }),
    ).toBe('/finance/invoices')
    expect(
      searchResultRoute({ objectName: 'payment', recordId: '1', link: '' }),
    ).toBe('/finance/payments')
    expect(
      searchResultRoute({ objectName: 'expense', recordId: '1', link: '' }),
    ).toBe('/finance/expenses')
    expect(
      searchResultRoute({ objectName: 'vendor', recordId: '1', link: '' }),
    ).toBe('/finance/vendors')
    expect(
      searchResultRoute({ objectName: 'project__c', recordId: 'id with space', link: '' }),
    ).toBe('/records/project__c/id%20with%20space')
  })
})
