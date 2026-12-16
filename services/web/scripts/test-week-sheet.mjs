/**
 * Unit checks for week sheet grouping.
 * Run via: npm run test:week-sheet
 */
import { buildWeekSheet, formatDuration, weekDayKeys } from '../src/lib/weekSheet.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

const now = new Date(2026, 5, 16, 15, 0, 0) // local Jun 16 2026
const keys = weekDayKeys(7, now)
assert(keys.length === 7, 'seven days')
assert(keys[keys.length - 1] === '2026-06-16', 'ends today')
assert(keys[0] === '2026-06-10', 'starts 6 days before')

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

assert(groups.length === 7, 'seven groups')
assert(groups[0].events.length === 1 && groups[0].events[0].id === 2, 'first day has diaper')
assert(groups[groups.length - 1].events[0].id === 1, 'today has feed')
assert(groups.every((g) => !g.events.some((e) => e.id === 3)), 'excludes day outside window')

assert(formatDuration(null) == null, 'null duration')
assert(formatDuration(45) === '1m', 'rounds under a minute up')
assert(formatDuration(600) === '10m', 'minutes')
assert(formatDuration(3600) === '1h', 'exact hour')
assert(formatDuration(5400) === '1h 30m', 'hour + minutes')

console.log('test-week-sheet: ok')
