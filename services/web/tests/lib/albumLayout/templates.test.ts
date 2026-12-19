import { describe, expect, it } from 'vitest'
import {
  ALBUM_MAX_SLOTS,
  ALBUM_PAGE_ASPECT,
  ALBUM_TEMPLATES,
  albumMediaKind,
  albumTemplate,
  layoutForCount,
} from '../../../src/lib/albumLayout'

describe('album templates', () => {
  it('uses a portrait 4:5 page with at most 6 slots', () => {
    expect(ALBUM_PAGE_ASPECT).toEqual({ width: 4, height: 5 })
    expect(ALBUM_MAX_SLOTS).toBe(6)
  })

  it('catalogs 15 named layouts covering 0–6 slots', () => {
    const byCount = new Map<number, number>()
    for (const template of ALBUM_TEMPLATES) {
      byCount.set(template.slotCount, (byCount.get(template.slotCount) ?? 0) + 1)
      expect(albumTemplate(template.id)?.id).toBe(template.id)
      expect(template.cssClass).toBeTruthy()
      if (template.slotCount > 0) {
        expect(template.slotRoles).toHaveLength(template.slotCount)
      }
    }
    expect(byCount.get(0)).toBe(1)
    expect(byCount.get(1)).toBe(2)
    expect(byCount.get(2)).toBe(2)
    expect(byCount.get(3)).toBe(3)
    expect(byCount.get(4)).toBe(3)
    expect(byCount.get(5)).toBe(2)
    expect(byCount.get(6)).toBe(2)
    expect(ALBUM_TEMPLATES).toHaveLength(15)
  })

  it('maps content types onto album media kinds', () => {
    expect(albumMediaKind('image/jpeg')).toBe('image')
    expect(albumMediaKind('video/mp4')).toBe('video')
    expect(albumMediaKind('audio/mpeg')).toBe('audio')
    expect(albumMediaKind('application/pdf')).toBeNull()
  })

  it('falls back to the empty layout for zero slots', () => {
    expect(layoutForCount(0)).toBe('empty')
  })
})
