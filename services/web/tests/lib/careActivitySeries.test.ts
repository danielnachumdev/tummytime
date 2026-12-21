import { describe, expect, it } from 'vitest'
import type { CareEvent } from '../../src/api'
import {
  buildCareActivitySeries,
  buildDayStrips,
  dayFraction,
  eventsInWindow,
  isDiaperKind,
  isFeedKind,
  isSleepKind,
  isTummytimeKind,
  windowStart,
} from '../../src/lib/careActivitySeries'

const now = new Date(2026, 2, 15, 14, 30, 0)

function isoLocal(y: number, m: number, d: number, h = 10, min = 0): string {
  return new Date(y, m, d, h, min, 0).toISOString()
}

function event(id: number, kind: string, recordedAt: string): CareEvent {
  return {
    id,
    baby_id: 1,
    kind,
    recorded_at: recordedAt,
    duration_seconds: null,
    notes: null,
    reporter_user_id: 1,
    reporter_display_name: 'Parent One',
  }
}

const events = [
  event(1, 'pee', isoLocal(2026, 2, 15, 9)),
  event(2, 'feed_left', isoLocal(2026, 2, 15, 11)),
  event(3, 'poop', isoLocal(2026, 2, 14, 20)),
  event(4, 'sleep', isoLocal(2026, 2, 10, 8)),
  event(5, 'not_a_kind', isoLocal(2026, 2, 15, 12)),
  event(6, 'feed_bottle', isoLocal(2026, 1, 20, 8)),
]

describe('stats windows', () => {
  it('starts today, 7d, and 30d on local midnights', () => {
    expect(windowStart('today', now)).toEqual(new Date(2026, 2, 15))
    expect(windowStart('7d', now)).toEqual(new Date(2026, 2, 9))
    expect(windowStart('30d', now)).toEqual(new Date(2026, 1, 14))
  })

  it('keeps events inside the window and sorts them', () => {
    const today = eventsInWindow(events, 'today', now)
    expect(today.map((row) => row.id)).toEqual([1, 2, 5])
    const week = eventsInWindow(events, '7d', now)
    expect(week.map((row) => row.id)).toEqual([4, 3, 1, 2, 5])
  })
})

describe('buildCareActivitySeries', () => {
  it('buckets today by hour and ignores unknown kinds', () => {
    const rows = buildCareActivitySeries(events, 'today', 'en', now)
    expect(rows).toHaveLength(24)
    expect(rows[9].pee).toBe(1)
    expect(rows[11].feed_left).toBe(1)
    expect(rows[12].total).toBe(0)
    expect(rows.reduce((sum, row) => sum + row.total, 0)).toBe(2)
  })

  it('buckets 7d and 30d by local day', () => {
    const week = buildCareActivitySeries(events, '7d', 'en', now)
    expect(week).toHaveLength(7)
    expect(week.at(-1)?.total).toBe(2)
    expect(week.find((row) => row.sleep === 1)?.total).toBe(1)

    const month = buildCareActivitySeries(events, '30d', 'en', now)
    expect(month).toHaveLength(30)
    expect(month.some((row) => row.feed_bottle === 1)).toBe(true)
  })
})

describe('buildDayStrips', () => {
  it('fills recent days and attaches events', () => {
    const today = buildDayStrips(events, 'today', now)
    expect(today).toHaveLength(1)
    expect(today[0].events.map((row) => row.id)).toEqual([1, 2, 5])

    const week = buildDayStrips(events, '7d', now, 3)
    expect(week).toHaveLength(3)
    expect(week.at(-1)?.events).toHaveLength(3)

    const month = buildDayStrips(events, '30d', now, 7)
    expect(month).toHaveLength(7)
  })
})

describe('kind helpers and dayFraction', () => {
  it('classifies care kinds and maps clock time onto a 24h strip', () => {
    expect(isFeedKind('feed_bottle')).toBe(true)
    expect(isDiaperKind('poop')).toBe(true)
    expect(isSleepKind('wakeup')).toBe(true)
    expect(isTummytimeKind('tummytime')).toBe(true)
    expect(isFeedKind('pee')).toBe(false)
    expect(dayFraction(new Date(2026, 2, 15, 0, 0, 0))).toBe(0)
    expect(dayFraction(new Date(2026, 2, 15, 12, 0, 0))).toBeCloseTo(0.5)
  })
})
