import { api } from '../api'
import { uiString } from './uiString'

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i)
  }
  return output
}

function bufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return ''
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

export type PushAvailability = 'supported' | 'install' | 'unsupported'

function isIos(): boolean {
  const { userAgent, platform, maxTouchPoints } = navigator
  return /iPad|iPhone|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1)
}

function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

/** iOS only offers Web Push to Home Screen apps, so a Safari tab needs install guidance. */
export function pushAvailability(): PushAvailability {
  if (typeof window === 'undefined') return 'unsupported'
  if (isIos() && !isStandalone()) return 'install'
  return pushSupported() ? 'supported' : 'unsupported'
}

export function notificationPermission(): NotificationPermission {
  return pushSupported() ? Notification.permission : 'default'
}

export async function enableWebPush(): Promise<void> {
  if (!pushSupported()) throw new Error(uiString('pushUnsupported'))
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error(uiString('pushDenied'))
  const registration = await navigator.serviceWorker.ready
  const { public_key: publicKey } = await api.vapidPublicKey()
  const existing = await registration.pushManager.getSubscription()
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
    }))
  await api.subscribePush({
    endpoint: subscription.endpoint,
    p256dh: bufferToBase64Url(subscription.getKey('p256dh')),
    auth: bufferToBase64Url(subscription.getKey('auth')),
  })
}
