export const JOURNAL_KIND_FILTERS = ['all', 'sleep', 'diaper', 'feed'] as const

export type JournalKindFilter = (typeof JOURNAL_KIND_FILTERS)[number]

const SLEEP_KINDS = new Set(['sleep', 'wakeup'])
const DIAPER_KINDS = new Set(['pee', 'poop', 'diaper_dry'])
const FEED_KINDS = new Set(['feed_left', 'feed_right', 'feed_bottle', 'solids'])

export function isJournalKindFilter(value: string): value is JournalKindFilter {
  return (JOURNAL_KIND_FILTERS as readonly string[]).includes(value)
}

/** Sleep includes sleep and wakeup; diaper includes pee, poop, and dry; feed includes milk and solids. */
export function matchesKindFilter(kind: string, filter: JournalKindFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'sleep') return SLEEP_KINDS.has(kind)
  if (filter === 'diaper') return DIAPER_KINDS.has(kind)
  return FEED_KINDS.has(kind)
}

export function filterByKind<T extends { kind: string }>(
  events: readonly T[],
  filter: JournalKindFilter,
): T[] {
  if (filter === 'all') return [...events]
  return events.filter((event) => matchesKindFilter(event.kind, filter))
}
