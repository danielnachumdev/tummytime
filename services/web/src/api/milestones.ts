import { compressImageIfTooLarge } from '../lib/compressImage'
import {
  postMultipartWithProgress,
  type MediaUploadProgress,
} from '../lib/mediaUpload'
import { formDataWithFile, request } from './http'

export type { MediaUploadProgress }

export type MilestoneMedia = {
  id: number
  milestone_id: number
  content_type: string
  original_filename: string | null
  content_url: string
  /** JPEG preview for images; null for video/audio. Prefer for grids; use content_url for full view. */
  thumb_url: string | null
  taken_at: string | null
  /** Display size after EXIF orientation; null for video/audio or unknown. */
  width: number | null
  height: number | null
  sort_index: number
  /** When false, stays on the milestone but is omitted from album preview/exports. */
  include_in_album: boolean
  created_at: string
}

export type MilestoneKind = 'developmental' | 'memory'

export type Milestone = {
  id: number
  baby_id: number
  kind: MilestoneKind
  catalog_key: string | null
  title: string
  achieved_at: string | null
  notes: string | null
  /** Parent album page layout override; null = auto-pick from photo shapes. */
  album_layout: string | null
  media: MilestoneMedia[]
}

export type Tip = {
  id: number
  key: string
  days_from: number
  days_to: number
  title: string
  body: string
}

export type CatalogMilestone = {
  key: string
  category: string
  title_en: string
  title_he: string
  typical_days_from: number
  typical_days_to: number
}

export const milestonesApi = {
  milestoneCatalog: () => request<CatalogMilestone[]>('/api/v1/milestone-catalog'),
  memoryCatalog: () => request<CatalogMilestone[]>('/api/v1/memory-catalog'),
  listMilestones: (babyId: number, kind?: MilestoneKind) => {
    const q = kind ? `?kind=${encodeURIComponent(kind)}` : ''
    return request<Milestone[]>(`/api/v1/babies/${babyId}/milestones${q}`)
  },
  createMilestone: (
    babyId: number,
    body: {
      title: string
      kind?: MilestoneKind
      catalog_key?: string
      achieved_at?: string
      notes?: string
    },
  ) =>
    request<Milestone>(`/api/v1/babies/${babyId}/milestones`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateMilestone: (
    babyId: number,
    id: number,
    body: {
      title?: string
      achieved_at?: string | null
      notes?: string | null
      album_layout?: string | null
    },
  ) =>
    request<Milestone>(`/api/v1/babies/${babyId}/milestones/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteMilestone: (babyId: number, milestoneId: number) =>
    request<{ status: string }>(`/api/v1/babies/${babyId}/milestones/${milestoneId}`, {
      method: 'DELETE',
    }),
  uploadMilestoneMedia: async (
    babyId: number,
    milestoneId: number,
    file: File,
    opts?: { onProgress?: (progress: MediaUploadProgress) => void },
  ) => {
    const onProgress = opts?.onProgress
    onProgress?.({ phase: 'preparing', ratio: null })
    const ready =
      file.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(file.name)
        ? await compressImageIfTooLarge(file)
        : file
    const form = await formDataWithFile('file', ready)
    onProgress?.({ phase: 'uploading', ratio: 0 })
    return postMultipartWithProgress<MilestoneMedia>(
      `/api/v1/babies/${babyId}/milestones/${milestoneId}/media`,
      form,
      (loaded, total) => {
        onProgress?.({
          phase: 'uploading',
          ratio: total > 0 ? Math.min(1, loaded / total) : null,
        })
      },
    )
  },
  deleteMilestoneMedia: (babyId: number, milestoneId: number, mediaId: number) =>
    request<{ status: string }>(
      `/api/v1/babies/${babyId}/milestones/${milestoneId}/media/${mediaId}`,
      { method: 'DELETE' },
    ),
  updateMilestoneMedia: (
    babyId: number,
    milestoneId: number,
    mediaId: number,
    body: { include_in_album?: boolean },
  ) =>
    request<MilestoneMedia>(
      `/api/v1/babies/${babyId}/milestones/${milestoneId}/media/${mediaId}`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),
  reorderMilestoneMedia: (babyId: number, milestoneId: number, mediaIds: number[]) =>
    request<Milestone>(`/api/v1/babies/${babyId}/milestones/${milestoneId}/media/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ media_ids: mediaIds }),
    }),
  todayTip: (babyId: number, locale: string) =>
    request<Tip | null>(`/api/v1/babies/${babyId}/tips/today?locale=${locale}`),
  listTips: (babyId: number, locale: string) =>
    request<Tip[]>(`/api/v1/babies/${babyId}/tips?locale=${locale}`),
}
