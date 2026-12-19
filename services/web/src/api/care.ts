import { downloadAttachment, request } from './http'

export type CareEvent = {
  id: number
  baby_id: number
  kind: string
  recorded_at: string
  duration_seconds: number | null
  notes: string | null
  reporter_user_id: number
  reporter_display_name: string
}

export type CareStats = {
  window: string
  counts: Record<string, number>
  last_by_kind: Record<string, string | null>
  hours_since: Record<string, number | null>
}

export type TummytimeTimer = {
  baby_id: number
  started_at: string
  started_by_user_id: number
  started_by_display_name: string
  notes: string | null
}

export type TummytimeTimerStatus = {
  timer: TummytimeTimer | null
}

export type BabyBriefReminder = {
  id: number
  kind: string
  enabled: boolean
  baby_id: number | null
  threshold_hours: number | null
  cadence_days: number | null
  last_fired_at: string | null
}

export type BabyBrief = {
  baby_id: number
  baby_name: string
  age_days: number
  as_of: string
  last_by_kind: Record<string, string | null>
  hours_since: Record<string, number | null>
  recent_events: CareEvent[]
  reminders: BabyBriefReminder[] | null
}

export type CareNudge = {
  key: string
  kind: string
  baby_id: number
  baby_name: string
  title: string
  body: string
  url: string
}

export type CareNudgesResponse = {
  nudges: CareNudge[]
}

export type WrappedReporter = {
  user_id: number
  display_name: string
  event_count: number
  share: number
}

export type WrappedMilestoneHighlight = {
  id: number
  title: string
  achieved_at: string | null
  image_url: string | null
}

export type WrappedGrowth = {
  start_weight_kg: number | null
  end_weight_kg: number | null
  start_height_cm: number | null
  end_height_cm: number | null
  start_at: string | null
  end_at: string | null
}

export type WrappedReport = {
  baby_id: number
  baby_name: string
  avatar_url: string | null
  period_kind: 'year' | 'all_time'
  year: number | null
  range_start: string
  range_end: string
  total_events: number
  counts_by_kind: Record<string, number>
  feeds_total: number
  diapers_total: number
  sleep_total: number
  sleep_duration_seconds: number
  feed_left: number
  feed_right: number
  feed_bottle: number
  busiest_day: string | null
  busiest_day_count: number
  busiest_hour: number | null
  night_events: number
  night_share: number | null
  feed_streak_days: number
  reporters: WrappedReporter[]
  milestones: WrappedMilestoneHighlight[]
  milestone_count: number
  media_count: number
  growth: WrappedGrowth | null
  enough_data: boolean
}

export type CareEventImportResult = {
  created: number
  skipped: number
  errors: string[]
}

export const careApi = {
  createEvent: (
    babyId: number,
    body: { kind: string; recorded_at?: string; duration_seconds?: number; notes?: string },
  ) =>
    request<CareEvent>(`/api/v1/babies/${babyId}/events`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateEvent: (
    babyId: number,
    eventId: number,
    body: {
      kind?: string
      recorded_at?: string
      duration_seconds?: number | null
      notes?: string | null
    },
  ) =>
    request<CareEvent>(`/api/v1/babies/${babyId}/events/${eventId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  listEvents: (babyId: number, limit = 500) =>
    request<CareEvent[]>(`/api/v1/babies/${babyId}/events?limit=${Math.min(500, Math.max(1, limit))}`),
  deleteEvent: (babyId: number, eventId: number) =>
    request<{ status: string }>(`/api/v1/babies/${babyId}/events/${eventId}`, { method: 'DELETE' }),
  getTummytimeTimer: (babyId: number) =>
    request<TummytimeTimerStatus>(`/api/v1/babies/${babyId}/tummytime-timer`),
  startTummytimeTimer: (babyId: number, notes?: string) =>
    request<TummytimeTimer>(`/api/v1/babies/${babyId}/tummytime-timer/start`, {
      method: 'POST',
      body: JSON.stringify(notes != null ? { notes } : {}),
    }),
  stopTummytimeTimer: (babyId: number) =>
    request<CareEvent>(`/api/v1/babies/${babyId}/tummytime-timer/stop`, { method: 'POST' }),
  stats: (babyId: number, window = 'today') =>
    request<CareStats>(`/api/v1/babies/${babyId}/stats?window=${window}`),
  brief: (babyId: number, recentLimit = 10) =>
    request<BabyBrief>(
      `/api/v1/babies/${babyId}/brief?recent_limit=${Math.min(50, Math.max(1, recentLimit))}`,
    ),
  wrapped: (babyId: number, year?: number, tzOffsetMinutes = new Date().getTimezoneOffset()) => {
    const params = new URLSearchParams()
    if (year != null) params.set('year', String(year))
    params.set('tz_offset_minutes', String(tzOffsetMinutes))
    const q = params.toString()
    return request<WrappedReport>(`/api/v1/babies/${babyId}/wrapped?${q}`)
  },
  listNudges: () => request<CareNudgesResponse>('/api/v1/me/nudges'),
  exportEventsCsv: (babyId: number) =>
    downloadAttachment(
      `/api/v1/babies/${babyId}/events/export.csv`,
      `tummytime-care-events-baby-${babyId}.csv`,
    ),
  importEventsCsv: async (babyId: number, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<CareEventImportResult>(`/api/v1/babies/${babyId}/events/import`, {
      method: 'POST',
      body: form,
    })
  },
}
