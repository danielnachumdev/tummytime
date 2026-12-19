import { vi, type Mock } from 'vitest'

export function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers)
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  return new Response(body === undefined ? null : JSON.stringify(body), {
    ...init,
    status: init.status ?? 200,
    headers,
  })
}

export function textResponse(body: string, init: ResponseInit = {}): Response {
  return new Response(body, { status: init.status ?? 200, ...init })
}

export type FetchMock = Mock<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>

export function stubFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
): FetchMock {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    return handler(url, init)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export function lastCall(fetchMock: FetchMock): { url: string; init: RequestInit | undefined } {
  const call = fetchMock.mock.calls.at(-1)
  if (!call) throw new Error('fetch was not called')
  const input = call[0]
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  return { url, init: call[1] }
}
