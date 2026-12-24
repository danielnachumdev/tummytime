import type {
  AdminFamily,
  AdminInvite,
  AdminRole,
  AdminUsage,
  AdminUser,
  ApiToken,
  Baby,
  CareEvent,
  CareStats,
  CatalogMilestone,
  Measurement,
  Milestone,
  Permission,
  ReminderRule,
  RoutineToday,
  Tip,
  TokenRole,
  Track,
  User,
  WrappedReport,
} from '../../src/api'

export const demoUser: User = {
  id: 1,
  email: 'parent@example.com',
  display_name: 'Parent One',
  family_id: 1,
  family_name: 'Demo Family',
  role: 'parent',
  registration_status: 'completed',
  preferences: {},
  permissions: ['tokens:manage'],
  is_app_admin: false,
}

export const adminUser: User = {
  ...demoUser,
  id: 9,
  email: 'admin@example.com',
  display_name: 'Admin One',
  permissions: ['tokens:manage', 'app:admin'],
  is_app_admin: true,
}

export const demoBaby: Baby = {
  id: 7,
  family_id: 1,
  name: 'Demo Baby',
  name_en: 'Demo Baby',
  name_he: 'תינוק הדגמה',
  birth_date: '2026-01-15',
  sex: 'female',
  birth_weight_kg: 3.2,
  birth_height_cm: 50,
  birth_head_cm: 34.5,
  notes: null,
  active: true,
  age_days: 40,
  avatar_url: null,
}

export const siblingBaby: Baby = {
  ...demoBaby,
  id: 8,
  name: 'Sibling Baby',
  sex: 'male',
}

export const emptyStats: CareStats = {
  window: 'today',
  counts: {},
  last_by_kind: {},
  hours_since: {},
  sleep_duration_seconds: 0,
  awake_seconds: 0,
  diaper_changes: 0,
  sleep_status: null,
  sleep_status_since: null,
}

export const demoEvent: CareEvent = {
  id: 11,
  baby_id: 7,
  kind: 'pee',
  recorded_at: new Date().toISOString(),
  duration_seconds: null,
  notes: 'Demo note',
  reporter_user_id: 1,
  reporter_display_name: 'Parent One',
}

export const demoTip: Tip = {
  id: 3,
  key: 'tummy-demo',
  days_from: 0,
  days_to: 90,
  title: 'Demo tummy tip',
  body: 'A short invented tip for tests.',
}

export const demoMeasurement: Measurement = {
  id: 4,
  baby_id: 7,
  recorded_at: '2026-02-20T09:00:00Z',
  weight_kg: 4.1,
  height_cm: 54,
  notes: 'Demo visit',
  weight_percentile: 40,
  height_percentile: 45,
}

export const demoMilestone: Milestone = {
  id: 21,
  baby_id: 7,
  kind: 'developmental',
  catalog_key: 'first_smile',
  title: 'First smile',
  achieved_at: '2026-02-10',
  notes: 'Demo milestone',
  album_layout: null,
  media: [
    {
      id: 31,
      milestone_id: 21,
      content_type: 'image/jpeg',
      original_filename: 'demo-smile.jpg',
      content_url: '/media/demo-smile.jpg',
      thumb_url: '/media/demo-smile-thumb.jpg',
      taken_at: '2026-02-10T12:00:00Z',
      width: 800,
      height: 1000,
      sort_index: 0,
      include_in_album: true,
      created_at: '2026-02-10T12:00:00Z',
    },
  ],
}

export const catalogRow: CatalogMilestone = {
  key: 'first_smile',
  category: 'social',
  title_en: 'First smile',
  title_he: 'חיוך ראשון',
  typical_days_from: 30,
  typical_days_to: 90,
}

export const demoTrack: Track = {
  id: 5,
  family_id: 1,
  title: 'Demo lullaby',
  source: 'external',
  external_url: 'https://www.youtube.com/watch?v=9PhtxqKLvVc',
  content_type: null,
  play_url: null,
}

export const demoToken: ApiToken = {
  id: 12,
  name: 'Demo agent',
  role_id: 2,
  role_name: 'agent_readonly',
  created_at: '2026-03-01T00:00:00Z',
  last_used_at: null,
  revoked_at: null,
}

export const demoTokenRole: TokenRole = {
  id: 2,
  name: 'agent_readonly',
  description: 'Read-only demo role',
}

export const demoReminder: ReminderRule = {
  id: 6,
  family_id: 1,
  baby_id: 7,
  kind: 'feed_gap',
  enabled: true,
  threshold_hours: 3,
  cadence_days: null,
  quiet_hours_start: null,
  quiet_hours_end: null,
  custom_title: null,
  custom_body: null,
  fire_at: null,
  last_fired_at: null,
}

export const demoRoutine: RoutineToday = {
  baby_id: 7,
  baby_name: 'Demo Baby',
  age_days: 40,
  age_band: '0_3',
  local_date: '2026-03-15',
  checked_count: 0,
  total_count: 1,
  items: [
    {
      key: 'tummy-once',
      category: 'motor',
      title: 'Demo tummy minute',
      body: 'Lie on a firm surface for a short invented session.',
      checked: false,
      media: [{ type: 'link', url: 'https://example.com/demo', label: 'Demo guide' }],
    },
  ],
}

