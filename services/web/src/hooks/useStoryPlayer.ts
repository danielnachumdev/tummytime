import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DEFAULT_STORY_DURATION_MS,
  clampStoryIndex,
  nextStoryIndex,
  prefersReducedMotion,
} from '../lib/storyPlayer'

export type UseStoryPlayerOptions = {
  count: number
  /** Controlled index; omit for uncontrolled. */
  index?: number
  onIndexChange?: (index: number) => void
  durationMs?: number
  /** External pause (e.g. share dialog open). */
  paused?: boolean
  /** When true, never auto-advance (still allows manual nav). */
  disableAutoAdvance?: boolean
}

export type StoryPlayer = {
  index: number
  count: number
  progress: number
  holding: boolean
  go: (delta: number) => void
  goTo: (index: number) => void
  setHolding: (holding: boolean) => void
  durationMs: number
}

/**
 * Story/reel playback: auto-advance with progress, hold-to-pause,
 * pause when the tab is hidden, and no timer when reduced-motion is on.
 */
export function useStoryPlayer(options: UseStoryPlayerOptions): StoryPlayer {
  const {
    count,
    index: controlledIndex,
    onIndexChange,
    durationMs = DEFAULT_STORY_DURATION_MS,
    paused: pausedExternal = false,
    disableAutoAdvance = false,
  } = options

  const [uncontrolledIndex, setUncontrolledIndex] = useState(0)
  const controlled = controlledIndex != null
  const index = clampStoryIndex(controlled ? controlledIndex : uncontrolledIndex, count)
  const [progress, setProgress] = useState(0)
  const [holding, setHolding] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(() => prefersReducedMotion())
  const [tabHidden, setTabHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden',
  )

  // Declared with other refs/state so hook order stays stable across HMR.
  const progressRef = useRef(0)
  progressRef.current = progress

  const setIndex = useCallback(
    (next: number) => {
      const clamped = clampStoryIndex(next, count)
      if (!controlled) setUncontrolledIndex(clamped)
      onIndexChange?.(clamped)
    },
    [controlled, count, onIndexChange],
  )

  const go = useCallback(
    (delta: number) => {
      setIndex(nextStoryIndex(index, count, delta))
    },
    [count, index, setIndex],
  )

  const goTo = useCallback(
    (next: number) => {
      setIndex(next)
    },
    [setIndex],
  )

  // Reset progress whenever the active slide changes.
  // Sync the ref immediately so the animation effect (below) does not resume
  // from a stale ~1.0 and skip the next segment on the first rAF tick.
  useEffect(() => {
    progressRef.current = 0
    setProgress(0)
  }, [index, count])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReducedMotion(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    const onVis = () => setTabHidden(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  const paused =
    pausedExternal ||
    holding ||
    tabHidden ||
    reducedMotion ||
    disableAutoAdvance ||
    count <= 0

  useEffect(() => {
    if (paused) return
    // Last slide: fill to end then stop (no loop).
    if (index >= count - 1 && progressRef.current >= 1) return

    let frame = 0
    const startedAt = performance.now() - progressRef.current * durationMs

    const tick = (now: number) => {
      const next = Math.min(1, (now - startedAt) / durationMs)
      progressRef.current = next
      setProgress(next)
      if (next >= 1) {
        if (index < count - 1) {
          setIndex(index + 1)
        }
        return
      }
      frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [paused, index, count, durationMs, setIndex])

  return {
    index,
    count,
    progress: reducedMotion ? (count > 0 ? 1 : 0) : progress,
    holding,
    go,
    goTo,
    setHolding,
    durationMs,
  }
}
