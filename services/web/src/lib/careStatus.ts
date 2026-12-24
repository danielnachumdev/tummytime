import type { CareStats, SleepTimer } from '../api'
import { parseApiDate } from './format'

export const FEED_STATUS_KINDS = ['feed_left', 'feed_right', 'feed_bottle', 'solids'] as const
export const DIAPER_STATUS_KINDS = ['pee', 'poop', 'diaper_dry'] as const

export type RestStatus = {
  state: 'asleep' | 'awake'
  since: Date
}

/** Latest recorded_at among the given kinds, or null when none were logged. */
export function lastAtForKinds(
  lastByKind: Record<string, string | null> | undefined,
  kinds: readonly string[],
): Date | null {
  let latest: Date | null = null
  for (const kind of kinds) {
    const raw = lastByKind?.[kind]
    if (!raw) continue
    const at = parseApiDate(raw)
    if (Number.isNaN(at.getTime())) continue
    if (latest == null || at.getTime() > latest.getTime()) latest = at
  }
  return latest
}

export function lastFeedAt(stats: CareStats | null): Date | null {
  return lastAtForKinds(stats?.last_by_kind, FEED_STATUS_KINDS)
}

export function lastDiaperAt(stats: CareStats | null): Date | null {
  return lastAtForKinds(stats?.last_by_kind, DIAPER_STATUS_KINDS)
}

/**
 * Current asleep/awake clock. An open sleep timer wins; otherwise use the
 * stats fields derived from the app sleep model. Never invent a time.
 */
export function currentRestStatus(
  stats: CareStats | null,
  sleepTimer: SleepTimer | null,
): RestStatus | null {
  if (sleepTimer) {
    const since = parseApiDate(sleepTimer.started_at)
    if (!Number.isNaN(since.getTime())) return { state: 'asleep', since }
  }
  if (stats?.sleep_status !== 'asleep' && stats?.sleep_status !== 'awake') return null
  if (!stats.sleep_status_since) return null
  const since = parseApiDate(stats.sleep_status_since)
  if (Number.isNaN(since.getTime())) return null
  return { state: stats.sleep_status, since }
}

export function elapsedSecondsSince(since: Date, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - since.getTime()) / 1000))
}
