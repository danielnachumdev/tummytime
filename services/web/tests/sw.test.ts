import { afterEach, describe, expect, it, vi } from 'vitest'

type Listener = (event: Record<string, unknown>) => void

const listeners = new Map<string, Listener>()
const showNotification = vi.fn(async () => undefined)
const focus = vi.fn(async () => undefined)
const navigate = vi.fn(async () => undefined)
const openWindow = vi.fn(async () => ({}) as WindowClient)
const matchAll = vi.fn(async () => [] as Array<{ focus: typeof focus; navigate: typeof navigate }>)

vi.mock('workbox-core', () => ({ clientsClaim: vi.fn() }))
vi.mock('workbox-precaching', () => ({
  cleanupOutdatedCaches: vi.fn(),
  createHandlerBoundToURL: vi.fn(() => vi.fn()),
  precacheAndRoute: vi.fn(),
}))
vi.mock('workbox-routing', () => ({
  NavigationRoute: class NavigationRoute {
    handler: unknown
    constructor(handler: unknown) {
      this.handler = handler
    }
  },
  registerRoute: vi.fn(),
}))
vi.mock('workbox-strategies', () => ({
  NetworkOnly: class NetworkOnly {},
}))

function installWorkerScope() {
  listeners.clear()
  const selfMock = {
    skipWaiting: vi.fn(async () => undefined),
    __WB_MANIFEST: [{ url: '/index.html', revision: 'demo' }],
    location: { origin: 'https://tummytime.example' },
    registration: { showNotification },
    clients: { matchAll, openWindow },
    addEventListener: (type: string, listener: Listener) => {
      listeners.set(type, listener)
    },
  }
  vi.stubGlobal('self', selfMock)
  return selfMock
}

afterEach(() => {
  vi.resetModules()
  vi.unstubAllGlobals()
  showNotification.mockClear()
  matchAll.mockReset()
  matchAll.mockResolvedValue([])
  openWindow.mockClear()
  focus.mockClear()
  navigate.mockClear()
})

describe('service worker', () => {
  it('shows a push notification from JSON, text, or a fallback title', async () => {
    installWorkerScope()
    await import('../src/sw')

    const waitUntil = vi.fn()
    listeners.get('push')?.({
      data: { json: () => ({ title: ' Demo ping ', body: 'Hello', url: '/music', notification_id: 4 }) },
      waitUntil,
    })
    await waitUntil.mock.calls[0]?.[0]
    expect(showNotification).toHaveBeenCalledWith(
      'Demo ping',
      expect.objectContaining({
        body: 'Hello',
        tag: 'tummytime-4',
        data: { url: '/music' },
      }),
    )

    listeners.get('push')?.({
      data: {
        json: () => {
          throw new Error('not json')
        },
        text: () => 'plain body',
      },
      waitUntil,
    })
    await waitUntil.mock.calls.at(-1)?.[0]
    expect(showNotification).toHaveBeenLastCalledWith(
      'Tummytime',
      expect.objectContaining({ body: 'plain body' }),
    )

    listeners.get('push')?.({ data: null, waitUntil })
    await waitUntil.mock.calls.at(-1)?.[0]
    expect(showNotification).toHaveBeenLastCalledWith('Tummytime', expect.objectContaining({ body: '' }))
  })

  it('focuses an open window or opens a new one on notification click', async () => {
    installWorkerScope()
    await import('../src/sw')
    const close = vi.fn()
    const waitUntil = vi.fn()

    matchAll.mockResolvedValueOnce([{ focus, navigate }])
    listeners.get('notificationclick')?.({
      notification: { close, data: { url: '/settings' } },
      waitUntil,
    })
    await waitUntil.mock.calls[0]?.[0]
    expect(close).toHaveBeenCalled()
    expect(focus).toHaveBeenCalled()
    expect(navigate).toHaveBeenCalledWith('https://tummytime.example/settings')

    matchAll.mockResolvedValueOnce([])
    listeners.get('notificationclick')?.({
      notification: { close, data: { url: 'https://other.example/out' } },
      waitUntil,
    })
    await waitUntil.mock.calls.at(-1)?.[0]
    expect(openWindow).toHaveBeenCalled()
  })
})
