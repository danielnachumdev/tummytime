import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  AVATAR_CROP_MAX_ZOOM,
  AVATAR_CROP_MIN_ZOOM,
  clampCropOffset,
  coverScale,
  exportCroppedAvatarFile,
} from '../lib/avatarCrop'
import { Button } from './Button'
import './AvatarCropDialog.css'

const VIEWPORT = 280

type Props = {
  file: File
  onConfirm: (file: File) => void | Promise<void>
  onCancel: () => void
}

export function AvatarCropDialog({ file, onConfirm, onCancel }: Props) {
  const { t } = useTranslation()
  const titleId = useId()
  const imgRef = useRef<HTMLImageElement>(null)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)

  const [objectUrl, setObjectUrl] = useState<string | null>(null)
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null)
  const [zoom, setZoom] = useState(AVATAR_CROP_MIN_ZOOM)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    const url = URL.createObjectURL(file)
    setObjectUrl(url)
    setNatural(null)
    setZoom(AVATAR_CROP_MIN_ZOOM)
    setOffset({ x: 0, y: 0 })
    setLoadError(false)
    return () => URL.revokeObjectURL(url)
  }, [file])

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) {
        e.preventDefault()
        onCancel()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  function applyOffset(nextX: number, nextY: number, nextZoom = zoom) {
    if (!natural) return
    setOffset(
      clampCropOffset(natural.w, natural.h, VIEWPORT, nextZoom, nextX, nextY),
    )
  }

  function onZoomChange(next: number) {
    const z = Math.min(AVATAR_CROP_MAX_ZOOM, Math.max(AVATAR_CROP_MIN_ZOOM, next))
    setZoom(z)
    if (!natural) return
    setOffset(clampCropOffset(natural.w, natural.h, VIEWPORT, z, offset.x, offset.y))
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (busy || !natural) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    }
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    applyOffset(
      drag.originX + (e.clientX - drag.startX),
      drag.originY + (e.clientY - drag.startY),
    )
  }

  function endPointer(e: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    dragRef.current = null
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* already released */
    }
  }

  async function confirm() {
    const img = imgRef.current
    if (!img || !natural || busy) return
    setBusy(true)
    try {
      const cropped = await exportCroppedAvatarFile(img, {
        viewportSize: VIEWPORT,
        zoom,
        offsetX: offset.x,
        offsetY: offset.y,
        fileName: file.name,
      })
      await onConfirm(cropped)
    } catch {
      setBusy(false)
      setLoadError(true)
    }
  }

  const scale = natural
    ? coverScale(natural.w, natural.h, VIEWPORT) * zoom
    : 1
  const dispW = natural ? natural.w * scale : VIEWPORT
  const dispH = natural ? natural.h * scale : VIEWPORT
  const left = (VIEWPORT - dispW) / 2 + offset.x
  const top = (VIEWPORT - dispH) / 2 + offset.y

  return (
    <div
      className="avatar-crop-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel()
      }}
    >
      <div className="avatar-crop-panel">
        <h2 id={titleId} className="avatar-crop-title">
          {t('cropPhotoTitle')}
        </h2>
        <p className="avatar-crop-hint">{t('cropPhotoHint')}</p>

        <div
          className="avatar-crop-viewport"
          style={{ width: VIEWPORT, height: VIEWPORT }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
        >
          {objectUrl && (
            <img
              ref={imgRef}
              className="avatar-crop-image"
              src={objectUrl}
              alt=""
              draggable={false}
              style={{
                width: dispW,
                height: dispH,
                transform: `translate(${left}px, ${top}px)`,
              }}
              onLoad={(e) => {
                const el = e.currentTarget
                setNatural({ w: el.naturalWidth, h: el.naturalHeight })
                setOffset({ x: 0, y: 0 })
              }}
              onError={() => setLoadError(true)}
            />
          )}
          <div className="avatar-crop-mask" aria-hidden="true" />
        </div>

        <label className="avatar-crop-zoom">
          <span className="avatar-crop-zoom-label">{t('cropPhotoZoom')}</span>
          <input
            type="range"
            min={AVATAR_CROP_MIN_ZOOM}
            max={AVATAR_CROP_MAX_ZOOM}
            step={0.01}
            value={zoom}
            disabled={!natural || busy}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            aria-valuemin={AVATAR_CROP_MIN_ZOOM}
            aria-valuemax={AVATAR_CROP_MAX_ZOOM}
            aria-valuenow={zoom}
          />
        </label>

        {loadError && <p className="avatar-crop-error">{t('cropPhotoError')}</p>}

        <div className="avatar-crop-actions">
          <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
            {t('cancel')}
          </Button>
          <Button
            type="button"
            variant="primary"
            icon="check"
            busy={busy}
            disabled={!natural || loadError}
            onClick={() => void confirm()}
          >
            {t('cropPhotoConfirm')}
          </Button>
        </div>
      </div>
    </div>
  )
}
