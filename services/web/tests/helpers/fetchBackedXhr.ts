type ProgressHandler =
  | ((event: { lengthComputable: boolean; loaded: number; total: number }) => void)
  | null

function bodySize(body: Document | XMLHttpRequestBodyInit | null | undefined): number {
  if (!body) return 0
  if (typeof body === 'string') return body.length
  if (body instanceof Blob) return body.size
  if (body instanceof ArrayBuffer) return body.byteLength
  if (ArrayBuffer.isView(body)) return body.byteLength
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    let total = 0
    for (const value of body.values()) {
      total += typeof value === 'string' ? value.length : value.size
    }
    return total
  }
  return 0
}

/** XMLHttpRequest stand-in that performs the request through `fetch` so tests can stub it. */
export class FetchBackedXmlHttpRequest {
  status = 0
  statusText = ''
  response: unknown = ''
  responseText = ''
  responseType: XMLHttpRequestResponseType = ''
  withCredentials = false
  upload: { onprogress: ProgressHandler; onload: (() => void) | null } = {
    onprogress: null,
    onload: null,
  }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null
  onprogress: ProgressHandler = null

  private method = 'GET'
  private url = ''
  private headers: Record<string, string> = {}
  private responseHeaders = new Headers()
  private aborted = false

  open(method: string, url: string) {
    this.method = method
    this.url = url
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value
  }

  getResponseHeader(name: string) {
    return this.responseHeaders.get(name)
  }

  abort() {
    this.aborted = true
    this.onabort?.()
  }

  send(body?: Document | XMLHttpRequestBodyInit | null) {
    const total = bodySize(body)
    this.upload.onprogress?.({ lengthComputable: total > 0, loaded: 0, total })
    const payload =
      typeof Document !== 'undefined' && body instanceof Document
        ? undefined
        : ((body ?? undefined) as BodyInit | undefined)
    void fetch(this.url, {
      method: this.method,
      body: payload,
      headers: this.headers,
      credentials: this.withCredentials ? 'include' : 'same-origin',
    })
      .then(async (res) => {
        if (this.aborted) return
        this.upload.onprogress?.({
          lengthComputable: total > 0,
          loaded: total,
          total,
        })
        this.upload.onload?.()
        this.status = res.status
        this.statusText = res.statusText
        this.responseHeaders = res.headers
        const buffer = await res.arrayBuffer()
        this.onprogress?.({
          lengthComputable: true,
          loaded: buffer.byteLength,
          total: buffer.byteLength,
        })
        if (this.responseType === 'blob') {
          this.response = new Blob([buffer], {
            type: res.headers.get('Content-Type') || '',
          })
        } else if (this.responseType === 'arraybuffer') {
          this.response = buffer
        } else {
          const text = new TextDecoder().decode(buffer)
          this.responseText = text
          this.response = text
        }
        this.onload?.()
      })
      .catch(() => {
        if (!this.aborted) this.onerror?.()
      })
  }
}

export function installFetchBackedXhr(): void {
  globalThis.XMLHttpRequest = FetchBackedXmlHttpRequest as unknown as typeof XMLHttpRequest
}
