import { api } from './httpRequestManager'

export type PumpSession = {
  id: number
  family_id: number
  recorded_at: string
  start_side: string | null
  left_duration_seconds: number | null
  right_duration_seconds: number | null
  total_duration_seconds: number | null
  left_amount_ml: number | null
  right_amount_ml: number | null
  total_amount_ml: number | null
  notes: string | null
  reporter_user_id: number
  reporter_display_name: string
}

export type PumpSessionInput = {
  recorded_at?: string
  start_side?: 'left' | 'right' | null
  left_duration_seconds?: number | null
  right_duration_seconds?: number | null
  left_amount_ml?: number | null
  right_amount_ml?: number | null
  notes?: string | null
}

export const pumpApi = {
  listPumpSessions: () => api.get<PumpSession[]>('/pump-sessions'),
  createPumpSession: (body: PumpSessionInput) => api.post<PumpSession>('/pump-sessions', body),
  updatePumpSession: (id: number, body: PumpSessionInput) =>
    api.patch<PumpSession>(`/pump-sessions/${id}`, body),
  deletePumpSession: (id: number) => api.delete<{ status: string }>(`/pump-sessions/${id}`),
}
