import { request } from './http'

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
  me: () => request<User | null>('/api/v1/auth/me'),
  registrationOpen: () =>
    request<{ open: boolean }>('/api/v1/auth/registration-open'),
  loginStrategies: () =>
    request<{ strategies: LoginStrategy[] }>('/api/v1/auth/login-strategies'),
  register: (body: {
    email: string
    password: string
    display_name: string
    family_name: string
  }) =>
    request<User>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ strategy: PASSWORD_LOGIN_STRATEGY, ...body }),
    }),
  login: (body: { email: string; password: string }) =>
    request<User>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        strategy: PASSWORD_LOGIN_STRATEGY,
        credentials: body,
      }),
    }),
  logout: () => request<{ status: string }>('/api/v1/auth/logout', { method: 'POST' }),
  acceptInvite: (body: {
    token: string
    email: string
    password: string
    display_name: string
  }) =>
    request<User>('/api/v1/auth/accept-invite', {
      method: 'POST',
      body: JSON.stringify({ strategy: PASSWORD_LOGIN_STRATEGY, ...body }),
    }),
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
}
