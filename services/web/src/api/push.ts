import { api } from './httpRequestManager'

export const pushApi = {
  vapidPublicKey: () => api.get<{ public_key: string }>('/push/vapid-public-key'),
  listPushSubs: () => api.get<{ id: number; endpoint: string }[]>('/me/push/subscriptions'),
  subscribePush: (body: { endpoint: string; p256dh: string; auth: string }) =>
    api.post<{ id: number; endpoint: string }>('/me/push/subscriptions', body),
}