export function wrappedReport(overrides: Partial<WrappedReport> = {}): WrappedReport {
  return {
    baby_id: 7,
    baby_name: 'Demo Baby',
    avatar_url: null,
    period_kind: 'year',
    year: 2026,
    range_start: '2026-01-01',
    range_end: '2026-12-15',
    total_events: 20,
    counts_by_kind: {},
    feeds_total: 10,
    diapers_total: 8,
    sleep_total: 2,
    sleep_duration_seconds: 3600,
    feed_left: 4,
    feed_right: 3,
    feed_bottle: 3,
    busiest_day: '2026-03-01',
    busiest_day_count: 5,
    busiest_hour: 2,
    night_events: 3,
    night_share: 0.15,
    feed_streak_days: 4,
    reporters: [
      { user_id: 1, display_name: 'Parent One', event_count: 12, share: 0.6 },
      { user_id: 2, display_name: 'Parent Two', event_count: 8, share: 0.4 },
    ],
    milestones: [{ id: 1, title: 'First smile', achieved_at: '2026-04-01', image_url: null }],
    photos: [],
    milestone_count: 1,
    media_count: 0,
    growth: {
      start_weight_kg: 4,
      end_weight_kg: 7,
      start_height_cm: 52,
      end_height_cm: 62,
      start_at: '2026-01-10',
      end_at: '2026-08-01',
    },
    enough_data: true,
    ...overrides,
  }
}

export const demoAdminUser: AdminUser = {
  id: 1,
  email: 'parent@example.com',
  display_name: 'Parent One',
  family_id: 1,
  family_name: 'Demo Family',
  role: 'parent',
  is_app_admin: true,
  disabled_at: null,
  created_at: '2026-01-01T00:00:00Z',
}

export const demoAdminFamily: AdminFamily = {
  id: 1,
  name: 'Demo Family',
  created_at: '2026-01-01T00:00:00Z',
  member_count: 1,
  baby_count: 1,
}

export const demoAdminRole: AdminRole = {
  id: 1,
  name: 'parent',
  description: 'Family parent',
  is_system: true,
  scope: 'membership',
  permissions: ['care:write'],
  member_count: 1,
}

export const demoPartnerAdminUser: AdminUser = {
  id: 2,
  email: 'partner@example.com',
  display_name: 'Parent Two',
  family_id: 1,
  family_name: 'Demo Family',
  role: 'parent',
  is_app_admin: false,
  disabled_at: null,
  created_at: '2026-01-02T00:00:00Z',
}

export const demoDisabledAdminUser: AdminUser = {
  id: 3,
  email: 'sitter@example.com',
  display_name: 'Sitter One',
  family_id: null,
  family_name: null,
  role: null,
  is_app_admin: false,
  disabled_at: '2026-03-01T00:00:00Z',
  created_at: '2026-02-01T00:00:00Z',
}

export const demoAdminFamilyTwo: AdminFamily = {
  id: 2,
  name: 'Sample Household',
  created_at: '2026-02-01T00:00:00Z',
  member_count: 0,
  baby_count: 0,
}

export const demoCustomRole: AdminRole = {
  id: 5,
  name: 'sitter',
  description: 'Short visits',
  is_system: false,
  scope: 'membership',
  permissions: ['care:write'],
  member_count: 0,
}

export const demoAppRole: AdminRole = {
  id: 6,
  name: 'app_admin',
  description: 'App admin',
  is_system: true,
  scope: 'app',
  permissions: ['app:admin'],
  member_count: 1,
}

export const demoTokenAdminRole: AdminRole = {
  id: 7,
  name: 'agent_readonly',
  description: 'Read-only agent',
  is_system: true,
  scope: 'token',
  permissions: ['care:read'],
  member_count: 0,
}

export const demoPermission: Permission = {
  code: 'care:write',
  description: 'Write care',
}

export const demoAppPermission: Permission = {
  code: 'app:admin',
  description: 'App admin',
}

export const demoAdminInvite: AdminInvite = {
  id: 4,
  family_id: 1,
  family_name: 'Demo Family',
  role: 'parent',
  email: 'invitee@example.com',
  status: 'pending',
  expires_at: '2026-04-01T00:00:00Z',
  accepted_at: null,
  created_at: '2026-03-01T00:00:00Z',
}

/** Days run oldest to newest; the window length follows `days`. */
export function demoAdminUsage(days = 30): AdminUsage {
  const series = Array.from({ length: days }, (_, index) => {
    const day = new Date(Date.UTC(2026, 2, 31 - (days - 1) + index))
    return { day: day.toISOString().slice(0, 10), count: index % 3 === 0 ? 4 : 1 }
  })
  return {
    privacy_note: 'Counts are instance-wide totals.',
    window_days: days,
    generated_at: '2026-03-31T12:00:00Z',
    families_count: 4,
    families_active_in_window: 3,
    users_count: 7,
    users_enabled: 6,
    users_disabled: 1,
    babies_count: 5,
    beta_requests_by_status: [
      { key: 'pending', count: 0 },
      { key: 'approved', count: 3 },
      { key: 'rejected', count: 1 },
      { key: 'waitlisted', count: 2 },
    ],
    invites_open: 2,
    invites_consumed: 5,
    care_events_in_window: series.reduce((sum, row) => sum + row.count, 0),
    care_events_by_kind: [
      { key: 'pee', count: 30 },
      { key: 'feed_left', count: 12 },
    ],
    care_events_by_day: series,
    growth_entries_in_window: 6,
    milestones_in_window: 2,
    media_in_window: 9,
    pump_sessions_in_window: 3,
    onboarding_completed: 3,
    pumping_enabled: 1,
    feed_logging_mix: [
      { key: 'timestamp', count: 3 },
      { key: 'timer', count: 1 },
    ],
    push_subscriptions_count: 4,
    reminders_enabled: 8,
    tokens_active: 2,
    tokens_revoked: 1,
    share_links_active: 1,
    tracks_count: 6,
    media_count: 42,
    media_bytes: 5_452_595,
  }
}
