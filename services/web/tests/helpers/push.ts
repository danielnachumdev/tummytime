import { vi } from 'vitest'

type PushStubOptions = {
  supported?: boolean
  permission?: NotificationPermission
  answer?: NotificationPermission
  userAgent?: string
  standalone?: boolean
}

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'

export const iphoneSafari = IPHONE_SAFARI

const patched: { target: object; key: string; descriptor?: PropertyDescriptor }[] = []

function define(target: object, key: string, value: unknown) {
  patched.push({ target, key, descriptor: Object.getOwnPropertyDescriptor(target, key) })
  Object.defineProperty(target, key, { configurable: true, writable: true, value })
}

/** Fakes the browser Web Push surface; pair with restorePush in afterEach. */
export function stubPush(options: PushStubOptions = {}) {
  const { supported = true, permission = 'default', answer = 'granted', userAgent, standalone } = options
  const notification = {
    permission,
    requestPermission: vi.fn(async () => {
      notification.permission = answer
      return answer
    }),
  }
  const registration = {
    pushManager: {
      getSubscription: vi.fn(async () => null),
      subscribe: vi.fn(async () => ({
        endpoint: 'https://push.example.com/demo',
        getKey: () => new Uint8Array([1, 2, 3]).buffer,
      })),
    },
  }
  if (supported) {
    define(window, 'PushManager', class {})
    define(window, 'Notification', notification)
    define(navigator, 'serviceWorker', { ready: Promise.resolve(registration) })
  }
  if (userAgent) define(navigator, 'userAgent', userAgent)
  if (standalone !== undefined) define(navigator, 'standalone', standalone)
  return { notification, registration }
}

export function restorePush() {
  while (patched.length) {
    const { target, key, descriptor } = patched.pop()!
    if (descriptor) Object.defineProperty(target, key, descriptor)
    else Reflect.deleteProperty(target, key)
  }
}
