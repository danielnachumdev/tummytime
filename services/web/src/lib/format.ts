import type { TFunction } from 'i18next'
import { activeTimeZone, startOfZonedDay, zonedParts } from './timezone'

const pad2 = (n: number) => String(n).padStart(2, '0')

/** Format a Date for `<input type="datetime-local">` in the user's local timezone. */
export function toDatetimeLocalValue(date = new Date()): string {
  return `${toDateInputValue(date)}T${toTimeInputValue(date)}`
}

/** Format a Date for `<input type="date">` in the user's local timezone. */
export function toDateInputValue(date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/** Format a Date for `<input type="date">` using UTC calendar components. */
export function toUtcDateInputValue(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

/** Format a Date for `<input type="time">` in the user's local timezone. */
export function toTimeInputValue(date = new Date()): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

/** Convert a datetime-local value (local wall time) to UTC ISO-8601 for the API. */
export function datetimeLocalToIso(value: string): string {
  return new Date(value).toISOString()
}

/** API timestamps may be naive UTC (no offset); treat them as UTC. */
export function parseApiDate(value: string): Date {
  const hasZone = /([zZ]|[+-]\d\d:?\d\d)$/.test(value)
  return new Date(hasZone || value.length <= 10 ? value : `${value}Z`)
}

/**
 * Build measurement `recorded_at` for the API.
 * Date is required; time is optional. Date-only → `YYYY-MM-DD` (API stores noon UTC).
 */
export function measurementRecordedAtPayload(dateValue: string, timeValue: string): string {
  const date = dateValue.trim()
  const time = timeValue.trim()
  if (!date) {
    throw new Error('measurement date is required')
  }
  if (!time) {
    return date
  }
  return datetimeLocalToIso(`${date}T${time}`)
}

/**
 * True when the API timestamp is exactly noon UTC (date-only / birth-seed convention).
 * Edit forms leave the time field empty in that case.
 */
export function isNoonUtcTimestamp(value: string): boolean {
  const date = parseApiDate(value)
  return (
    date.getUTCHours() === 12 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0
  )
}

export function formatTime(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: activeTimeZone(),
  }).format(date)
}

export function formatDate(value: string | Date, locale: string): string {
  const dateOnly = typeof value === 'string' && value.length <= 10
  const date = typeof value === 'string' ? parseApiDate(value) : value
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: dateOnly ? 'UTC' : activeTimeZone(),
  }).format(date)
}

function startOfDay(date: Date): number {
  return startOfZonedDay(date).getTime()
}

export function dayKey(date: Date): string {
  const parts = zonedParts(date)
  return `${parts.year}-${parts.month - 1}-${parts.day}`
}

function dayDiff(date: Date): number {
  return Math.round((startOfDay(new Date()) - startOfDay(date)) / 86_400_000)
}

export function formatDayHeading(date: Date, locale: string, t: TFunction): string {
  const diffDays = dayDiff(date)
  if (diffDays === 0) return t('today')
  if (diffDays === 1) return t('yesterday')
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    timeZone: activeTimeZone(),
  }).format(date)
}

/** Short calendar caption under Today/Yesterday; null when the heading already includes the date. */
export function formatDayCaption(date: Date, locale: string): string | null {
  const diffDays = dayDiff(date)
  if (diffDays > 1) return null
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: activeTimeZone(),
  }).format(date)
}

/** Compact label for day-jump chips. */
export function formatDayJumpLabel(date: Date, locale: string, t: TFunction): string {
  const diffDays = dayDiff(date)
  if (diffDays === 0) return t('today')
  if (diffDays === 1) return t('yesterday')
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    timeZone: activeTimeZone(),
  }).format(date)
}

/** "3 hours ago" / "in 5 minutes" style, from a number of hours elapsed. */
export function formatHoursAgo(hours: number, locale: string): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
  const minutes = Math.round(hours * 60)
  if (minutes < 60) return rtf.format(-minutes, 'minute')
  if (hours < 48) return rtf.format(-Math.round(hours), 'hour')
  return rtf.format(-Math.round(hours / 24), 'day')
}

/** Whole days from birth to a later API date (never negative). */
export function ageDaysAt(birthDate: string, at: string): number {
  const birth = parseApiDate(birthDate)
  const when = parseApiDate(at)
  return Math.max(0, Math.floor((when.getTime() - birth.getTime()) / 86_400_000))
}

export function formatAge(days: number, t: TFunction): string {
  if (days < 14) return t('ageDay', { day: days + 1 })
  if (days < 7 * 13) return t('ageWeeks', { weeks: Math.floor(days / 7), days: days % 7 })
  const months = Math.floor(days / 30.4375)
  const weeks = Math.floor((days - months * 30.4375) / 7)
  return t('ageMonths', { months, weeks })
}

/** Clock-style elapsed duration: `m:ss`, or `h:mm:ss` once an hour has passed. */
export function formatElapsedLabel(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  }
  return `${m}:${String(sec).padStart(2, '0')}`
}
