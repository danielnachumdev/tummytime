import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { swipeTurn } from './album-book/albumFlip'
import type { AlbumGalleryItem } from '../lib/albumLayout'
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

export function AlbumMediaViewer({ items, index, rtl = false, onIndexChange, onClose }: Props) {
  const { t } = useTranslation()
  const dialogRef = useRef<HTMLDivElement>(null)
  const swipeStart = useRef<{ x: number; y: number } | null>(null)
  const current = items[index]
  const canPrev = index > 0
  const canNext = index < items.length - 1

  function go(delta: number) {
    const next = index + delta
    if (next < 0 || next >= items.length) return
    onIndexChange(next)
  }

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    dialogRef.current?.querySelector<HTMLButtonElement>('.album-viewer-close')?.focus()
    return () => {
      previous?.focus?.()
    }
  }, [])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
        return
      }
      const target = e.target
      if (target instanceof Element && target.closest('video, audio')) return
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

  if (!current) return null

  const { slot, title } = current

  return (
    <div
      ref={dialogRef}
      className="album-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={t('albumMediaViewer')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        const target = e.target as HTMLElement
        if (target.closest('button, video, audio')) return
        swipeStart.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerUp={(e) => {
        const start = swipeStart.current
        swipeStart.current = null
        if (!start) return
        const turn = swipeTurn(e.clientX - start.x, e.clientY - start.y, rtl)
        if (turn === 'forward') go(1)
        else if (turn === 'back') go(-1)
      }}
      onPointerCancel={() => {
        swipeStart.current = null
      }}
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
        {slot.kind === 'image' && <img src={slot.url} alt={slot.filename || title} draggable={false} />}
        {slot.kind === 'video' && (
          <video key={slot.mediaId} src={slot.url} controls autoPlay playsInline aria-label={title} />
        )}
        {slot.kind === 'audio' && (
          <div className="album-viewer-audio">
            <span className="album-viewer-audio-icon" aria-hidden>
              <Icon name="music" size={36} />
            </span>
            <audio key={slot.mediaId} src={slot.url} controls autoPlay aria-label={title} />
          </div>
        )}
        <p className="album-viewer-caption">{title}</p>
        {items.length > 1 && (
          <p className="album-viewer-count" dir="ltr">
            {t('albumMediaOf', { index: index + 1, total: items.length })}
          </p>
        )}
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
