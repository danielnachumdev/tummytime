import type { Baby } from './babies'
import { downloadAttachment, request } from './http'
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
  baby: Pick<Baby, 'id' | 'name' | 'birth_date' | 'sex' | 'avatar_url'>
  milestones: Milestone[]
}

export const albumApi = {
  listAlbumExportOptions: (babyId: number) =>
    request<AlbumExportCatalogRow[]>(`/api/v1/babies/${babyId}/album/export-options`),
  listAlbumShares: (babyId: number) =>
    request<AlbumShare[]>(`/api/v1/babies/${babyId}/album/shares`),
  createAlbumShare: (babyId: number, body: { name: string; expires_at?: string | null }) =>
    request<AlbumShareCreated>(`/api/v1/babies/${babyId}/album/shares`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  revokeAlbumShare: (babyId: number, shareId: number) =>
    request<AlbumShare>(`/api/v1/babies/${babyId}/album/shares/${shareId}/revoke`, {
      method: 'POST',
    }),
  getPublicAlbumShare: (token: string) =>
    request<PublicAlbumShare>(`/api/v1/public/album-shares/${encodeURIComponent(token)}`),
  exportAlbumEpb: (babyId: number) =>
    downloadAttachment(
      `/api/v1/babies/${babyId}/album/export.epb`,
      `tummytime-album-baby-${babyId}.epb`,
    ),
}
