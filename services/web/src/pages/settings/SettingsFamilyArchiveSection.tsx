import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../api'
import { useAuth } from '../../auth'
import { useBabies } from '../../babies'
import { Button } from '../../components/Button'
import { errorMessage, Notice } from '../../components/Feedback'
import { Section } from '../../components/Section'
import { useToast } from '../../components/Toast'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'

export function SettingsFamilyArchiveSection() {
  const { t } = useTranslation()
  const toast = useToast()
  const { refresh: refreshAuth } = useAuth()
  const { refresh: refreshBabies } = useBabies()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function exportArchive() {
    setError('')
    setBusy('export')
    try {
      const { blob, filename } = await api.exportFamilyArchive()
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
      const result = await api.importFamilyArchive(file, status.has_records)
      await refreshAuth()
      await refreshBabies()
      toast({ message: result.replaced ? t('familyArchiveImportReplaced') : t('familyArchiveImportDone') })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setBusy(null)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <Section
      id="family-archive"
      title={t('familyArchiveTitle')}
      icon="download"
      description={t('familyArchiveHint')}
    >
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
      {confirmDialog}
    </Section>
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
