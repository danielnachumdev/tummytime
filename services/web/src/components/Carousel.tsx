import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import { prefersReducedMotion } from '../lib/storyPlayer'
import { Button } from './Button'
import './Carousel.css'

export const CAROUSEL_INTERVAL_MS = 6000

export type CarouselSlide = {
  id: string
  label: string
  content: ReactNode
}

type Props = {
  slides: CarouselSlide[]
  label: string
  prevLabel: string
  nextLabel: string
  goToLabel: (n: number) => string
  statusLabel: (slideLabel: string, current: number, total: number) => string
  intervalMs?: number
}

function isRtl(): boolean {
  return document.documentElement.dir === 'rtl'
}

function clampIndex(index: number, count: number): number {
  if (count <= 0) return 0
  return Math.max(0, Math.min(count - 1, index))
}

function slideOffset(viewport: HTMLElement, slide: HTMLElement): number {
  const viewportBox = viewport.getBoundingClientRect()
  const slideBox = slide.getBoundingClientRect()
  return isRtl() ? slideBox.right - viewportBox.right : slideBox.left - viewportBox.left
}

function nearestSlideIndex(viewport: HTMLElement): number {
  let best = 0
  let bestDist = Number.POSITIVE_INFINITY
  for (let i = 0; i < viewport.children.length; i += 1) {
    const slide = viewport.children[i] as HTMLElement
    const dist = Math.abs(slideOffset(viewport, slide))
    if (dist < bestDist) {
      bestDist = dist
      best = i
    }
  }
  return best
}

/**
 * Auto-advancing notice carousel. Horizontal scroll-snap handles touch;
 * desktop gets prev/next and dots. The flex track stretches to the tallest
 * slide so advancing never jumps the page.
 */
