import { request } from './http'

export const pushApi = {
  vapidPublicKey: () => request<{ public_key: string }>('/api/v1/push/vapid-public-key'),
  listPushSubs: () => request<{ id: number; endpoint: string }[]>('/api/v1/me/push/subscriptions'),
  subscribePush: (body: { endpoint: string; p256dh: string; auth: string }) =>
    request<{ id: number; endpoint: string }>('/api/v1/me/push/subscriptions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
}
