import type { CareEvent } from '../api'
import type { CareKind } from './careKinds'
import { CARE_KINDS } from './careKinds'
import { dayKey, parseApiDate } from './format'
import { activeTimeZone, addZonedDays, startOfZonedDay, zonedParts } from './timezone'

export type StatsWindow = 'today' | '7d' | '30d'

export type CareKindCounts = Record<CareKind, number>

export type CareBucketRow = CareKindCounts & {
  key: string
  label: string
  total: number
}

export type TimedCareEvent = CareEvent & { at: Date }

const KIND_KEYS = CARE_KINDS.map((k) => k.kind)

function emptyCounts(): CareKindCounts {
  return {
    pee: 0,
    poop: 0,
    feed_left: 0,
    feed_right: 0,
    feed_bottle: 0,
    solids: 0,
    sleep: 0,
    wakeup: 0,
    tummytime: 0,
    diaper_dry: 0,
    bath: 0,
    temperature: 0,
    medication: 0,
    vaccine: 0,
  }
}

function startOfLocalDay(date: Date): Date {
  return startOfZonedDay(date)
}

function addDays(date: Date, days: number): Date {
  return addZonedDays(date, days)
}

/** Inclusive local-day window start for stats/charts. */
export function windowStart(window: StatsWindow, now = new Date()): Date {
  const today = startOfLocalDay(now)
  if (window === 'today') return today
  if (window === '7d') return addDays(today, -6)
  return addDays(today, -29)
}

export function eventsInWindow(events: CareEvent[], window: StatsWindow, now = new Date()): TimedCareEvent[] {
  const start = windowStart(window, now).getTime()
  const end = now.getTime()
  const out: TimedCareEvent[] = []
  for (const event of events) {
    const at = parseApiDate(event.recorded_at)
    const t = at.getTime()
    if (t >= start && t <= end) out.push({ ...event, at })
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime())
}

function hourLabel(hour: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2026, 0, 1, hour)),
  )
}

function dayLabel(date: Date, locale: string, compact: boolean): string {
  return new Intl.DateTimeFormat(locale, {
    ...(compact ? { weekday: 'short', day: 'numeric' } : { month: 'short', day: 'numeric' }),
    timeZone: activeTimeZone(),
  }).format(date)
}

/** Hourly (today) or daily (7d/30d) stacked counts by care kind. */
export function buildCareActivitySeries(
  events: CareEvent[],
  window: StatsWindow,
  locale: string,
  now = new Date(),
): CareBucketRow[] {
  const timed = eventsInWindow(events, window, now)

  if (window === 'today') {
    const today = startOfLocalDay(now)
    const buckets: CareBucketRow[] = Array.from({ length: 24 }, (_, hour) => ({
      key: `h-${hour}`,
      label: hourLabel(hour, locale),
      ...emptyCounts(),
      total: 0,
    }))
    for (const event of timed) {
      if (dayKey(event.at) !== dayKey(today)) continue
      const hour = zonedParts(event.at).hour
      const kind = event.kind as CareKind
      if (!KIND_KEYS.includes(kind)) continue
      buckets[hour][kind] += 1
      buckets[hour].total += 1
    }
    return buckets
  }

  const start = windowStart(window, now)
  const dayCount = window === '7d' ? 7 : 30
  const compact = dayCount > 7
  const buckets: CareBucketRow[] = []
  for (let i = 0; i < dayCount; i++) {
    const date = addDays(start, i)
    buckets.push({
      key: dayKey(date),
      label: dayLabel(date, locale, compact),
      ...emptyCounts(),
      total: 0,
    })
  }
  const byKey = new Map(buckets.map((b) => [b.key, b]))
  for (const event of timed) {
    const row = byKey.get(dayKey(event.at))
    if (!row) continue
    const kind = event.kind as CareKind
    if (!KIND_KEYS.includes(kind)) continue
    row[kind] += 1
    row.total += 1
  }
  return buckets
}

export type DayStrip = {
  key: string
  date: Date
  events: TimedCareEvent[]
}

/** Up to `maxDays` local days (newest last) that fall in the window, for swimlane strips. */
export function buildDayStrips(
  events: CareEvent[],
  window: StatsWindow,
  now = new Date(),
  maxDays = 7,
): DayStrip[] {
  const timed = eventsInWindow(events, window, now)
  const start = windowStart(window, now)
  const today = startOfLocalDay(now)
  const dayCount =
    window === 'today' ? 1 : Math.min(maxDays, window === '7d' ? 7 : 30)

  // Prefer the most recent `dayCount` calendar days ending today (even if empty for today).
  const strips: DayStrip[] = []
  for (let i = dayCount - 1; i >= 0; i--) {
    const date = addDays(today, -i)
    if (date.getTime() < start.getTime()) continue
    strips.push({ key: dayKey(date), date, events: [] })
  }
  const byKey = new Map(strips.map((s) => [s.key, s]))
  for (const event of timed) {
    const strip = byKey.get(dayKey(event.at))
    if (strip) strip.events.push(event)
  }
  return strips
}

export function isFeedKind(kind: string): boolean {
  return kind === 'feed_left' || kind === 'feed_right' || kind === 'feed_bottle'
}

export function isDiaperKind(kind: string): boolean {
  return kind === 'pee' || kind === 'poop'
}

export function isSleepKind(kind: string): boolean {
  return kind === 'sleep' || kind === 'wakeup'
}

export function isTummytimeKind(kind: string): boolean {
  return kind === 'tummytime'
}

/** Fraction of local day [0,1] for positioning on a 24h strip. */
export function dayFraction(at: Date): number {
  const parts = zonedParts(at)
  const ms =
    parts.hour * 3_600_000 +
    parts.minute * 60_000 +
    parts.second * 1_000 +
    at.getMilliseconds()
  return Math.min(1, Math.max(0, ms / 86_400_000))
}
