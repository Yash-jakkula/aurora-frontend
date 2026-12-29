import { describe, expect, it } from 'vitest'
import {
  addDaysIso,
  bytesToBase64,
  contentStatusLabel,
  formatBytes,
  formatDate,
  formatDateTime,
  formatMetricValue,
  formatMoney,
  formatNumber,
  humanizeStatus,
  parseJson,
  safeJson,
  statusTone,
  textToBase64,
  titleCase,
  todayIso,
  truncate,
} from './format'

describe('format utilities', () => {
  it('formats money and numbers defensively', () => {
    expect(formatMoney(1234.5, 'INR')).toContain('1,234.5')
    expect(formatMoney(1000, 'USD')).toContain('1,000')
    expect(formatMoney(null)).toContain('0')
    expect(formatMoney(Number.NaN)).toContain('0')
    expect(formatNumber(1000)).toBe('1,000')
    expect(formatNumber(Number.NaN)).toBe('0')
    expect(formatMetricValue(12.5, 'currency')).toContain('12.5')
    expect(formatMetricValue(42, 'percent')).toBe('42%')
    expect(formatMetricValue(42, 'percentage')).toBe('42%')
    expect(formatMetricValue(1000, 'count')).toBe('1,000')
  })

  it('formats dates and handles invalid or missing values', () => {
    expect(formatDate('2026-12-24')).toBe('24 Dec 2026')
    expect(formatDate('not-a-date')).toBe('not-a-date')
    expect(formatDate(null)).toBeTruthy()
    expect(formatDateTime('2026-12-24T10:30:00Z')).toMatch(/24 Dec 2026/)
    expect(formatDateTime('bad')).toBe('bad')
    expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    const base = new Date('2026-01-30T12:00:00Z')
    expect(addDaysIso(2, base)).toBe('2026-02-01')
  })

  it('humanizes text, statuses and truncation', () => {
    expect(titleCase('project_manager__c')).toBe('Project Manager C')
    expect(humanizeStatus('on_hold')).toBe('On Hold')
    expect(humanizeStatus(null)).toBeTruthy()
    expect(truncate('abcdefghijklmnop', 5)).toBe('abcde…')
    expect(truncate('abc', 5)).toBe('abc')
  })

  it('maps content statuses and tones', () => {
    expect(contentStatusLabel(0)).toBe('Draft')
    expect(contentStatusLabel(1)).toBe('Published')
    expect(contentStatusLabel(2)).toBe('Archived')
    expect(contentStatusLabel(9)).toBe('Status 9')
    expect(statusTone('active')).toBe('success')
    expect(statusTone('paid')).toBe('success')
    expect(statusTone('pending')).toBe('warning')
    expect(statusTone('review')).toBe('warning')
    expect(statusTone('draft')).toBe('warning')
    expect(statusTone('failed')).toBe('danger')
    expect(statusTone('archived')).toBe('danger')
    expect(statusTone('something-else')).toBe('neutral')
    expect(statusTone(null)).toBe('neutral')
  })

  it('parses and serializes JSON', () => {
    expect(parseJson<{ a: number }>('{"a":1}')).toEqual({ ok: true, value: { a: 1 } })
    const invalid = parseJson('{bad')
    expect(invalid.ok).toBe(false)
    expect(parseJson('   ')).toEqual({ ok: false, error: 'Enter JSON before continuing.' })
    expect(safeJson({ a: 1 })).toBe('{\n  "a": 1\n}')
    const circular: Record<string, unknown> = {}
    circular.self = circular
    expect(safeJson(circular)).toBe('[object Object]')
  })

  it('encodes base64 and formats bytes', () => {
    expect(textToBase64('hello')).toBe('aGVsbG8=')
    expect(bytesToBase64(new Uint8Array([104, 105]))).toBe('aGk=')
    expect(formatBytes(500)).toBe('500 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB')
    expect(formatBytes(-1)).toBeTruthy()
  })
})
