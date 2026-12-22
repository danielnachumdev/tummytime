export const AGO_MINUTES = [5, 10, 15, 20] as const

export type LogWhen =
  | { kind: 'now' }
  | { kind: 'ago'; minutes: (typeof AGO_MINUTES)[number] }
  | { kind: 'yesterday' }
  | { kind: 'custom'; value: string }

export const LOG_WHEN_NOW: LogWhen = { kind: 'now' }

/** ISO timestamp for the API, or undefined so the server uses "now". */
export function logWhenToIso(when: LogWhen, now = new Date()): string | undefined {
  if (when.kind === 'now') return undefined
  if (when.kind === 'ago') {
    return new Date(now.getTime() - when.minutes * 60_000).toISOString()
  }
  if (when.kind === 'yesterday') {
    const yesterday = new Date(now)
    yesterday.setDate(yesterday.getDate() - 1)
    return yesterday.toISOString()
  }
  const parsed = new Date(when.value)
  if (Number.isNaN(parsed.getTime())) return undefined
  return parsed.toISOString()
}

export function logWhenIsActive(when: LogWhen): boolean {
  return when.kind !== 'now'
}
