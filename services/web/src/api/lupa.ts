import { request } from './http'

export type LupaStatus = {
  connected: boolean
  oauth_available?: boolean
  availability?: 'available' | 'tbd' | string
  public_base_url?: string | null
  connected_at?: string | null
  updated_at?: string | null
  expires_at?: string | null
}

export type LupaAlbumExport = {
  ok: boolean
  album_id: string
  baby_name: string
  uploaded: number
  unique_photos: number
  skipped: number
  open_url?: string | null
  closed?: boolean
  album_status?: string | null
  hint: string
}

export const lupaApi = {
  lupaStatus: () => request<LupaStatus>('/api/v1/lupa/status'),
  lupaOAuthStart: () =>
    request<{ authorize_url: string; redirect_uri: string }>('/api/v1/lupa/oauth/start', {
      method: 'POST',
    }),
  lupaOAuthDisconnect: () =>
    request<{ status: string }>('/api/v1/lupa/oauth/disconnect', { method: 'POST' }),
  lupaAlbumExport: (babyId: number) =>
    request<LupaAlbumExport>(`/api/v1/lupa/babies/${babyId}/album/export`, { method: 'POST' }),
}
