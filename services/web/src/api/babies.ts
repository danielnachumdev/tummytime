import { compressImageIfTooLarge } from '../lib/compressImage'
import { formDataWithFile, request } from './http'

export type Baby = {
  id: number
  family_id: number
  name: string
  birth_date: string
  sex: string | null
  birth_weight_kg: number | null
  birth_height_cm: number | null
  notes: string | null
  active: boolean
  age_days: number
  avatar_url: string | null
}

export const babiesApi = {
  listBabies: () => request<Baby[]>('/api/v1/babies'),
  createBaby: (body: {
    name: string
    birth_date: string
    sex?: string | null
    birth_weight_kg?: number | null
    birth_height_cm?: number | null
    notes?: string | null
  }) => request<Baby>('/api/v1/babies', { method: 'POST', body: JSON.stringify(body) }),
  getBaby: (id: number) => request<Baby>(`/api/v1/babies/${id}`),
  updateBaby: (id: number, body: Partial<Baby>) =>
    request<Baby>(`/api/v1/babies/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  uploadBabyAvatar: async (id: number, file: File) => {
    const ready = await compressImageIfTooLarge(file)
    const form = await formDataWithFile('file', ready)
    // POST (not PUT): matches other media uploads and avoids Safari FormData+PUT quirks.
    return request<Baby>(`/api/v1/babies/${id}/avatar`, { method: 'POST', body: form })
  },
  deleteBabyAvatar: (id: number) =>
    request<Baby>(`/api/v1/babies/${id}/avatar`, { method: 'DELETE' }),
}
