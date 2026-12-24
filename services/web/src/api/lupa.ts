import { api } from './httpRequestManager'

export type LupaStatus = {
  connected: boolean
  oauth_available?: boolean
  availability?: 'available' | 'tbd' | 'localhost_only' | string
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
  lupaStatus: () => api.get<LupaStatus>('/lupa/status'),
  lupaOAuthStart: () =>
    api.post<{ authorize_url: string; redirect_uri: string }>('/lupa/oauth/start'),
  lupaOAuthDisconnect: () => api.post<{ status: string }>('/lupa/oauth/disconnect'),
  lupaAlbumExport: (babyId: number) =>
    api.post<LupaAlbumExport>(`/lupa/babies/${babyId}/album/export`),
}
