/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { NetworkOnly } from 'workbox-strategies'

declare let self: ServiceWorkerGlobalScope

void self.skipWaiting()
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
clientsClaim()

registerRoute(({ url }) => url.pathname.startsWith('/api/'), new NetworkOnly())
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html')))

type PushPayload = {
  title?: string
  body?: string
  url?: string
  kind?: string
  notification_id?: number
}

self.addEventListener('push', (event) => {
  const data = parsePushData(event)
  const title = data.title?.trim() || 'Tummytime'
  const options: NotificationOptions = {
    body: data.body || '',
    icon: '/pwa-192.png',
    badge: '/pwa-192.png',
    data: { url: data.url || '/' },
    tag: data.notification_id != null ? `tummytime-${data.notification_id}` : undefined,
  }
  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = resolveUrl(event.notification.data?.url)
  event.waitUntil(focusOrOpen(target))
})

function parsePushData(event: PushEvent): PushPayload {
  if (!event.data) return {}
  try {
    return event.data.json() as PushPayload
  } catch {
    try {
      return { body: event.data.text() }
    } catch {
      return {}
    }
  }
}

function resolveUrl(path: unknown): string {
  const raw = typeof path === 'string' && path.trim() ? path.trim() : '/'
  try {
    return new URL(raw, self.location.origin).href
  } catch {
    return self.location.origin + '/'
  }
}

async function focusOrOpen(url: string): Promise<WindowClient | null> {
  const clientsList = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  })
  for (const client of clientsList) {
    if ('focus' in client) {
      await client.focus()
      if ('navigate' in client) {
        try {
          await client.navigate(url)
        } catch {
          /* ignore */
        }
      }
      return client
    }
  }
  return self.clients.openWindow(url)
}
