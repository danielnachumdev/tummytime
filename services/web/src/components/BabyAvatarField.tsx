import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { AvatarCropDialog } from './AvatarCropDialog'
import { BabyAvatar } from './BabyAvatar'
import { Button } from './Button'
import { FieldLabel } from './Field'
import { TransferProgressBar } from './TransferProgressBar'
import type { TransferProgress } from '../lib/transferProgress'
import './BabyAvatarField.css'

const ACCEPT = 'image/jpeg,image/png,image/webp'

type Props = {
  name: string
  sex?: string | null
  avatarUrl?: string | null
  /** Local file chosen before the baby exists (add form). */
  pendingFile?: File | null
  onPendingFileChange?: (file: File | null) => void
  /** Persist immediately for an existing baby. */
  onUpload?: (file: File) => Promise<void>
  onRemove?: () => Promise<void>
  busy?: boolean
  progress?: TransferProgress | null
  /** When false, omit the visible label (e.g. Section already titles the block). */
  showLabel?: boolean
  /** Mark the photo as optional next to the label (add form). */
  optional?: boolean
}

export function BabyAvatarField({
  name,
  sex,
  avatarUrl,
  pendingFile,
  onPendingFileChange,
  onUpload,
  onRemove,
  busy = false,
  progress = null,
  showLabel = true,
  optional = false,
}: Props) {
  const { t } = useTranslation()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [cropFile, setCropFile] = useState<File | null>(null)

  useEffect(() => {
    if (!pendingFile) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(pendingFile)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [pendingFile])

  const displayUrl = previewUrl ?? avatarUrl ?? null
  const hasPhoto = Boolean(displayUrl)

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null
    e.target.value = ''
    if (!file) return
    setCropFile(file)
  }

  async function onCropConfirm(cropped: File) {
    if (onPendingFileChange) {
      onPendingFileChange(cropped)
      setCropFile(null)
      return
    }
    if (onUpload) {
      await onUpload(cropped)
      setCropFile(null)
    }
  }

  async function clear() {
    if (onPendingFileChange && (pendingFile || previewUrl)) {
      onPendingFileChange(null)
      return
    }
    if (onRemove) await onRemove()
  }

  return (
    <div className="baby-avatar-field">
      <BabyAvatar name={name || '·'} sex={sex} avatarUrl={displayUrl} size="lg" />
      <div className="baby-avatar-field-actions">
        {showLabel && (
          <FieldLabel as="span" id={`${inputId}-label`} optional={optional}>
            {t('profilePhoto')}
          </FieldLabel>
        )}
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={ACCEPT}
          className="visually-hidden"
          aria-label={t('profilePhoto')}
          onChange={onPick}
          disabled={busy || Boolean(cropFile)}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          icon="upload"
          busy={busy}
          disabled={Boolean(cropFile)}
          onClick={() => inputRef.current?.click()}
        >
          {hasPhoto ? t('changePhoto') : t('uploadPhoto')}
        </Button>
        {hasPhoto && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy || Boolean(cropFile)}
            onClick={() => void clear()}
          >
            {t('removePhoto')}
          </Button>
        )}
        <p className="field-hint">{t('photoHint')}</p>
        <TransferProgressBar progress={progress} />
      </div>
      {cropFile && (
        <AvatarCropDialog
          file={cropFile}
          onCancel={() => setCropFile(null)}
          onConfirm={(cropped) => void onCropConfirm(cropped)}
        />
      )}
    </div>
  )
}
