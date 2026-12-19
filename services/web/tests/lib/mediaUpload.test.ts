import { describe, expect, it } from 'vitest'
import { overallMediaUploadRatio } from '../../src/lib/mediaUpload'

describe('overallMediaUploadRatio', () => {
  it('tracks a multi-file batch', () => {
    expect(overallMediaUploadRatio(0, 0, 'preparing', null)).toBe(0)
    expect(overallMediaUploadRatio(0, 2, 'preparing', null)).toBe(0)
    expect(overallMediaUploadRatio(0, 2, 'uploading', 0.5)).toBe(0.25)
    expect(overallMediaUploadRatio(1, 2, 'preparing', null)).toBe(0.5)
    expect(overallMediaUploadRatio(1, 2, 'uploading', 1)).toBe(1)
  })

  it('clamps a single-file ratio', () => {
    expect(overallMediaUploadRatio(0, 1, 'uploading', 1.5)).toBe(1)
    expect(overallMediaUploadRatio(0, 1, 'uploading', -1)).toBe(0)
  })
})
