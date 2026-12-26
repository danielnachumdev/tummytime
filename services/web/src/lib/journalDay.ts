import type { CareEvent, PumpSession } from '../api'
import { isCareKind, isFeedKind } from './careKinds'
import { parseApiDate } from './format'
import { addZonedDays, startOfZonedDay, zonedMidnight, zonedParts } from './timezone'

export const JOURNAL_VIEW_KEY = 'tummytime.journalView'
export type JournalView = 'timeline' | 'list'

const DIAPER_PAIR_MS = 15 * 60 * 1000
/** Match the timeline chip min-height so close entries take separate lanes. */
const POINT_LAYOUT_MS = 55 * 60 * 1000
const MAX_LANES = 3

export type JournalInterval = {
  event: CareEvent
  start: Date
  end: Date
  open: boolean
}

export type JournalPlacement = {
  key: string
  startFrac: number
  endFrac: number
  lane: number
  laneCount: number
  events: CareEvent[]
}

export type JournalSummary = {
  feeds: number
  diapers: number
  sleepSeconds: number
  pumps: number
}

export function isoDayKey(date: Date): string {
  const parts = zonedParts(date)
  const month = String(parts.month).padStart(2, '0')
  const day = String(parts.day).padStart(2, '0')
  return `${parts.year}-${month}-${day}`
}

export function parseIsoDay(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const start = zonedMidnight(year, month, day)
  return isoDayKey(start) === value ? start : null
}

export function todayIsoDay(now = new Date()): string {
  return isoDayKey(now)
}

export function shiftIsoDay(day: string, delta: number): string {
  const start = parseIsoDay(day)
  if (!start) return day
  return isoDayKey(addZonedDays(start, delta))
}

export function clampIsoDay(day: string, now = new Date()): string {
  const today = todayIsoDay(now)
  return day > today ? today : day
}

export function dayBounds(day: string): { start: Date; end: Date } | null {
  const start = parseIsoDay(day)
  if (!start) return null
  return { start, end: addZonedDays(start, 1) }
}

export function readJournalView(): JournalView {
  try {
    return localStorage.getItem(JOURNAL_VIEW_KEY) === 'list' ? 'list' : 'timeline'
  } catch {
    return 'timeline'
  }
}

export function writeJournalView(view: JournalView): void {
  try {
    localStorage.setItem(JOURNAL_VIEW_KEY, view)
  } catch {
    /* private mode */
  }
}

export function eventInterval(
  event: CareEvent,
  now: Date,
  openEventIds: ReadonlySet<number> = new Set(),
): JournalInterval {
  const recorded = parseApiDate(event.recorded_at)
  const duration = event.duration_seconds
  if (event.kind === 'tummytime' && duration && duration > 0) {
    return {
      event,
      start: new Date(recorded.getTime() - duration * 1000),
      end: recorded,
      open: false,
    }
  }
  if (duration && duration > 0) {
    return {
      event,
      start: recorded,
      end: new Date(recorded.getTime() + duration * 1000),
      open: false,
    }
  }
  const open = openEventIds.has(event.id)
  if (open) {
    return { event, start: recorded, end: now.getTime() > recorded.getTime() ? now : recorded, open: true }
  }
  return { event, start: recorded, end: recorded, open: false }
}

export function intervalOverlapsDay(interval: JournalInterval, day: string): boolean {
  const bounds = dayBounds(day)
  if (!bounds) return false
  const startMs = bounds.start.getTime()
  const endMs = bounds.end.getTime()
  if (interval.end.getTime() > interval.start.getTime()) {
    return interval.start.getTime() < endMs && interval.end.getTime() > startMs
  }
  const at = interval.start.getTime()
  return at >= startMs && at < endMs
}

export function eventsForDay(
  events: CareEvent[],
  day: string,
  now = new Date(),
  openEventIds: ReadonlySet<number> = new Set(),
): JournalInterval[] {
  return events
    .map((event) => eventInterval(event, now, openEventIds))
    .filter((interval) => intervalOverlapsDay(interval, day))
    .sort((a, b) => a.start.getTime() - b.start.getTime() || a.event.id - b.event.id)
}

