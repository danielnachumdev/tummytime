import { describe, expect, it } from 'vitest'
import { buildWeekSheet, formatDuration, weekDayKeys } from '../../src/lib/weekSheet'

const now = new Date(2026, 5, 16, 15, 0, 0)

describe('week sheet', () => {
  it('lists the last seven local days ending today', () => {
    const keys = weekDayKeys(7, now)
    expect(keys).toHaveLength(7)
    expect(keys[keys.length - 1]).toBe('2026-06-16')
    expect(keys[0]).toBe('2026-06-10')
  })

  it('groups events into the window and drops older days', () => {
    const groups = buildWeekSheet(
      [
        {
          id: 1,
          kind: 'feed',
          recorded_at: new Date(2026, 5, 16, 8, 0, 0).toISOString(),
          duration_seconds: 600,
          reporter_display_name: 'Parent One',
        },
        {
          id: 2,
          kind: 'diaper',
          recorded_at: new Date(2026, 5, 10, 9, 0, 0).toISOString(),
          duration_seconds: null,
          reporter_display_name: 'Parent Two',
        },
        {
          id: 3,
          kind: 'feed',
          recorded_at: new Date(2026, 5, 9, 9, 0, 0).toISOString(),
          duration_seconds: 120,
          reporter_display_name: 'Parent One',
        },
      ],
      7,
      now,
    )

    expect(groups).toHaveLength(7)
    expect(groups[0].events.map((event) => event.id)).toEqual([2])
    expect(groups[groups.length - 1].events[0].id).toBe(1)
    expect(groups.every((group) => !group.events.some((event) => event.id === 3))).toBe(true)
  })

  it('formats durations for print', () => {
    expect(formatDuration(null)).toBeNull()
    expect(formatDuration(45)).toBe('1m')
    expect(formatDuration(600)).toBe('10m')
    expect(formatDuration(3600)).toBe('1h')
    expect(formatDuration(5400)).toBe('1h 30m')
  })
})
