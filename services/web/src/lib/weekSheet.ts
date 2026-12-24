import { addZonedDays, startOfZonedDay, zonedParts } from './timezone'

/** Group care events into the last N local calendar days for print preview. */

export type WeekEventLike = {
  id: number
  kind: string
  recorded_at: string
  duration_seconds: number | null
  reporter_display_name: string
}

export type WeekDayGroup = {
  /** Local YYYY-MM-DD */
  dayKey: string
  events: WeekEventLike[]
}

function localDayKey(iso: string, now = new Date()): string {
  void now
  return localDayKeyFromDate(new Date(iso))
}

function localDayKeyFromDate(d: Date): string {
  const parts = zonedParts(d)
  const m = String(parts.month).padStart(2, '0')
  const day = String(parts.day).padStart(2, '0')
  return `${parts.year}-${m}-${day}`
}

/** Inclusive window of `days` local calendar days ending today. */
export function weekDayKeys(days = 7, now = new Date()): string[] {
  const keys: string[] = []
  const today = startOfZonedDay(now)
  for (let i = days - 1; i >= 0; i--) {
    keys.push(localDayKeyFromDate(addZonedDays(today, -i)))
  }
  return keys
}

export function buildWeekSheet(
  events: WeekEventLike[],
  days = 7,
  now = new Date(),
): WeekDayGroup[] {
  const keys = weekDayKeys(days, now)
  const set = new Set(keys)
  const buckets = new Map<string, WeekEventLike[]>()
  for (const key of keys) buckets.set(key, [])

  for (const e of events) {
    const key = localDayKey(e.recorded_at, now)
    if (!set.has(key)) continue
    buckets.get(key)!.push(e)
  }

  for (const list of buckets.values()) {
    list.sort((a, b) => (a.recorded_at < b.recorded_at ? -1 : 1))
  }

  return keys.map((dayKey) => ({ dayKey, events: buckets.get(dayKey) ?? [] }))
}

export function formatDuration(seconds: number | null): string | null {
  if (seconds == null || seconds <= 0) return null
  const m = Math.round(seconds / 60)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  const rem = m % 60
  return rem ? `${h}h ${rem}m` : `${h}h`
}
