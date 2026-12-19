import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  downloadAttachment,
  errorDetail,
  formDataWithFile,
  request,
} from '../../src/api/http'
import { jsonResponse, lastCall, stubFetch, textResponse } from '../helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('request', () => {
  it('sends cookies and JSON content type for object bodies', async () => {
    const fetchMock = stubFetch(() => jsonResponse({ ok: true }))
    await expect(request<{ ok: boolean }>('/api/v1/demo', { method: 'POST', body: '{}' })).resolves.toEqual({
      ok: true,
    })
    const { url, init } = lastCall(fetchMock)
    expect(url).toBe('/api/v1/demo')
    expect(init?.credentials).toBe('include')
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json')
  })

  it('omits JSON content type for FormData and returns undefined on 204', async () => {
    const fetchMock = stubFetch(() => new Response(null, { status: 204 }))
    const form = new FormData()
    form.append('file', new Blob(['x']), 'demo.txt')
    await expect(request('/api/v1/upload', { method: 'POST', body: form })).resolves.toBeUndefined()
    const headers = new Headers(lastCall(fetchMock).init?.headers)
    expect(headers.get('Content-Type')).toBeNull()
  })

  it('throws the API detail on failure', async () => {
    stubFetch(() => jsonResponse({ detail: 'Nope' }, { status: 400, statusText: 'Bad Request' }))
    await expect(request('/api/v1/demo')).rejects.toThrow('Nope')
  })
})

describe('errorDetail', () => {
  it('falls back to status text or stringifies object details', async () => {
    await expect(errorDetail(textResponse('nope', { status: 500, statusText: 'Server' }))).resolves.toBe(
      'Server',
    )
    await expect(
      errorDetail(jsonResponse({ detail: { code: 'x' } }, { status: 422, statusText: 'Unprocessable' })),
    ).resolves.toBe('{"code":"x"}')
  })
})

describe('formDataWithFile', () => {
  it('copies bytes into a named blob field', async () => {
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    const form = await formDataWithFile('file', file)
    const uploaded = form.get('file')
    expect(uploaded).toBeInstanceOf(Blob)
    expect((uploaded as File).name).toBe('notes.txt')
    expect(await (uploaded as Blob).text()).toBe('hello')
  })
})

describe('downloadAttachment', () => {
  it('reads a quoted filename and falls back when missing', async () => {
    stubFetch(() =>
      new Response('csv-bytes', {
        status: 200,
        headers: { 'Content-Disposition': 'attachment; filename="demo.csv"' },
      }),
    )
    await expect(downloadAttachment('/export.csv', 'fallback.csv')).resolves.toMatchObject({
      filename: 'demo.csv',
    })

    stubFetch(() => new Response('csv-bytes', { status: 200 }))
    await expect(downloadAttachment('/export.csv', 'fallback.csv')).resolves.toMatchObject({
      filename: 'fallback.csv',
    })
  })

  it('throws when the download fails', async () => {
    stubFetch(() => jsonResponse({ detail: 'Missing' }, { status: 404, statusText: 'Not Found' }))
    await expect(downloadAttachment('/export.csv', 'fallback.csv')).rejects.toThrow('Missing')
  })
})
