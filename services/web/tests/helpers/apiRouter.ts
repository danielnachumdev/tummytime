import { jsonResponse, stubFetch, type FetchMock } from './fetchMock'
import {
  catalogRow,
  demoAdminFamily,
  demoAdminUsage,
  demoAdminFamilyTwo,
  demoAdminInvite,
  demoAdminRole,
  demoAdminUser,
  demoBaby,
  demoEvent,
  demoMeasurement,
  demoMilestone,
  demoCustomRole,
  demoPermission,
  demoReminder,
  demoRoutine,
  demoTip,
  demoToken,
  demoTokenRole,
  demoTrack,
  demoUser,
  emptyStats,
  wrappedReport,
} from './fixtures'
import type { User } from '../../src/api'

function withDetectedZone(user: User | null): User | null {
  if (!user) return user
  const detected =
    typeof user.preferences?.detected_timezone === 'string'
      ? user.preferences.detected_timezone
      : Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  const mode = user.preferences?.timezone_mode === 'manual' ? 'manual' : 'auto'
  const override = typeof user.preferences?.timezone === 'string' ? user.preferences.timezone : null
  return {
    ...user,
    preferences: {
      timezone_mode: mode,
      detected_timezone: detected,
      effective_timezone: mode === 'manual' && override ? override : detected,
      ...user.preferences,
    },
  }
}

export type ApiOverride = (
  url: string,
  init?: RequestInit,
) => Response | Promise<Response> | undefined

function pathOf(url: string): string {
  try {
    const parsed = new URL(url, 'http://localhost')
    return `${parsed.pathname}${parsed.search}`
  } catch {
    return url
  }
}

function methodOf(init?: RequestInit): string {
  return (init?.method ?? 'GET').toUpperCase()
}

