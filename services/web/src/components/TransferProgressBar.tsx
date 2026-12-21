import { useTranslation } from 'react-i18next'
import type { TransferProgress } from '../lib/transferProgress'
import './TransferProgressBar.css'

type Props = {
  progress: TransferProgress | null
  /** Override the default phase label (for example multi-file media uploads). */
  label?: string
}

function phaseLabel(
  progress: TransferProgress,
  t: (key: string) => string,
): string {
  if (progress.phase === 'preparing') return t('transferPreparing')
  if (progress.phase === 'processing') return t('transferProcessing')
  if (progress.phase === 'downloading') return t('transferDownloading')
  return t('transferUploading')
}

export function TransferProgressBar({ progress, label }: Props) {
  const { t } = useTranslation()
  if (!progress) return null

  const percent = progress.ratio == null ? 0 : Math.round(progress.ratio * 100)
  const indeterminate = progress.ratio == null
  const text = label ?? phaseLabel(progress, t)
  const shown = indeterminate ? text : `${text} · ${percent}%`

  return (
    <div className="transfer-progress" role="status" aria-live="polite" aria-busy="true">
      <span className="spinner" aria-hidden="true" />
      <div className="transfer-progress-body">
        <p className="transfer-progress-label">{shown}</p>
        <div
          className="transfer-progress-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={indeterminate ? undefined : percent}
          aria-label={text}
        >
          <div
            className={['transfer-progress-fill', indeterminate && 'is-indeterminate']
              .filter(Boolean)
              .join(' ')}
            style={indeterminate ? undefined : { width: `${Math.max(percent, 2)}%` }}
          />
        </div>
      </div>
    </div>
  )
}
