import { uiString } from './uiString'
import {
  parseTransferError,
  xhrUpload,
  type TransferProgressHandler,
} from './transferProgress'

/** Progress reported while preparing (compress) or uploading one media file. */
export type MediaUploadProgress = {
  phase: 'preparing' | 'uploading'
  /** Byte ratio for the upload phase when length is known; otherwise null. */
  ratio: number | null
}

/**
 * Overall 0–1 progress across a multi-file batch.
 * Preparing counts as the start of a file; uploading advances within that slot.
 */
export function overallMediaUploadRatio(
  fileIndex: number,
  fileCount: number,
  phase: MediaUploadProgress['phase'],
  uploadRatio: number | null,
): number {
  if (fileCount <= 0) return 0
  const within = phase === 'preparing' ? 0 : Math.min(1, Math.max(0, uploadRatio ?? 0))
  return Math.min(1, Math.max(0, (fileIndex + within) / fileCount))
}

/**
 * POST multipart FormData with upload byte progress via XHR.
 * Matches cookie-auth fetch uploads (`credentials: 'include'`).
 */
export async function postMultipartWithProgress<T>(
  url: string,
  form: FormData,
  onUploadProgress?: (loaded: number, total: number) => void,
  headers?: Record<string, string>,
): Promise<T> {
  const onProgress: TransferProgressHandler | undefined = onUploadProgress
    ? (progress) => {
        if (progress.phase === 'uploading' && progress.total != null && progress.total > 0) {
          onUploadProgress(progress.loaded, progress.total)
        }
      }
    : undefined
  const result = await xhrUpload(url, form, {
    headers,
    onProgress,
    networkError: uiString('networkError'),
    cancelledError: uiString('uploadCancelled'),
  })
  if (result.status < 200 || result.status >= 300) {
    throw new Error(parseTransferError(result.statusText, result.bodyText, uiString('uploadFailed')))
  }
  if (result.status === 204 || !result.bodyText) {
    return undefined as T
  }
  try {
    return JSON.parse(result.bodyText) as T
  } catch {
    throw new Error(uiString('uploadInvalidResponse'))
  }
}
