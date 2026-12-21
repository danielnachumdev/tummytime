import { api, formDataWithFile } from './httpRequestManager'
import {
  emitTransfer,
  transferProgress,
  type TransferRequestOptions,
} from '../lib/transferProgress'

export type Track = {
  id: number
  family_id: number
  title: string
  source: string
  external_url: string | null
  content_type: string | null
  play_url: string | null
}

export const musicApi = {
  listTracks: () => api.get<Track[]>('/tracks'),
  createExternalTrack: (body: { title: string; external_url: string }) =>
    api.post<Track>('/tracks/external', body),
  uploadTrack: async (title: string, file: File, options?: TransferRequestOptions) => {
    emitTransfer(options?.onProgress, transferProgress('upload', 'preparing'))
    const form = await formDataWithFile('file', file)
    form.append('title', title)
    return api.post<Track>('/tracks/upload', form, options)
  },
  deleteTrack: (id: number) => api.delete<{ status: string }>(`/tracks/${id}`),
}
