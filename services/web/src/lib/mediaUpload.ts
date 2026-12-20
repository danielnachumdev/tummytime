import { uiString } from './uiString'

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

function parseErrorDetail(statusText: string, bodyText: string): string {
  try {
    const body = JSON.parse(bodyText) as { detail?: unknown }
    if (typeof body.detail === 'string' && body.detail) return body.detail
    if (body.detail != null) return JSON.stringify(body.detail)
  } catch {
    /* ignore */
  }
  return bodyText.trim() || statusText || uiString('uploadFailed')
}

/**
 * POST multipart FormData with upload byte progress via XHR.
 * Matches cookie-auth fetch uploads (`credentials: 'include'`).
 */
export function postMultipartWithProgress<T>(
  url: string,
  form: FormData,
  onUploadProgress?: (loaded: number, total: number) => void,
  headers?: Record<string, string>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.withCredentials = true
    xhr.responseType = 'text'
    if (headers) {
      for (const [name, value] of Object.entries(headers)) {
        xhr.setRequestHeader(name, value)
      }
    }

    xhr.upload.onprogress = (event) => {
      if (!onUploadProgress) return
      if (event.lengthComputable && event.total > 0) {
        onUploadProgress(event.loaded, event.total)
      }
    }

    xhr.onload = () => {
      const text = typeof xhr.response === 'string' ? xhr.response : String(xhr.response ?? '')
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(parseErrorDetail(xhr.statusText, text)))
        return
      }
      if (xhr.status === 204 || !text) {
        resolve(undefined as T)
        return
      }
      try {
        resolve(JSON.parse(text) as T)
      } catch {
        reject(new Error(uiString('uploadInvalidResponse')))
      }
    }

    xhr.onerror = () => reject(new Error(uiString('networkError')))
    xhr.onabort = () => reject(new Error(uiString('uploadCancelled')))
    xhr.send(form)
  })
}
