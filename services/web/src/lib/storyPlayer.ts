/**
 * Pure helpers for Instagram-style story / reel playback.
 * Pages share timing, tap zones, and progress fill math via StoryReel.
 */

export const DEFAULT_STORY_DURATION_MS = 5500
/** Left (LTR) / trailing (RTL) fraction that means “previous”. */
export const STORY_TAP_ZONE = 0.33
/** Press shorter than this (without a swipe) counts as a tap navigate. */
export const STORY_HOLD_NAV_MAX_MS = 450
/** Finger jitter above this cancels tap-zone navigate (still allows swipe). */
export const STORY_TAP_MOVE_MAX_PX = 18
export const STORY_SWIPE_MIN_PX = 48

export function clampStoryIndex(index: number, count: number): number {
  if (count <= 0) return 0
  return Math.max(0, Math.min(count - 1, index))
}

export function nextStoryIndex(index: number, count: number, delta: number): number {
  return clampStoryIndex(index + delta, count)
}

/**
 * Tap-zone navigation: left third (LTR) / right third (RTL) → previous;
 * the rest → next.
 */
export function storyTapDelta(clientX: number, width: number, rtl: boolean): -1 | 1 {
  if (width <= 0) return 1
  const ratio = clientX / width
  const goPrev = rtl ? ratio > 1 - STORY_TAP_ZONE : ratio < STORY_TAP_ZONE
  return goPrev ? -1 : 1
}

/** Horizontal swipe → delta, or null if not a clear horizontal swipe. */
export function storySwipeDelta(
  dx: number,
  dy: number,
  rtl: boolean,
  minPx = STORY_SWIPE_MIN_PX,
): -1 | 1 | null {
  if (Math.abs(dx) < minPx || Math.abs(dx) < Math.abs(dy)) return null
  if (dx < 0) return rtl ? -1 : 1
  return rtl ? 1 : -1
}

/** Fill fraction 0..1 for progress segment `segmentIndex`. */
export function storySegmentFill(
  segmentIndex: number,
  currentIndex: number,
  progress: number,
): number {
  if (segmentIndex < currentIndex) return 1
  if (segmentIndex > currentIndex) return 0
  return Math.min(1, Math.max(0, progress))
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
