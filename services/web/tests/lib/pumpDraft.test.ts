import { describe, expect, it } from 'vitest'
import {
  draftFromPump,
  emptyPumpDraft,
  pumpDraftError,
  pumpDraftPayload,
} from '../../src/lib/pumpDraft'
import type { PumpSession } from '../../src/api'

const session: PumpSession = {
  id: 21,
  family_id: 1,
  recorded_at: '2026-03-03T07:15:00Z',
  start_side: 'left',
  left_duration_seconds: 90,
  right_duration_seconds: null,
  total_duration_seconds: 90,
  left_amount_ml: 40,
  right_amount_ml: null,
  total_amount_ml: 40,
  notes: 'Demo pump',
  reporter_user_id: 1,
  reporter_display_name: 'Parent One',
}

describe('pump draft', () => {
  it('requires a duration, amount, or notes and rejects invalid numbers', () => {
    expect(pumpDraftError(emptyPumpDraft())).toBe('empty')
    expect(pumpDraftError({ ...emptyPumpDraft(), notes: 'Evening' })).toBeNull()
    expect(pumpDraftError({ ...emptyPumpDraft(), leftMl: '-1' })).toBe('invalid')
    expect(pumpDraftError({ ...emptyPumpDraft(), leftMinutes: 'abc' })).toBe('invalid')
  })

  it('builds an API payload and hydrates an existing session', () => {
    const draft = draftFromPump(session)
    expect(draft.startSide).toBe('left')
    expect(draft.leftMinutes).toBe('1.5')
    expect(pumpDraftPayload({ ...draft, leftMinutes: '10', rightMl: '12.5' })).toEqual({
      start_side: 'left',
      left_duration_seconds: 600,
      right_duration_seconds: null,
      left_amount_ml: 40,
      right_amount_ml: 12.5,
      notes: 'Demo pump',
    })
  })
})
