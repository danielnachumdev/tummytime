import { refreshIfStaleBuild } from './lib/buildRefresh'
import { compressImageIfTooLarge } from './lib/compressImage'
import {
  postMultipartWithProgress,
  type MediaUploadProgress,
} from './lib/mediaUpload'

export type { MediaUploadProgress }

export type User = {
  id: number
  email: string
  display_name: string
  family_id: number | null
  family_name: string | null
  role: string | null
  preferences: Record<string, string | boolean | number | null>
  permissions: string[]
  is_app_admin: boolean
}

export type AdminUser = {
  id: number
  email: string
  display_name: string
  family_id: number | null
  family_name: string | null
  role: string | null
  is_app_admin: boolean
  disabled_at: string | null
  created_at: string
}

export type AdminFamily = {
  id: number
  name: string
  created_at: string
  member_count: number
  baby_count: number
}

export type AdminInvite = {
  id: number
  family_id: number
  family_name: string | null
  role: string
  email: string | null
  status: 'pending' | 'accepted' | 'expired'
  expires_at: string
  accepted_at: string | null
  created_at: string
}

export type AdminInviteCreated = AdminInvite & {
  token: string
  accept_path: string
}

export type AdminRole = {
  id: number
  name: string
  description: string
  is_system: boolean
  scope: 'membership' | 'token' | 'app'
  permissions: string[]
  member_count: number
}

export type AdminRoleInput = {
  name: string
  description: string
  permissions: string[]
}

export type Permission = {
  code: string
  description: string
}

export type TokenRole = {
  id: number
  name: string
  description: string
}

export type ApiToken = {
  id: number
  name: string
  role_id: number | null
  role_name: string | null
  created_at: string
  last_used_at: string | null
  revoked_at: string | null
}

export type ApiTokenCreated = ApiToken & {
  token: string
}

export type InvitePreview = {
  valid: boolean
  email: string | null
  email_bound: boolean
  expires_at: string
  family_name: string | null
}

export type Baby = {
  id: number
  family_id: number
  name: string
  birth_date: string
  sex: string | null
  birth_weight_kg: number | null
  birth_height_cm: number | null
  notes: string | null
  active: boolean
  age_days: number
  avatar_url: string | null
}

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

export type MilestoneMedia = {
  id: number
  milestone_id: number
  content_type: string
  original_filename: string | null
  content_url: string
  /** JPEG preview for images; null for video/audio. Prefer for grids; use content_url for full view. */
  thumb_url: string | null
  taken_at: string | null
  /** Display size after EXIF orientation; null for video/audio or unknown. */
  width: number | null
  height: number | null
  sort_index: number
  /** When false, stays on the milestone but is omitted from album preview/exports. */
  include_in_album: boolean
  created_at: string
}

/** Grid/list preview URL: thumb when present, else full content. */
export function mediaPreviewUrl(media: Pick<MilestoneMedia, 'content_url' | 'thumb_url'>): string {
  return media.thumb_url || media.content_url
}

export type MilestoneKind = 'developmental' | 'memory'

export type Milestone = {
  id: number
  baby_id: number
  kind: MilestoneKind
  catalog_key: string | null
  title: string
  achieved_at: string | null
  notes: string | null
  /** Parent album page layout override; null = auto-pick from photo shapes. */
  album_layout: string | null
  media: MilestoneMedia[]
}

export type AlbumExportCatalogRow = {
  type_id: string
  label: string
  kind: string
  requires_lupa_oauth: boolean
  requires_pages: boolean
}

export type AlbumShare = {
  id: number
  baby_id: number
  name: string
  token_prefix: string
  expires_at: string | null
  revoked_at: string | null
  created_at: string
  active: boolean
}

export type AlbumShareCreated = AlbumShare & {
  token: string
  share_path: string
}

export type PublicAlbumShare = {
  share_name: string
  baby: Pick<Baby, 'id' | 'name' | 'birth_date' | 'sex' | 'avatar_url'>
  milestones: Milestone[]
}

