import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  HttpRequestManager,
  api,
  errorDetail,
  formDataWithFile,
} from '../../src/api/httpRequestManager'
import { jsonResponse, lastCall, stubFetch, textResponse } from '../helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('HttpRequestManager', () => {
  it('prefixes sub-routes and sends cookies, JSON, and a request id', async () => {
    const fetchMock = stubFetch(() => jsonResponse({ ok: true }))
    await expect(api.post<{ ok: boolean }>('/demo', {})).resolves.toEqual({ ok: true })
    const { url, init } = lastCall(fetchMock)
    expect(url).toBe('/api/v1/demo')
    expect(init?.credentials).toBe('include')
    const headers = new Headers(init?.headers)
    expect(headers.get('Content-Type')).toBe('application/json')
    expect(headers.get('X-Request-ID')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    )
  })

  it('joins a custom host and prefix onto the sub-route', async () => {
    const fetchMock = stubFetch(() => jsonResponse({ ok: true }))
    const client = new HttpRequestManager({ host: 'https://api.example.com/', prefix: 'v2' })
    await client.get('/babies')
    expect(lastCall(fetchMock).url).toBe('https://api.example.com/v2/babies')
  })

  it('omits JSON content type for FormData and returns undefined on 204', async () => {
    const fetchMock = stubFetch(() => new Response(null, { status: 204 }))
    const form = new FormData()
    form.append('file', new Blob(['x']), 'demo.txt')
    await expect(api.post('/upload', form)).resolves.toBeUndefined()
    const headers = new Headers(lastCall(fetchMock).init?.headers)
    expect(headers.get('Content-Type')).toBeNull()
    expect(headers.get('X-Request-ID')).toBeTruthy()
  })

  it('throws ApiError with the API detail and response request id', async () => {
    stubFetch(() =>
      jsonResponse(
        { detail: 'Nope' },
        { status: 400, statusText: 'Bad Request', headers: { 'X-Request-ID': 'server-tid' } },
      ),
    )
    await expect(api.get('/demo')).rejects.toMatchObject({
      name: 'ApiError',
      message: 'Nope',
      status: 400,
      requestId: 'server-tid',
    })
    await expect(api.get('/demo')).rejects.toBeInstanceOf(ApiError)
  })

  it('mints a fresh trace id for each request', async () => {
    const fetchMock = stubFetch(() => jsonResponse({ ok: true }))
    await api.get('/one')
    await api.get('/two')
    const first = new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('X-Request-ID')
    const second = new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get('X-Request-ID')
    expect(first).toBeTruthy()
    expect(second).toBeTruthy()
    expect(first).not.toBe(second)
  })
})

describe('errorDetail', () => {
  it('falls back to status text, hides structured details, or keeps plain text', async () => {
    await expect(errorDetail(textResponse('', { status: 500, statusText: 'Server' }))).resolves.toBe(
      'Server',
    )
    await expect(
      errorDetail(jsonResponse({ detail: { code: 'x' } }, { status: 422, statusText: 'Unprocessable' })),
    ).resolves.toBe('')
    await expect(
      errorDetail(
        jsonResponse(
          {
            detail: [
              {
                type: 'missing',
                loc: ['body', 'strategy'],
                msg: 'Field required',
                input: { email: 'parent@example.com', password: 'dummy-secret-password' },
              },
            ],
          },
          { status: 422, statusText: 'Unprocessable' },
        ),
      ),
    ).resolves.toBe('')
    await expect(errorDetail(textResponse('plain failure', { status: 400, statusText: 'Bad' }))).resolves.toBe(
      'plain failure',
    )
    await expect(
      errorDetail(jsonResponse({ detail: 'Invalid request' }, { status: 422, statusText: 'Unprocessable' })),
    ).resolves.toBe('Invalid request')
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

describe('download', () => {
  it('reads a quoted filename and falls back when missing', async () => {
    stubFetch(() =>
      new Response('csv-bytes', {
        status: 200,
        headers: { 'Content-Disposition': 'attachment; filename="demo.csv"' },
      }),
    )
    await expect(api.download('/export.csv', 'fallback.csv')).resolves.toMatchObject({
      filename: 'demo.csv',
    })

    stubFetch(() => new Response('csv-bytes', { status: 200 }))
    await expect(api.download('/export.csv', 'fallback.csv')).resolves.toMatchObject({
      filename: 'fallback.csv',
    })
  })

  it('reports download prepare and byte progress', async () => {
    stubFetch(() =>
      new Response('csv-bytes', {
        status: 200,
        headers: {
          'Content-Disposition': 'attachment; filename="demo.csv"',
          'Content-Length': '9',
        },
      }),
    )
    const phases: string[] = []
    await api.download('/export.csv', 'fallback.csv', {
      onProgress: (progress) => phases.push(progress.phase),
    })
    expect(phases[0]).toBe('preparing')
    expect(phases).toContain('downloading')
  })

  it('throws when the download fails', async () => {
    stubFetch(() => jsonResponse({ detail: 'Missing' }, { status: 404, statusText: 'Not Found' }))
    await expect(api.download('/export.csv', 'fallback.csv')).rejects.toThrow('Missing')
  })
})
