import { buildAlbumSpreads, type AlbumPage } from '../../lib/albumLayout'

/** Below this book width, show one page at a time instead of a two-page spread. */
export const SPREAD_MIN_WIDTH = 560
export const SWIPE_MIN_PX = 48
export const TURN_MS = 900

export type Turn = 'forward' | 'back'

/** Desktop horizontal staging: closed cover, open spread, last/back staging. */
export type StageShift = 'cover' | 'open' | 'back'

export type Flip = {
  direction: Turn
  /** Pages under the flipping leaf (destination composition). */
  under: (AlbumPage | null)[]
  front: AlbumPage | null
  back: AlbumPage | null
  /** Full-width leaf (phone) vs half-width hinged at the spine. */
  mode: 'spread' | 'single'
  /** Stage X at turn start (pageIndex already advances to the destination). */
  stageFrom: StageShift
  /** Stage X after the turn settles. */
  stageTo: StageShift
}

export function swipeTurn(dx: number, dy: number, rtl: boolean): Turn | null {
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return null
  const forward = rtl ? dx > 0 : dx < 0
  return forward ? 'forward' : 'back'
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function pagesForView(
  viewIndex: number,
  single: boolean,
  pages: AlbumPage[],
  spreads: ReturnType<typeof buildAlbumSpreads>,
): (AlbumPage | null)[] {
  const viewPages: (AlbumPage | null)[] = single
    ? pages.slice(viewIndex, viewIndex + 1)
    : (spreads[viewIndex] ?? [])
  const isCoverView = !single && viewIndex === 0
  if (!single && !isCoverView && viewPages.length === 1) return [...viewPages, null]
  return viewPages
}

function rightPage(shown: (AlbumPage | null)[]): AlbumPage | null {
  return shown.length > 1 ? shown[1] ?? null : shown[0] ?? null
}

function leftPage(shown: (AlbumPage | null)[]): AlbumPage | null {
  return shown.length > 1 ? shown[0] ?? null : null
}

/** Desktop stage X: cover centered, open at spine-center, last spread toward back. */
export function stageShiftForView(viewIndex: number, viewCount: number, single: boolean): StageShift {
  if (single || viewCount <= 1) return 'open'
  if (viewIndex <= 0) return 'cover'
  if (viewIndex >= viewCount - 1) return 'back'
  return 'open'
}

export function buildFlip(
  direction: Turn,
  from: (AlbumPage | null)[],
  to: (AlbumPage | null)[],
  single: boolean,
  stageFrom: StageShift,
  stageTo: StageShift,
): Flip {
  if (single) {
    return {
      direction,
      mode: 'single',
      under: to,
      front: from[0] ?? null,
      back: null,
      stageFrom,
      stageTo,
    }
  }
  if (direction === 'forward') {
    return {
      direction,
      mode: 'spread',
      under: [leftPage(from) ?? null, rightPage(to)],
      front: rightPage(from),
      back: to[0] ?? null,
      stageFrom,
      stageTo,
    }
  }
  return {
    direction,
    mode: 'spread',
    under: [leftPage(to) ?? null, rightPage(from)],
    front: rightPage(to),
    back: from[0] ?? null,
    stageFrom,
    stageTo,
  }
}
