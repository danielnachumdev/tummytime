import { describe, expect, it } from 'vitest'
import {
  filterByKind,
  isJournalKindFilter,
  matchesKindFilter,
} from '../../src/lib/journalKindFilter'

describe('journal kind filter', () => {
  it('keeps sleep and wakeup together', () => {
    expect(matchesKindFilter('sleep', 'sleep')).toBe(true)
    expect(matchesKindFilter('wakeup', 'sleep')).toBe(true)
    expect(matchesKindFilter('pee', 'sleep')).toBe(false)
  })

  it('includes pee, poop, and dry diapers', () => {
    expect(matchesKindFilter('pee', 'diaper')).toBe(true)
    expect(matchesKindFilter('poop', 'diaper')).toBe(true)
    expect(matchesKindFilter('diaper_dry', 'diaper')).toBe(true)
    expect(matchesKindFilter('feed_left', 'diaper')).toBe(false)
  })

  it('includes left, right, bottle, and solids as feed', () => {
    expect(matchesKindFilter('feed_left', 'feed')).toBe(true)
    expect(matchesKindFilter('feed_right', 'feed')).toBe(true)
    expect(matchesKindFilter('feed_bottle', 'feed')).toBe(true)
    expect(matchesKindFilter('solids', 'feed')).toBe(true)
    expect(matchesKindFilter('sleep', 'feed')).toBe(false)
  })

  it('keeps every kind, including tummy time, when the filter is all', () => {
    expect(matchesKindFilter('tummytime', 'all')).toBe(true)
    expect(matchesKindFilter('bath', 'all')).toBe(true)
    expect(isJournalKindFilter('all')).toBe(true)
    expect(isJournalKindFilter('bath')).toBe(false)
    expect(
      filterByKind(
        [
          { kind: 'sleep' },
          { kind: 'pee' },
          { kind: 'feed_bottle' },
          { kind: 'tummytime' },
        ],
        'all',
      ),
    ).toHaveLength(4)
    expect(
      filterByKind(
        [{ kind: 'sleep' }, { kind: 'wakeup' }, { kind: 'pee' }],
        'sleep',
      ).map((event) => event.kind),
    ).toEqual(['sleep', 'wakeup'])
  })
})