export type Tip = {
  id: number
  key: string
  days_from: number
  days_to: number
  title: string
  body: string
}

export type RoutineMedia = {
  type: 'image' | 'link' | 'video'
  url: string
  label: string
}

export type RoutineItem = {
  key: string
  category: string
  title: string
  body: string
  checked: boolean
  media: RoutineMedia[]
}

export type RoutineToday = {
  baby_id: number
  baby_name: string
  age_days: number
  age_band: string
  local_date: string
  checked_count: number
  total_count: number
  items: RoutineItem[]
}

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

export type Track = {
  id: number
  family_id: number
  title: string
  source: string
  external_url: string | null
  content_type: string | null
  play_url: string | null
}

export type CatalogMilestone = {
  key: string
  category: string
  title_en: string
  title_he: string
  typical_days_from: number
  typical_days_to: number
}

export type VersionStatus = {
  version: string
  latest_version: string | null
  update_available: boolean
  release_url: string | null
}


async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  })
  void refreshIfStaleBuild(res).catch((err: unknown) => {
    console.warn('tummytime: stale-build refresh failed', err)
  })
  if (!res.ok) {
    let detail = res.statusText
    try {
      const body = await res.json()
      detail = body.detail || detail
    } catch {
      /* ignore */
    }
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail))
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

/** Copy disk-backed File into memory so Safari+service-worker uploads don't send an empty body. */
async function formDataWithFile(field: string, file: File): Promise<FormData> {
  const buffer = await file.arrayBuffer()
  const type = file.type || undefined
  const blob = new Blob([buffer], type ? { type } : undefined)
  const form = new FormData()
  form.append(field, blob, file.name || 'upload')
  return form
}

