/**
 * Smoke unit checks for diary day grouping helpers (no vitest in this package).
 * Run: npx --yes tsx scripts/test-diary-groups.mjs
 */
import assert from 'node:assert/strict'
import {
  daysAgo,
  diaryDayDefaultOpen,
  groupEventsByDay,
} from '../src/lib/diaryGroups.ts'

const now = new Date(2026, 2, 15, 12, 0, 0) // local Mar 15 2026

function isoLocal(y, m, d, h = 10, min = 0) {
  return new Date(y, m, d, h, min, 0).toISOString()
}

const events = [
  { id: 1, baby_id: 1, kind: 'pee', recorded_at: isoLocal(2026, 2, 15, 14), duration_seconds: null, notes: null, created_by_user_id: 1 },
  { id: 2, baby_id: 1, kind: 'feed_left', recorded_at: isoLocal(2026, 2, 15, 9), duration_seconds: null, notes: null, created_by_user_id: 1 },
  { id: 3, baby_id: 1, kind: 'poop', recorded_at: isoLocal(2026, 2, 14, 20), duration_seconds: null, notes: null, created_by_user_id: 1 },
  { id: 4, baby_id: 1, kind: 'feed_bottle', recorded_at: isoLocal(2026, 2, 13, 8), duration_seconds: null, notes: null, created_by_user_id: 1 },
]

assert.deepEqual(groupEventsByDay([]), [])

const groups = groupEventsByDay(events)
assert.equal(groups.length, 3)
assert.equal(groups[0].events.length, 2)
assert.equal(groups[1].events.length, 1)
assert.equal(groups[2].events.length, 1)
assert.equal(groups[0].events[0].id, 1)
assert.equal(groups[0].events[1].id, 2)

const today = new Date(2026, 2, 15, 8)
const yesterday = new Date(2026, 2, 14, 8)
const older = new Date(2026, 2, 13, 8)
assert.equal(daysAgo(today, now), 0)
assert.equal(daysAgo(yesterday, now), 1)
assert.equal(daysAgo(older, now), 2)
assert.equal(diaryDayDefaultOpen(today, now), true)
assert.equal(diaryDayDefaultOpen(yesterday, now), true)
assert.equal(diaryDayDefaultOpen(older, now), false)

console.log('diary groups ok')
