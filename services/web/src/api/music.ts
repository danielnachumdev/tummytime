import { api } from './httpRequestManager'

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
  uploadTrack: async (title: string, file: File) => {
    const form = new FormData()
    form.append('title', title)
    form.append('file', file)
    return api.post<Track>('/tracks/upload', form)
  },
  deleteTrack: (id: number) => api.delete<{ status: string }>(`/tracks/${id}`),
}
