import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { useAuth } from '../../auth'
import { Button } from '../../components/Button'
import { Notice, errorMessage } from '../../components/Feedback'
import { Section } from '../../components/Section'
import { TransferProgressBar } from '../../components/TransferProgressBar'
import { useToast } from '../../components/Toast'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'
import { useTransferProgress } from '../../hooks/useTransferProgress'
import './AdminBackupSection.css'

type Props = {
  busy: string | null
  setExternalBusy: (key: string | null) => void
  onError: (message: string) => void
}

export function AdminBackupSection({ busy, setExternalBusy, onError }: Props) {
  const { t } = useTranslation()
  const toast = useToast()
  const navigate = useNavigate()
  const { refresh } = useAuth()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const fileRef = useRef<HTMLInputElement>(null)
  const [localBusy, setLocalBusy] = useState<string | null>(null)
  const transfer = useTransferProgress()

  const activeBusy = busy ?? localBusy

  async function exportBackup() {
    onError('')
    setLocalBusy('backup-export')
    setExternalBusy('backup-export')
    try {
      const { blob, filename } = await api.admin.exportBackup({ onProgress: transfer.onProgress })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
      toast({ message: t('adminBackupExportDone') })
    } catch (err) {
      onError(errorMessage(err, t('genericError')))
    } finally {
      transfer.clearProgress()
      setLocalBusy(null)
      setExternalBusy(null)
    }
  }

  async function importBackup(file: File) {
    const ok = await confirm({
      title: t('adminBackupImportConfirmTitle'),
      message: t('adminBackupImportConfirmBody'),
      confirmLabel: t('adminBackupImportConfirm'),
      danger: true,
    })
    if (!ok) return

    onError('')
    setLocalBusy('backup-import')
    setExternalBusy('backup-import')
    try {
      const result = await api.admin.importBackup(file, { onProgress: transfer.onProgress })
      toast({ message: result.message || t('adminBackupImportDone') })
      await refresh()
      const me = await api.me()
      if (!me?.permissions?.includes('app:admin')) {
        navigate('/login', { replace: true })
        return
      }
    } catch (err) {
      const message = errorMessage(err, t('genericError'))
      onError(message)
      await refresh()
      const me = await api.me().catch(() => null)
      if (!me) navigate('/login', { replace: true })
    } finally {
      transfer.clearProgress()
      setLocalBusy(null)
      setExternalBusy(null)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <Section
      title={t('adminBackupTitle')}
      icon="download"
      id="admin-backup"
      description={t('adminBackupHint')}
    >
      <Notice tone="info">{t('adminBackupReplaceWarning')}</Notice>
      <div className="admin-backup-actions">
        <Button
          variant="secondary"
          icon="download"
          disabled={activeBusy != null}
          onClick={() => void exportBackup()}
        >
          {activeBusy === 'backup-export' ? t('adminBackupExportBusy') : t('adminBackupExport')}
        </Button>
        <Button
          variant="danger"
          icon="upload"
          disabled={activeBusy != null}
          onClick={() => fileRef.current?.click()}
        >
          {activeBusy === 'backup-import' ? t('adminBackupImportBusy') : t('adminBackupImport')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".zip,application/zip"
          className="admin-backup-file"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void importBackup(file)
          }}
        />
      </div>
      <TransferProgressBar progress={transfer.progress} />
      {confirmDialog}
    </Section>
  )
}