export function clipIntervalToDay(
  interval: JournalInterval,
  day: string,
): { start: Date; end: Date } | null {
  const bounds = dayBounds(day)
  if (!bounds || !intervalOverlapsDay(interval, day)) return null
  const start = new Date(Math.max(interval.start.getTime(), bounds.start.getTime()))
  const rawEnd =
    interval.end.getTime() > interval.start.getTime()
      ? interval.end.getTime()
      : interval.start.getTime()
  const end = new Date(Math.min(rawEnd, bounds.end.getTime()))
  return { start, end }
}

export function dayFractionInZone(at: Date, day: string): number {
  const bounds = dayBounds(day)
  if (!bounds) return 0
  const span = bounds.end.getTime() - bounds.start.getTime()
  if (span <= 0) return 0
  return Math.min(1, Math.max(0, (at.getTime() - bounds.start.getTime()) / span))
}

function layoutSpan(interval: JournalInterval, day: string): { start: number; end: number } | null {
  const clipped = clipIntervalToDay(interval, day)
  if (!clipped) return null
  let start = dayFractionInZone(clipped.start, day)
  let end = dayFractionInZone(clipped.end, day)
  const bounds = dayBounds(day)
  const span = bounds ? bounds.end.getTime() - bounds.start.getTime() : 86_400_000
  const minFrac = POINT_LAYOUT_MS / span
  if (end - start < minFrac) {
    end = Math.min(1, start + minFrac)
    if (end - start < minFrac) start = Math.max(0, end - minFrac)
  }
  return { start, end }
}

type LayoutItem = { interval: JournalInterval; start: number; end: number; lane: number }

/** Side-by-side lanes inside each overlap group; more than three lanes become one tappable cluster. */
export function layoutDayEntries(
  intervals: JournalInterval[],
  day: string,
): JournalPlacement[] {
  const items: LayoutItem[] = []
  for (const interval of intervals) {
    const span = layoutSpan(interval, day)
    if (!span) continue
    items.push({ interval, start: span.start, end: span.end, lane: 0 })
  }
  items.sort((a, b) => a.start - b.start || a.end - b.end)

  const groups: LayoutItem[][] = []
  let current: LayoutItem[] = []
  let groupEnd = -1
  for (const item of items) {
    if (current.length === 0 || item.start < groupEnd - 1e-6) {
      current.push(item)
      groupEnd = Math.max(groupEnd, item.end)
    } else {
      groups.push(current)
      current = [item]
      groupEnd = item.end
    }
  }
  if (current.length > 0) groups.push(current)
  return groups.flatMap((group) => layoutGroup(group))
}

function layoutGroup(group: LayoutItem[]): JournalPlacement[] {
  const laneEnds: number[] = []
  for (const item of group) {
    let lane = laneEnds.findIndex((end) => end <= item.start + 1e-6)
    if (lane < 0) {
      lane = laneEnds.length
      laneEnds.push(item.end)
    } else {
      laneEnds[lane] = item.end
    }
    item.lane = lane
  }

  const laneCount = Math.max(1, laneEnds.length)
  if (laneCount <= MAX_LANES) {
    return group.map((item) => ({
      key: `e-${item.interval.event.id}`,
      startFrac: item.start,
      endFrac: item.end,
      lane: item.lane,
      laneCount,
      events: [item.interval.event],
    }))
  }

  const kept = group.filter((item) => item.lane < MAX_LANES - 1)
  const overflow = group.filter((item) => item.lane >= MAX_LANES - 1)
  const clusters: JournalPlacement[] = []
  for (const item of overflow) {
    const last = clusters[clusters.length - 1]
    if (last && item.start < last.endFrac) {
      last.events.push(item.interval.event)
      last.endFrac = Math.max(last.endFrac, item.end)
      last.startFrac = Math.min(last.startFrac, item.start)
    } else {
      clusters.push({
        key: `c-${item.interval.event.id}`,
        startFrac: item.start,
        endFrac: item.end,
        lane: MAX_LANES - 1,
        laneCount: MAX_LANES,
        events: [item.interval.event],
      })
    }
  }

  return [
    ...kept.map((item) => ({
      key: `e-${item.interval.event.id}`,
      startFrac: item.start,
      endFrac: item.end,
      lane: item.lane,
      laneCount: MAX_LANES,
      events: [item.interval.event],
    })),
    ...clusters,
  ]
}

