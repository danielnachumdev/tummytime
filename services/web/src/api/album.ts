import type { Baby } from './babies'
import { api } from './httpRequestManager'
import type { TransferRequestOptions } from '../lib/transferProgress'
import type { Milestone } from './milestones'

export type AlbumExportCatalogRow = {
  type_id: string
  label: string
  kind: string
  requires_lupa_oauth: boolean
  requires_pages: boolean
}

export type AlbumShare = {
  id: number
  baby_id: number
  name: string
  token_prefix: string
  expires_at: string | null
  revoked_at: string | null
  created_at: string
  active: boolean
}

export type AlbumShareCreated = AlbumShare & {
  token: string
  share_path: string
}

export type PublicAlbumShare = {
  share_name: string
  baby: Pick<Baby, 'id' | 'name' | 'name_en' | 'name_he' | 'birth_date' | 'sex' | 'avatar_url'>
  milestones: Milestone[]
}

export const albumApi = {
  listAlbumExportOptions: (babyId: number) =>
    api.get<AlbumExportCatalogRow[]>(`/babies/${babyId}/album/export-options`),
  listAlbumShares: (babyId: number) => api.get<AlbumShare[]>(`/babies/${babyId}/album/shares`),
  createAlbumShare: (
    babyId: number,
    body: { name: string; expires_at?: string | null; lang?: 'en' | 'he' },
  ) => api.post<AlbumShareCreated>(`/babies/${babyId}/album/shares`, body),
  revokeAlbumShare: (babyId: number, shareId: number) =>
    api.post<AlbumShare>(`/babies/${babyId}/album/shares/${shareId}/revoke`),
  getPublicAlbumShare: (token: string) =>
    api.get<PublicAlbumShare>(`/public/album-shares/${encodeURIComponent(token)}`),
  exportAlbumEpb: (babyId: number, options?: TransferRequestOptions) =>
    api.download(
      `/babies/${babyId}/album/export.epb`,
      `tummytime-album-baby-${babyId}.epb`,
      options,
    ),
}
