import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/Button'
import { TransferProgressBar } from '../../components/TransferProgressBar'
import {
  overallMediaUploadRatio,
  type MediaUploadProgress,
} from '../../lib/mediaUpload'
import type { TransferProgress } from '../../lib/transferProgress'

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

function milestoneTransfer(upload: MilestoneUploadState): TransferProgress {
  const ratio = overallMediaUploadRatio(upload.index, upload.total, upload.phase, upload.ratio)
  const indeterminate = upload.phase === 'preparing' || upload.ratio == null
  return {
    direction: 'upload',
    phase: upload.phase,
    loaded: 0,
    total: indeterminate ? null : 1,
    ratio: indeterminate ? null : ratio,
  }
}

export function MilestoneMediaUploadBar({ inputRef, busy, upload, onPick }: Props) {
  const { t } = useTranslation()
  const label =
    upload == null
      ? undefined
      : [
          upload.phase === 'preparing' ? t('mediaUploadPreparing') : t('mediaUploadUploading'),
          upload.total > 1
            ? t('mediaUploadFileOf', {
                current: upload.index + 1,
                total: upload.total,
              })
            : null,
        ]
          .filter(Boolean)
          .join(' · ')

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
        <TransferProgressBar progress={milestoneTransfer(upload)} label={label} />
      )}
      {!upload && <p className="field-hint">{t('milestoneMediaHint')}</p>}
    </div>
  )
}
