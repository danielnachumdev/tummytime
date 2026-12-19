import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/Button'
import {
  overallMediaUploadRatio,
  type MediaUploadProgress,
} from '../../lib/mediaUpload'

export type MilestoneUploadState = {
  index: number
  total: number
  phase: MediaUploadProgress['phase']
  ratio: number | null
}

type Props = {
  inputRef: RefObject<HTMLInputElement | null>
  busy: boolean
  upload: MilestoneUploadState | null
  onPick: (files: FileList | null) => void
}

export function MilestoneMediaUploadBar({ inputRef, busy, upload, onPick }: Props) {
  const { t } = useTranslation()
  const uploadPercent =
    upload == null
      ? 0
      : Math.round(
          overallMediaUploadRatio(upload.index, upload.total, upload.phase, upload.ratio) * 100,
        )

  return (
    <div className="milestone-media-actions">
      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/*,audio/*"
        multiple
        hidden
        disabled={busy}
        onChange={(e) => onPick(e.target.files)}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        icon="upload"
        busy={busy}
        onClick={() => {
          if (!busy) inputRef.current?.click()
        }}
      >
        {upload ? t('mediaUploading') : t('attachMilestoneMedia')}
      </Button>
      {upload && (
        <div
          className="milestone-media-upload"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <span className="spinner" aria-hidden="true" />
          <div className="milestone-media-upload-body">
            <p className="milestone-media-upload-label">
              {upload.phase === 'preparing'
                ? t('mediaUploadPreparing')
                : t('mediaUploadUploading')}
              {upload.total > 1
                ? ` · ${t('mediaUploadFileOf', {
                    current: upload.index + 1,
                    total: upload.total,
                  })}`
                : null}
            </p>
            <div
              className="milestone-media-upload-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={uploadPercent}
              aria-label={t('mediaUploading')}
            >
              <div
                className={[
                  'milestone-media-upload-fill',
                  uploadPercent === 0 &&
                    (upload.phase === 'preparing' || upload.ratio == null) &&
                    'is-indeterminate',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={
                  uploadPercent === 0 &&
                  (upload.phase === 'preparing' || upload.ratio == null)
                    ? undefined
                    : { width: `${Math.max(uploadPercent, 2)}%` }
                }
              />
            </div>
          </div>
        </div>
      )}
      {!upload && <p className="field-hint">{t('milestoneMediaHint')}</p>}
    </div>
  )
}