export function Carousel({
  slides,
  label,
  prevLabel,
  nextLabel,
  goToLabel,
  statusLabel,
  intervalMs = CAROUSEL_INTERVAL_MS,
}: Props) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const slidesRef = useRef(slides)
  slidesRef.current = slides
  const indexRef = useRef(0)
  const idsRef = useRef<string[]>([])
  const scrollingRef = useRef(false)
  const [index, setIndex] = useState(0)
  const [hovered, setHovered] = useState(false)
  const [focusWithin, setFocusWithin] = useState(false)
  const [pointerActive, setPointerActive] = useState(false)
  const [tabHidden, setTabHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden',
  )
  const [reducedMotion, setReducedMotion] = useState(() => prefersReducedMotion())
  const [announcement, setAnnouncement] = useState('')
  const labelId = useId()
  const count = slides.length
  const safeIndex = clampIndex(index, count)
  indexRef.current = safeIndex

  const scrollToIndex = useCallback((next: number, behavior: ScrollBehavior) => {
    const viewport = viewportRef.current
    const slide = viewport?.children[next] as HTMLElement | undefined
    if (!viewport || !slide) return
    scrollingRef.current = true
    const left = viewport.scrollLeft + slideOffset(viewport, slide)
    if (typeof viewport.scrollTo === 'function') {
      viewport.scrollTo({ left, behavior })
    } else {
      viewport.scrollLeft = left
    }
    const clear = () => {
      scrollingRef.current = false
    }
    viewport.addEventListener('scrollend', clear, { once: true })
    window.setTimeout(clear, behavior === 'smooth' ? 500 : 50)
  }, [])

  const goTo = useCallback(
    (next: number, announce: boolean) => {
      const clamped = clampIndex(next, slidesRef.current.length)
      setIndex(clamped)
      const slide = slidesRef.current[clamped]
      if (announce && slide) {
        setAnnouncement(statusLabel(slide.label, clamped + 1, slidesRef.current.length))
      }
      scrollToIndex(clamped, prefersReducedMotion() ? 'auto' : 'smooth')
    },
    [scrollToIndex, statusLabel],
  )

  // Keep the same slide when one before it is dismissed; clamp when the last one goes.
  useEffect(() => {
    const ids = slides.map((slide) => slide.id)
    const prevIds = idsRef.current
    idsRef.current = ids
    if (prevIds.length === 0) return
    const currentId = prevIds[indexRef.current]
    if (currentId && ids.includes(currentId)) {
      const next = ids.indexOf(currentId)
      if (next !== indexRef.current) {
        setIndex(next)
        scrollToIndex(next, 'auto')
      }
      return
    }
    const next = clampIndex(indexRef.current, ids.length)
    setIndex(next)
    scrollToIndex(next, 'auto')
  }, [slides, scrollToIndex])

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

  useEffect(() => {
    if (!pointerActive) return
    const release = () => setPointerActive(false)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
    }
  }, [pointerActive])

  const paused =
    count <= 1 || reducedMotion || hovered || focusWithin || pointerActive || tabHidden

  useEffect(() => {
    if (paused) return
    const id = window.setInterval(() => {
      const total = slidesRef.current.length
      if (total <= 1) return
      const next = (indexRef.current + 1) % total
      setIndex(next)
      scrollToIndex(next, 'smooth')
    }, intervalMs)
    return () => window.clearInterval(id)
  }, [paused, intervalMs, safeIndex, scrollToIndex])

  const onScroll = () => {
    if (scrollingRef.current) return
    const viewport = viewportRef.current
    if (!viewport) return
    const next = clampIndex(nearestSlideIndex(viewport), slidesRef.current.length)
    if (next !== indexRef.current) setIndex(next)
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (count <= 1) return
    const rtl = isRtl()
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      goTo(safeIndex + (rtl ? -1 : 1), true)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      goTo(safeIndex + (rtl ? 1 : -1), true)
    } else if (event.key === 'Home') {
      event.preventDefault()
      goTo(0, true)
    } else if (event.key === 'End') {
      event.preventDefault()
      goTo(count - 1, true)
    }
  }

  if (count === 0) return null

  const showControls = count > 1

  return (
    <div
      className="carousel"
      role="region"
      aria-roledescription="carousel"
      aria-labelledby={labelId}
      tabIndex={showControls ? 0 : undefined}
      onKeyDown={onKeyDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocusWithin(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocusWithin(false)
        }
      }}
      onPointerDown={() => setPointerActive(true)}
    >
      <p id={labelId} className="visually-hidden">
        {label}
      </p>
      <div className="carousel-stage">
        {showControls && (
          <Button
            className="carousel-nav carousel-nav-prev"
            variant="ghost"
            size="sm"
            iconOnly
            icon="chevronLeft"
            aria-label={prevLabel}
            onClick={() => goTo(safeIndex - 1, true)}
            disabled={safeIndex <= 0}
          />
        )}
        <div ref={viewportRef} className="carousel-viewport" onScroll={onScroll}>
          {slides.map((slide, slideIndex) => {
            const active = slideIndex === safeIndex
            return (
              <div
                key={slide.id}
                className={active ? 'carousel-slide is-active' : 'carousel-slide'}
                role="group"
                aria-roledescription="slide"
                aria-label={statusLabel(slide.label, slideIndex + 1, count)}
                aria-hidden={!active}
                inert={!active}
              >
                {slide.content}
              </div>
            )
          })}
        </div>
        {showControls && (
          <Button
            className="carousel-nav carousel-nav-next"
            variant="ghost"
            size="sm"
            iconOnly
            icon="chevronRight"
            aria-label={nextLabel}
            onClick={() => goTo(safeIndex + 1, true)}
            disabled={safeIndex >= count - 1}
          />
        )}
      </div>
      {showControls && (
        <div className="carousel-dots">
          {slides.map((slide, slideIndex) => (
            <button
              key={slide.id}
              type="button"
              className={slideIndex === safeIndex ? 'carousel-dot is-active' : 'carousel-dot'}
              aria-label={goToLabel(slideIndex + 1)}
              aria-current={slideIndex === safeIndex ? 'true' : undefined}
              onClick={() => goTo(slideIndex, true)}
            />
          ))}
        </div>
      )}
      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </div>
  )
}
