import { describe, expect, it } from 'vitest'
import {
  canStepLater,
  logWhenIsActive,
  logWhenToIso,
  stepLogWhen,
} from '../../src/lib/logWhen'

describe('log when', () => {
  const now = new Date('2026-03-15T12:00:00.000Z')

  it('leaves now unset and backdates chips', () => {
    expect(logWhenToIso({ kind: 'now' }, now)).toBeUndefined()
    expect(logWhenToIso({ kind: 'ago', minutes: 10 }, now)).toBe('2026-03-15T11:50:00.000Z')
    expect(logWhenToIso({ kind: 'ago', minutes: 95 }, now)).toBe('2026-03-15T10:25:00.000Z')
    expect(logWhenIsActive({ kind: 'now' })).toBe(false)
    expect(logWhenIsActive({ kind: 'yesterday' })).toBe(true)
  })

  it('uses the same clock time yesterday and a custom local value', () => {
    const iso = logWhenToIso({ kind: 'yesterday' }, now)
    expect(iso).toBeTruthy()
    const parsed = new Date(iso!)
    const expected = new Date(now)
    expected.setDate(expected.getDate() - 1)
    expect(parsed.getTime()).toBe(expected.getTime())
    expect(logWhenToIso({ kind: 'custom', value: 'not-a-date' }, now)).toBeUndefined()
  })

  it('steps relative times earlier and later, clamping at now', () => {
    expect(stepLogWhen({ kind: 'now' }, -5, now)).toEqual({ kind: 'ago', minutes: 5 })
    expect(stepLogWhen({ kind: 'now' }, -60, now)).toEqual({ kind: 'ago', minutes: 60 })
    expect(stepLogWhen({ kind: 'ago', minutes: 20 }, -30, now)).toEqual({ kind: 'ago', minutes: 50 })
    expect(stepLogWhen({ kind: 'ago', minutes: 50 }, 5, now)).toEqual({ kind: 'ago', minutes: 45 })
    expect(stepLogWhen({ kind: 'ago', minutes: 5 }, 5, now)).toEqual({ kind: 'now' })
    expect(stepLogWhen({ kind: 'ago', minutes: 20 }, 30, now)).toEqual({ kind: 'now' })
    expect(stepLogWhen({ kind: 'now' }, 60, now)).toEqual({ kind: 'now' })
  })

  it('steps from yesterday by its offset from now', () => {
    const local = new Date(2026, 2, 15, 12, 0)
    expect(stepLogWhen({ kind: 'yesterday' }, -30, local)).toEqual({ kind: 'ago', minutes: 1470 })
    expect(stepLogWhen({ kind: 'yesterday' }, 60, local)).toEqual({ kind: 'ago', minutes: 1380 })
  })

  it('steps a custom local time across midnight and clamps to now', () => {
    const local = new Date(2026, 2, 15, 0, 20, 30)
    expect(stepLogWhen({ kind: 'custom', value: '2026-03-15T00:10' }, -30, local)).toEqual({
      kind: 'custom',
      value: '2026-03-14T23:40',
    })
    expect(stepLogWhen({ kind: 'custom', value: '2026-03-14T23:40' }, 30, local)).toEqual({
      kind: 'custom',
      value: '2026-03-15T00:10',
    })
    expect(stepLogWhen({ kind: 'custom', value: '2026-03-15T00:10' }, 60, local)).toEqual({
      kind: 'custom',
      value: '2026-03-15T00:20',
    })
    expect(stepLogWhen({ kind: 'custom', value: 'not-a-date' }, -5, local)).toEqual({
      kind: 'custom',
      value: '2026-03-15T00:15',
    })
  })

  it('offers later steps only while the time is before now', () => {
    const local = new Date(2026, 2, 15, 0, 20, 30)
    expect(canStepLater({ kind: 'now' }, local)).toBe(false)
    expect(canStepLater({ kind: 'ago', minutes: 5 }, local)).toBe(true)
    expect(canStepLater({ kind: 'yesterday' }, local)).toBe(true)
    expect(canStepLater({ kind: 'custom', value: '2026-03-15T00:19' }, local)).toBe(true)
    expect(canStepLater({ kind: 'custom', value: '2026-03-15T00:20' }, local)).toBe(false)
    expect(canStepLater({ kind: 'custom', value: 'not-a-date' }, local)).toBe(false)
  })
})
