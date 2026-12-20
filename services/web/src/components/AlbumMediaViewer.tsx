import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { swipeTurn } from './album-book/albumFlip'
import type { AlbumGalleryItem } from '../lib/albumLayout'
import {
  ALBUM_ZOOM_MAX,
  ALBUM_ZOOM_MIN,
  ALBUM_ZOOM_STEP,
  clampAlbumPan,
  clampAlbumZoom,
  pointerDistance,
  pointerMidpoint,
  type AlbumZoomPoint,
} from '../lib/albumPhotoZoom'
import { Button } from './Button'
import { Icon } from './Icon'
import './AlbumMediaViewer.css'

type Props = {
  items: AlbumGalleryItem[]
  index: number
  rtl?: boolean
  onIndexChange: (index: number) => void
  onClose: () => void
}

function isControlTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('button, video, audio'))
}

function isDismissSurface(target: EventTarget | null, current: EventTarget): boolean {
  if (!(target instanceof Element)) return false
  if (target === current) return true
  return target.classList.contains('album-viewer-body') || target.classList.contains('album-viewer-stage')
}

export function AlbumMediaViewer({ items, index, rtl = false, onIndexChange, onClose }: Props) {
  const { t } = useTranslation()
  const dialogRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const backdropGesture = useRef(false)
  const pressPoint = useRef<AlbumZoomPoint | null>(null)
  const swipeStart = useRef<AlbumZoomPoint | null>(null)
  const pointers = useRef(new Map<number, AlbumZoomPoint>())
  const pinchStart = useRef<{
    dist: number
    scale: number
    pan: AlbumZoomPoint
    mid: AlbumZoomPoint
  } | null>(null)
  const panStart = useRef<{ x: number; y: number; pan: AlbumZoomPoint } | null>(null)
  const scaleRef = useRef(ALBUM_ZOOM_MIN)
  const panRef = useRef<AlbumZoomPoint>({ x: 0, y: 0 })
  const current = items[index]
  const canPrev = index > 0
  const canNext = index < items.length - 1
  const isPhoto = current?.slot.kind === 'image'
  const [scale, setScale] = useState(ALBUM_ZOOM_MIN)
  const [pan, setPan] = useState<AlbumZoomPoint>({ x: 0, y: 0 })

  function go(delta: number) {
    const next = index + delta
    if (next < 0 || next >= items.length) return
    onIndexChange(next)
  }

  function measure() {
    const img = imgRef.current
    const stage = stageRef.current
    return {
      imageWidth: img?.clientWidth ?? 0,
      imageHeight: img?.clientHeight ?? 0,
      stageWidth: stage?.clientWidth ?? 0,
      stageHeight: stage?.clientHeight ?? 0,
    }
  }

  function applyView(nextScale: number, nextPan: AlbumZoomPoint) {
    const z = clampAlbumZoom(nextScale)
    const size = measure()
    const clamped = clampAlbumPan(
      nextPan.x,
      nextPan.y,
      z,
      size.imageWidth,
      size.imageHeight,
      size.stageWidth,
      size.stageHeight,
    )
    scaleRef.current = z
    panRef.current = clamped
    setScale(z)
    setPan(clamped)
  }

  function zoomBy(delta: number) {
    applyView(scaleRef.current + delta, panRef.current)
  }

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    dialogRef.current?.querySelector<HTMLButtonElement>('.album-viewer-close')?.focus()
    return () => {
      previous?.focus?.()
    }
  }, [])

  useEffect(() => {
    scaleRef.current = ALBUM_ZOOM_MIN
    panRef.current = { x: 0, y: 0 }
    setScale(ALBUM_ZOOM_MIN)
    setPan({ x: 0, y: 0 })
    pointers.current.clear()
    pinchStart.current = null
    panStart.current = null
    swipeStart.current = null
  }, [index, current?.slot.mediaId])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
        return
      }
      const target = e.target
      if (target instanceof Element && target.closest('video, audio')) return
      if (isPhoto && (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '_')) {
        e.preventDefault()
        zoomBy(e.key === '-' || e.key === '_' ? -ALBUM_ZOOM_STEP : ALBUM_ZOOM_STEP)
        return
      }
      const forwardKey = rtl ? 'ArrowLeft' : 'ArrowRight'
      const backKey = rtl ? 'ArrowRight' : 'ArrowLeft'
      if (e.key === forwardKey) {
        e.preventDefault()
        go(1)
      } else if (e.key === backKey) {
        e.preventDefault()
        go(-1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function capturePointer(e: ReactPointerEvent<HTMLDivElement>) {
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* jsdom and some browsers skip capture */
    }
  }

  function releasePointer(e: ReactPointerEvent<HTMLDivElement>) {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* already released */
    }
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    backdropGesture.current = isDismissSurface(e.target, e.currentTarget)
    pressPoint.current = { x: e.clientX, y: e.clientY }
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (isControlTarget(e.target)) return
    capturePointer(e)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pts = [...pointers.current.values()]
    if (isPhoto && pts.length >= 2) {
      swipeStart.current = null
      panStart.current = null
      const a = pts[0]!
      const b = pts[1]!
      pinchStart.current = {
        dist: pointerDistance(a, b),
        scale: scaleRef.current,
        pan: { ...panRef.current },
        mid: pointerMidpoint(a, b),
      }
      return
    }
    if (isPhoto && scaleRef.current > ALBUM_ZOOM_MIN) {
      swipeStart.current = null
      panStart.current = { x: e.clientX, y: e.clientY, pan: { ...panRef.current } }
      return
    }
    swipeStart.current = { x: e.clientX, y: e.clientY }
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pinch = pinchStart.current
    if (pinch && pointers.current.size >= 2) {
      const pts = [...pointers.current.values()]
      const a = pts[0]!
      const b = pts[1]!
      if (pinch.dist < 1) return
      const nextScale = clampAlbumZoom(pinch.scale * (pointerDistance(a, b) / pinch.dist))
      const mid = pointerMidpoint(a, b)
      applyView(nextScale, {
        x: pinch.pan.x + (mid.x - pinch.mid.x),
        y: pinch.pan.y + (mid.y - pinch.mid.y),
      })
      return
    }
    const drag = panStart.current
    if (drag && pointers.current.size === 1) {
      applyView(scaleRef.current, {
        x: drag.pan.x + (e.clientX - drag.x),
        y: drag.pan.y + (e.clientY - drag.y),
      })
    }
  }

  function onPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId)
    releasePointer(e)
    if (pinchStart.current) {
      if (pointers.current.size >= 2) {
        const pts = [...pointers.current.values()]
        const a = pts[0]!
        const b = pts[1]!
        pinchStart.current = {
          dist: pointerDistance(a, b),
          scale: scaleRef.current,
          pan: { ...panRef.current },
          mid: pointerMidpoint(a, b),
        }
      } else if (pointers.current.size === 1 && scaleRef.current > ALBUM_ZOOM_MIN) {
        const remaining = [...pointers.current.values()][0]!
        pinchStart.current = null
        panStart.current = { x: remaining.x, y: remaining.y, pan: { ...panRef.current } }
      } else {
        pinchStart.current = null
        panStart.current = null
      }
      swipeStart.current = null
      return
    }
    if (panStart.current) {
      panStart.current = pointers.current.size === 1
        ? {
            x: [...pointers.current.values()][0]!.x,
            y: [...pointers.current.values()][0]!.y,
            pan: { ...panRef.current },
          }
        : null
      swipeStart.current = null
      return
    }
    const start = swipeStart.current
    swipeStart.current = null
    if (!start || pointers.current.size > 0) return
    const turn = swipeTurn(e.clientX - start.x, e.clientY - start.y, rtl)
    if (turn === 'forward') go(1)
    else if (turn === 'back') go(-1)
  }

  function onPointerCancel(e: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId)
    releasePointer(e)
    if (pointers.current.size === 0) {
      pinchStart.current = null
      panStart.current = null
      swipeStart.current = null
    }
  }

  if (!current) return null

  const { slot, title } = current
  const zoomed = scale > ALBUM_ZOOM_MIN

  return (
    <div
      ref={dialogRef}
      className="album-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={t('albumMediaViewer')}
      onClick={(e) => {
        const press = pressPoint.current
        const moved = Boolean(press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8)
        if (backdropGesture.current && !moved && isDismissSurface(e.target, e.currentTarget)) onClose()
        backdropGesture.current = false
        pressPoint.current = null
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <Button
        type="button"
        variant="secondary"
        icon="x"
        className="album-viewer-close"
        onClick={onClose}
      >
        {t('close')}
      </Button>
      {items.length > 1 && (
        <button
          type="button"
          className="album-viewer-nav album-viewer-prev"
          aria-label={t('albumPrevMedia')}
          disabled={!canPrev}
          onClick={() => go(-1)}
        >
          <Icon name="chevronLeft" size={28} />
        </button>
      )}
      <div className="album-viewer-body">
        {slot.kind === 'image' && (
          <div
            ref={stageRef}
            className={`album-viewer-stage${zoomed ? ' is-zoomed' : ''}`}
          >
            <img
              ref={imgRef}
              src={slot.url}
              alt={slot.filename || title}
              draggable={false}
              style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})` }}
            />
          </div>
        )}
        {slot.kind === 'video' && (
          <div className="album-viewer-stage">
            <video key={slot.mediaId} src={slot.url} controls autoPlay playsInline aria-label={title} />
          </div>
        )}
        {slot.kind === 'audio' && (
          <div className="album-viewer-audio">
            <span className="album-viewer-audio-icon" aria-hidden>
              <Icon name="music" size={36} />
            </span>
            <audio key={slot.mediaId} src={slot.url} controls autoPlay aria-label={title} />
          </div>
        )}
        <div className="album-viewer-chrome">
          {slot.kind === 'image' && (
            <div className="album-viewer-zoom" role="group" aria-label={t('albumZoomControls')}>
              <Button
                type="button"
                variant="secondary"
                icon="zoomOut"
                iconOnly
                aria-label={t('albumZoomOut')}
                title={t('albumZoomOut')}
                disabled={scale <= ALBUM_ZOOM_MIN}
                onClick={() => zoomBy(-ALBUM_ZOOM_STEP)}
              />
              <Button
                type="button"
                variant="secondary"
                icon="zoomIn"
                iconOnly
                aria-label={t('albumZoomIn')}
                title={t('albumZoomIn')}
                disabled={scale >= ALBUM_ZOOM_MAX}
                onClick={() => zoomBy(ALBUM_ZOOM_STEP)}
              />
            </div>
          )}
          <p className="album-viewer-caption">{title}</p>
          {items.length > 1 && (
            <p className="album-viewer-count" dir="ltr">
              {t('albumMediaOf', { index: index + 1, total: items.length })}
            </p>
          )}
        </div>
      </div>
      {items.length > 1 && (
        <button
          type="button"
          className="album-viewer-nav album-viewer-next"
          aria-label={t('albumNextMedia')}
          disabled={!canNext}
          onClick={() => go(1)}
        >
          <Icon name="chevronRight" size={28} />
        </button>
      )}
    </div>
  )
}
