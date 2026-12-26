import { afterEach, describe, expect, it } from 'vitest'
import type { CareEvent } from '../../src/api'
import {
  clampIsoDay,
  diaperChangeCount,
  eventsForDay,
  isoDayKey,
  layoutDayEntries,
  shiftIsoDay,
  summarizeDay,
  todayIsoDay,
} from '../../src/lib/journalDay'
import { setActiveTimeZone, zonedMidnight } from '../../src/lib/timezone'

afterEach(() => {
  setActiveTimeZone(null)
})

function event(
  id: number,
  kind: string,
  recordedAt: string,
  duration: number | null = null,
): CareEvent {
  return {
    id,
    baby_id: 7,
    kind,
    recorded_at: recordedAt,
    duration_seconds: duration,
    notes: null,
    reporter_user_id: 1,
    reporter_display_name: 'Parent One',
  }
}

describe('journal day navigation', () => {
  it('steps to the previous day and refuses to pass today', () => {
    setActiveTimeZone('UTC')
    const now = new Date('2026-03-15T15:00:00Z')
    expect(todayIsoDay(now)).toBe('2026-03-15')
    expect(shiftIsoDay('2026-03-15', -1)).toBe('2026-03-14')
    expect(clampIsoDay('2026-03-16', now)).toBe('2026-03-15')
    expect(clampIsoDay('2026-03-14', now)).toBe('2026-03-14')
  })
})

