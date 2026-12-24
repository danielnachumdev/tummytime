import { afterEach, describe, expect, it } from 'vitest'
import { dayKey } from '../../src/lib/format'
import {
  detectTimeZone,
  effectiveTimeZone,
  setActiveTimeZone,
  startOfZonedDay,
  zonedParts,
} from '../../src/lib/timezone'

afterEach(() => {
  setActiveTimeZone(null)
})

describe('time zone helpers', () => {
  it('detects a browser zone and resolves the effective account zone', () => {
    expect(detectTimeZone()).toBeTruthy()
    expect(effectiveTimeZone({ timezone_mode: 'auto', detected_timezone: 'Asia/Jerusalem' })).toBe(
      'Asia/Jerusalem',
    )
    expect(
      effectiveTimeZone({
        timezone_mode: 'manual',
        timezone: 'Pacific/Honolulu',
        detected_timezone: 'Asia/Jerusalem',
      }),
    ).toBe('Pacific/Honolulu')
  })

  it('groups a day in the active zone', () => {
    setActiveTimeZone('Asia/Jerusalem')
    const instant = new Date('2026-03-26T22:30:00Z')
    expect(zonedParts(instant).day).toBe(27)
    expect(dayKey(instant)).toBe('2026-2-27')
    expect(startOfZonedDay(instant).toISOString()).toBe('2026-03-26T22:00:00.000Z')
  })
})
