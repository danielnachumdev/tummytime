import { describe, expect, it } from 'vitest'
import type { CareEvent } from '../../src/api'
import {
  bottleAmountReady,
  bottleStepSizes,
  lastBottlePrefill,
  stepBottleAmount,
} from '../../src/lib/bottleAmount'

function bottle(amount: number | null, unit: string | null): CareEvent {
  return {
    id: 1,
    baby_id: 7,
    kind: 'feed_bottle',
    recorded_at: '2026-03-15T08:00:00Z',
    duration_seconds: null,
    notes: null,
    amount,
    amount_unit: unit,
    reporter_user_id: 1,
    reporter_display_name: 'Parent One',
  }
}

describe('bottle amount helpers', () => {
  it('uses ml steps by default and ounce steps when the last unit is oz', () => {
    expect(bottleStepSizes('ml')).toEqual([5, 10, 30])
    expect(bottleStepSizes('oz')).toEqual([0.5, 1, 2])
    expect(stepBottleAmount('90', 10, 'ml')).toBe('100')
    expect(stepBottleAmount('2', 0.5, 'oz')).toBe('2.5')
    expect(bottleAmountReady('')).toBe(false)
    expect(bottleAmountReady('0')).toBe(false)
    expect(bottleAmountReady('90')).toBe(true)
  })

  it('prefills the last bottle amount and unit', () => {
    expect(lastBottlePrefill([bottle(null, null), bottle(120, 'oz')])).toEqual({
      amount: '120',
      unit: 'oz',
    })
    expect(lastBottlePrefill([])).toEqual({ amount: '', unit: 'ml' })
  })
})
