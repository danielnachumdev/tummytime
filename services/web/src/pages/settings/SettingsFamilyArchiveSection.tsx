import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../api'
import { useAuth } from '../../auth'
import { useBabies } from '../../babies'
import { Button } from '../../components/Button'
import { Disclosure } from '../../components/Disclosure'
import { errorMessage, Notice } from '../../components/Feedback'
import { TransferProgressBar } from '../../components/TransferProgressBar'
import { useToast } from '../../components/Toast'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'
import { useTransferProgress } from '../../hooks/useTransferProgress'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SettingsFamilyArchiveSection({ open, onOpenChange }: Props) {
  const { t } = useTranslation()
  const toast = useToast()
  const { refresh: refreshAuth } = useAuth()
  const { refresh: refreshBabies } = useBabies()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const transfer = useTransferProgress()

  async function exportArchive() {
    setError('')
    setBusy('export')
    try {
      const { blob, filename } = await api.exportFamilyArchive({ onProgress: transfer.onProgress })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
      toast({ message: t('familyArchiveExportDone') })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      transfer.clearProgress()
      setBusy(null)
    }
  }

  async function importArchive(file: File) {
    setError('')
    try {
      const status = await api.familyArchiveStatus()
      const ok = await confirm(confirmCopy(status.has_records, t))
      if (!ok) return
      setBusy('import')
      const result = await api.importFamilyArchive(file, status.has_records, {
        onProgress: transfer.onProgress,
      })
      await refreshAuth()
      await refreshBabies()
      toast({ message: result.replaced ? t('familyArchiveImportReplaced') : t('familyArchiveImportDone') })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      transfer.clearProgress()
      setBusy(null)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <Disclosure
      id="family-archive"
      label={t('familyArchiveTitle')}
      icon="download"
      meta={t('familyArchiveShort')}
      open={open}
      onOpenChange={onOpenChange}
    >
      <p className="settings-panel-hint">{t('familyArchiveHint')}</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="settings-archive-actions">
        <Button
          variant="secondary"
          icon="download"
          disabled={busy != null}
          busy={busy === 'export'}
          onClick={() => void exportArchive()}
        >
          {busy === 'export' ? t('familyArchiveExportBusy') : t('familyArchiveExport')}
        </Button>
        <Button
          variant="secondary"
          icon="upload"
          disabled={busy != null}
          busy={busy === 'import'}
          onClick={() => fileRef.current?.click()}
        >
          {busy === 'import' ? t('familyArchiveImportBusy') : t('familyArchiveImport')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".zip,application/zip"
          className="settings-archive-file"
          aria-label={t('familyArchiveImport')}
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void importArchive(file)
          }}
        />
      </div>
      <TransferProgressBar progress={transfer.progress} />
      {confirmDialog}
    </Disclosure>
  )
}

function confirmCopy(
  hasRecords: boolean,
  t: (key: string) => string,
): { title: string; message: string; confirmLabel: string; danger?: boolean } {
  if (hasRecords) {
    return {
      title: t('familyArchiveReplaceTitle'),
      message: t('familyArchiveReplaceBody'),
      confirmLabel: t('familyArchiveReplaceConfirm'),
      danger: true,
    }
  }
  return {
    title: t('familyArchiveImportTitle'),
    message: t('familyArchiveImportBody'),
    confirmLabel: t('familyArchiveImportConfirm'),
  }
}
