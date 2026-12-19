import { request } from './http'

export type Measurement = {
  id: number
  baby_id: number
  recorded_at: string
  weight_kg: number | null
  height_cm: number | null
  notes: string | null
  weight_percentile: number | null
  height_percentile: number | null
}

export const growthApi = {
  listMeasurements: (babyId: number) =>
    request<Measurement[]>(`/api/v1/babies/${babyId}/measurements`),
  createMeasurement: (
    babyId: number,
    body: { weight_kg?: number; height_cm?: number; recorded_at?: string; notes?: string },
  ) =>
    request<Measurement>(`/api/v1/babies/${babyId}/measurements`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateMeasurement: (
    babyId: number,
    measurementId: number,
    body: {
      weight_kg?: number | null
      height_cm?: number | null
      recorded_at?: string
      notes?: string | null
    },
  ) =>
    request<Measurement>(`/api/v1/babies/${babyId}/measurements/${measurementId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteMeasurement: (babyId: number, measurementId: number) =>
    request<{ status: string }>(`/api/v1/babies/${babyId}/measurements/${measurementId}`, {
      method: 'DELETE',
    }),
}
