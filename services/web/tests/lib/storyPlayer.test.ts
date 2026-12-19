import { describe, expect, it } from 'vitest'
import {
  clampStoryIndex,
  nextStoryIndex,
  prefersReducedMotion,
  storySegmentFill,
  storySwipeDelta,
  storyTapDelta,
  STORY_HOLD_NAV_MAX_MS,
  STORY_TAP_MOVE_MAX_PX,
  STORY_TAP_ZONE,
} from '../../src/lib/storyPlayer'

describe('story index helpers', () => {
  it('clamps and steps within the reel', () => {
    expect(clampStoryIndex(-1, 3)).toBe(0)
    expect(clampStoryIndex(9, 3)).toBe(2)
    expect(clampStoryIndex(1, 0)).toBe(0)
    expect(nextStoryIndex(0, 3, 1)).toBe(1)
    expect(nextStoryIndex(0, 3, -1)).toBe(0)
    expect(nextStoryIndex(2, 3, 1)).toBe(2)
  })
})

describe('story navigation', () => {
  it('maps tap zones in LTR and RTL', () => {
    expect(storyTapDelta(10, 300, false)).toBe(-1)
    expect(storyTapDelta(200, 300, false)).toBe(1)
    expect(storyTapDelta(290, 300, true)).toBe(-1)
    expect(storyTapDelta(50, 300, true)).toBe(1)
    expect(STORY_TAP_ZONE).toBe(0.33)
    expect(STORY_HOLD_NAV_MAX_MS).toBe(450)
    expect(STORY_TAP_MOVE_MAX_PX).toBe(18)
  })

  it('maps swipes and ignores short or vertical moves', () => {
    expect(storySwipeDelta(-60, 5, false)).toBe(1)
    expect(storySwipeDelta(60, 5, false)).toBe(-1)
    expect(storySwipeDelta(-60, 5, true)).toBe(-1)
    expect(storySwipeDelta(10, 80, false)).toBeNull()
    expect(storySwipeDelta(20, 5, false)).toBeNull()
  })
})

describe('storySegmentFill', () => {
  it('fills past, current, and future segments', () => {
    expect(storySegmentFill(0, 2, 0.4)).toBe(1)
    expect(storySegmentFill(2, 2, 0.4)).toBe(0.4)
    expect(storySegmentFill(3, 2, 0.4)).toBe(0)
    expect(storySegmentFill(1, 1, 1.5)).toBe(1)
  })
})

describe('prefersReducedMotion', () => {
  it('is false in node without matchMedia', () => {
    expect(prefersReducedMotion()).toBe(false)
  })
})

