const PREFIX = 'aurora.'

export function scopedKey(tenantId: string | null | undefined, name: string): string {
  return `${PREFIX}${tenantId ?? 'anonymous'}.${name}`
}

export function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function writeLocal<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage may be unavailable; recent-item tracking is best-effort.
  }
}

export function rememberRecent<T extends { id: string }>(key: string, item: T, max = 12): T[] {
  const existing = readLocal<T[]>(key, [])
  const next = [item, ...existing.filter((entry) => entry.id !== item.id)].slice(0, max)
  writeLocal(key, next)
  return next
}

export function forgetRecent<T extends { id: string }>(key: string, id: string): T[] {
  const existing = readLocal<T[]>(key, [])
  const next = existing.filter((entry) => entry.id !== id)
  writeLocal(key, next)
  return next
}
