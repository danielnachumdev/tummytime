import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type Milestone, type MilestoneMedia } from '../../api'
import { errorMessage } from '../../components/Feedback'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/Toast'
import { mediaPreviewUrl } from '../../lib/mediaPreview'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'
import { mediaKind } from './mediaKind'
import { MilestoneMediaLightbox } from './MilestoneMediaLightbox'
import {
  MilestoneMediaUploadBar,
  type MilestoneUploadState,
} from './MilestoneMediaUploadBar'

export function MilestoneMediaGallery({
  babyId,
  milestone,
  onChanged,
  editMode = false,
}: {
  babyId: number
  milestone: Milestone
  onChanged: () => Promise<void>
  /** Reorder / delete / album / upload chrome — only while the parent event is editing. */
  editMode?: boolean
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [upload, setUpload] = useState<MilestoneUploadState | null>(null)
  const [preview, setPreview] = useState<MilestoneMedia | null>(null)

  const media = [...(milestone.media ?? [])].sort(
    (a, b) => a.sort_index - b.sort_index || a.id - b.id,
  )

  async function onPick(files: FileList | null) {
    const picked = Array.from(files ?? [])
    if (inputRef.current) inputRef.current.value = ''
    if (!picked.length || busy) return
    setBusy(true)
    setUpload({ index: 0, total: picked.length, phase: 'preparing', ratio: null })
    const wasUndated = !milestone.achieved_at
    let softDated = false
    try {
      for (let i = 0; i < picked.length; i++) {
        const file = picked[i]
        setUpload({ index: i, total: picked.length, phase: 'preparing', ratio: null })
        const uploaded = await api.uploadMilestoneMedia(babyId, milestone.id, file, {
          onProgress: (progress) => {
            setUpload({
              index: i,
              total: picked.length,
              phase: progress.phase,
              ratio: progress.ratio,
            })
          },
        })
        if (wasUndated && uploaded.taken_at) softDated = true
      }
      await onChanged()
      toast({
        message: softDated ? t('milestoneDatedFromPhoto') : t('milestoneMediaAdded'),
      })
    } catch (err) {
      toast({ message: errorMessage(err, t('genericError')), tone: 'error' })
    } finally {
      setUpload(null)
      setBusy(false)
    }
  }

  async function onRemove(item: MilestoneMedia) {
    const ok = await confirm({
      title: t('delete'),
      message: t('confirmDeleteMilestoneMedia'),
      confirmLabel: t('delete'),
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await api.deleteMilestoneMedia(babyId, milestone.id, item.id)
      if (preview?.id === item.id) setPreview(null)
      await onChanged()
      toast({ message: t('milestoneMediaRemoved') })
    } catch (err) {
      toast({ message: errorMessage(err, t('genericError')), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  async function onMove(item: MilestoneMedia, direction: -1 | 1) {
    const idx = media.findIndex((row) => row.id === item.id)
    const swap = idx + direction
    if (idx < 0 || swap < 0 || swap >= media.length) return
    const ids = media.map((row) => row.id)
    ;[ids[idx], ids[swap]] = [ids[swap], ids[idx]]
    setBusy(true)
    try {
      await api.reorderMilestoneMedia(babyId, milestone.id, ids)
      await onChanged()
      toast({ message: t('mediaReordered') })
    } catch (err) {
      toast({ message: errorMessage(err, t('genericError')), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  async function onToggleAlbum(item: MilestoneMedia) {
    const next = !item.include_in_album
    setBusy(true)
    try {
      await api.updateMilestoneMedia(babyId, milestone.id, item.id, {
        include_in_album: next,
      })
      await onChanged()
      toast({
        message: next ? t('mediaIncludedInAlbum') : t('mediaExcludedFromAlbum'),
      })
    } catch (err) {
      toast({ message: errorMessage(err, t('genericError')), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="milestone-media">
      {media.length > 0 && (
        <div className="milestone-media-grid" role="list">
          {media.map((item, index) => {
            const kind = mediaKind(item.content_type)
            const inAlbum = item.include_in_album !== false
            return (
              <div
                key={item.id}
                className={['milestone-media-item', !inAlbum && 'is-album-excluded']
                  .filter(Boolean)
                  .join(' ')}
                role="listitem"
              >
                {kind === 'image' ? (
                  <button
                    type="button"
                    className="milestone-media-thumb"
                    onClick={() => setPreview(item)}
                    aria-label={item.original_filename || t('milestoneMediaView')}
                  >
                    <img src={mediaPreviewUrl(item)} alt="" loading="lazy" />
                  </button>
                ) : kind === 'video' ? (
                  <video className="milestone-media-player" src={item.content_url} controls playsInline />
                ) : kind === 'audio' ? (
                  <audio className="milestone-media-audio" src={item.content_url} controls />
                ) : (
                  <a className="milestone-media-file" href={item.content_url} target="_blank" rel="noreferrer">
                    {item.original_filename || t('milestoneMediaFile')}
                  </a>
                )}
                {!inAlbum && (
                  <span className="milestone-media-album-badge">{t('mediaAlbumExcludedBadge')}</span>
                )}
                {editMode && (
                  <>
                    <div className="milestone-media-order">
                      <button
                        type="button"
                        className="milestone-media-order-btn"
                        onClick={() => void onMove(item, -1)}
                        disabled={busy || index === 0}
                        aria-label={t('moveMediaEarlier')}
                      >
                        <Icon name="chevronLeft" size={14} />
                      </button>
                      <button
                        type="button"
                        className="milestone-media-order-btn"
                        onClick={() => void onMove(item, 1)}
                        disabled={busy || index === media.length - 1}
                        aria-label={t('moveMediaLater')}
                      >
                        <Icon name="chevronRight" size={14} />
                      </button>
                    </div>
                    <button
                      type="button"
                      className={[
                        'milestone-media-album-toggle',
                        inAlbum ? 'is-included' : 'is-excluded',
                      ].join(' ')}
                      onClick={() => void onToggleAlbum(item)}
                      disabled={busy}
                      aria-pressed={inAlbum}
                      aria-label={inAlbum ? t('excludeMediaFromAlbum') : t('includeMediaInAlbum')}
                      title={inAlbum ? t('excludeMediaFromAlbum') : t('includeMediaInAlbum')}
                    >
                      <Icon name="book" size={14} />
                    </button>
                    <button
                      type="button"
                      className="milestone-media-remove"
                      onClick={() => void onRemove(item)}
                      disabled={busy}
                      aria-label={t('removeMilestoneMedia')}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  </>
                )}
              </div>
            )
          })}
        </div>
      )}
      {editMode && (
        <MilestoneMediaUploadBar
          inputRef={inputRef}
          busy={busy}
          upload={upload}
          onPick={(files) => void onPick(files)}
        />
      )}
      {preview && mediaKind(preview.content_type) === 'image' && (
        <MilestoneMediaLightbox preview={preview} onClose={() => setPreview(null)} />
      )}
      {confirmDialog}
    </div>
  )
}
