import { describe, expect, it } from 'vitest'
import { CARE_KINDS, careKindMeta, isCareKind } from '../../src/lib/careKinds'

describe('care kinds', () => {
  it('lists the quick-log catalog with a shared tummy-time timer', () => {
    expect(CARE_KINDS.map((row) => row.kind)).toEqual([
      'feed_left',
      'feed_right',
      'feed_bottle',
      'pee',
      'poop',
      'sleep',
      'wakeup',
      'tummytime',
    ])
    expect(careKindMeta('tummytime')?.startsTimer).toBe(true)
    expect(careKindMeta('feed_left')?.side).toBe('left')
    expect(careKindMeta('unknown')).toBeUndefined()
  })

  it('narrows known care kinds', () => {
    expect(isCareKind('pee')).toBe(true)
    expect(isCareKind('bath')).toBe(false)
  })
})
