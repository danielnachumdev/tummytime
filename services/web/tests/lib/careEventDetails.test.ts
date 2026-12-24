import { describe, expect, it } from 'vitest'
import { careDetailReady, detailsPayload, EMPTY_CARE_DETAILS } from '../../src/lib/careEventDetails'

describe('care event details', () => {
  it('requires labels and a positive temperature', () => {
    expect(careDetailReady('solids', EMPTY_CARE_DETAILS)).toBe(false)
    expect(careDetailReady('solids', { ...EMPTY_CARE_DETAILS, label: 'Pear' })).toBe(true)
    expect(careDetailReady('temperature', EMPTY_CARE_DETAILS)).toBe(false)
    expect(careDetailReady('temperature', { ...EMPTY_CARE_DETAILS, amount: '36.7' })).toBe(true)
    expect(careDetailReady('feed_bottle', EMPTY_CARE_DETAILS)).toBe(false)
    expect(careDetailReady('feed_bottle', { ...EMPTY_CARE_DETAILS, amount: '0' })).toBe(false)
    expect(careDetailReady('feed_bottle', { ...EMPTY_CARE_DETAILS, amount: '90' })).toBe(true)
  })

  it('ignores leftover amount fields after switching away from an amount kind', () => {
    expect(careDetailReady('diaper_dry', { ...EMPTY_CARE_DETAILS, amount: '0' })).toBe(true)
    expect(detailsPayload('diaper_dry', { ...EMPTY_CARE_DETAILS, amount: '12' }).amount).toBeNull()
  })
})