function recordedOnDay(event: CareEvent, day: string): boolean {
  return isoDayKey(parseApiDate(event.recorded_at)) === day
}

export function diaperChangeCount(events: CareEvent[], day: string): number {
  const rows = events
    .filter((event) => (event.kind === 'pee' || event.kind === 'poop') && recordedOnDay(event, day))
    .map((event) => ({ kind: event.kind, at: parseApiDate(event.recorded_at).getTime() }))
    .sort((a, b) => a.at - b.at)
  const pees = rows
    .map((row, index) => ({ ...row, index }))
    .filter((row) => row.kind === 'pee')
  const used = new Set<number>()
  let changes = 0
  for (const row of rows) {
    if (row.kind !== 'poop') continue
    let best: number | null = null
    let bestDelta = DIAPER_PAIR_MS + 1
    for (const pee of pees) {
      if (used.has(pee.index)) continue
      const delta = Math.abs(pee.at - row.at)
      if (delta > DIAPER_PAIR_MS || delta >= bestDelta) continue
      best = pee.index
      bestDelta = delta
    }
    if (best != null) used.add(best)
    changes += 1
  }
  for (const pee of pees) {
    if (!used.has(pee.index)) changes += 1
  }
  return changes
}

export function summarizeDay(
  events: CareEvent[],
  day: string,
  now = new Date(),
  openEventIds: ReadonlySet<number> = new Set(),
  pumps: PumpSession[] = [],
): JournalSummary {
  const intervals = eventsForDay(events, day, now, openEventIds)
  const feeds = events.filter(
    (event) => isCareKind(event.kind) && isFeedKind(event.kind) && recordedOnDay(event, day),
  ).length
  let sleepSeconds = 0
  for (const interval of intervals) {
    if (interval.event.kind !== 'sleep') continue
    const clipped = clipIntervalToDay(interval, day)
    if (!clipped) continue
    sleepSeconds += Math.max(0, Math.round((clipped.end.getTime() - clipped.start.getTime()) / 1000))
  }
  const pumpCount = pumps.filter(
    (session) => isoDayKey(parseApiDate(session.recorded_at)) === day,
  ).length
  return {
    feeds,
    diapers: diaperChangeCount(events, day),
    sleepSeconds,
    pumps: pumpCount,
  }
}

export function monthGrid(year: number, month: number): (string | null)[] {
  const first = zonedMidnight(year, month, 1)
  const weekday = startWeekday(first)
  const cells: (string | null)[] = Array.from({ length: weekday }, () => null)
  let cursor = first
  while (zonedParts(cursor).month === month) {
    cells.push(isoDayKey(cursor))
    cursor = addZonedDays(cursor, 1)
  }
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

function startWeekday(date: Date): number {
  // Sunday-first weeks match both English and Hebrew calendars in this app.
  const parts = zonedParts(date)
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const next = new Date(Date.UTC(year, month - 1 + delta, 1))
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1 }
}

export function daysWithEntries(
  events: CareEvent[],
  now = new Date(),
  openEventIds: ReadonlySet<number> = new Set(),
): Set<string> {
  const days = new Set<string>()
  for (const event of events) {
    const interval = eventInterval(event, now, openEventIds)
    let cursor = startOfZonedDay(interval.start)
    const last = interval.end.getTime() > interval.start.getTime()
      ? new Date(interval.end.getTime() - 1)
      : interval.start
    const endDay = startOfZonedDay(last)
    while (cursor.getTime() <= endDay.getTime()) {
      days.add(isoDayKey(cursor))
      cursor = addZonedDays(cursor, 1)
    }
  }
  return days
}
