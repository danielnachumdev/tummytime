import { describe, expect, it } from 'vitest'
import {
  CARE_KINDS,
  careKindMeta,
  careKindNeedsDetails,
  enabledQuickKinds,
  isCareKind,
  isFeedKind,
} from '../../src/lib/careKinds'

describe('care kinds', () => {
  it('lists the quick-log catalog with a shared tummy-time timer', () => {
    expect(CARE_KINDS.map((row) => row.kind)).toEqual([
      'feed_left',
      'feed_right',
      'feed_bottle',
      'pee',
      'poop',
      'diaper_dry',
      'solids',
      'sleep',
      'wakeup',
      'tummytime',
      'bath',
      'temperature',
      'medication',
      'vaccine',
    ])
    expect(careKindMeta('tummytime')?.startsTimer).toBe(true)
    expect(careKindMeta('sleep')?.startsTimer).toBe(true)
    expect(careKindMeta('feed_left')?.startsTimer).toBe(true)
    expect(careKindMeta('feed_right')?.startsTimer).toBe(true)
    expect(careKindMeta('feed_bottle')?.startsTimer).toBeUndefined()
    expect(careKindMeta('feed_left')?.side).toBe('left')
    expect(careKindMeta('unknown')).toBeUndefined()
  })

  it('narrows known care kinds', () => {
    expect(isCareKind('pee')).toBe(true)
    expect(isCareKind('bath')).toBe(true)
    expect(isCareKind('unknown')).toBe(false)
  })

  it('keeps detail kinds on the form and filters quick tiles', () => {
    expect(careKindNeedsDetails('solids')).toBe(true)
    expect(careKindNeedsDetails('bath')).toBe(false)
    expect(enabledQuickKinds(['bath', 'pee']).map((row) => row.kind)).toEqual(['pee', 'bath'])
    expect(isFeedKind('feed_bottle')).toBe(true)
    expect(isFeedKind('pee')).toBe(false)
  })
})
