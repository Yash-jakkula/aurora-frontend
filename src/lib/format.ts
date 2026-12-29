const currencyFormatters = new Map<string, Intl.NumberFormat>()

function formatterFor(currency: string): Intl.NumberFormat {
  const code = (currency || 'INR').toUpperCase()
  let formatter = currencyFormatters.get(code)
  if (!formatter) {
    try {
      formatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: code, maximumFractionDigits: 2 })
    } catch {
      formatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })
    }
    currencyFormatters.set(code, formatter)
  }
  return formatter
}

export function formatMoney(value: number | null | undefined, currency = 'INR'): string {
  const amount = typeof value === 'number' && Number.isFinite(value) ? value : 0
  try {
    return formatterFor(currency).format(amount)
  } catch {
    return `${currency} ${amount.toFixed(2)}`
  }
}

export function formatNumber(value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '0'
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value)
}

export function formatMetricValue(value: number, unit: string): string {
  if (unit === 'currency') return formatMoney(value)
  if (unit === 'percent' || unit === 'percentage') return `${formatNumber(value)}%`
  return formatNumber(value)
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value.length <= 10 ? `${value}T00:00:00` : value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function todayIso(): string {
  const now = new Date()
  const offset = now.getTimezoneOffset()
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

export function addDaysIso(days: number, from = new Date()): string {
  const date = new Date(from)
  date.setDate(date.getDate() + days)
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

export function titleCase(value: string): string {
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

export function humanizeStatus(value: string | null | undefined): string {
  if (!value) return '—'
  return titleCase(value)
}

export function truncate(value: string, length = 12): string {
  if (value.length <= length) return value
  return `${value.slice(0, length)}…`
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export function textToBase64(text: string): string {
  return bytesToBase64(new TextEncoder().encode(text))
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const index = result.indexOf(',')
      resolve(index >= 0 ? result.slice(index + 1) : result)
    }
    reader.onerror = () => reject(new Error('Unable to read the selected file.'))
    reader.readAsDataURL(file)
  })
}

export function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size < 0) return '—'
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

export function contentStatusLabel(status: number): string {
  if (status === 0) return 'Draft'
  if (status === 1) return 'Published'
  if (status === 2) return 'Archived'
  return `Status ${status}`
}

export type StatusTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'primary'

export function statusTone(status: string | number | null | undefined): StatusTone {
  if (status === null || status === undefined) return 'neutral'
  const normalized = String(status).toLowerCase()
  if (['active', 'paid', 'approved', 'published', 'completed', 'sent', 'recorded', 'captured', 'success', '1', 'true', 'reachable', 'open'].includes(normalized)) {
    return 'success'
  }
  if (['pending', 'review', 'running', 'draft', 'partial', 'queued', 'collecting', '0', 'paused', 'on_hold'].includes(normalized)) {
    return 'warning'
  }
  if (['rejected', 'failed', 'overdue', 'cancelled', 'revoked', 'excluded', 'archived', '2', 'error'].includes(normalized)) {
    return 'danger'
  }
  return 'neutral'
}

export function parseJson<T>(text: string): { ok: true; value: T } | { ok: false; error: string } {
  if (!text.trim()) return { ok: false, error: 'Enter JSON before continuing.' }
  try {
    return { ok: true, value: JSON.parse(text) as T }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Invalid JSON.' }
  }
}

export function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadText(text: string, fileName: string, type = 'application/json'): void {
  downloadBlob(new Blob([text], { type }), fileName)
}
