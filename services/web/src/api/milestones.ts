import { compressImageIfTooLarge } from '../lib/compressImage'
import { type MediaUploadProgress } from '../lib/mediaUpload'
import { api, formDataWithFile } from './httpRequestManager'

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
  milestoneCatalog: () => api.get<CatalogMilestone[]>('/milestone-catalog'),
  memoryCatalog: () => api.get<CatalogMilestone[]>('/memory-catalog'),
  listMilestones: (babyId: number, kind?: MilestoneKind) => {
    const q = kind ? `?kind=${encodeURIComponent(kind)}` : ''
    return api.get<Milestone[]>(`/babies/${babyId}/milestones${q}`)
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
  ) => api.post<Milestone>(`/babies/${babyId}/milestones`, body),
  updateMilestone: (
    babyId: number,
    id: number,
    body: {
      title?: string
      achieved_at?: string | null
      notes?: string | null
      album_layout?: string | null
    },
  ) => api.patch<Milestone>(`/babies/${babyId}/milestones/${id}`, body),
  deleteMilestone: (babyId: number, milestoneId: number) =>
    api.delete<{ status: string }>(`/babies/${babyId}/milestones/${milestoneId}`),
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
    return api.postMultipart<MilestoneMedia>(
      `/babies/${babyId}/milestones/${milestoneId}/media`,
      form,
      {
        onProgress: (progress) => {
          if (progress.phase === 'preparing') {
            onProgress?.({ phase: 'preparing', ratio: null })
            return
          }
          onProgress?.({
            phase: 'uploading',
            ratio: progress.phase === 'processing' ? 1 : progress.ratio,
          })
        },
      },
    )
  },
  deleteMilestoneMedia: (babyId: number, milestoneId: number, mediaId: number) =>
    api.delete<{ status: string }>(`/babies/${babyId}/milestones/${milestoneId}/media/${mediaId}`),
  updateMilestoneMedia: (
    babyId: number,
    milestoneId: number,
    mediaId: number,
    body: { include_in_album?: boolean },
  ) =>
    api.patch<MilestoneMedia>(
      `/babies/${babyId}/milestones/${milestoneId}/media/${mediaId}`,
      body,
    ),
  reorderMilestoneMedia: (babyId: number, milestoneId: number, mediaIds: number[]) =>
    api.put<Milestone>(`/babies/${babyId}/milestones/${milestoneId}/media/reorder`, {
      media_ids: mediaIds,
    }),
  todayTip: (babyId: number, locale: string) =>
    api.get<Tip | null>(`/babies/${babyId}/tips/today?locale=${locale}`),
  listTips: (babyId: number, locale: string) =>
    api.get<Tip[]>(`/babies/${babyId}/tips?locale=${locale}`),
}
