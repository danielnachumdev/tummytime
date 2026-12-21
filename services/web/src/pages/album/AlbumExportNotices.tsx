import type { TFunction } from 'i18next'
import { Notice } from '../../components/Feedback'
import { TransferProgressBar } from '../../components/TransferProgressBar'
import type { TransferProgress } from '../../lib/transferProgress'

type McpDone = {
  uploaded: number
  openUrl: string | null
  closed: boolean
  hint: string
}

type Props = {
  tAlbum: TFunction
  error: string
  exportError: string
  exportProgress: TransferProgress | null
  mcpBusy: boolean
  mcpPhase: '' | 'starting' | 'uploading' | 'finishing'
  mcpDone: McpDone | null
}

export function AlbumExportNotices({
  tAlbum,
  error,
  exportError,
  exportProgress,
  mcpBusy,
  mcpPhase,
  mcpDone,
}: Props) {
  return (
    <>
      {error && <Notice tone="error">{error}</Notice>}
      {exportError && <Notice tone="error">{exportError}</Notice>}
      <TransferProgressBar progress={exportProgress} />
      {mcpBusy && (
        <Notice tone="info" title={tAlbum('albumLupaOnlineWorking')}>
          {mcpPhase === 'finishing'
            ? tAlbum('albumLupaOnlinePhaseFinish')
            : mcpPhase === 'uploading'
              ? tAlbum('albumLupaOnlinePhaseUpload')
              : tAlbum('albumLupaOnlinePhaseStart')}
        </Notice>
      )}
      {mcpDone && !mcpBusy && (
        <div className="album-lupa-online">
          <Notice tone="success" title={tAlbum('albumLupaOnlineDoneTitle')}>
            {mcpDone.hint} {tAlbum('albumLupaOnlineUploaded', { count: mcpDone.uploaded })}
          </Notice>
          {mcpDone.openUrl ? (
            <p>
              <a href={mcpDone.openUrl} target="_blank" rel="noreferrer">
                {tAlbum('albumLupaOnlineOpen')}
              </a>
            </p>
          ) : (
            <p className="album-export-hint">{tAlbum('albumLupaOnlineOpenFallback')}</p>
          )}
        </div>
      )}
    </>
  )
}
