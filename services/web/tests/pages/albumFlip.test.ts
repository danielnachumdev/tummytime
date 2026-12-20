import { describe, expect, it } from 'vitest'
import type { AlbumPage } from '../../src/lib/albumLayout'
import {
  buildFlip,
  pagesForView,
  prefersReducedMotion,
  stageShiftForView,
  swipeTurn,
} from '../../src/components/album-book/albumFlip'

function page(key: string): AlbumPage {
  return {
    type: 'milestone',
    key,
    number: 1,
    milestoneId: 1,
    title: key,
    achievedAt: '2026-03-01',
    ageDays: 10,
    notes: null,
    layout: 'empty',
    layoutOverridden: false,
    slots: [],
    media: [],
    overflow: 0,
  }
}

describe('album flip helpers', () => {
  it('maps swipes to turns in LTR and RTL', () => {
    expect(swipeTurn(-60, 4, false)).toBe('forward')
    expect(swipeTurn(60, 4, false)).toBe('back')
    expect(swipeTurn(60, 4, true)).toBe('forward')
    expect(swipeTurn(10, 40, false)).toBeNull()
  })

  it('chooses cover, open, and back stage shifts', () => {
    expect(stageShiftForView(0, 4, false)).toBe('cover')
    expect(stageShiftForView(1, 4, false)).toBe('open')
    expect(stageShiftForView(3, 4, false)).toBe('back')
    expect(stageShiftForView(0, 4, true)).toBe('open')
  })

  it('builds single-page and spread views', () => {
    const pages = [page('cover'), page('left'), page('right')]
    const spreads = [[pages[0]], [pages[1], pages[2]]]
    expect(pagesForView(1, true, pages, spreads)).toEqual([pages[1]])
    expect(pagesForView(0, false, pages, spreads)).toEqual([pages[0]])
    expect(pagesForView(1, false, pages, spreads)).toEqual([pages[1], pages[2]])
  })

  it('builds forward and back flips', () => {
    const from = [page('a'), page('b')]
    const to = [page('c'), page('d')]
    const single = buildFlip('forward', [from[0]], [to[0]], true, 'open', 'open')
    expect(single.mode).toBe('single')
    expect(single.front && 'key' in single.front ? single.front.key : null).toBe('a')

    const forward = buildFlip('forward', from, to, false, 'open', 'open')
    expect(forward.front && 'key' in forward.front ? forward.front.key : null).toBe('b')
    expect(forward.back && 'key' in forward.back ? forward.back.key : null).toBe('c')

    const back = buildFlip('back', to, from, false, 'open', 'open')
    expect(back.front && 'key' in back.front ? back.front.key : null).toBe('b')
    expect(back.back && 'key' in back.back ? back.back.key : null).toBe('c')
  })

  it('treats missing matchMedia as no reduced motion', () => {
    expect(prefersReducedMotion()).toBe(false)
  })
})
