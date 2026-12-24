import { api } from './httpRequestManager'

export type User = {
  id: number
  email: string
  display_name: string
  family_id: number | null
  family_name: string | null
  role: string | null
  registration_status: 'pending' | 'completed'
  preferences: Record<string, string | boolean | number | null>
  permissions: string[]
  is_app_admin: boolean
}

export type InvitePreview = {
  valid: boolean
  email: string | null
  email_bound: boolean
  expires_at: string
  family_name: string | null
}

export type LoginStrategy = {
  id: string
}

export const PASSWORD_LOGIN_STRATEGY = 'password'

export const authApi = {
  me: () => api.get<User | null>('/auth/me'),
  registrationOpen: () => api.get<{ open: boolean }>('/auth/registration-open'),
  requestBetaAccess: (body: {
    family_name: string
    email: string
    locale: 'en' | 'he'
    note?: string | null
  }) => api.post<{ status: 'received' }>('/auth/beta-requests', body),
  loginStrategies: () => api.get<{ strategies: LoginStrategy[] }>('/auth/login-strategies'),
  register: (body: {
    email: string
    password: string
    display_name: string
    family_name: string
    accept_terms: true
  }) => api.post<User>('/auth/register', { strategy: PASSWORD_LOGIN_STRATEGY, ...body }),
  login: (body: { email: string; password: string }) =>
    api.post<User>('/auth/login', {
      strategy: PASSWORD_LOGIN_STRATEGY,
      credentials: body,
    }),
  logout: () => api.post<{ status: string }>('/auth/logout'),
  confirmEmail: (code: string) => api.post<User>('/auth/email/confirm', { code }),
  resendEmailCode: () => api.post<{ status: string }>('/auth/email/resend'),
  acceptInvite: (body: {
    token: string
    email: string
    password: string
    display_name: string
    accept_terms: true
  }) => api.post<User>('/auth/accept-invite', { strategy: PASSWORD_LOGIN_STRATEGY, ...body }),
  previewInvite: (token: string) =>
    api.get<InvitePreview>(`/auth/invites/${encodeURIComponent(token)}`),
  joinWaitlist: (token: string) =>
    api.post<{ status: 'waitlisted' }>(`/auth/waitlist/${encodeURIComponent(token)}`),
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
    settings_advanced?: boolean
    welcome_seen?: boolean
    timezone_mode?: 'auto' | 'manual'
    timezone?: string | null
    detected_timezone?: string
  }) => api.patch<User>('/me/preferences', body),
}
