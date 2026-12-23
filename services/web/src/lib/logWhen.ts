import { toDatetimeLocalValue } from './format'

export const AGO_MINUTES = [5, 10, 15, 20] as const

export const STEP_MINUTES = [-60, -30, -5, 5, 30, 60] as const

export type LogWhen =
  | { kind: 'now' }
  | { kind: 'ago'; minutes: number }
  | { kind: 'yesterday' }
  | { kind: 'custom'; value: string }

export const LOG_WHEN_NOW: LogWhen = { kind: 'now' }

function yesterdayAt(now: Date): Date {
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  return yesterday
}

/** ISO timestamp for the API, or undefined so the server uses "now". */
export function logWhenToIso(when: LogWhen, now = new Date()): string | undefined {
  if (when.kind === 'now') return undefined
  if (when.kind === 'ago') {
    return new Date(now.getTime() - when.minutes * 60_000).toISOString()
  }
  if (when.kind === 'yesterday') return yesterdayAt(now).toISOString()
  const parsed = new Date(when.value)
  if (Number.isNaN(parsed.getTime())) return undefined
  return parsed.toISOString()
}

export function logWhenIsActive(when: LogWhen): boolean {
  return when.kind !== 'now'
}

/** Shift the chosen time by `deltaMinutes`, never past `now`. */
export function stepLogWhen(when: LogWhen, deltaMinutes: number, now = new Date()): LogWhen {
  if (when.kind === 'custom') {
    const parsed = new Date(when.value)
    const base = Number.isNaN(parsed.getTime()) ? now : parsed
    const next = Math.min(base.getTime() + deltaMinutes * 60_000, now.getTime())
    return { kind: 'custom', value: toDatetimeLocalValue(new Date(next)) }
  }
  const agoMinutes =
    when.kind === 'ago'
      ? when.minutes
      : when.kind === 'yesterday'
        ? Math.round((now.getTime() - yesterdayAt(now).getTime()) / 60_000)
        : 0
  const next = Math.max(0, agoMinutes - deltaMinutes)
  return next === 0 ? LOG_WHEN_NOW : { kind: 'ago', minutes: next }
}

export function canStepLater(when: LogWhen, now = new Date()): boolean {
  if (when.kind === 'now') return false
  if (when.kind !== 'custom') return true
  const parsed = new Date(when.value)
  if (Number.isNaN(parsed.getTime())) return false
  return parsed.getTime() < new Date(toDatetimeLocalValue(now)).getTime()
}
