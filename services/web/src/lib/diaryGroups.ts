import type { CareEvent } from '../api'
import { dayKey, parseApiDate } from './format'
import { startOfZonedDay } from './timezone'

export type DiaryDayGroup = {
  key: string
  date: Date
  events: (CareEvent & { at: Date })[]
}

/** Calendar-day offset from today (0 = today, 1 = yesterday, …). */
export function daysAgo(date: Date, now = new Date()): number {
  const start = (d: Date) => startOfZonedDay(d).getTime()
  return Math.round((start(now) - start(date)) / 86_400_000)
}

/** Today and yesterday stay open by default; older days start collapsed. */
export function diaryDayDefaultOpen(date: Date, now = new Date()): boolean {
  return daysAgo(date, now) <= 1
}

/** Group care events into calendar days. Assumes `events` are newest-first. */
export function groupEventsByDay(events: CareEvent[]): DiaryDayGroup[] {
  const groups: DiaryDayGroup[] = []
  for (const event of events) {
    const at = parseApiDate(event.recorded_at)
    const key = dayKey(at)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.events.push({ ...event, at })
    else groups.push({ key, date: at, events: [{ ...event, at }] })
  }
  return groups
}
