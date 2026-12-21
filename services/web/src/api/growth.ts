import { api } from './httpRequestManager'

export type Measurement = {
  id: number
  baby_id: number
  recorded_at: string
  weight_kg: number | null
  height_cm: number | null
  head_cm?: number | null
  notes: string | null
  weight_percentile: number | null
  height_percentile: number | null
}

export const growthApi = {
  listMeasurements: (babyId: number) => api.get<Measurement[]>(`/babies/${babyId}/measurements`),
  createMeasurement: (
    babyId: number,
    body: {
      weight_kg?: number
      height_cm?: number
      head_cm?: number
      recorded_at?: string
      notes?: string
    },
  ) => api.post<Measurement>(`/babies/${babyId}/measurements`, body),
  updateMeasurement: (
    babyId: number,
    measurementId: number,
    body: {
      weight_kg?: number | null
      height_cm?: number | null
      head_cm?: number | null
      recorded_at?: string
      notes?: string | null
    },
  ) => api.patch<Measurement>(`/babies/${babyId}/measurements/${measurementId}`, body),
  deleteMeasurement: (babyId: number, measurementId: number) =>
    api.delete<{ status: string }>(`/babies/${babyId}/measurements/${measurementId}`),
}
