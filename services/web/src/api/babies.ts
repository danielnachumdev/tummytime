import { compressImageIfTooLarge } from '../lib/compressImage'
import {
  emitTransfer,
  transferProgress,
  type TransferRequestOptions,
} from '../lib/transferProgress'
import { api, formDataWithFile } from './httpRequestManager'

export type Baby = {
  id: number
  family_id: number
  name: string
  name_en?: string | null
  name_he?: string | null
  birth_date: string
  sex: string | null
  birth_weight_kg: number | null
  birth_height_cm: number | null
  birth_head_cm: number | null
  notes: string | null
  active: boolean
  age_days: number
  avatar_url: string | null
}

export const babiesApi = {
  listBabies: () => api.get<Baby[]>('/babies'),
  createBaby: (body: {
    name: string
    name_en?: string | null
    name_he?: string | null
    birth_date: string
    sex?: string | null
    birth_weight_kg?: number | null
    birth_height_cm?: number | null
    birth_head_cm?: number | null
    notes?: string | null
  }) => api.post<Baby>('/babies', body),
  getBaby: (id: number) => api.get<Baby>(`/babies/${id}`),
  updateBaby: (id: number, body: Partial<Baby>) => api.patch<Baby>(`/babies/${id}`, body),
  uploadBabyAvatar: async (id: number, file: File, options?: TransferRequestOptions) => {
    emitTransfer(options?.onProgress, transferProgress('upload', 'preparing'))
    const ready = await compressImageIfTooLarge(file)
    const form = await formDataWithFile('file', ready)
    // POST (not PUT): matches other media uploads and avoids Safari FormData+PUT quirks.
    return api.post<Baby>(`/babies/${id}/avatar`, form, options)
  },
  deleteBabyAvatar: (id: number) => api.delete<Baby>(`/babies/${id}/avatar`),
}