export function stubFamilyApi(
  options: {
    user?: User | null
    babies?: typeof demoBaby[]
    override?: ApiOverride
  } = {},
): FetchMock {
  const user = withDetectedZone(options.user === undefined ? demoUser : options.user)
  const babies = options.babies ?? [demoBaby]
  return stubFetch((rawUrl, init) => {
    const custom = options.override?.(rawUrl, init)
    if (custom) return custom
    const url = pathOf(rawUrl)
    const method = methodOf(init)

    if (url === '/api/v1/auth/me') return jsonResponse(user)
    if (url === '/api/v1/auth/registration-open') return jsonResponse({ open: true })
    if (url === '/api/v1/auth/beta-requests' && method === 'POST') {
      return jsonResponse({ status: 'received' })
    }
    if (url === '/api/v1/family/preferences' && method === 'GET') {
      return jsonResponse({
        quick_actions: [
          'feed_left',
          'feed_right',
          'feed_bottle',
          'pee',
          'poop',
          'sleep',
          'wakeup',
          'tummytime',
        ],
        onboarding_complete: true,
        feed_logging: 'timestamp',
        pumping_enabled: false,
      })
    }
    if (url === '/api/v1/family/preferences' && method === 'PATCH') {
      const body = init?.body
        ? (JSON.parse(String(init.body)) as {
            quick_actions?: string[]
            onboarding_complete?: boolean
            feed_logging?: 'timestamp' | 'timer'
            pumping_enabled?: boolean
          })
        : {}
      return jsonResponse({
        quick_actions: body.quick_actions ?? [
          'feed_left',
          'feed_right',
          'feed_bottle',
          'pee',
          'poop',
          'sleep',
          'wakeup',
          'tummytime',
        ],
        onboarding_complete: body.onboarding_complete ?? true,
        feed_logging: body.feed_logging ?? 'timestamp',
        pumping_enabled: body.pumping_enabled ?? false,
      })
    }
    if (url === '/api/v1/family/archive' && method === 'GET') {
      return jsonResponse({ has_records: babies.length > 0 })
    }
    if (url === '/api/v1/family/archive/export') {
      return new Response(new Blob(['zip'], { type: 'application/zip' }), {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': 'attachment; filename="tummytime-family.zip"',
        },
      })
    }
    if (url === '/api/v1/family/archive/import' && method === 'POST') {
      return jsonResponse({
        status: 'ok',
        format_version: 1,
        created_at: '2026-03-01T00:00:00Z',
        app_version: '0.1.15',
        family_name: 'Demo Family',
        replaced: babies.length > 0,
      })
    }
    if (url === '/api/v1/family/migration/template') {
      return new Response(new Blob(['zip'], { type: 'application/zip' }), {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': 'attachment; filename="tummytime-migration-template.zip"',
        },
      })
    }
    if (url === '/api/v1/family/migration/import' && method === 'POST') {
      return jsonResponse({
        status: 'ok',
        babies_created: 1,
        care_events_created: 1,
        measurements_created: 1,
        milestones_created: 1,
        pump_sessions_created: 1,
      })
    }
    if (url === '/api/v1/family/invites' && method === 'GET') return jsonResponse([])
    if (url === '/api/v1/family/invites' && method === 'POST') {
      return jsonResponse(
        {
          id: 11,
          email: 'partner@example.com',
          status: 'pending',
          expires_at: '2026-04-01T00:00:00Z',
          accepted_at: null,
          created_at: '2026-03-01T00:00:00Z',
          token: 'family-invite-token',
          accept_path: '/invite/family-invite-token',
          email_status: 'sent',
          emailed_at: '2026-03-01T00:00:00Z',
        },
        { status: 201 },
      )
    }
    if (/^\/api\/v1\/family\/invites\/\d+\/resend$/.test(url) && method === 'POST') {
      return jsonResponse({
        id: Number(url.split('/')[5]),
        email: 'partner@example.com',
        status: 'pending',
        expires_at: '2026-04-01T00:00:00Z',
        accepted_at: null,
        created_at: '2026-03-01T00:00:00Z',
        emailed_at: '2026-03-02T00:00:00Z',
        token: 'family-resent-token',
        accept_path: '/invite/family-resent-token',
        email_status: 'sent',
      })
    }
    if (/^\/api\/v1\/auth\/waitlist\/.+$/.test(url) && method === 'POST') {
      return jsonResponse({ status: 'waitlisted' })
    }
    if (/^\/api\/v1\/family\/invites\/\d+$/.test(url) && method === 'DELETE') {
      return new Response(null, { status: 204 })
    }
    if (url === '/api/v1/auth/login-strategies') {
      return jsonResponse({ strategies: [{ id: 'password' }] })
    }
    if (url === '/api/v1/auth/login' || url === '/api/v1/auth/register' || url === '/api/v1/auth/accept-invite') {
      return jsonResponse(user ?? withDetectedZone(demoUser))
    }
    if (url === '/api/v1/auth/logout') return jsonResponse({ status: 'ok' })
    if (url === '/api/v1/auth/email/confirm' && method === 'POST') {
      return jsonResponse({ ...(user ?? demoUser), registration_status: 'completed' })
    }
    if (url === '/api/v1/auth/email/resend' && method === 'POST') {
      return jsonResponse({ status: 'sent' })
    }
    if (url === '/api/v1/family/delete-code' && method === 'POST') {
      return jsonResponse({ required: false })
    }
    if (url.startsWith('/api/v1/auth/invites/')) {
      return jsonResponse({
        valid: true,
        email: 'invitee@example.com',
        email_bound: true,
        expires_at: '2026-04-01T00:00:00Z',
        family_name: 'Demo Family',
      })
    }
    if (url === '/api/v1/me/preferences' && method === 'PATCH') {
      const base = user ?? demoUser
      const patch = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {}
      const preferences: User['preferences'] = { ...base.preferences, locale: 'en', ...patch }
      const mode = preferences.timezone_mode === 'manual' ? 'manual' : 'auto'
      const override = typeof preferences.timezone === 'string' ? preferences.timezone : null
      const detected =
        typeof preferences.detected_timezone === 'string' ? preferences.detected_timezone : null
      preferences.timezone_mode = mode
      preferences.effective_timezone = mode === 'manual' && override ? override : detected || 'UTC'
      return jsonResponse({
        ...base,
        preferences,
      })
    }
    if (url === '/api/v1/babies' && method === 'GET') return jsonResponse(babies)
    if (url === '/api/v1/babies' && method === 'POST') return jsonResponse(demoBaby, { status: 201 })
    if (/^\/api\/v1\/babies\/\d+$/.test(url)) return jsonResponse(demoBaby)
    if (url.includes('/stats')) return jsonResponse(emptyStats)
    if (url.includes('/tummytime-timer') && !url.endsWith('/start') && !url.endsWith('/stop')) {
      return jsonResponse({ timer: null })
    }
    if (
      url.includes('/sleep-timer') &&
      !url.endsWith('/start') &&
      !url.endsWith('/stop') &&
      !url.endsWith('/cancel')
    ) {
      return jsonResponse({ timer: null })
    }
    if (
      url.includes('/feed-timer') &&
      !url.endsWith('/start') &&
      !url.endsWith('/stop') &&
      !url.endsWith('/cancel')
    ) {
      return jsonResponse({ timer: null })
    }
    if (url.includes('/events/export.csv')) {
      return new Response('id,kind\n11,pee\n', {
        status: 200,
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': 'attachment; filename="demo-care.csv"',
        },
      })
    }
    if (url.includes('/events/import') && method === 'POST') {
      return jsonResponse({ created: 1, skipped: 0, errors: [] })
    }
    if (url.includes('/events') && method === 'GET' && !url.includes('export') && !url.includes('import')) {
      return jsonResponse([demoEvent])
    }
    if (url.endsWith('/events') && method === 'POST') return jsonResponse(demoEvent)
    if (url.includes('/events/') && method === 'DELETE') return jsonResponse({ status: 'deleted' })
    if (url.includes('/events/') && method === 'PATCH') return jsonResponse(demoEvent)
    if (url === '/api/v1/pump-sessions' && method === 'GET') return jsonResponse([])
    if (url === '/api/v1/pump-sessions' && method === 'POST') {
      return jsonResponse({
        id: 21,
        family_id: 1,
        recorded_at: '2026-03-03T07:15:00Z',
        start_side: 'left',
        left_duration_seconds: 600,
        right_duration_seconds: null,
        total_duration_seconds: 600,
        left_amount_ml: 40,
        right_amount_ml: null,
        total_amount_ml: 40,
        notes: 'Demo pump',
        reporter_user_id: 1,
        reporter_display_name: 'Parent One',
      })
    }
    if (/^\/api\/v1\/pump-sessions\/\d+$/.test(url) && method === 'PATCH') {
      return jsonResponse({
        id: 21,
        family_id: 1,
        recorded_at: '2026-03-03T07:15:00Z',
        start_side: 'left',
        left_duration_seconds: 600,
        right_duration_seconds: null,
        total_duration_seconds: 600,
        left_amount_ml: 40,
        right_amount_ml: null,
        total_amount_ml: 40,
        notes: 'Demo pump',
        reporter_user_id: 1,
        reporter_display_name: 'Parent One',
      })
    }
    if (/^\/api\/v1\/pump-sessions\/\d+$/.test(url) && method === 'DELETE') {
      return jsonResponse({ status: 'deleted' })
    }
    if (url === '/api/v1/me/nudges') return jsonResponse({ nudges: [] })
    if (url.includes('/tips/today')) return jsonResponse(demoTip)
    if (url.includes('/tips')) return jsonResponse([demoTip])
    if (url.includes('/measurements') && method === 'GET') return jsonResponse([demoMeasurement])
    if (url.includes('/measurements') && method === 'POST') return jsonResponse(demoMeasurement)
    if (url.includes('/measurements/') && method === 'PATCH') return jsonResponse(demoMeasurement)
    if (url.includes('/measurements/') && method === 'DELETE') return jsonResponse({ status: 'deleted' })
    if (url.includes('/media/reorder') && method === 'PUT') return jsonResponse(demoMilestone)
    if (url.includes('/media/') && method === 'DELETE') return jsonResponse({ status: 'deleted' })
    if (url.includes('/media/') && method === 'PATCH') return jsonResponse(demoMilestone.media[0])
    if (url.includes('/milestones') && method === 'GET' && !url.includes('/media')) {
      return jsonResponse([demoMilestone])
    }
    if (url.includes('/milestones/') && method === 'PATCH') return jsonResponse(demoMilestone)
    if (url === '/api/v1/milestone-catalog' || url === '/api/v1/memory-catalog') {
      return jsonResponse([catalogRow])
    }
    if (url === '/api/v1/reminders' && method === 'GET') return jsonResponse([demoReminder])
    if (url === '/api/v1/reminders' && method === 'POST') return jsonResponse(demoReminder)
    if (url.startsWith('/api/v1/reminders/') && method === 'PATCH') return jsonResponse(demoReminder)
    if (url.startsWith('/api/v1/reminders/') && method === 'DELETE') return jsonResponse({ status: 'ok' })
    if (url === '/api/v1/lupa/status') {
      return jsonResponse({ connected: false, oauth_available: true, availability: 'available' })
    }
    if (url === '/api/v1/lupa/oauth/start') {
      return jsonResponse({ authorize_url: 'https://example.com/lupa', redirect_uri: 'https://example.com/cb' })
    }
    if (url === '/api/v1/lupa/oauth/disconnect') return jsonResponse({ status: 'ok' })
    if (url === '/api/v1/site-info') {
      return jsonResponse({ operator_name: null, contact_email: null })
    }
    if (url === '/api/v1/version') {
      return jsonResponse({
        version: '0.1.15',
        latest_version: null,
        update_available: false,
        release_url: null,
        terms_version: '1',
      })
    }
    if (url === '/api/v1/tracks' && method === 'GET') return jsonResponse([demoTrack])
    if (url === '/api/v1/tracks/external' && method === 'POST') return jsonResponse(demoTrack)
    if (url === '/api/v1/tracks/upload' && method === 'POST') {
      return jsonResponse({
        ...demoTrack,
        id: 8,
        title: 'Demo upload',
        source: 'upload',
        external_url: null,
        play_url: '/tracks/8.mp3',
      })
    }
    if (url.startsWith('/api/v1/tracks/') && method === 'DELETE') return jsonResponse({ status: 'ok' })
    if (url.startsWith('/api/v1/tokens') && url.includes('include_revoked')) return jsonResponse([demoToken])
    if (url === '/api/v1/tokens/roles') return jsonResponse([demoTokenRole])
    if (url === '/api/v1/tokens' && method === 'POST') {
      return jsonResponse({ ...demoToken, token: 'tt_demo_secret' })
    }
    if (url.includes('/tokens/') && url.endsWith('/revoke')) {
      return jsonResponse({ ...demoToken, revoked_at: '2026-03-16T00:00:00Z' })
    }
    if (url.includes('/album/export-options')) {
      return jsonResponse([
        {
          type_id: 'share',
          label: 'Share',
          kind: 'link',
          requires_lupa_oauth: false,
          requires_pages: true,
        },
        {
          type_id: 'epb',
          label: 'Classic',
          kind: 'file',
          requires_lupa_oauth: false,
          requires_pages: true,
        },
      ])
    }
    if (url.includes('/album/shares') && method === 'GET') return jsonResponse([])
    if (url.includes('/album/shares/') && url.endsWith('/revoke') && method === 'POST') {
      return jsonResponse({
        id: 9,
        baby_id: 7,
        name: 'Demo guests',
        token_prefix: 'demo',
        expires_at: null,
        revoked_at: '2026-03-02T00:00:00Z',
        created_at: '2026-03-01T00:00:00Z',
        active: false,
      })
    }
    if (url.includes('/album/shares') && method === 'POST') {
      return jsonResponse(
        {
          id: 9,
          baby_id: 7,
          name: 'Demo guests',
          token_prefix: 'demo',
          expires_at: null,
          revoked_at: null,
          created_at: '2026-03-01T00:00:00Z',
          active: true,
          token: 'demo-share-token',
          share_path: '/share/album/demo-share-token',
        },
        { status: 201 },
      )
    }
    if (url.includes('/album/shares/') && method === 'DELETE') return jsonResponse({ status: 'ok' })
    if (url.includes('/routine/today') && method === 'GET') return jsonResponse(demoRoutine)
    if (url.includes('/routine/today/') && method === 'POST') {
      return jsonResponse({ ...demoRoutine.items[0], checked: true })
    }
    if (/\/celebrations\/[^/?]+\/shares/.test(url) && method === 'GET') {
      return jsonResponse([])
    }
    if (/\/celebrations\/[^/?]+\/shares$/.test(url.split('?')[0] ?? url) && method === 'POST') {
      return jsonResponse(
        {
          id: 11,
          baby_id: 7,
          kind: 'celebration',
          resource_key: 'week1',
          name: 'Demo guests',
          token_prefix: 'demo',
          expires_at: null,
          revoked_at: null,
          created_at: '2026-03-01T00:00:00Z',
          active: true,
          token: 'demo-celebration-token',
          share_path: '/share/celebration/demo-celebration-token',
        },
        { status: 201 },
      )
    }
    if (/\/celebrations\/[^/?]+\/wrapped/.test(url)) {
      return jsonResponse(wrappedReport({ period_kind: 'range', year: null }))
    }
    if (/\/babies\/\d+\/celebrations(?:\?|$)/.test(url) && method === 'GET') {
      return jsonResponse([])
    }
    if (url.includes('/wrapped')) return jsonResponse(wrappedReport())
    if (url.startsWith('/api/v1/public/celebration-shares/')) {
      return jsonResponse({
        share_name: 'Demo celebration',
        celebration_key: 'week1',
        report: wrappedReport({ period_kind: 'range', year: null, enough_data: true }),
      })
    }
    if (url.startsWith('/api/v1/public/album-shares/')) {
      return jsonResponse({
        share_name: 'Demo share',
        baby: {
          id: demoBaby.id,
          name: demoBaby.name,
          name_en: demoBaby.name_en,
          name_he: demoBaby.name_he,
          birth_date: demoBaby.birth_date,
          sex: demoBaby.sex,
          avatar_url: demoBaby.avatar_url,
        },
        milestones: [demoMilestone],
      })
    }
    if (url.startsWith('/api/v1/admin/usage')) {
      const days = Number(new URL(url, 'http://localhost').searchParams.get('days') ?? 30)
      return jsonResponse(demoAdminUsage(days))
    }
    if (url === '/api/v1/admin/users') return jsonResponse([demoAdminUser])
    if (url === '/api/v1/admin/families' && method === 'GET') return jsonResponse([demoAdminFamily])
    if (url === '/api/v1/admin/families' && method === 'POST') {
      return jsonResponse({ ...demoAdminFamily, id: 2, name: 'Second Family' }, { status: 201 })
    }
    if (/^\/api\/v1\/admin\/families\/\d+$/.test(url) && method === 'PATCH') {
      return jsonResponse({ ...demoAdminFamilyTwo, name: 'Renamed Household' })
    }
    if (/^\/api\/v1\/admin\/families\/\d+$/.test(url) && method === 'DELETE') {
      return jsonResponse({ status: 'ok' })
    }
    if (url === '/api/v1/admin/roles' && method === 'GET') return jsonResponse([demoAdminRole])
    if (url === '/api/v1/admin/roles' && method === 'POST') {
      return jsonResponse({ ...demoCustomRole, id: 8, name: 'night_shift' }, { status: 201 })
    }
    if (/^\/api\/v1\/admin\/roles\/\d+$/.test(url) && method === 'PATCH') {
      return jsonResponse({ ...demoCustomRole, description: 'Updated visits' })
    }
    if (/^\/api\/v1\/admin\/roles\/\d+$/.test(url) && method === 'DELETE') {
      return jsonResponse({ status: 'ok' })
    }
    if (url === '/api/v1/admin/permissions') return jsonResponse([demoPermission])
    if (url === '/api/v1/admin/invites' && method === 'GET') return jsonResponse([demoAdminInvite])
    if (url === '/api/v1/admin/invites' && method === 'POST') {
      return jsonResponse({
        ...demoAdminInvite,
        token: 'demo-invite-token',
        accept_path: '/invite/demo-invite-token',
        email_status: 'sent',
      })
    }
    if (url === '/api/v1/admin/invites/new-family' && method === 'POST') {
      return jsonResponse({
        ...demoAdminInvite,
        family_id: 3,
        family_name: 'New Household',
        email: null,
        token: 'new-family-token',
        accept_path: '/invite/new-family-token',
        email_status: 'no_email',
      })
    }
    if (url === '/api/v1/admin/beta-requests' && method === 'GET') return jsonResponse([])
    if (/^\/api\/v1\/admin\/beta-requests\/\d+\/approve$/.test(url) && method === 'POST') {
      return jsonResponse({
        request: {
          id: 1,
          family_name: 'The Demo family',
          display_name: null,
          email: 'alex@example.com',
          locale: 'en',
          note: null,
          status: 'approved',
          family_id: 3,
          invite_id: 12,
          created_at: '2026-03-01T00:00:00Z',
          reviewed_at: '2026-03-02T00:00:00Z',
        },
        invite: {
          ...demoAdminInvite,
          id: 12,
          family_id: 3,
          family_name: 'The Demo family',
          email: 'alex@example.com',
          token: 'beta-invite-token',
          accept_path: '/invite/beta-invite-token',
          email_status: 'sent',
          emailed_at: '2026-03-02T00:00:00Z',
        },
      })
    }
    if (/^\/api\/v1\/admin\/beta-requests\/\d+\/reject$/.test(url) && method === 'POST') {
      return jsonResponse({
        request: {
          id: 1,
          family_name: 'The Demo family',
          display_name: null,
          email: 'alex@example.com',
          locale: 'en',
          note: null,
          status: 'rejected',
          family_id: null,
          invite_id: null,
          created_at: '2026-03-01T00:00:00Z',
          reviewed_at: '2026-03-02T00:00:00Z',
        },
        email_status: 'not_configured',
        waitlist_path: '/waitlist/demo-waitlist-token',
      })
    }
    if (/^\/api\/v1\/admin\/invites\/\d+\/resend$/.test(url) && method === 'POST') {
      return jsonResponse({
        ...demoAdminInvite,
        id: Number(url.split('/')[5]),
        email: 'alex@example.com',
        token: 'resent-invite-token',
        accept_path: '/invite/resent-invite-token',
        email_status: 'sent',
        emailed_at: '2026-03-03T00:00:00Z',
      })
    }
    if (url.startsWith('/api/v1/admin/invites/') && method === 'DELETE') {
      return jsonResponse({ status: 'ok' })
    }
    if (url.startsWith('/api/v1/admin/backup/export')) {
      return new Response('zip', {
        status: 200,
        headers: { 'Content-Disposition': 'attachment; filename="tummytime-backup.zip"' },
      })
    }
    if (url.startsWith('/api/v1/admin/backup/import') && method === 'POST') {
      return jsonResponse({
        status: 'ok',
        format_version: 1,
        created_at: '2026-03-01T00:00:00Z',
        app_version: '0.1.15',
        message: 'Backup restored',
      })
    }
    if (url.startsWith('/api/v1/admin/')) return jsonResponse(demoAdminUser)

    return jsonResponse({ detail: `unhandled ${method} ${url}` }, { status: 404, statusText: 'Not Found' })
  })
}
