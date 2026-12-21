import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { CareEventImportResult } from '../../api'
import { Button } from '../../components/Button'
import { Notice } from '../../components/Feedback'
import { TransferProgressBar } from '../../components/TransferProgressBar'
import type { TransferProgress } from '../../lib/transferProgress'

type Props = {
  csvBusy: 'export' | 'import' | null
  importResult: CareEventImportResult | null
  fileInputRef: RefObject<HTMLInputElement | null>
  transfer: TransferProgress | null
  onExport: () => void
  onImportFile: (file: File | undefined) => void
}

export function CareCsvSection({
  csvBusy,
  importResult,
  fileInputRef,
  transfer,
  onExport,
  onImportFile,
}: Props) {
  const { t } = useTranslation()

  return (
    <div className="csv-backup">
      <div className="csv-notes">
        <p className="csv-schema">{t('csvSchema')}</p>
        <p>{t('csvIdempotencyHint')}</p>
      </div>
      <div className="csv-actions">
        <Button
          variant="secondary"
          icon="download"
          busy={csvBusy === 'export'}
          onClick={onExport}
        >
          {t('csvExport')}
        </Button>
        <Button
          variant="secondary"
          icon="upload"
          busy={csvBusy === 'import'}
          onClick={() => fileInputRef.current?.click()}
        >
          {t('csvImport')}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          className="visually-hidden"
          aria-label={t('csvImport')}
          onChange={(e) => onImportFile(e.target.files?.[0])}
        />
      </div>
      <TransferProgressBar progress={transfer} />
      {importResult && (
        <div className="csv-import-result">
          <Notice tone={importResult.errors.length ? 'error' : 'info'}>
            {t('csvImportSummary', {
              created: importResult.created,
              skipped: importResult.skipped,
              errors: importResult.errors.length,
            })}
          </Notice>
          {importResult.errors.length > 0 && (
            <ul className="csv-import-errors">
              {importResult.errors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
