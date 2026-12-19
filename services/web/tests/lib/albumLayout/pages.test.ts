import { describe, expect, it } from 'vitest'
import {
  ALBUM_MAX_SLOTS,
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

  it('orders dated milestones and builds page content', () => {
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

    expect(pages).toHaveLength(6)
    expect(
      pages.slice(1).map((page) => (page.type === 'milestone' ? page.milestoneId : null)),
    ).toEqual([2, 3, 5, 7, 8])
    expect(pages.every((page, index) => page.number === index + 1)).toBe(true)

    const cover = pages[0]
    expect(cover.type).toBe('cover')
    if (cover.type === 'cover') {
      expect(cover.babyName).toBe('Demo Baby')
      expect(cover.firstDate).toBe('2026-02-01')
      expect(cover.lastDate).toBe('2026-05-02')
      expect(cover.milestoneCount).toBe(5)
    }

    const empty = pages[1]
    expect(empty.type).toBe('milestone')
    if (empty.type === 'milestone') {
      expect(empty.layout).toBe('empty')
      expect(empty.slots).toHaveLength(1)
      expect(empty.slots[0]).toMatchObject({ kind: 'empty', milestoneId: 2 })
      expect(empty.notes).toBe('First demo note')
      expect(empty.ageDays).toBe(31)
    }

    const mixed = pages[2]
    expect(mixed.type).toBe('milestone')
    if (mixed.type === 'milestone') {
      expect(templatesForSlotCount(3).some((template) => template.id === mixed.layout)).toBe(true)
      expect(mixed.slots.map((item) => item.kind)).toEqual(['audio', 'image', 'video'])
      expect(mixed.overflow).toBe(0)
      const video = mixed.slots[2]
      expect(video.kind).not.toBe('empty')
      if (video.kind !== 'empty') {
        expect(video.mediaId).toBeGreaterThan(0)
        expect(video.url).toContain(`/media/${video.mediaId}/`)
      }
    }

    const pair = pages[3]
    expect(pair.type).toBe('milestone')
    if (pair.type === 'milestone') {
      expect(templatesForSlotCount(2).some((template) => template.id === pair.layout)).toBe(true)
      expect(pair.slots).toHaveLength(2)
    }

    const overflow = pages[4]
    expect(overflow.type).toBe('milestone')
    if (overflow.type === 'milestone') {
      expect(templatesForSlotCount(6).some((template) => template.id === overflow.layout)).toBe(true)
      expect(overflow.slots).toHaveLength(ALBUM_MAX_SLOTS)
      expect(overflow.overflow).toBe(1)
      expect(overflow.slots.map((item) => item.kind)).toEqual([
        'image',
        'image',
        'video',
        'image',
        'audio',
        'image',
      ])
    }

    const hero = pages[5]
    expect(hero.type).toBe('milestone')
    if (hero.type === 'milestone') {
      expect(hero.layout).toBe('hero')
      expect(hero.slots).toHaveLength(1)
    }

    const spreads = buildAlbumSpreads(pages)
    expect(spreads.map((spread) => spread.length)).toEqual([1, 2, 2, 1])
    expect(spreads[0][0].type).toBe('cover')
    expect(spreads[3][0].type === 'milestone' && spreads[3][0].milestoneId).toBe(8)
    for (let index = 0; index < pages.length; index += 1) {
      expect(spreads[spreadIndexForPage(index)]).toContain(pages[index])
    }
    expect(firstPageOfSpread(0)).toBe(0)
    expect(firstPageOfSpread(1)).toBe(1)
    expect(firstPageOfSpread(3)).toBe(5)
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
  })
})
