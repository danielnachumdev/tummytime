import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ageDaysAt,
  datetimeLocalToIso,
  dayKey,
  formatAge,
  formatDate,
  formatDayCaption,
  formatDayHeading,
  formatDayJumpLabel,
  formatElapsedLabel,
  formatHoursAgo,
  formatTime,
  isNoonUtcTimestamp,
  measurementRecordedAtPayload,
  parseApiDate,
  toDateInputValue,
  toDatetimeLocalValue,
  toTimeInputValue,
  toUtcDateInputValue,
} from '../../src/lib/format'
import { tStub } from '../helpers/tFunction'

afterEach(() => {
  vi.useRealTimers()
})

describe('date input helpers', () => {
  it('formats local and UTC input values', () => {
    const local = new Date(2026, 2, 5, 9, 7, 0)
    expect(toDateInputValue(local)).toBe('2026-03-05')
    expect(toTimeInputValue(local)).toBe('09:07')
    expect(toDatetimeLocalValue(local)).toBe('2026-03-05T09:07')
    expect(toUtcDateInputValue(new Date('2026-03-05T22:00:00Z'))).toBe('2026-03-05')
  })

  it('converts datetime-local wall time to ISO', () => {
    const iso = datetimeLocalToIso('2026-03-05T09:07')
    expect(iso).toBe(new Date('2026-03-05T09:07').toISOString())
  })
})

describe('parseApiDate', () => {
  it('treats naive timestamps as UTC and keeps zoned values', () => {
    expect(parseApiDate('2026-03-05T12:00:00').toISOString()).toBe('2026-03-05T12:00:00.000Z')
    expect(parseApiDate('2026-03-05T12:00:00Z').toISOString()).toBe('2026-03-05T12:00:00.000Z')
    expect(parseApiDate('2026-03-05T14:00:00+02:00').toISOString()).toBe('2026-03-05T12:00:00.000Z')
    expect(parseApiDate('2026-03-05').toISOString()).toBe('2026-03-05T00:00:00.000Z')
  })
})

describe('measurement timestamps', () => {
  it('requires a date and keeps date-only values', () => {
    expect(() => measurementRecordedAtPayload('  ', '09:00')).toThrow('measurement date is required')
    expect(measurementRecordedAtPayload('2026-03-05', '')).toBe('2026-03-05')
    expect(measurementRecordedAtPayload('2026-03-05', '09:07')).toBe(
      new Date('2026-03-05T09:07').toISOString(),
    )
  })

  it('detects the noon-UTC date-only convention', () => {
    expect(isNoonUtcTimestamp('2026-03-05T12:00:00')).toBe(true)
    expect(isNoonUtcTimestamp('2026-03-05T12:00:00.000Z')).toBe(true)
    expect(isNoonUtcTimestamp('2026-03-05T12:00:01Z')).toBe(false)
    expect(isNoonUtcTimestamp('2026-03-05T09:00:00Z')).toBe(false)
  })
})

describe('display formatters', () => {
  it('formats clock, calendar, and day keys', () => {
    const date = new Date(2026, 2, 5, 15, 4, 0)
    expect(formatTime(date, 'en')).toMatch(/3:04|15:04/)
    expect(formatDate(date, 'en')).toContain('2026')
    expect(formatDate('2026-03-05T12:00:00', 'en')).toContain('2026')
    expect(dayKey(date)).toBe('2026-2-5')
  })

  it('labels today, yesterday, and older days', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 2, 15, 12, 0, 0))
    const today = new Date(2026, 2, 15, 8, 0, 0)
    const yesterday = new Date(2026, 2, 14, 20, 0, 0)
    const older = new Date(2026, 2, 10, 9, 0, 0)

    expect(formatDayHeading(today, 'en', tStub)).toBe('today')
    expect(formatDayHeading(yesterday, 'en', tStub)).toBe('yesterday')
    expect(formatDayHeading(older, 'en', tStub)).toMatch(/March|Mar/)

    expect(formatDayCaption(today, 'en')).toMatch(/Mar/)
    expect(formatDayCaption(yesterday, 'en')).toMatch(/Mar/)
    expect(formatDayCaption(older, 'en')).toBeNull()

    expect(formatDayJumpLabel(today, 'en', tStub)).toBe('today')
    expect(formatDayJumpLabel(yesterday, 'en', tStub)).toBe('yesterday')
    expect(formatDayJumpLabel(older, 'en', tStub)).toMatch(/10/)
  })

  it('formats relative hours, age, and elapsed clocks', () => {
    expect(formatHoursAgo(0.5, 'en')).toMatch(/min/)
    expect(formatHoursAgo(3, 'en')).toMatch(/hour|hr/)
    expect(formatHoursAgo(72, 'en')).toMatch(/day/)

    expect(ageDaysAt('2026-03-01', '2026-03-05')).toBe(4)
    expect(ageDaysAt('2026-03-10', '2026-03-05')).toBe(0)

    expect(formatAge(0, tStub)).toContain('ageDay')
    expect(formatAge(20, tStub)).toContain('ageWeeks')
    expect(formatAge(200, tStub)).toContain('ageMonths')

    expect(formatElapsedLabel(-3)).toBe('0:00')
    expect(formatElapsedLabel(65)).toBe('1:05')
    expect(formatElapsedLabel(3661)).toBe('1:01:01')
  })
})
