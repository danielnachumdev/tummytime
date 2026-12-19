import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type TouchEvent,
} from 'react'
import {
  buildAlbumSpreads,
  firstPageOfSpread,
  spreadIndexForPage,
  type AlbumMediaSlot,
  type AlbumMilestonePage,
  type AlbumPage,
} from '../../lib/albumLayout'
import { useAlbumLocale } from '../AlbumLocaleContext'
import { AlbumSheet } from '../AlbumSheet'
import { AlbumBookControls } from './AlbumBookControls'
import {
  TURN_MS,
  buildFlip,
  pagesForView,
  prefersReducedMotion,
  stageShiftForView,
  swipeTurn,
  type Flip,
  type Turn,
} from './albumFlip'
import { useSinglePage } from '../../hooks/useSinglePage'
import './AlbumBook.css'

type Props = {
  pages: AlbumPage[]
  babyId: number
  pageIndex: number
  onPageIndexChange: (index: number) => void
  onOpenMedia: (slot: AlbumMediaSlot, page: AlbumMilestonePage) => void
  readOnly?: boolean
  /** When true, skip keyboard handling (e.g. media viewer open). */
  navigationPaused?: boolean
}

export function AlbumBook({
  pages,
  babyId,
  pageIndex,
  onPageIndexChange,
  onOpenMedia,
  readOnly = false,
  navigationPaused = false,
}: Props) {
  const { t, dir } = useAlbumLocale()
  const bookRef = useRef<HTMLDivElement>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const flipTimer = useRef<number | null>(null)
  const [flip, setFlip] = useState<Flip | null>(null)
  const [flipArmed, setFlipArmed] = useState(false)
  const rtl = dir === 'rtl'
  const single = useSinglePage(bookRef, pages.length > 0)
  const spreads = buildAlbumSpreads(pages)
  const total = pages.length
  const current = total ? Math.min(pageIndex, total - 1) : 0
  const viewCount = single ? total : spreads.length
  const viewIndex = single ? current : spreadIndexForPage(current)
  const shown = pagesForView(viewIndex, single, pages, spreads)
  const turning = flip != null
  const settledShift = stageShiftForView(viewIndex, viewCount, single)
  // pageIndex advances when the turn starts; hold stage X at stageFrom until armed, then ease to stageTo.
  const stageShift = flip ? (flipArmed ? flip.stageTo : flip.stageFrom) : settledShift

  const clearFlip = useCallback(() => {
    if (flipTimer.current != null) {
      window.clearTimeout(flipTimer.current)
      flipTimer.current = null
    }
    setFlip(null)
    setFlipArmed(false)
  }, [])

  useEffect(() => () => clearFlip(), [clearFlip])

  useEffect(() => {
    if (!flip) {
      setFlipArmed(false)
      return
    }
    let innerRaf = 0
    const outerRaf = window.requestAnimationFrame(() => {
      // Paint the leaf + stage at rest first, then arm so both transitions run together.
      innerRaf = window.requestAnimationFrame(() => setFlipArmed(true))
    })
    flipTimer.current = window.setTimeout(() => {
      setFlip(null)
      setFlipArmed(false)
      flipTimer.current = null
    }, TURN_MS + 40)
    return () => {
      window.cancelAnimationFrame(outerRaf)
      window.cancelAnimationFrame(innerRaf)
      if (flipTimer.current != null) {
        window.clearTimeout(flipTimer.current)
        flipTimer.current = null
      }
    }
  }, [flip])

  const go = useCallback(
    (delta: number) => {
      const target = Math.min(Math.max(viewIndex + delta, 0), viewCount - 1)
      if (target === viewIndex || turning) return
      const direction: Turn = delta > 0 ? 'forward' : 'back'
      const from = pagesForView(viewIndex, single, pages, spreads)
      const to = pagesForView(target, single, pages, spreads)
      const nextIndex = single ? target : firstPageOfSpread(target)
      const stageFrom = stageShiftForView(viewIndex, viewCount, single)
      const stageTo = stageShiftForView(target, viewCount, single)
      if (prefersReducedMotion()) {
        onPageIndexChange(nextIndex)
        return
      }
      setFlip(buildFlip(direction, from, to, single, stageFrom, stageTo))
      onPageIndexChange(nextIndex)
    },
    [onPageIndexChange, pages, single, spreads, turning, viewCount, viewIndex],
  )

  const goTo = useCallback(
    (index: number) => {
      if (!total || turning) return
      const target = Math.min(Math.max(index, 0), total - 1)
      const targetView = single ? target : spreadIndexForPage(target)
      if (targetView === viewIndex) {
        onPageIndexChange(target)
        return
      }
      // Animate only adjacent turns; Home/End jump settles immediately.
      if (Math.abs(targetView - viewIndex) === 1) {
        go(targetView > viewIndex ? 1 : -1)
        return
      }
      onPageIndexChange(single ? target : firstPageOfSpread(targetView))
    },
    [go, onPageIndexChange, single, total, turning, viewIndex],
  )

  useEffect(() => {
    if (navigationPaused || turning) return
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"], video, audio')) return
      const forwardKey = rtl ? 'ArrowLeft' : 'ArrowRight'
      const backKey = rtl ? 'ArrowRight' : 'ArrowLeft'
      if (e.key === forwardKey || e.key === 'PageDown') go(1)
      else if (e.key === backKey || e.key === 'PageUp') go(-1)
      else if (e.key === 'Home') goTo(0)
      else if (e.key === 'End') goTo(total - 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, goTo, navigationPaused, rtl, total, turning])

  function onTouchStart(e: TouchEvent) {
    const touch = e.touches[0]
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null
  }

  function onTouchEnd(e: TouchEvent) {
    if (turning) return
    const start = touchStart.current
    touchStart.current = null
    const touch = e.changedTouches[0]
    if (!start || !touch) return
    const turn = swipeTurn(touch.clientX - start.x, touch.clientY - start.y, rtl)
    if (!turn) return
    go(turn === 'forward' ? 1 : -1)
  }

  const display = flip?.under ?? shown
  const pair = display.length > 1
  // pageIndex advances when the turn starts, so cover-open keeps stage geometry via flip.front.
  const coverOpenTurn = Boolean(flip && flip.direction === 'forward' && flip.front?.type === 'cover')
  const coverCloseTurn = Boolean(flip && flip.direction === 'back' && flip.front?.type === 'cover')
  const isCoverView = !single && (viewIndex === 0 || coverOpenTurn || coverCloseTurn)
  const numbers = (flip ? shown : display)
    .filter((p): p is AlbumPage => p != null)
    .map((p) => p.number)
  // Keep the indicator on the settled view (pageIndex), not the underlayer mid-flip.
  const settled = shown
  const settledNumbers = settled.filter((p): p is AlbumPage => p != null).map((p) => p.number)
  const indicator =
    settledNumbers.length > 1
      ? t('albumPagesOf', {
          from: settledNumbers[0],
          to: settledNumbers[settledNumbers.length - 1],
          total,
        })
      : t('albumPageOf', { page: settledNumbers[0] ?? numbers[0] ?? 1, total })

  return (
    <div className="album" role="region" aria-label={t('albumBookLabel')} dir={dir}>
      <div
        ref={bookRef}
        className={[
          'album-book',
          single && 'album-book-single',
          turning && 'album-book-turning',
        ]
          .filter(Boolean)
          .join(' ')}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div
          className={[
            'album-stage',
            pair || flip?.mode === 'spread' ? 'album-stage-spread' : 'album-stage-solo',
            // Full-width stage with end-aligned cover; X centering comes from stage-shift-*.
            isCoverView && 'album-stage-cover',
            !single && `album-stage-shift-${stageShift}`,
            turning && !single && 'album-stage-shifting',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <div
            className={[
              'album-spread',
              pair ? 'album-spread-pair' : 'album-spread-solo',
              flip && 'album-spread-flipping',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {display.map((page, index) => (
              <AlbumSheet
                key={page?.key ?? `blank-${index}-${flip ? 'flip' : 'idle'}`}
                page={page}
                babyId={babyId}
                readOnly={readOnly}
                onOpenMedia={onOpenMedia}
              />
            ))}
            {flip && (
              <div
                className={[
                  'album-flip-leaf',
                  `album-flip-${flip.direction}`,
                  `album-flip-mode-${flip.mode}`,
                  flipArmed && 'is-turning',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-hidden
                onTransitionEnd={(e) => {
                  if (e.target !== e.currentTarget) return
                  if (e.propertyName !== 'transform') return
                  clearFlip()
                }}
              >
                <div className="album-flip-face album-flip-front">
                  <AlbumSheet
                    page={flip.front}
                    babyId={babyId}
                    readOnly={readOnly}
                    onOpenMedia={onOpenMedia}
                  />
                </div>
                <div className="album-flip-face album-flip-back">
                  <AlbumSheet
                    page={flip.back}
                    babyId={babyId}
                    readOnly={readOnly}
                    onOpenMedia={onOpenMedia}
                  />
                </div>
                <div className="album-flip-shade" />
              </div>
            )}
          </div>
        </div>
      </div>

      <AlbumBookControls
        indicator={indicator}
        prevLabel={t('albumPrevPage')}
        nextLabel={t('albumNextPage')}
        prevDisabled={viewIndex <= 0 || turning}
        nextDisabled={viewIndex >= viewCount - 1 || turning}
        onPrev={() => go(-1)}
        onNext={() => go(1)}
      />
      {total > 1 && <p className="album-hint">{t('albumNavHint')}</p>}
    </div>
  )
}
