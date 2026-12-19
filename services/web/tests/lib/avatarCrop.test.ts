import { describe, expect, it } from 'vitest'
import {
  AVATAR_CROP_MAX_ZOOM,
  AVATAR_CROP_MIN_ZOOM,
  AVATAR_CROP_OUTPUT_SIZE,
  clampCropOffset,
  coverScale,
  sourceCropRect,
} from '../../src/lib/avatarCrop'

describe('avatar crop math', () => {
  it('exposes the crop limits', () => {
    expect(AVATAR_CROP_MIN_ZOOM).toBe(1)
    expect(AVATAR_CROP_MAX_ZOOM).toBe(3)
    expect(AVATAR_CROP_OUTPUT_SIZE).toBe(512)
  })

  it('covers the square viewport', () => {
    expect(coverScale(400, 200, 100)).toBeCloseTo(0.5)
    expect(coverScale(200, 400, 100)).toBeCloseTo(0.5)
    expect(coverScale(300, 300, 100)).toBeCloseTo(1 / 3)
    expect(coverScale(0, 0, 0)).toBe(1)
  })

  it('centers a landscape crop at zoom 1', () => {
    const rect = sourceCropRect(400, 200, 100, 1, 0, 0)
    expect(rect.sw).toBeCloseTo(200)
    expect(rect.sh).toBeCloseTo(200)
    expect(rect.sx).toBeCloseTo(100)
    expect(rect.sy).toBeCloseTo(0)
  })

  it('clamps pan so the crop stays on the source', () => {
    const maxPan = clampCropOffset(400, 200, 100, 1, 9999, 0)
    expect(maxPan.x).toBeCloseTo(50)
    const left = sourceCropRect(400, 200, 100, 1, maxPan.x, maxPan.y)
    expect(left.sx).toBeCloseTo(0)
    expect(left.sy).toBeCloseTo(0)
    expect(left.sw).toBeCloseTo(200)

    const minPan = clampCropOffset(400, 200, 100, 1, -9999, 0)
    expect(minPan.x).toBeCloseTo(-50)
    const right = sourceCropRect(400, 200, 100, 1, minPan.x, minPan.y)
    expect(right.sx).toBeCloseTo(200)
  })

  it('halves the source window at zoom 2', () => {
    const rect = sourceCropRect(400, 200, 100, 2, 0, 0)
    expect(rect.sw).toBeCloseTo(100)
    expect(rect.sh).toBeCloseTo(100)
    expect(rect.sx).toBeCloseTo(150)
    expect(rect.sy).toBeCloseTo(50)
  })

  it('clamps zoom into the allowed range', () => {
    const tooSmall = sourceCropRect(400, 200, 100, 0.2, 0, 0)
    const min = sourceCropRect(400, 200, 100, 1, 0, 0)
    expect(tooSmall.sw).toBeCloseTo(min.sw)
    const tooBig = sourceCropRect(400, 200, 100, 9, 0, 0)
    const max = sourceCropRect(400, 200, 100, 3, 0, 0)
    expect(tooBig.sw).toBeCloseTo(max.sw)
  })
})
