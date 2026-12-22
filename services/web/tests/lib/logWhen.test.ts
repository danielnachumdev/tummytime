import { describe, expect, it } from 'vitest'
import { logWhenIsActive, logWhenToIso } from '../../src/lib/logWhen'

describe('log when', () => {
  const now = new Date('2026-03-15T12:00:00.000Z')

  it('leaves now unset and backdates chips', () => {
    expect(logWhenToIso({ kind: 'now' }, now)).toBeUndefined()
    expect(logWhenToIso({ kind: 'ago', minutes: 10 }, now)).toBe('2026-03-15T11:50:00.000Z')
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
})
