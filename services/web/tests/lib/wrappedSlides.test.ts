import { describe, expect, it } from 'vitest'
import type { WrappedReport } from '../../src/api'
import { buildWrappedSlides, formatHourLabel, percentShare } from '../../src/lib/wrappedSlides'

function baseReport(overrides: Partial<WrappedReport> = {}): WrappedReport {
  return {
    baby_id: 1,
    baby_name: 'Demo Baby',
    avatar_url: null,
    period_kind: 'year',
    year: 2026,
    range_start: '2026-01-01',
    range_end: '2026-12-15',
    total_events: 20,
    counts_by_kind: {},
    feeds_total: 10,
    diapers_total: 8,
    sleep_total: 2,
    sleep_duration_seconds: 3600,
    feed_left: 4,
    feed_right: 3,
    feed_bottle: 3,
    busiest_day: '2026-03-01',
    busiest_day_count: 5,
    busiest_hour: 2,
    night_events: 3,
    night_share: 0.15,
    feed_streak_days: 4,
    reporters: [
      { user_id: 1, display_name: 'Parent One', event_count: 12, share: 0.6 },
      { user_id: 2, display_name: 'Parent Two', event_count: 8, share: 0.4 },
    ],
    milestones: [{ id: 1, title: 'First smile', achieved_at: '2026-04-01', image_url: null }],
    photos: [],
    milestone_count: 1,
    media_count: 0,
    growth: {
      start_weight_kg: 4,
      end_weight_kg: 7,
      start_height_cm: 52,
      end_height_cm: 62,
      start_at: '2026-01-10',
      end_at: '2026-08-01',
    },
    enough_data: true,
    ...overrides,
  }
}

describe('buildWrappedSlides', () => {
  it('includes the full story when there is enough data', () => {
    const full = buildWrappedSlides(baseReport())
    expect(full[0].kind).toBe('intro')
    expect(full[full.length - 1].kind).toBe('closing')
    expect(full.some((slide) => slide.kind === 'totals')).toBe(true)
    expect(full.some((slide) => slide.kind === 'feedsDiapers')).toBe(true)
    expect(full.some((slide) => slide.kind === 'busiestDay')).toBe(true)
    expect(full.some((slide) => slide.kind === 'nightShift')).toBe(true)
    expect(full.some((slide) => slide.kind === 'reporters')).toBe(true)
    expect(full.some((slide) => slide.kind === 'milestones')).toBe(true)
    expect(full.some((slide) => slide.kind === 'photo')).toBe(false)
    expect(full.some((slide) => slide.kind === 'growth')).toBe(true)
  })

  it('adds one large photo slide per recap photo', () => {
    const slides = buildWrappedSlides(
      baseReport({
        photos: [
          {
            milestone_id: 1,
            title: 'First smile',
            achieved_at: '2026-04-01',
            image_url: '/media/demo-smile.jpg',
          },
          {
            milestone_id: 1,
            title: 'First smile',
            achieved_at: '2026-04-01',
            image_url: '/media/demo-smile-2.jpg',
          },
        ],
      }),
    )
    expect(slides.filter((slide) => slide.kind === 'photo')).toHaveLength(2)
    expect(slides.find((slide) => slide.kind === 'photo')?.photoIndex).toBe(0)
  })

  it('keeps sparse reports to intro and closing', () => {
    const sparse = buildWrappedSlides(baseReport({ enough_data: false, total_events: 1 }))
    expect(sparse.map((slide) => slide.kind)).toEqual(['intro', 'closing'])
  })

  it('skips empty night and single-reporter slides', () => {
    const noNight = buildWrappedSlides(baseReport({ night_events: 0, night_share: null }))
    expect(noNight.some((slide) => slide.kind === 'nightShift')).toBe(false)

    const solo = buildWrappedSlides(
      baseReport({
        reporters: [{ user_id: 1, display_name: 'A', event_count: 20, share: 1 }],
      }),
    )
    expect(solo.some((slide) => slide.kind === 'reporters')).toBe(false)
  })
})

describe('wrapped labels', () => {
  it('formats hours and rounded shares', () => {
    expect(formatHourLabel(2)).toBe('02:00')
    expect(formatHourLabel(14)).toBe('14:00')
    expect(percentShare(0.156)).toBe(16)
  })
})
