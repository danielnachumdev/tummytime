import { describe, expect, it } from 'vitest'
import type { CareStats, SleepTimer } from '../../src/api'
import {
  currentRestStatus,
  lastDiaperAt,
  lastFeedAt,
} from '../../src/lib/careStatus'
import { emptyStats } from '../helpers/fixtures'

const stats = (partial: Partial<CareStats>): CareStats => ({ ...emptyStats, ...partial })

describe('careStatus', () => {
  it('picks the latest feed among left, right, bottle, and solids', () => {
    const at = lastFeedAt(
      stats({
        last_by_kind: {
          feed_left: '2026-03-15T08:00:00Z',
          solids: '2026-03-15T10:00:00Z',
          feed_bottle: '2026-03-15T09:00:00Z',
        },
      }),
    )
    expect(at?.toISOString()).toBe('2026-03-15T10:00:00.000Z')
  })

  it('picks the latest diaper among pee, poop, and dry', () => {
    const at = lastDiaperAt(
      stats({
        last_by_kind: {
          pee: '2026-03-15T07:00:00Z',
          diaper_dry: '2026-03-15T11:00:00Z',
          poop: '2026-03-15T09:00:00Z',
        },
      }),
    )
    expect(at?.toISOString()).toBe('2026-03-15T11:00:00.000Z')
  })

  it('returns null when those kinds were never logged', () => {
    expect(lastFeedAt(emptyStats)).toBeNull()
    expect(lastDiaperAt(stats({ last_by_kind: { sleep: '2026-03-15T08:00:00Z' } }))).toBeNull()
  })

  it('treats an open sleep timer as asleep now', () => {
    const timer: SleepTimer = {
      baby_id: 7,
      started_at: '2026-03-15T09:00:00Z',
      started_by_user_id: 1,
      started_by_display_name: 'Parent One',
      sleep_event_id: 21,
    }
    const rest = currentRestStatus(
      stats({ sleep_status: 'awake', sleep_status_since: '2026-03-15T08:00:00Z' }),
      timer,
    )
    expect(rest?.state).toBe('asleep')
    expect(rest?.since.toISOString()).toBe('2026-03-15T09:00:00.000Z')
  })

  it('uses the stats sleep status when no timer is running', () => {
    const rest = currentRestStatus(
      stats({ sleep_status: 'awake', sleep_status_since: '2026-03-15T09:30:00Z' }),
      null,
    )
    expect(rest?.state).toBe('awake')
    expect(rest?.since.toISOString()).toBe('2026-03-15T09:30:00.000Z')
  })

  it('does not invent a rest time when sleep was never logged', () => {
    expect(currentRestStatus(emptyStats, null)).toBeNull()
    expect(currentRestStatus(null, null)).toBeNull()
  })
})
