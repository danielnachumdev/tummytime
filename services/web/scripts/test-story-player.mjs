/**
 * Unit checks for story / reel playback helpers.
 * Run via: npm run test:story-player
 */
import {
  clampStoryIndex,
  nextStoryIndex,
  storySegmentFill,
  storySwipeDelta,
  storyTapDelta,
  STORY_HOLD_NAV_MAX_MS,
  STORY_TAP_MOVE_MAX_PX,
  STORY_TAP_ZONE,
} from '../src/lib/storyPlayer.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

assert(clampStoryIndex(-1, 3) === 0, 'clamp low')
assert(clampStoryIndex(9, 3) === 2, 'clamp high')
assert(clampStoryIndex(1, 0) === 0, 'clamp empty')
assert(nextStoryIndex(0, 3, 1) === 1, 'next')
assert(nextStoryIndex(0, 3, -1) === 0, 'prev at start')
assert(nextStoryIndex(2, 3, 1) === 2, 'next at end')

assert(storyTapDelta(10, 300, false) === -1, 'ltr left third → prev')
assert(storyTapDelta(200, 300, false) === 1, 'ltr right → next')
assert(storyTapDelta(290, 300, true) === -1, 'rtl trailing third → prev')
assert(storyTapDelta(50, 300, true) === 1, 'rtl leading → next')
assert(STORY_TAP_ZONE === 0.33, 'tap zone fraction')
assert(STORY_HOLD_NAV_MAX_MS === 450, 'hold nav window')
assert(STORY_TAP_MOVE_MAX_PX === 18, 'tap move tolerance')

assert(storySwipeDelta(-60, 5, false) === 1, 'ltr swipe left → next')
assert(storySwipeDelta(60, 5, false) === -1, 'ltr swipe right → prev')
assert(storySwipeDelta(-60, 5, true) === -1, 'rtl swipe left → prev')
assert(storySwipeDelta(10, 80, false) === null, 'vertical dominant → null')
assert(storySwipeDelta(20, 5, false) === null, 'below threshold → null')

assert(storySegmentFill(0, 2, 0.4) === 1, 'past segment full')
assert(storySegmentFill(2, 2, 0.4) === 0.4, 'current segment progress')
assert(storySegmentFill(3, 2, 0.4) === 0, 'future empty')
assert(storySegmentFill(1, 1, 1.5) === 1, 'clamps progress')

console.log('test-story-player: ok')
