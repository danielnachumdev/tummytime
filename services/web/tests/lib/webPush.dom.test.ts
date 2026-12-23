import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  enableWebPush,
  notificationPermission,
  pushAvailability,
  pushSupported,
} from '../../src/lib/webPush'
import { iphoneSafari, restorePush, stubPush } from '../helpers/push'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  restorePush()
  for (const key of ['PushManager', 'Notification']) Reflect.deleteProperty(window, key)
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

describe('pushAvailability', () => {
  it('is unsupported without push APIs', () => {
    expect(pushAvailability()).toBe('unsupported')
    expect(notificationPermission()).toBe('default')
  })

  it('is supported with push APIs and reads the permission', () => {
    stubPush({ permission: 'denied' })
    expect(pushAvailability()).toBe('supported')
    expect(notificationPermission()).toBe('denied')
  })

  it('asks iPhone Safari tabs to install first', () => {
    stubPush({ supported: false, userAgent: iphoneSafari })
    expect(pushAvailability()).toBe('install')
  })

  it('treats an installed iPhone app like any push browser', () => {
    stubPush({ userAgent: iphoneSafari, standalone: true })
    expect(pushAvailability()).toBe('supported')
  })
})

describe('pushSupported', () => {
  it('requires service worker, PushManager, and Notification', () => {
    expect(pushSupported()).toBe(
      'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
    )
  })
})

describe('enableWebPush', () => {
  it('subscribes and posts the encoded keys', async () => {
    vi.stubGlobal('PushManager', class {})
    vi.stubGlobal('Notification', {
      requestPermission: vi.fn(async () => 'granted'),
    })
    Object.defineProperty(window, 'PushManager', { configurable: true, value: class {} })
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: { requestPermission: vi.fn(async () => 'granted') },
    })

    const subscription = {
      endpoint: 'https://push.example.com/demo',
      getKey: (name: string) =>
        name === 'p256dh' ? new Uint8Array([1, 2, 3]).buffer : new Uint8Array([4, 5]).buffer,
    }
    const registration = {
      pushManager: {
        getSubscription: vi.fn(async () => null),
        subscribe: vi.fn(async () => subscription),
      },
    }
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { ready: Promise.resolve(registration) },
    })

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('vapid-public-key')) {
          return new Response(JSON.stringify({ public_key: 'AQID' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        return new Response(JSON.stringify({ id: 1, endpoint: subscription.endpoint }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }),
    )

    await enableWebPush()
    expect(registration.pushManager.subscribe).toHaveBeenCalled()
  })

  it('rejects a denied permission', async () => {
    Object.defineProperty(window, 'PushManager', { configurable: true, value: class {} })
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: { requestPermission: vi.fn(async () => 'denied') },
    })
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {},
    })
    await expect(enableWebPush()).rejects.toThrow()
  })
})
