import {
  useCallback,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  STORY_HOLD_NAV_MAX_MS,
  STORY_SWIPE_MIN_PX,
  STORY_TAP_MOVE_MAX_PX,
  storySegmentFill,
  storySwipeDelta,
  storyTapDelta,
} from '../lib/storyPlayer'
import { useStoryPlayer, type UseStoryPlayerOptions } from '../hooks/useStoryPlayer'
import './StoryReel.css'

export type StoryReelProps = {
  count: number
  index: number
  onIndexChange: (index: number) => void
  label: string
  children: ReactNode
  /** Optional chrome under the stage (share actions, etc.). */
  footer?: ReactNode
  className?: string
  durationMs?: number
  paused?: boolean
  disableAutoAdvance?: boolean
}

/**
 * Full-bleed story/reel shell: top progress, tap zones, hold-to-pause,
 * swipe, and keyboard — shared by Wrapped and Firsts.
 */
export function StoryReel({
  count,
  index,
  onIndexChange,
  label,
  children,
  footer,
  className,
  durationMs,
  paused,
  disableAutoAdvance,
}: StoryReelProps) {
  const { t, i18n } = useTranslation()
  const rtl = i18n.dir(i18n.language) === 'rtl'
  const stageRef = useRef<HTMLDivElement>(null)
  const pointerRef = useRef<{
    id: number
    x: number
    y: number
    at: number
    moved: boolean
  } | null>(null)

  const playerOpts: UseStoryPlayerOptions = {
    count,
    index,
    onIndexChange,
    durationMs,
    paused,
    disableAutoAdvance,
  }
  const player = useStoryPlayer(playerOpts)

  const onKeyDown = useCallback(
    (e: ReactKeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault()
        player.go(rtl ? -1 : 1)
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        player.go(rtl ? 1 : -1)
      } else if (e.key === 'Home') {
        e.preventDefault()
        player.goTo(0)
      } else if (e.key === 'End') {
        e.preventDefault()
        player.goTo(Math.max(0, count - 1))
      }
    },
    [count, player, rtl],
  )

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    // Ignore presses on interactive controls inside the slide (links/buttons).
    const target = e.target as HTMLElement | null
    if (target?.closest('a, button, input, textarea, select, [role="button"]')) return

    pointerRef.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      at: performance.now(),
      moved: false,
    }
    try {
      stageRef.current?.setPointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
    player.setHolding(true)
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = pointerRef.current
    if (!start || start.id !== e.pointerId) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    if (Math.abs(dx) > STORY_TAP_MOVE_MAX_PX || Math.abs(dy) > STORY_TAP_MOVE_MAX_PX) {
      start.moved = true
    }
  }

  const releasePointer = (e: ReactPointerEvent<HTMLDivElement>, navigate: boolean) => {
    const start = pointerRef.current
    if (!start || start.id !== e.pointerId) return
    pointerRef.current = null
    player.setHolding(false)
    try {
      stageRef.current?.releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }

    if (!navigate) return

    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    const elapsed = performance.now() - start.at

    const swipe = storySwipeDelta(dx, dy, rtl, STORY_SWIPE_MIN_PX)
    if (swipe != null) {
      player.go(swipe)
      return
    }

    // Short press without a drag → tap-zone navigate (Instagram-style).
    if (!start.moved && elapsed < STORY_HOLD_NAV_MAX_MS) {
      const rect = stageRef.current?.getBoundingClientRect()
      const width = rect?.width ?? 0
      const localX = e.clientX - (rect?.left ?? 0)
      player.go(storyTapDelta(localX, width, rtl))
    }
  }

  const rootClass = ['story-reel', className].filter(Boolean).join(' ')

  return (
    <div className={rootClass}>
      <div
        ref={stageRef}
        className={['story-reel-stage', player.holding && 'is-holding']
          .filter(Boolean)
          .join(' ')}
        role="region"
        aria-label={label}
        aria-roledescription="carousel"
        title={t('storyHoldHint')}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => releasePointer(e, true)}
        onPointerCancel={(e) => releasePointer(e, false)}
      >
        <div className="story-reel-progress" aria-hidden>
          {Array.from({ length: count }, (_, i) => {
            const fill = storySegmentFill(i, player.index, player.progress)
            return (
              <span key={i} className="story-reel-segment">
                <span
                  className="story-reel-segment-fill"
                  style={{ transform: `scaleX(${fill})` }}
                />
              </span>
            )
          })}
        </div>

        <div className="story-reel-body">{children}</div>

        {/* Screen-reader controls; sighted nav is tap zones + swipe + keyboard. */}
        <div className="story-reel-sr">
          <button
            type="button"
            onClick={() => player.go(-1)}
            disabled={player.index <= 0}
          >
            {t('storyPrev')}
          </button>
          <button
            type="button"
            onClick={() => player.go(1)}
            disabled={player.index >= count - 1}
          >
            {t('storyNext')}
          </button>
        </div>
      </div>
      {footer ? <div className="story-reel-footer">{footer}</div> : null}
    </div>
  )
}
