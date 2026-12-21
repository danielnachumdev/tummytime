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

export function SettingsFamilyMigrationSection({ open, onOpenChange }: Props) {
  const { t } = useTranslation()
  const toast = useToast()
  const { refresh: refreshAuth } = useAuth()
  const { refresh: refreshBabies } = useBabies()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const transfer = useTransferProgress()

  async function downloadTemplate() {
    setError('')
    setBusy('download')
    try {
      const { blob, filename } = await api.downloadMigrationTemplate({
        onProgress: transfer.onProgress,
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
      toast({ message: t('familyMigrationDownloadDone') })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      transfer.clearProgress()
      setBusy(null)
    }
  }

  async function importTemplate(file: File) {
    setError('')
    try {
      const status = await api.familyArchiveStatus()
      const ok = await confirm(confirmCopy(status.has_records, t))
      if (!ok) return
      setBusy('import')
      await api.importMigrationTemplate(file, { onProgress: transfer.onProgress })
      await refreshAuth()
      await refreshBabies()
      toast({ message: t('familyMigrationImportDone') })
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
      id="family-migration"
      label={t('familyMigrationTitle')}
      icon="upload"
      meta={t('familyMigrationShort')}
      open={open}
      onOpenChange={onOpenChange}
    >
      <p className="settings-panel-hint">{t('familyMigrationHint')}</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="settings-archive-actions">
        <Button
          variant="secondary"
          icon="download"
          disabled={busy != null}
          busy={busy === 'download'}
          onClick={() => void downloadTemplate()}
        >
          {busy === 'download' ? t('familyMigrationDownloadBusy') : t('familyMigrationDownload')}
        </Button>
        <Button
          variant="secondary"
          icon="upload"
          disabled={busy != null}
          busy={busy === 'import'}
          onClick={() => fileRef.current?.click()}
        >
          {busy === 'import' ? t('familyMigrationImportBusy') : t('familyMigrationImport')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".zip,application/zip"
          className="settings-migration-file"
          aria-label={t('familyMigrationImport')}
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void importTemplate(file)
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
): { title: string; message: string; confirmLabel: string } {
  if (hasRecords) {
    return {
      title: t('familyMigrationAppendTitle'),
      message: t('familyMigrationAppendBody'),
      confirmLabel: t('familyMigrationImportConfirm'),
    }
  }
  return {
    title: t('familyMigrationImportTitle'),
    message: t('familyMigrationImportBody'),
    confirmLabel: t('familyMigrationImportConfirm'),
  }
}
