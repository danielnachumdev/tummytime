import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { AlbumMediaSlot } from '../lib/albumLayout'
import { Button } from './Button'
import { Icon } from './Icon'
import './AlbumMediaViewer.css'

type Props = {
  slot: AlbumMediaSlot
  title: string
  onClose: () => void
}

export function AlbumMediaViewer({ slot, title, onClose }: Props) {
  const { t } = useTranslation()
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    dialogRef.current?.querySelector<HTMLButtonElement>('.album-viewer-close')?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
  }, [onClose])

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
    >
      <div className="album-viewer-body">
        {slot.kind === 'image' && <img src={slot.url} alt={slot.filename || title} />}
        {slot.kind === 'video' && (
          <video src={slot.url} controls autoPlay playsInline aria-label={title} />
        )}
        {slot.kind === 'audio' && (
          <div className="album-viewer-audio">
            <span className="album-viewer-audio-icon" aria-hidden>
              <Icon name="music" size={36} />
            </span>
            <audio src={slot.url} controls autoPlay aria-label={title} />
          </div>
        )}
        <p className="album-viewer-caption">{title}</p>
      </div>
      <Button type="button" variant="secondary" icon="x" className="album-viewer-close" onClick={onClose}>
        {t('close')}
      </Button>
    </div>
  )
}
