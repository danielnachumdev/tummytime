import { request } from './http'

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
  listTracks: () => request<Track[]>('/api/v1/tracks'),
  createExternalTrack: (body: { title: string; external_url: string }) =>
    request<Track>('/api/v1/tracks/external', { method: 'POST', body: JSON.stringify(body) }),
  uploadTrack: async (title: string, file: File) => {
    const form = new FormData()
    form.append('title', title)
    form.append('file', file)
    const res = await fetch('/api/v1/tracks/upload', { method: 'POST', credentials: 'include', body: form })
    if (!res.ok) throw new Error(await res.text())
    return res.json() as Promise<Track>
  },
  deleteTrack: (id: number) =>
    request<{ status: string }>(`/api/v1/tracks/${id}`, { method: 'DELETE' }),
}
