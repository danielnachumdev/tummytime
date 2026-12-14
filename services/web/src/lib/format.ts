import type { TFunction } from 'i18next'

/** Format a Date for `<input type="datetime-local">` in the user's local timezone. */
export function toDatetimeLocalValue(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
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

export function formatTime(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(date)
}

export function formatDate(value: string | Date, locale: string): string {
  const date = typeof value === 'string' ? parseApiDate(value) : value
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(
    date,
  )
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

export function formatDayHeading(date: Date, locale: string, t: TFunction): string {
  const diffDays = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86_400_000)
  if (diffDays === 0) return t('today')
  if (diffDays === 1) return t('yesterday')
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'short' }).format(
    date,
  )
}

/** "3 hours ago" / "in 5 minutes" style, from a number of hours elapsed. */
export function formatHoursAgo(hours: number, locale: string): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
  const minutes = Math.round(hours * 60)
  if (minutes < 60) return rtf.format(-minutes, 'minute')
  if (hours < 48) return rtf.format(-Math.round(hours), 'hour')
  return rtf.format(-Math.round(hours / 24), 'day')
}

export function formatAge(days: number, t: TFunction): string {
  if (days < 14) return t('ageDay', { day: days + 1 })
  if (days < 7 * 13) return t('ageWeeks', { weeks: Math.floor(days / 7), days: days % 7 })
  const months = Math.floor(days / 30.4375)
  const weeks = Math.floor((days - months * 30.4375) / 7)
  return t('ageMonths', { months, weeks })
}
