import { request } from './http'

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
  listReminders: () => request<ReminderRule[]>('/api/v1/reminders'),
  createReminder: (body: Partial<ReminderRule> & { kind: string }) =>
    request<ReminderRule>('/api/v1/reminders', { method: 'POST', body: JSON.stringify(body) }),
  updateReminder: (id: number, body: Partial<ReminderRule>) =>
    request<ReminderRule>(`/api/v1/reminders/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteReminder: (id: number) =>
    request<{ status: string }>(`/api/v1/reminders/${id}`, { method: 'DELETE' }),
}
