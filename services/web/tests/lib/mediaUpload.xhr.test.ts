import { afterEach, describe, expect, it, vi } from 'vitest'
import { postMultipartWithProgress } from '../../src/lib/mediaUpload'

type Handler = ((event?: { lengthComputable: boolean; loaded: number; total: number }) => void) | null

class FakeXhr {
  static last: FakeXhr | null = null
  status = 200
  statusText = 'OK'
  response: unknown = '{"id":1}'
  responseType = ''
  withCredentials = false
  upload: { onprogress: Handler } = { onprogress: null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null
  opened: { method: string; url: string } | null = null
  sent: FormData | null = null
  headers: Record<string, string> = {}

  constructor() {
    FakeXhr.last = this
  }

  open(method: string, url: string) {
    this.opened = { method, url }
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value
  }

  send(form: FormData) {
    this.sent = form
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  FakeXhr.last = null
})

function installXhr() {
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
}

describe('postMultipartWithProgress', () => {
  it('reports upload bytes and parses JSON', async () => {
    installXhr()
    const progress = vi.fn()
    const form = new FormData()
    const pending = postMultipartWithProgress<{ id: number }>(
      '/api/v1/upload',
      form,
      progress,
      { 'X-Request-ID': 'trace-1' },
    )
    const xhr = FakeXhr.last!
    expect(xhr.opened).toEqual({ method: 'POST', url: '/api/v1/upload' })
    expect(xhr.withCredentials).toBe(true)
    expect(xhr.headers['X-Request-ID']).toBe('trace-1')
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 4, total: 8 })
    xhr.upload.onprogress?.({ lengthComputable: false, loaded: 4, total: 8 })
    xhr.onload?.()
    await expect(pending).resolves.toEqual({ id: 1 })
    expect(progress).toHaveBeenCalledTimes(1)
    expect(progress).toHaveBeenCalledWith(4, 8)
  })

  it('resolves empty 204 responses', async () => {
    installXhr()
    const pending = postMultipartWithProgress<undefined>('/api/v1/upload', new FormData())
    const xhr = FakeXhr.last!
    xhr.status = 204
    xhr.response = ''
    xhr.onload?.()
    await expect(pending).resolves.toBeUndefined()
  })

  it('surfaces JSON, text, network, abort, and invalid payloads', async () => {
    installXhr()
    const detail = postMultipartWithProgress('/api/v1/upload', new FormData())
    FakeXhr.last!.status = 400
    FakeXhr.last!.response = JSON.stringify({ detail: 'Too large' })
    FakeXhr.last!.onload?.()
    await expect(detail).rejects.toThrow('Too large')

    const nested = postMultipartWithProgress('/api/v1/upload', new FormData())
    FakeXhr.last!.status = 422
    FakeXhr.last!.response = JSON.stringify({ detail: { code: 'bad' } })
    FakeXhr.last!.onload?.()
    await expect(nested).rejects.toThrow('{"code":"bad"}')

    const text = postMultipartWithProgress('/api/v1/upload', new FormData())
    FakeXhr.last!.status = 500
    FakeXhr.last!.statusText = 'Nope'
    FakeXhr.last!.response = 'plain failure'
    FakeXhr.last!.onload?.()
    await expect(text).rejects.toThrow('plain failure')

    const invalid = postMultipartWithProgress('/api/v1/upload', new FormData())
    FakeXhr.last!.status = 200
    FakeXhr.last!.response = 'not-json'
    FakeXhr.last!.onload?.()
    await expect(invalid).rejects.toThrow()

    const network = postMultipartWithProgress('/api/v1/upload', new FormData())
    FakeXhr.last!.onerror?.()
    await expect(network).rejects.toThrow()

    const aborted = postMultipartWithProgress('/api/v1/upload', new FormData())
    FakeXhr.last!.onabort?.()
    await expect(aborted).rejects.toThrow()
  })
})
