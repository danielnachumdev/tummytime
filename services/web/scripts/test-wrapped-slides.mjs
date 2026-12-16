/**
 * Unit checks for Wrapped story slide selection.
 * Run via: npm run test:wrapped-slides
 */
import { buildWrappedSlides, formatHourLabel, percentShare } from '../src/lib/wrappedSlides.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

function baseReport(overrides = {}) {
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

const full = buildWrappedSlides(baseReport())
assert(full[0].kind === 'intro', 'starts with intro')
assert(full[full.length - 1].kind === 'closing', 'ends with closing')
assert(full.some((s) => s.kind === 'totals'), 'has totals')
assert(full.some((s) => s.kind === 'feedsDiapers'), 'has care mix')
assert(full.some((s) => s.kind === 'busiestDay'), 'has busiest day')
assert(full.some((s) => s.kind === 'nightShift'), 'has night shift')
assert(full.some((s) => s.kind === 'reporters'), 'has reporters')
assert(full.some((s) => s.kind === 'milestones'), 'has milestones')
assert(full.some((s) => s.kind === 'growth'), 'has growth')

const sparse = buildWrappedSlides(baseReport({ enough_data: false, total_events: 1 }))
assert(sparse.length === 2, 'sparse is intro+closing only')
assert(sparse[0].kind === 'intro' && sparse[1].kind === 'closing', 'sparse kinds')

const noNight = buildWrappedSlides(baseReport({ night_events: 0, night_share: null }))
assert(!noNight.some((s) => s.kind === 'nightShift'), 'skips empty night slide')

const solo = buildWrappedSlides(baseReport({ reporters: [{ user_id: 1, display_name: 'A', event_count: 20, share: 1 }] }))
assert(!solo.some((s) => s.kind === 'reporters'), 'skips single reporter')

assert(formatHourLabel(2) === '02:00', 'hour label')
assert(formatHourLabel(14) === '14:00', 'afternoon hour')
assert(percentShare(0.156) === 16, 'percent rounds')

console.log('test-wrapped-slides: ok')