export const api = {
  me: () => request<User | null>('/api/v1/auth/me'),
  registrationOpen: () =>
    request<{ open: boolean }>('/api/v1/auth/registration-open'),
  register: (body: {
    email: string
    password: string
    display_name: string
    family_name: string
  }) =>
    request<User>('/api/v1/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    request<User>('/api/v1/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => request<{ status: string }>('/api/v1/auth/logout', { method: 'POST' }),
  acceptInvite: (body: {
    token: string
    email: string
    password: string
    display_name: string
  }) =>
    request<User>('/api/v1/auth/accept-invite', { method: 'POST', body: JSON.stringify(body) }),
  previewInvite: (token: string) =>
    request<InvitePreview>(`/api/v1/auth/invites/${encodeURIComponent(token)}`),
  patchPreferences: (body: {
    theme?: string
    locale?: string
    activity_updates?: boolean
    nudges_enabled?: boolean
    nudges_push?: boolean
    nudges_in_app?: boolean
    nudge_feed_gap?: boolean
    nudge_diaper_gap?: boolean
    nudge_measurement_gap?: boolean
  }) => request<User>('/api/v1/me/preferences', { method: 'PATCH', body: JSON.stringify(body) }),
  listNudges: () => request<CareNudgesResponse>('/api/v1/me/nudges'),

  admin: {
    listUsers: () => request<AdminUser[]>('/api/v1/admin/users'),
    setUserRole: (userId: number, role: string) =>
      request<AdminUser>(`/api/v1/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }),
    moveUser: (userId: number, familyId: number, role?: string) =>
      request<AdminUser>(`/api/v1/admin/users/${userId}/move`, {
        method: 'POST',
        body: JSON.stringify({ family_id: familyId, role: role ?? null }),
      }),
    setAppAdmin: (userId: number, isAppAdmin: boolean) =>
      request<AdminUser>(`/api/v1/admin/users/${userId}/app-admin`, {
        method: 'PATCH',
        body: JSON.stringify({ is_app_admin: isAppAdmin }),
      }),
    disableUser: (userId: number) =>
      request<AdminUser>(`/api/v1/admin/users/${userId}/disable`, { method: 'POST' }),
    enableUser: (userId: number) =>
      request<AdminUser>(`/api/v1/admin/users/${userId}/enable`, { method: 'POST' }),
    removeFromFamily: (userId: number) =>
      request<AdminUser>(`/api/v1/admin/users/${userId}/membership`, { method: 'DELETE' }),

    listFamilies: () => request<AdminFamily[]>('/api/v1/admin/families'),
    createFamily: (name: string) =>
      request<AdminFamily>('/api/v1/admin/families', {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),
    renameFamily: (familyId: number, name: string) =>
      request<AdminFamily>(`/api/v1/admin/families/${familyId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      }),
    deleteFamily: (familyId: number, confirmName: string) =>
      request<void>(`/api/v1/admin/families/${familyId}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirm_name: confirmName }),
      }),

    listInvites: () => request<AdminInvite[]>('/api/v1/admin/invites'),
    createInvite: (body: { family_id: number; role: string; email: string | null }) =>
      request<AdminInviteCreated>('/api/v1/admin/invites', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    revokeInvite: (inviteId: number) =>
      request<void>(`/api/v1/admin/invites/${inviteId}`, { method: 'DELETE' }),

    listPermissions: () => request<Permission[]>('/api/v1/admin/permissions'),
    listRoles: () => request<AdminRole[]>('/api/v1/admin/roles'),
    createRole: (body: AdminRoleInput) =>
      request<AdminRole>('/api/v1/admin/roles', { method: 'POST', body: JSON.stringify(body) }),
    updateRole: (roleId: number, body: Partial<AdminRoleInput>) =>
      request<AdminRole>(`/api/v1/admin/roles/${roleId}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    deleteRole: (roleId: number) =>
      request<void>(`/api/v1/admin/roles/${roleId}`, { method: 'DELETE' }),

    exportBackup: async () => {
      const res = await fetch('/api/v1/admin/backup/export', { credentials: 'include' })
      if (!res.ok) {
        let detail = res.statusText
        try {
          const body = await res.json()
          detail = body.detail || detail
        } catch {
          /* ignore */
        }
        throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail))
      }
      const blob = await res.blob()
      const disposition = res.headers.get('Content-Disposition') || ''
      const match = /filename="([^"]+)"/.exec(disposition)
      const filename = match?.[1] ?? 'tummytime-backup.zip'
      return { blob, filename }
    },
    importBackup: async (file: File) => {
      const form = await formDataWithFile('file', file)
      return request<{
        status: string
        format_version: number
        created_at: string
        app_version: string
        message: string
      }>('/api/v1/admin/backup/import', { method: 'POST', body: form })
    },
  },

  listBabies: () => request<Baby[]>('/api/v1/babies'),
  createBaby: (body: {
    name: string
    birth_date: string
    sex?: string | null
    birth_weight_kg?: number | null
    birth_height_cm?: number | null
    notes?: string | null
  }) => request<Baby>('/api/v1/babies', { method: 'POST', body: JSON.stringify(body) }),
  getBaby: (id: number) => request<Baby>(`/api/v1/babies/${id}`),
  updateBaby: (id: number, body: Partial<Baby>) =>
    request<Baby>(`/api/v1/babies/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  uploadBabyAvatar: async (id: number, file: File) => {
    const ready = await compressImageIfTooLarge(file)
    const form = await formDataWithFile('file', ready)
    // POST (not PUT): matches other media uploads and avoids Safari FormData+PUT quirks.
    return request<Baby>(`/api/v1/babies/${id}/avatar`, { method: 'POST', body: form })
  },
  deleteBabyAvatar: (id: number) =>
    request<Baby>(`/api/v1/babies/${id}/avatar`, { method: 'DELETE' }),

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

  listAlbumExportOptions: (babyId: number) =>
    request<AlbumExportCatalogRow[]>(`/api/v1/babies/${babyId}/album/export-options`),
  listAlbumShares: (babyId: number) =>
    request<AlbumShare[]>(`/api/v1/babies/${babyId}/album/shares`),
  createAlbumShare: (babyId: number, body: { name: string; expires_at?: string | null }) =>
    request<AlbumShareCreated>(`/api/v1/babies/${babyId}/album/shares`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  revokeAlbumShare: (babyId: number, shareId: number) =>
    request<AlbumShare>(`/api/v1/babies/${babyId}/album/shares/${shareId}/revoke`, {
      method: 'POST',
    }),
  getPublicAlbumShare: (token: string) =>
    request<PublicAlbumShare>(`/api/v1/public/album-shares/${encodeURIComponent(token)}`),

  exportAlbumEpb: async (babyId: number) => {
    const res = await fetch(`/api/v1/babies/${babyId}/album/export.epb`, { credentials: 'include' })
    if (!res.ok) {
      let detail = res.statusText
      try {
        const body = await res.json()
        detail = body.detail || detail
      } catch {
        /* ignore */
      }
      throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail))
    }
    const blob = await res.blob()
    const disposition = res.headers.get('Content-Disposition') || ''
    const match = /filename="([^"]+)"/.exec(disposition)
    const filename = match?.[1] ?? `tummytime-album-baby-${babyId}.epb`
    return { blob, filename }
  },
  lupaStatus: () =>
    request<{
      connected: boolean
      oauth_available?: boolean
      availability?: 'available' | 'tbd' | string
      public_base_url?: string | null
      connected_at?: string | null
      updated_at?: string | null
      expires_at?: string | null
    }>('/api/v1/lupa/status'),
  lupaOAuthStart: () =>
    request<{ authorize_url: string; redirect_uri: string }>('/api/v1/lupa/oauth/start', {
      method: 'POST',
    }),
  lupaOAuthDisconnect: () =>
    request<{ status: string }>('/api/v1/lupa/oauth/disconnect', { method: 'POST' }),
  lupaAlbumExport: (babyId: number) =>
    request<{
      ok: boolean
      album_id: string
      baby_name: string
      uploaded: number
      unique_photos: number
      skipped: number
      open_url?: string | null
      closed?: boolean
      album_status?: string | null
      hint: string
    }>(`/api/v1/lupa/babies/${babyId}/album/export`, { method: 'POST' }),

  exportEventsCsv: async (babyId: number) => {
    const res = await fetch(`/api/v1/babies/${babyId}/events/export.csv`, { credentials: 'include' })
    if (!res.ok) {
      let detail = res.statusText
      try {
        const body = await res.json()
        detail = body.detail || detail
      } catch {
        /* ignore */
      }
      throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail))
    }
    const blob = await res.blob()
    const disposition = res.headers.get('Content-Disposition') || ''
    const match = /filename="([^"]+)"/.exec(disposition)
    const filename = match?.[1] ?? `tummytime-care-events-baby-${babyId}.csv`
    return { blob, filename }
  },
  importEventsCsv: async (babyId: number, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<CareEventImportResult>(`/api/v1/babies/${babyId}/events/import`, {
      method: 'POST',
      body: form,
    })
  },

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

  milestoneCatalog: () => request<CatalogMilestone[]>('/api/v1/milestone-catalog'),
  memoryCatalog: () => request<CatalogMilestone[]>('/api/v1/memory-catalog'),
  listMilestones: (babyId: number, kind?: MilestoneKind) => {
    const q = kind ? `?kind=${encodeURIComponent(kind)}` : ''
    return request<Milestone[]>(`/api/v1/babies/${babyId}/milestones${q}`)
  },
  createMilestone: (
    babyId: number,
    body: {
      title: string
      kind?: MilestoneKind
      catalog_key?: string
      achieved_at?: string
      notes?: string
    },
  ) =>
    request<Milestone>(`/api/v1/babies/${babyId}/milestones`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateMilestone: (
    babyId: number,
    id: number,
    body: {
      title?: string
      achieved_at?: string | null
      notes?: string | null
      album_layout?: string | null
    },
  ) =>
    request<Milestone>(`/api/v1/babies/${babyId}/milestones/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteMilestone: (babyId: number, milestoneId: number) =>
    request<{ status: string }>(`/api/v1/babies/${babyId}/milestones/${milestoneId}`, {
      method: 'DELETE',
    }),
  uploadMilestoneMedia: async (
    babyId: number,
    milestoneId: number,
    file: File,
    opts?: { onProgress?: (progress: MediaUploadProgress) => void },
  ) => {
    const onProgress = opts?.onProgress
    onProgress?.({ phase: 'preparing', ratio: null })
    const ready =
      file.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(file.name)
        ? await compressImageIfTooLarge(file)
        : file
    const form = await formDataWithFile('file', ready)
    onProgress?.({ phase: 'uploading', ratio: 0 })
    return postMultipartWithProgress<MilestoneMedia>(
      `/api/v1/babies/${babyId}/milestones/${milestoneId}/media`,
      form,
      (loaded, total) => {
        onProgress?.({
          phase: 'uploading',
          ratio: total > 0 ? Math.min(1, loaded / total) : null,
        })
      },
    )
  },
  deleteMilestoneMedia: (babyId: number, milestoneId: number, mediaId: number) =>
    request<{ status: string }>(
      `/api/v1/babies/${babyId}/milestones/${milestoneId}/media/${mediaId}`,
      { method: 'DELETE' },
    ),
  updateMilestoneMedia: (
    babyId: number,
    milestoneId: number,
    mediaId: number,
    body: { include_in_album?: boolean },
  ) =>
    request<MilestoneMedia>(
      `/api/v1/babies/${babyId}/milestones/${milestoneId}/media/${mediaId}`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),
  reorderMilestoneMedia: (babyId: number, milestoneId: number, mediaIds: number[]) =>
    request<Milestone>(`/api/v1/babies/${babyId}/milestones/${milestoneId}/media/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ media_ids: mediaIds }),
    }),

  todayTip: (babyId: number, locale: string) =>
    request<Tip | null>(`/api/v1/babies/${babyId}/tips/today?locale=${locale}`),
  listTips: (babyId: number, locale: string) =>
    request<Tip[]>(`/api/v1/babies/${babyId}/tips?locale=${locale}`),

  routineToday: (babyId: number, locale: string) =>
    request<RoutineToday>(`/api/v1/babies/${babyId}/routine/today?locale=${encodeURIComponent(locale)}`),
  routineCheck: (babyId: number, itemKey: string, checked: boolean, locale: string) =>
    request<RoutineItem>(
      `/api/v1/babies/${babyId}/routine/today/${encodeURIComponent(itemKey)}/check?locale=${encodeURIComponent(locale)}`,
      { method: 'POST', body: JSON.stringify({ checked }) },
    ),

  listReminders: () => request<ReminderRule[]>('/api/v1/reminders'),
  createReminder: (body: Partial<ReminderRule> & { kind: string }) =>
    request<ReminderRule>('/api/v1/reminders', { method: 'POST', body: JSON.stringify(body) }),
  updateReminder: (id: number, body: Partial<ReminderRule>) =>
    request<ReminderRule>(`/api/v1/reminders/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteReminder: (id: number) =>
    request<{ status: string }>(`/api/v1/reminders/${id}`, { method: 'DELETE' }),

  vapidPublicKey: () => request<{ public_key: string }>('/api/v1/push/vapid-public-key'),
  listPushSubs: () => request<{ id: number; endpoint: string }[]>('/api/v1/me/push/subscriptions'),
  subscribePush: (body: { endpoint: string; p256dh: string; auth: string }) =>
    request<{ id: number; endpoint: string }>('/api/v1/me/push/subscriptions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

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

  listTokens: (includeRevoked = false) =>
    request<ApiToken[]>(`/api/v1/tokens?include_revoked=${includeRevoked}`),
  listAssignableRoles: () => request<TokenRole[]>('/api/v1/tokens/roles'),
  createToken: (body: { name: string; role_id?: number | null }) =>
    request<ApiTokenCreated>('/api/v1/tokens', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  revokeToken: (id: number) =>
    request<ApiToken>(`/api/v1/tokens/${id}/revoke`, { method: 'POST' }),

  version: () => request<VersionStatus>('/api/v1/version'),
}

