import { describe, expect, it } from 'vitest'
import { forgetRecent, readLocal, rememberRecent, scopedKey, writeLocal } from './storage'

describe('storage utilities', () => {
  it('scopes keys by tenant and falls back to anonymous', () => {
    expect(scopedKey('tenant-1', 'content.siteDrafts')).toBe('aurora.tenant-1.content.siteDrafts')
    expect(scopedKey(null, 'portal.invites')).toBe('aurora.anonymous.portal.invites')
    expect(scopedKey(undefined, 'x')).toBe('aurora.anonymous.x')
  })

  it('reads and writes JSON with fallback on missing or corrupt values', () => {
    expect(readLocal('missing', { a: 1 })).toEqual({ a: 1 })
    writeLocal('key', { a: 1 })
    expect(readLocal('key', null)).toEqual({ a: 1 })
    window.localStorage.setItem('broken', '{not json')
    expect(readLocal('broken', 'fallback')).toBe('fallback')
  })

  it('tracks recent items deduplicated and capped', () => {
    const key = 'recent'
    rememberRecent(key, { id: 'a', label: 'first' })
    rememberRecent(key, { id: 'b', label: 'second' })
    const next = rememberRecent(key, { id: 'a', label: 'updated' })
    expect(next.map((item) => item.id)).toEqual(['a', 'b'])
    expect(next[0].label).toBe('updated')

    for (let index = 0; index < 20; index += 1) {
      rememberRecent(key, { id: `item-${index}` }, 5)
    }
    const capped = readLocal<Array<{ id: string }>>(key, [])
    expect(capped).toHaveLength(5)
    expect(capped[0].id).toBe('item-19')

    const remaining = forgetRecent(key, 'item-19')
    expect(remaining.map((item) => item.id)).not.toContain('item-19')
    expect(remaining).toHaveLength(4)
  })
})
