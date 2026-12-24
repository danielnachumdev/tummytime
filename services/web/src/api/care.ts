import { api, formDataWithFile } from './httpRequestManager'
import {
  emitTransfer,
  transferProgress,
  type TransferRequestOptions,
} from '../lib/transferProgress'

export type CareEvent = {
  id: number
  baby_id: number
  kind: string
  recorded_at: string
  duration_seconds: number | null
  notes: string | null
  amount?: number | null
  amount_unit?: string | null
  label?: string | null
  detail?: string | null
  milk_kind?: string | null
  start_side?: string | null
  reporter_user_id: number
  reporter_display_name: string
}

export type CareEventWrite = {
  kind?: string
  recorded_at?: string
  duration_seconds?: number | null
  notes?: string | null
  amount?: number | null
  amount_unit?: string | null
  label?: string | null
  detail?: string | null
  milk_kind?: 'formula' | 'expressed' | null
  start_side?: 'left' | 'right' | null
}

export type CareStats = {
  window: string
  counts: Record<string, number>
  last_by_kind: Record<string, string | null>
  hours_since: Record<string, number | null>
  sleep_duration_seconds?: number
  awake_seconds?: number
  diaper_changes?: number
  sleep_status?: 'asleep' | 'awake' | null
  sleep_status_since?: string | null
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

export type SleepTimer = {
  baby_id: number
  started_at: string
  started_by_user_id: number
  started_by_display_name: string
  sleep_event_id: number | null
}

export type SleepTimerStatus = {
  timer: SleepTimer | null
}

export type SleepTimerStopResult = {
  sleep: CareEvent
  wakeup: CareEvent
}

export type FeedTimerKind = 'feed_left' | 'feed_right' | 'feed_bottle'

export type FeedTimer = {
  baby_id: number
  kind: FeedTimerKind
  started_at: string
  started_by_user_id: number
  started_by_display_name: string
  feed_event_id: number | null
}

export type FeedTimerStatus = {
  timer: FeedTimer | null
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

export type WrappedPhoto = {
  milestone_id: number
  title: string
  achieved_at: string | null
  image_url: string
}

export type WrappedGrowth = {
  start_weight_kg: number | null
  end_weight_kg: number | null
  start_height_cm: number | null
  end_height_cm: number | null
  start_at: string | null
  end_at: string | null
}

export type Celebration = {
  baby_id: number
  key: string
  reached_on: string
  url: string
}

export type CelebrationShare = {
  id: number
  baby_id: number
  kind: string
  resource_key: string | null
  name: string
  token_prefix: string
  expires_at: string | null
  revoked_at: string | null
  created_at: string
  active: boolean
}

export type CelebrationShareCreated = CelebrationShare & {
  token: string
  share_path: string
}

export type PublicCelebrationShare = {
  share_name: string
  celebration_key: string
  report: WrappedReport
}

export type WrappedReport = {
  baby_id: number
  baby_name: string
  avatar_url: string | null
  period_kind: 'year' | 'all_time' | 'range'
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
  photos: WrappedPhoto[]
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
  createEvent: (babyId: number, body: CareEventWrite & { kind: string }) =>
    api.post<CareEvent>(`/babies/${babyId}/events`, body),
  updateEvent: (babyId: number, eventId: number, body: CareEventWrite) =>
    api.patch<CareEvent>(`/babies/${babyId}/events/${eventId}`, body),
  listEvents: (babyId: number, limit = 500) =>
    api.get<CareEvent[]>(`/babies/${babyId}/events?limit=${Math.min(500, Math.max(1, limit))}`),
  listEventsInRange: (babyId: number, fromIso: string, toIso: string) => {
    const params = new URLSearchParams()
    params.set('from', fromIso)
    params.set('to', toIso)
    return api.get<CareEvent[]>(`/babies/${babyId}/events?${params}`)
  },
  deleteEvent: (babyId: number, eventId: number) =>
    api.delete<{ status: string }>(`/babies/${babyId}/events/${eventId}`),
  getTummytimeTimer: (babyId: number) =>
    api.get<TummytimeTimerStatus>(`/babies/${babyId}/tummytime-timer`),
  startTummytimeTimer: (babyId: number, notes?: string) =>
    api.post<TummytimeTimer>(
      `/babies/${babyId}/tummytime-timer/start`,
      notes != null ? { notes } : {},
    ),
  stopTummytimeTimer: (babyId: number) =>
    api.post<CareEvent>(`/babies/${babyId}/tummytime-timer/stop`),
  getSleepTimer: (babyId: number) => api.get<SleepTimerStatus>(`/babies/${babyId}/sleep-timer`),
  startSleepTimer: (babyId: number, startedAt?: string) =>
    api.post<SleepTimer>(
      `/babies/${babyId}/sleep-timer/start`,
      startedAt ? { started_at: startedAt } : {},
    ),
  stopSleepTimer: (babyId: number, endedAt?: string) =>
    api.post<SleepTimerStopResult>(
      `/babies/${babyId}/sleep-timer/stop`,
      endedAt ? { ended_at: endedAt } : {},
    ),
  cancelSleepTimer: (babyId: number) =>
    api.post<{ status: string }>(`/babies/${babyId}/sleep-timer/cancel`),
  getFeedTimer: (babyId: number) => api.get<FeedTimerStatus>(`/babies/${babyId}/feed-timer`),
  startFeedTimer: (babyId: number, kind: FeedTimerKind, startedAt?: string) =>
    api.post<FeedTimer>(`/babies/${babyId}/feed-timer/start`, {
      kind,
      ...(startedAt ? { started_at: startedAt } : {}),
    }),
  stopFeedTimer: (
    babyId: number,
    body?: { ended_at?: string; amount?: number; amount_unit?: string },
  ) => api.post<CareEvent>(`/babies/${babyId}/feed-timer/stop`, body ?? {}),
  cancelFeedTimer: (babyId: number) =>
    api.post<{ status: string }>(`/babies/${babyId}/feed-timer/cancel`),
  stats: (
    babyId: number,
    window = 'today',
    tzOffsetMinutes = new Date().getTimezoneOffset(),
  ) => {
    const params = new URLSearchParams()
    params.set('window', window)
    params.set('tz_offset_minutes', String(tzOffsetMinutes))
    return api.get<CareStats>(`/babies/${babyId}/stats?${params}`)
  },
  brief: (babyId: number, recentLimit = 10) =>
    api.get<BabyBrief>(
      `/babies/${babyId}/brief?recent_limit=${Math.min(50, Math.max(1, recentLimit))}`,
    ),
  wrapped: (babyId: number, year?: number, tzOffsetMinutes = new Date().getTimezoneOffset()) => {
    const params = new URLSearchParams()
    if (year != null) params.set('year', String(year))
    params.set('tz_offset_minutes', String(tzOffsetMinutes))
    const q = params.toString()
    return api.get<WrappedReport>(`/babies/${babyId}/wrapped?${q}`)
  },
  listCelebrations: (babyId: number) =>
    api.get<Celebration[]>(`/babies/${babyId}/celebrations`),
  celebrationWrapped: (
    babyId: number,
    key: string,
    tzOffsetMinutes = new Date().getTimezoneOffset(),
  ) => {
    const params = new URLSearchParams()
    params.set('tz_offset_minutes', String(tzOffsetMinutes))
    return api.get<WrappedReport>(
      `/babies/${babyId}/celebrations/${encodeURIComponent(key)}/wrapped?${params}`,
    )
  },
  listCelebrationShares: (babyId: number, key: string) =>
    api.get<CelebrationShare[]>(
      `/babies/${babyId}/celebrations/${encodeURIComponent(key)}/shares`,
    ),
  createCelebrationShare: (
    babyId: number,
    key: string,
    body: { name: string; expires_at?: string | null; lang?: 'en' | 'he' },
  ) =>
    api.post<CelebrationShareCreated>(
      `/babies/${babyId}/celebrations/${encodeURIComponent(key)}/shares`,
      body,
    ),
  revokeCelebrationShare: (babyId: number, key: string, shareId: number) =>
    api.post<CelebrationShare>(
      `/babies/${babyId}/celebrations/${encodeURIComponent(key)}/shares/${shareId}/revoke`,
    ),
  getPublicCelebrationShare: (token: string, lang?: string, tzOffsetMinutes = 0) => {
    const params = new URLSearchParams()
    if (lang) params.set('lang', lang)
    params.set('tz_offset_minutes', String(tzOffsetMinutes))
    return api.get<PublicCelebrationShare>(
      `/public/celebration-shares/${encodeURIComponent(token)}?${params}`,
    )
  },
  listNudges: () => api.get<CareNudgesResponse>('/me/nudges'),
  exportEventsCsv: (babyId: number, options?: TransferRequestOptions) =>
    api.download(
      `/babies/${babyId}/events/export.csv`,
      `tummytime-care-events-baby-${babyId}.csv`,
      options,
    ),
  importEventsCsv: async (babyId: number, file: File, options?: TransferRequestOptions) => {
    emitTransfer(options?.onProgress, transferProgress('upload', 'preparing'))
    const form = await formDataWithFile('file', file)
    return api.post<CareEventImportResult>(`/babies/${babyId}/events/import`, form, options)
  },
}
