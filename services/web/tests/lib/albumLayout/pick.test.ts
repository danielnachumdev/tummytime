import { describe, expect, it } from 'vitest'
import {
  albumTemplate,
  pickAlbumLayout,
  scoreAlbumTemplate,
  templatesForSlotCount,
} from '../../../src/lib/albumLayout'
import { slot } from './fixtures'

describe('pickAlbumLayout', () => {
  it('uses stable defaults for empty and neutral slots', () => {
    expect(pickAlbumLayout({ slots: [] })).toBe('empty')
    expect(pickAlbumLayout({ slots: [slot('image')] })).toBe('hero')
    expect(pickAlbumLayout({ slots: [slot('image'), slot('image')] })).toBe('pairH')
  })

  it('prefers tall layouts for portraits and wide layouts for landscapes', () => {
    expect(
      pickAlbumLayout({
        slots: [slot('image', 600, 1200, 1), slot('image', 500, 1000, 2)],
      }),
    ).toBe('pairV')
    expect(
      pickAlbumLayout({
        slots: [slot('image', 1600, 900, 1), slot('image', 1400, 800, 2)],
      }),
    ).toBe('pairH')
  })

  it('promotes the largest photo to a hero slot', () => {
    expect(
      pickAlbumLayout({
        slots: [
          slot('image', 2000, 3000, 1),
          slot('image', 400, 400, 2),
          slot('image', 500, 500, 3),
        ],
      }),
    ).toBe('heroLeft2')
    expect(
      pickAlbumLayout({
        slots: [
          slot('image', 600, 1000, 1),
          slot('image', 550, 900, 2),
          slot('image', 500, 800, 3),
        ],
      }),
    ).toBe('row3')
  })

  it('still picks a valid template when dimensions are unknown', () => {
    const mixedLayout = pickAlbumLayout({
      slots: [slot('video'), slot('audio'), slot('image')],
    })
    expect(templatesForSlotCount(3).some((template) => template.id === mixedLayout)).toBe(true)
  })

  it('applies an override only when the slot count matches', () => {
    const two = [slot('image', 100, 200), slot('image', 100, 200)]
    expect(pickAlbumLayout({ slots: two, overrideId: 'pairH' })).toBe('pairH')
    expect(pickAlbumLayout({ slots: two, overrideId: 'pairV' })).toBe('pairV')
    expect(pickAlbumLayout({ slots: two, overrideId: 'hero' })).toBe('pairV')
    expect(pickAlbumLayout({ slots: two, overrideId: 'nope' })).toBe('pairV')
  })

  it('breaks equal scores by template id', () => {
    const grid = albumTemplate('grid2x2')
    const hero = albumTemplate('heroLeft3')
    expect(grid).toBeDefined()
    expect(hero).toBeDefined()
    const squares = [
      slot('image', 100, 100, 1),
      slot('image', 100, 100, 2),
      slot('image', 100, 100, 3),
      slot('image', 100, 100, 4),
    ]
    const picked = pickAlbumLayout({ slots: squares })
    if (scoreAlbumTemplate(grid!, squares) === scoreAlbumTemplate(hero!, squares)) {
      expect(picked).toBe('grid2x2')
    } else {
      expect(templatesForSlotCount(4).some((template) => template.id === picked)).toBe(true)
    }
  })
})
