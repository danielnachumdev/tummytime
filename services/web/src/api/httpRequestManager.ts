import { refreshIfStaleBuild } from '../lib/buildRefresh'
import {
  emitTransfer,
  parseTransferError,
  readDownloadBlob,
  transferProgress,
  xhrUpload,
  type TransferRequestOptions,
  type XhrResult,
} from '../lib/transferProgress'
import { uiString } from '../lib/uiString'

/** Same-origin versioned API. Callers pass sub-routes such as `/babies`. */
export const API_PREFIX = '/api/v1'
export const REQUEST_ID_HEADER = 'X-Request-ID'

export type HttpRequestManagerOptions = {
  host?: string
  prefix?: string
}

export type { TransferProgress, TransferRequestOptions } from '../lib/transferProgress'

export class ApiError extends Error {
  readonly status: number
  readonly requestId: string | null

  constructor(message: string, status: number, requestId: string | null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.requestId = requestId
  }
}

function normalizePrefix(prefix: string): string {
  const trimmed = prefix.trim()
  if (!trimmed || trimmed === '/') return ''
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return withSlash.replace(/\/$/, '')
}

function newTraceId(): string {
  return crypto.randomUUID()
}

function encodeBody(body: unknown): BodyInit | undefined {
  if (body === undefined || body === null) return undefined
  if (typeof body === 'string' || body instanceof FormData || body instanceof Blob) return body
  if (body instanceof URLSearchParams || body instanceof ArrayBuffer) return body
  return JSON.stringify(body)
}

function isMultipart(body: unknown): boolean {
  return body instanceof FormData
}

/** Copy disk-backed File into memory so Safari+service-worker uploads don't send an empty body. */
export async function formDataWithFile(field: string, file: File): Promise<FormData> {
  const buffer = await file.arrayBuffer()
  const type = file.type || undefined
  const blob = new Blob([buffer], type ? { type } : undefined)
  const form = new FormData()
  form.append(field, blob, file.name || 'upload')
  return form
}

export async function errorDetail(res: Response): Promise<string> {
  const text = await res.text()
  try {
    const body = JSON.parse(text) as { detail?: unknown }
    if (typeof body.detail === 'string' && body.detail) return body.detail
    if (body.detail != null) return JSON.stringify(body.detail)
  } catch {
    /* plain-text or empty error bodies fall through */
  }
  return text.trim() || res.statusText
}

export class HttpRequestManager {
  readonly host: string
  readonly prefix: string

  constructor(options: HttpRequestManagerOptions = {}) {
    this.host = (options.host ?? '').replace(/\/$/, '')
    this.prefix = normalizePrefix(options.prefix ?? API_PREFIX)
  }

  url(path: string): string {
    const sub = path.startsWith('/') ? path : `/${path}`
    return `${this.host}${this.prefix}${sub}`
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>('GET', path)
  }

  post<T>(path: string, body?: unknown, options?: TransferRequestOptions): Promise<T> {
    return this.request<T>('POST', path, body, options)
  }

  put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('PUT', path, body)
  }

  patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('PATCH', path, body)
  }

  delete<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('DELETE', path, body)
  }

  postMultipart<T>(
    path: string,
    form: FormData,
    options?: TransferRequestOptions,
  ): Promise<T> {
    return this.post<T>(path, form, options)
  }

  async download(
    path: string,
    fallbackFilename: string,
    options?: TransferRequestOptions,
  ): Promise<{ blob: Blob; filename: string }> {
    const traceId = newTraceId()
    emitTransfer(options?.onProgress, transferProgress('download', 'preparing'))
    const res = await fetch(this.url(path), {
      credentials: 'include',
      headers: { [REQUEST_ID_HEADER]: traceId },
    })
    this.noteResponse(res)
    if (!res.ok) throw await this.fail(res, traceId)
    const blob = await readDownloadBlob(res, options?.onProgress)
    const disposition = res.headers.get('Content-Disposition') || ''
    const match = /filename="([^"]+)"/.exec(disposition)
    const filename = match?.[1] ?? fallbackFilename
    return { blob, filename }
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    options?: TransferRequestOptions,
  ): Promise<T> {
    const traceId = newTraceId()
    if (method === 'POST' && body instanceof FormData) {
      return this.postForm<T>(path, body, traceId, options)
    }
    const encoded = encodeBody(body)
    const init: RequestInit = {
      method,
      credentials: 'include',
      headers: this.headers(body, traceId),
    }
    if (encoded !== undefined) init.body = encoded
    const res = await fetch(this.url(path), init)
    this.noteResponse(res)
    if (!res.ok) throw await this.fail(res, traceId)
    if (res.status === 204) return undefined as T
    return res.json() as Promise<T>
  }

  private async postForm<T>(
    path: string,
    form: FormData,
    traceId: string,
    options?: TransferRequestOptions,
  ): Promise<T> {
    emitTransfer(options?.onProgress, transferProgress('upload', 'preparing'))
    let result: XhrResult
    try {
      result = await xhrUpload(this.url(path), form, {
        headers: { [REQUEST_ID_HEADER]: traceId },
        onProgress: options?.onProgress,
        networkError: uiString('networkError'),
        cancelledError: uiString('uploadCancelled'),
      })
    } catch (err) {
      throw err instanceof Error ? err : new Error(uiString('networkError'))
    }
    this.noteResponse(result)
    if (result.status < 200 || result.status >= 300) {
      const requestId = result.headers.get(REQUEST_ID_HEADER) || traceId
      throw new ApiError(
        parseTransferError(result.statusText, result.bodyText, result.statusText),
        result.status,
        requestId,
      )
    }
    if (result.status === 204 || !result.bodyText) return undefined as T
    return JSON.parse(result.bodyText) as T
  }

  private headers(body: unknown, traceId: string): HeadersInit {
    const headers: Record<string, string> = { [REQUEST_ID_HEADER]: traceId }
    if (!isMultipart(body)) headers['Content-Type'] = 'application/json'
    return headers
  }

  private noteResponse(res: { status: number; headers: { get(name: string): string | null } }): void {
    void refreshIfStaleBuild(res).catch((err: unknown) => {
      console.warn('tummytime: stale-build refresh failed', err)
    })
  }

  private async fail(res: Response, traceId: string): Promise<ApiError> {
    const requestId = res.headers.get(REQUEST_ID_HEADER) || traceId
    return new ApiError(await errorDetail(res), res.status, requestId)
  }
}

/** Frontend API client: host + `/api/v1` prefix, cookies, traces, and errors. */
export const api = new HttpRequestManager()
