import { describe, expect, it } from 'vitest'
import {
  ALBUM_ZOOM_MAX,
  ALBUM_ZOOM_MIN,
  clampAlbumPan,
  clampAlbumZoom,
  pointerDistance,
  pointerMidpoint,
} from '../../src/lib/albumPhotoZoom'

describe('album photo zoom helpers', () => {
  it('clamps zoom into the allowed range', () => {
    expect(clampAlbumZoom(0.2)).toBe(ALBUM_ZOOM_MIN)
    expect(clampAlbumZoom(9)).toBe(ALBUM_ZOOM_MAX)
    expect(clampAlbumZoom(Number.NaN)).toBe(ALBUM_ZOOM_MIN)
    expect(clampAlbumZoom(2.25)).toBe(2.25)
  })

  it('measures pinch distance and midpoint', () => {
    expect(pointerDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5)
    expect(pointerMidpoint({ x: 0, y: 2 }, { x: 4, y: 6 })).toEqual({ x: 2, y: 4 })
  })

  it('keeps a zoomed photo from panning off the stage', () => {
    expect(clampAlbumPan(40, -12, 1, 200, 100, 200, 100)).toEqual({ x: 0, y: 0 })
    expect(clampAlbumPan(80, -90, 2, 200, 100, 200, 100)).toEqual({ x: 80, y: -50 })
    expect(clampAlbumPan(12, 8, 2, 0, 0, 0, 0)).toEqual({ x: 12, y: 8 })
  })
})
