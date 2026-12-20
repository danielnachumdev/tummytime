import { api } from './httpRequestManager'

export type ReminderRule = {
  id: number
  family_id: number
  baby_id: number | null
  kind: string
  enabled: boolean
  threshold_hours: number | null
  cadence_days: number | null
  quiet_hours_start: number | null
  quiet_hours_end: number | null
  custom_title: string | null
  custom_body: string | null
  fire_at: string | null
  last_fired_at: string | null
}

export const remindersApi = {
  listReminders: () => api.get<ReminderRule[]>('/reminders'),
  createReminder: (body: Partial<ReminderRule> & { kind: string }) =>
    api.post<ReminderRule>('/reminders', body),
  updateReminder: (id: number, body: Partial<ReminderRule>) =>
    api.patch<ReminderRule>(`/reminders/${id}`, body),
  deleteReminder: (id: number) => api.delete<{ status: string }>(`/reminders/${id}`),
}
