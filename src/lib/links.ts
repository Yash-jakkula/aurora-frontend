/**
 * Maps backend links (from search, commands and dashboards) to frontend routes.
 */
export function toAppRoute(link: string | null | undefined): string | null {
  if (!link) return null
  const value = link.trim()
  if (!value) return null
  if (value.startsWith('/') && !value.startsWith('/api/')) return value

  const [pathPart] = value.split('?')
  const parts = pathPart.split('/').filter(Boolean)
  // e.g. api/v1/finance/invoices/{id}
  if (parts[0] === 'api' && parts[1] === 'v1') {
    const domain = parts[2]
    if (domain === 'finance') {
      const resource = parts[3]
      if (resource === 'invoices') {
        if (parts[4]) return '/finance/invoices'
        return '/finance/invoices'
      }
      if (resource === 'payments') return '/finance/payments'
      if (resource === 'expenses') return '/finance/expenses'
      if (resource === 'vendors') return '/finance/vendors'
      if (resource === 'dashboard') return '/finance'
    }
    if (domain === 'dashboards' && parts[3]) return '/dashboard'
    if (domain === 'engine') {
      if (parts[3] === 'records' && parts[4]) {
        return `/records/${encodeURIComponent(parts[4])}`
      }
      if (parts[3] === 'objects') return '/objects'
    }
    if (domain === 'workflows') {
      if (parts[3] === 'approvals') return '/approvals'
      if (parts[3] === 'definitions') return '/workflows'
      if (parts[3] === 'runs') return '/workflows'
    }
    if (domain === 'billing') return '/billing'
    if (domain === 'proposals') return '/proposals'
    if (domain === 'portal') return '/portal'
    if (domain === 'notifications') return '/notifications'
    if (domain === 'connect') return '/connect/connections'
    if (domain === 'content') return '/content'
    if (domain === 'sites') return '/sites'
    if (domain === 'media') return '/media'
    if (domain === 'attachments') return '/records'
    if (domain === 'templates') return '/templates'
    if (domain === 'imports') return '/import'
  }
  if (value.startsWith('/api/')) return null
  return value.startsWith('/') ? value : null
}

export function searchResultRoute(item: { objectName: string; recordId: string; link: string }): string | null {
  const mapped = toAppRoute(item.link)
  if (mapped) return mapped
  if (item.objectName === 'invoice') return '/finance/invoices'
  if (item.objectName === 'payment') return '/finance/payments'
  if (item.objectName === 'expense') return '/finance/expenses'
  if (item.objectName === 'vendor') return '/finance/vendors'
  return `/records/${encodeURIComponent(item.objectName)}/${encodeURIComponent(item.recordId)}`
}
