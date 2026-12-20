import { describe, expect, it } from 'vitest'
import {
  ALBUM_MAX_SLOTS,
  albumGallery,
  buildAlbumPages,
  buildAlbumSpreads,
  firstPageOfSpread,
  spreadIndexForPage,
  templatesForSlotCount,
} from '../../../src/lib/albumLayout'
import { baby, media, milestone } from './fixtures'

describe('buildAlbumPages', () => {
  it('returns a cover-only album when there are no milestones', () => {
    const pages = buildAlbumPages(baby, [])
    expect(pages).toHaveLength(1)
    expect(pages[0].type).toBe('cover')
    if (pages[0].type === 'cover') {
      expect(pages[0].firstDate).toBeNull()
      expect(pages[0].milestoneCount).toBe(0)
    }
    expect(buildAlbumSpreads(pages)).toHaveLength(1)
  })

  it('orders dated milestones with media and builds page content', () => {
    const pages = buildAlbumPages(baby, [
      milestone(5, '2026-03-10', ['image/jpeg', 'image/png']),
      milestone(2, '2026-02-01', [], '  First demo note  '),
      milestone(9, null, ['image/jpeg']),
      milestone(3, '2026-02-01', ['audio/mpeg', 'image/jpeg', 'video/mp4', 'application/pdf']),
      milestone(7, '2026-04-20', [
        'image/jpeg',
        'image/jpeg',
        'video/mp4',
        'image/jpeg',
        'audio/mpeg',
        'image/jpeg',
        'image/webp',
      ]),
      milestone(8, '2026-05-02', ['image/webp']),
    ])

    expect(pages).toHaveLength(5)
    expect(
      pages.slice(1).map((page) => (page.type === 'milestone' ? page.milestoneId : null)),
    ).toEqual([3, 5, 7, 8])
    expect(pages.every((page, index) => page.number === index + 1)).toBe(true)

    const cover = pages[0]
    expect(cover.type).toBe('cover')
    if (cover.type === 'cover') {
      expect(cover.babyName).toBe('Demo Baby')
      expect(cover.firstDate).toBe('2026-02-01')
      expect(cover.lastDate).toBe('2026-05-02')
      expect(cover.milestoneCount).toBe(4)
    }

    const mixed = pages[1]
    expect(mixed.type).toBe('milestone')
    if (mixed.type === 'milestone') {
      expect(templatesForSlotCount(3).some((template) => template.id === mixed.layout)).toBe(true)
      expect(mixed.slots.map((item) => item.kind)).toEqual(['audio', 'image', 'video'])
      expect(mixed.overflow).toBe(0)
      expect(mixed.notes).toBeNull()
      const video = mixed.slots[2]
      expect(video.kind).not.toBe('empty')
      if (video.kind !== 'empty') {
        expect(video.mediaId).toBeGreaterThan(0)
        expect(video.url).toContain(`/media/${video.mediaId}/`)
      }
    }

    const pair = pages[2]
    expect(pair.type).toBe('milestone')
    if (pair.type === 'milestone') {
      expect(templatesForSlotCount(2).some((template) => template.id === pair.layout)).toBe(true)
      expect(pair.slots).toHaveLength(2)
    }

    const overflow = pages[3]
    expect(overflow.type).toBe('milestone')
    if (overflow.type === 'milestone') {
      expect(templatesForSlotCount(6).some((template) => template.id === overflow.layout)).toBe(true)
      expect(overflow.slots).toHaveLength(ALBUM_MAX_SLOTS)
      expect(overflow.overflow).toBe(1)
      expect(overflow.media).toHaveLength(ALBUM_MAX_SLOTS + 1)
      expect(albumGallery(pages).some((item) => item.slot.mediaId === overflow.media[6]?.mediaId)).toBe(
        true,
      )
      expect(overflow.slots.map((item) => item.kind)).toEqual([
        'image',
        'image',
        'video',
        'image',
        'audio',
        'image',
      ])
    }

    const hero = pages[4]
    expect(hero.type).toBe('milestone')
    if (hero.type === 'milestone') {
      expect(hero.layout).toBe('hero')
      expect(hero.slots).toHaveLength(1)
    }

    const spreads = buildAlbumSpreads(pages)
    expect(spreads.map((spread) => spread.length)).toEqual([1, 2, 2])
    expect(spreads[0][0].type).toBe('cover')
    expect(spreads[2][1].type === 'milestone' && spreads[2][1].milestoneId).toBe(8)
    for (let index = 0; index < pages.length; index += 1) {
      expect(spreads[spreadIndexForPage(index)]).toContain(pages[index])
    }
    expect(firstPageOfSpread(0)).toBe(0)
    expect(firstPageOfSpread(1)).toBe(1)
    expect(firstPageOfSpread(2)).toBe(3)
  })

  it('omits milestones and memories that have no album media', () => {
    const memory = milestone(11, '2026-03-01', ['image/jpeg'])
    memory.kind = 'memory'
    const pages = buildAlbumPages(baby, [
      milestone(1, '2026-01-15', []),
      milestone(2, '2026-01-20', ['application/pdf']),
      milestone(3, '2026-02-01', ['audio/mpeg']),
      memory,
    ])

    expect(pages).toHaveLength(3)
    expect(
      pages.slice(1).map((page) => (page.type === 'milestone' ? page.milestoneId : null)),
    ).toEqual([3, 11])
    expect(
      pages.every(
        (page) => page.type !== 'milestone' || page.slots.every((slot) => slot.kind !== 'empty'),
      ),
    ).toBe(true)
    const cover = pages[0]
    expect(cover.type).toBe('cover')
    if (cover.type === 'cover') {
      expect(cover.firstDate).toBe('2026-02-01')
      expect(cover.lastDate).toBe('2026-03-01')
      expect(cover.milestoneCount).toBe(2)
    }

    const mediaLessOnly = buildAlbumPages(baby, [milestone(4, '2026-04-01', [])])
    expect(mediaLessOnly).toHaveLength(1)
    expect(mediaLessOnly[0].type).toBe('cover')
    if (mediaLessOnly[0].type === 'cover') {
      expect(mediaLessOnly[0].milestoneCount).toBe(0)
      expect(mediaLessOnly[0].firstDate).toBeNull()
    }
  })

  it('applies a matching layout override and ignores a mismatched one', () => {
    const matched = buildAlbumPages(baby, [
      milestone(60, '2026-08-01', ['image/jpeg', 'image/png'], null, 'pairV'),
    ])[1]
    expect(matched.type).toBe('milestone')
    if (matched.type === 'milestone') {
      expect(matched.layout).toBe('pairV')
      expect(matched.layoutOverridden).toBe(true)
    }

    const mismatched = buildAlbumPages(baby, [
      milestone(61, '2026-08-02', ['image/jpeg'], null, 'pairV'),
    ])[1]
    expect(mismatched.type).toBe('milestone')
    if (mismatched.type === 'milestone') {
      expect(mismatched.layout).toBe('hero')
      expect(mismatched.layoutOverridden).toBe(false)
    }
  })

  it('orders slots by sort_index and omits media hidden from the album', () => {
    const ordered = milestone(42, '2026-06-01')
    const late = media(42, 'image/jpeg', 2)
    const early = media(42, 'image/png', 0)
    const mid = media(42, 'image/webp', 1)
    ordered.media = [late, early, mid]
    const orderedPage = buildAlbumPages(baby, [ordered])[1]
    expect(orderedPage.type).toBe('milestone')
    if (orderedPage.type === 'milestone') {
      expect(orderedPage.slots.map((item) => (item.kind === 'empty' ? null : item.mediaId))).toEqual([
        early.id,
        mid.id,
        late.id,
      ])
    }

    const filtered = milestone(50, '2026-07-01')
    const keep = media(50, 'image/jpeg', 0, true)
    const hide = media(50, 'image/png', 1, false)
    filtered.media = [keep, hide]
    const filteredPage = buildAlbumPages(baby, [filtered])[1]
    expect(filteredPage.type).toBe('milestone')
    if (filteredPage.type === 'milestone') {
      expect(filteredPage.layout).toBe('hero')
      expect(filteredPage.slots).toHaveLength(1)
      expect(filteredPage.slots[0].kind).not.toBe('empty')
      if (filteredPage.slots[0].kind !== 'empty') {
        expect(filteredPage.slots[0].mediaId).toBe(keep.id)
      }
    }

    const hiddenOnly = milestone(51, '2026-07-02')
    hiddenOnly.media = [media(51, 'image/jpeg', 0, false)]
    const hiddenPages = buildAlbumPages(baby, [hiddenOnly])
    expect(hiddenPages).toHaveLength(1)
    expect(hiddenPages[0].type).toBe('cover')
  })
})
