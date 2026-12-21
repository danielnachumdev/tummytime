/** Shared progress events for every network upload and download. */

export type TransferDirection = 'upload' | 'download'

export type TransferPhase = 'preparing' | 'uploading' | 'downloading' | 'processing'

export type TransferProgress = {
  direction: TransferDirection
  phase: TransferPhase
  loaded: number
  total: number | null
  /** 0–1 when the byte total is known; otherwise null (indeterminate). */
  ratio: number | null
}

export type TransferProgressHandler = (progress: TransferProgress) => void

export type TransferRequestOptions = {
  onProgress?: TransferProgressHandler
}

export function transferRatio(loaded: number, total: number | null): number | null {
  if (total == null || total <= 0) return null
  return Math.min(1, Math.max(0, loaded / total))
}

export function transferProgress(
  direction: TransferDirection,
  phase: TransferPhase,
  loaded = 0,
  total: number | null = null,
): TransferProgress {
  return {
    direction,
    phase,
    loaded,
    total,
    ratio: phase === 'preparing' || phase === 'processing' ? null : transferRatio(loaded, total),
  }
}

export function emitTransfer(
  onProgress: TransferProgressHandler | undefined,
  progress: TransferProgress,
): void {
  onProgress?.(progress)
}

/** Read a download body while reporting byte progress when the stream is available. */
export async function readDownloadBlob(
  res: Response,
  onProgress?: TransferProgressHandler,
): Promise<Blob> {
  const totalHeader = Number(res.headers.get('Content-Length'))
  const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : null
  const type = res.headers.get('Content-Type') || undefined

  if (!res.body) {
    const blob = await res.blob()
    emitTransfer(
      onProgress,
      transferProgress('download', 'downloading', blob.size, blob.size || total),
    )
    return blob
  }

  const reader = res.body.getReader()
  const chunks: BlobPart[] = []
  let loaded = 0
  emitTransfer(onProgress, transferProgress('download', 'downloading', 0, total))
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value) continue
    chunks.push(value)
    loaded += value.byteLength
    emitTransfer(onProgress, transferProgress('download', 'downloading', loaded, total))
  }
  return new Blob(chunks, type ? { type } : undefined)
}

type XhrHeaders = {
  get(name: string): string | null
}

export type XhrResult = {
  status: number
  statusText: string
  headers: XhrHeaders
  bodyText: string
}

function headerReader(xhr: XMLHttpRequest): XhrHeaders {
  return {
    get(name: string) {
      if (typeof xhr.getResponseHeader !== 'function') return null
      return xhr.getResponseHeader(name)
    },
  }
}

/**
 * POST multipart FormData with upload byte progress via XHR.
 * Matches cookie-auth fetch uploads (`credentials: 'include'`).
 */
export function xhrUpload(
  url: string,
  form: FormData,
  options: {
    headers?: Record<string, string>
    onProgress?: TransferProgressHandler
    networkError: string
    cancelledError: string
  },
): Promise<XhrResult> {
  const { headers, onProgress, networkError, cancelledError } = options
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

    let processing = false
    const markProcessing = () => {
      if (processing) return
      processing = true
      emitTransfer(onProgress, transferProgress('upload', 'processing'))
    }

    emitTransfer(onProgress, transferProgress('upload', 'uploading', 0, null))

    if (xhr.upload) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          emitTransfer(
            onProgress,
            transferProgress('upload', 'uploading', event.loaded, event.total),
          )
          if (event.loaded >= event.total) markProcessing()
        }
      }
      xhr.upload.onload = () => markProcessing()
    }

    xhr.onload = () => {
      const text = typeof xhr.response === 'string' ? xhr.response : String(xhr.response ?? '')
      resolve({
        status: xhr.status,
        statusText: xhr.statusText,
        headers: headerReader(xhr),
        bodyText: text,
      })
    }

    xhr.onerror = () => reject(new Error(networkError))
    xhr.onabort = () => reject(new Error(cancelledError))
    xhr.send(form)
  })
}

export function parseTransferError(statusText: string, bodyText: string, fallback: string): string {
  try {
    const body = JSON.parse(bodyText) as { detail?: unknown }
    if (typeof body.detail === 'string' && body.detail) return body.detail
    if (body.detail != null) return JSON.stringify(body.detail)
  } catch {
    /* plain-text or empty error bodies fall through */
  }
  return bodyText.trim() || statusText || fallback
}