describe('journal day filtering', () => {
  it('keeps an overnight sleep on both local days and clips it', () => {
    setActiveTimeZone('UTC')
    const start = zonedMidnight(2026, 3, 14)
    const sleep = event(1, 'sleep', new Date(start.getTime() + 22 * 3600_000).toISOString(), 6 * 3600)
    const now = new Date('2026-03-15T12:00:00Z')
    const previous = eventsForDay([sleep], '2026-03-14', now)
    const next = eventsForDay([sleep], '2026-03-15', now)
    expect(previous).toHaveLength(1)
    expect(next).toHaveLength(1)
    const summaryPrev = summarizeDay([sleep], '2026-03-14', now)
    const summaryNext = summarizeDay([sleep], '2026-03-15', now)
    expect(summaryPrev.sleepSeconds).toBe(2 * 3600)
    expect(summaryNext.sleepSeconds).toBe(4 * 3600)
    expect(eventsForDay([sleep], '2026-03-13', now)).toHaveLength(0)
  })

  it('counts feeds, paired diapers, and clipped sleep', () => {
    setActiveTimeZone('UTC')
    const day = '2026-03-15'
    const events = [
      event(1, 'feed_left', '2026-03-15T08:00:00Z', 600),
      event(2, 'feed_bottle', '2026-03-15T11:00:00Z'),
      event(3, 'pee', '2026-03-15T09:00:00Z'),
      event(4, 'poop', '2026-03-15T09:05:00Z'),
      event(5, 'pee', '2026-03-15T14:00:00Z'),
      event(6, 'sleep', '2026-03-15T01:00:00Z', 3600),
      event(7, 'feed_right', '2026-03-14T20:00:00Z'),
    ]
    const summary = summarizeDay(events, day, new Date('2026-03-15T18:00:00Z'))
    expect(summary.feeds).toBe(2)
    expect(summary.diapers).toBe(2)
    expect(diaperChangeCount(events, day)).toBe(2)
    expect(summary.sleepSeconds).toBe(3600)
  })

  it('places overlapping entries in separate lanes', () => {
    setActiveTimeZone('UTC')
    const events = [
      event(1, 'pee', '2026-03-15T10:00:00Z'),
      event(2, 'poop', '2026-03-15T10:05:00Z'),
    ]
    const placed = layoutDayEntries(
      eventsForDay(events, '2026-03-15', new Date('2026-03-15T12:00:00Z')),
      '2026-03-15',
    )
    expect(placed).toHaveLength(2)
    expect(new Set(placed.map((row) => row.lane)).size).toBe(2)
    expect(isoDayKey(new Date('2026-03-15T10:00:00Z'))).toBe('2026-03-15')
  })

  it('keeps a later solo entry full width after an earlier overlap group', () => {
    setActiveTimeZone('UTC')
    const events = [
      event(1, 'pee', '2026-03-15T10:00:00Z'),
      event(2, 'poop', '2026-03-15T10:05:00Z'),
      event(3, 'feed_bottle', '2026-03-15T16:00:00Z'),
    ]
    const placed = layoutDayEntries(
      eventsForDay(events, '2026-03-15', new Date('2026-03-15T18:00:00Z')),
      '2026-03-15',
    )
    const later = placed.find((row) => row.events[0]?.id === 3)
    expect(later?.laneCount).toBe(1)
    expect(placed.filter((row) => row.events[0]?.id !== 3).every((row) => row.laneCount === 2)).toBe(
      true,
    )
  })

  it('keeps a short feed from covering the next nearby entry', () => {
    setActiveTimeZone('UTC')
    const events = [
      event(1, 'feed_bottle', '2026-03-15T08:15:00Z', 480),
      event(2, 'pee', '2026-03-15T08:40:00Z'),
    ]
    const placed = layoutDayEntries(
      eventsForDay(events, '2026-03-15', new Date('2026-03-15T12:00:00Z')),
      '2026-03-15',
    )
    expect(placed).toHaveLength(2)
    expect(new Set(placed.map((row) => row.lane)).size).toBe(2)
  })

  it('keeps a closed sleep with duration inside that span', () => {
    setActiveTimeZone('UTC')
    const now = new Date('2026-03-15T16:00:00Z')
    const sleep = event(1, 'sleep', '2026-03-15T10:00:00Z', 90 * 60)
    const placed = layoutDayEntries(eventsForDay([sleep], '2026-03-15', now), '2026-03-15')
    expect(placed).toHaveLength(1)
    expect(placed[0]?.startFrac).toBeCloseTo(10 / 24)
    expect(placed[0]?.endFrac).toBeCloseTo(11.5 / 24)
    expect(summarizeDay([sleep], '2026-03-15', now).sleepSeconds).toBe(90 * 60)
  })

  it('does not stretch a finished sleep without duration across the rest of the day', () => {
    setActiveTimeZone('UTC')
    const now = new Date('2026-03-15T16:00:00Z')
    const sleep = event(2, 'sleep', '2026-03-15T10:00:00Z')
    const placed = layoutDayEntries(eventsForDay([sleep], '2026-03-15', now), '2026-03-15')
    expect(placed).toHaveLength(1)
    expect(placed[0]?.startFrac).toBeCloseTo(10 / 24)
    expect(placed[0]?.endFrac).toBeLessThan(12 / 24)
    expect(summarizeDay([sleep], '2026-03-15', now).sleepSeconds).toBeLessThan(2 * 3600)
  })

  it('does not paint yesterday undurationed sleep across today', () => {
    setActiveTimeZone('UTC')
    const now = new Date('2026-03-15T16:00:00Z')
    const sleep = event(4, 'sleep', '2026-03-14T21:00:00Z')
    expect(eventsForDay([sleep], '2026-03-15', now)).toHaveLength(0)
    const yesterday = layoutDayEntries(eventsForDay([sleep], '2026-03-14', now), '2026-03-14')
    expect(yesterday).toHaveLength(1)
    expect(yesterday[0]?.endFrac).toBeLessThan(1)
  })

  it('extends a live open sleep until now', () => {
    setActiveTimeZone('UTC')
    const now = new Date('2026-03-15T16:00:00Z')
    const sleep = event(3, 'sleep', '2026-03-15T14:00:00Z')
    const placed = layoutDayEntries(
      eventsForDay([sleep], '2026-03-15', now, new Set([3])),
      '2026-03-15',
    )
    expect(placed).toHaveLength(1)
    expect(placed[0]?.startFrac).toBeCloseTo(14 / 24)
    expect(placed[0]?.endFrac).toBeCloseTo(16 / 24)
    expect(summarizeDay([sleep], '2026-03-15', now, new Set([3])).sleepSeconds).toBe(2 * 3600)
  })

  it('clips a live overnight sleep onto the next day until now', () => {
    setActiveTimeZone('UTC')
    const now = new Date('2026-03-15T04:00:00Z')
    const sleep = event(8, 'sleep', '2026-03-14T22:00:00Z')
    const open = new Set([8])
    expect(eventsForDay([sleep], '2026-03-14', now, open)).toHaveLength(1)
    const today = layoutDayEntries(eventsForDay([sleep], '2026-03-15', now, open), '2026-03-15')
    expect(today).toHaveLength(1)
    expect(today[0]?.startFrac).toBeCloseTo(0)
    expect(today[0]?.endFrac).toBeCloseTo(4 / 24)
    expect(summarizeDay([sleep], '2026-03-15', now, open).sleepSeconds).toBe(4 * 3600)
  })
})
