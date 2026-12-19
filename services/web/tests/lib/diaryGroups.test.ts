import { describe, expect, it } from 'vitest'
import type { CareEvent } from '../../src/api'
import { daysAgo, diaryDayDefaultOpen, groupEventsByDay } from '../../src/lib/diaryGroups'

const now = new Date(2026, 2, 15, 12, 0, 0)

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
  event(1, 'pee', isoLocal(2026, 2, 15, 14)),
  event(2, 'feed_left', isoLocal(2026, 2, 15, 9)),
  event(3, 'poop', isoLocal(2026, 2, 14, 20)),
  event(4, 'feed_bottle', isoLocal(2026, 2, 13, 8)),
]

describe('groupEventsByDay', () => {
  it('returns no groups for an empty list', () => {
    expect(groupEventsByDay([])).toEqual([])
  })

  it('groups newest-first events by local calendar day', () => {
    const groups = groupEventsByDay(events)
    expect(groups).toHaveLength(3)
    expect(groups[0].events.map((item) => item.id)).toEqual([1, 2])
    expect(groups[1].events.map((item) => item.id)).toEqual([3])
    expect(groups[2].events.map((item) => item.id)).toEqual([4])
  })
})

describe('diary day labels', () => {
  const today = new Date(2026, 2, 15, 8)
  const yesterday = new Date(2026, 2, 14, 8)
  const older = new Date(2026, 2, 13, 8)

  it('counts calendar days ago', () => {
    expect(daysAgo(today, now)).toBe(0)
    expect(daysAgo(yesterday, now)).toBe(1)
    expect(daysAgo(older, now)).toBe(2)
  })

  it('keeps today and yesterday open by default', () => {
    expect(diaryDayDefaultOpen(today, now)).toBe(true)
    expect(diaryDayDefaultOpen(yesterday, now)).toBe(true)
    expect(diaryDayDefaultOpen(older, now)).toBe(false)
  })
})
