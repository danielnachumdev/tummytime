import { api, formDataWithFile } from './httpRequestManager'
import {
  emitTransfer,
  transferProgress,
  type TransferRequestOptions,
} from '../lib/transferProgress'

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
  emailed_at?: string | null
}

/** Outcome of emailing an invite or rejection; `no_email` when the invite has no address. */
export type EmailStatus = 'sent' | 'failed' | 'not_configured' | 'no_email'

export type AdminInviteCreated = AdminInvite & {
  token: string
  accept_path: string
  email_status: EmailStatus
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

export type BetaAccessRequest = {
  id: number
  family_name: string | null
  /** Requester's own name on requests made before the form asked for a family name. */
  display_name: string | null
  email: string
  locale: string
  note: string | null
  status: 'pending' | 'approved' | 'rejected' | 'waitlisted'
  family_id: number | null
  invite_id: number | null
  created_at: string
  reviewed_at: string | null
  waitlisted_at?: string | null
}

export type BetaAccessApproved = {
  request: BetaAccessRequest
  invite: AdminInviteCreated
}

export type BetaAccessRejected = {
  request: BetaAccessRequest
  email_status: EmailStatus
  waitlist_path: string
}

export type UsageCount = {
  key: string
  count: number
}

export type UsageDayCount = {
  day: string
  count: number
}

/** Instance-wide counts only; the API never returns names, emails, or per-family rows. */
export type AdminUsage = {
  privacy_note: string
  window_days: number
  generated_at: string
  families_count: number
  families_active_in_window: number
  users_count: number
  users_enabled: number
  users_disabled: number
  babies_count: number
  beta_requests_by_status: UsageCount[]
  invites_open: number
  invites_consumed: number
  care_events_in_window: number
  care_events_by_kind: UsageCount[]
  care_events_by_day: UsageDayCount[]
  growth_entries_in_window: number
  milestones_in_window: number
  media_in_window: number
  pump_sessions_in_window: number
  onboarding_completed: number
  pumping_enabled: number
  feed_logging_mix: UsageCount[]
  push_subscriptions_count: number
  reminders_enabled: number
  tokens_active: number
  tokens_revoked: number
  share_links_active: number
  tracks_count: number
  media_count: number
  media_bytes: number
}

export const adminApi = {
  usage: (days: number) => api.get<AdminUsage>(`/admin/usage?days=${days}`),

  listUsers: () => api.get<AdminUser[]>('/admin/users'),
  setUserRole: (userId: number, role: string) =>
    api.patch<AdminUser>(`/admin/users/${userId}/role`, { role }),
  moveUser: (userId: number, familyId: number, role?: string) =>
    api.post<AdminUser>(`/admin/users/${userId}/move`, {
      family_id: familyId,
      role: role ?? null,
    }),
  setAppAdmin: (userId: number, isAppAdmin: boolean) =>
    api.patch<AdminUser>(`/admin/users/${userId}/app-admin`, { is_app_admin: isAppAdmin }),
  disableUser: (userId: number) => api.post<AdminUser>(`/admin/users/${userId}/disable`),
  enableUser: (userId: number) => api.post<AdminUser>(`/admin/users/${userId}/enable`),
  removeFromFamily: (userId: number) => api.delete<AdminUser>(`/admin/users/${userId}/membership`),

  listFamilies: () => api.get<AdminFamily[]>('/admin/families'),
  createFamily: (name: string) => api.post<AdminFamily>('/admin/families', { name }),
  renameFamily: (familyId: number, name: string) =>
    api.patch<AdminFamily>(`/admin/families/${familyId}`, { name }),
  deleteFamily: (familyId: number, confirmName: string) =>
    api.delete<void>(`/admin/families/${familyId}`, { confirm_name: confirmName }),

  listInvites: () => api.get<AdminInvite[]>('/admin/invites'),
  createInvite: (body: { family_id: number; role: string; email: string | null }) =>
    api.post<AdminInviteCreated>('/admin/invites', body),
  createFamilyInvite: (body: { family_name: string; email: string | null }) =>
    api.post<AdminInviteCreated>('/admin/invites/new-family', body),
  revokeInvite: (inviteId: number) => api.delete<void>(`/admin/invites/${inviteId}`),
  resendInvite: (inviteId: number) =>
    api.post<AdminInviteCreated>(`/admin/invites/${inviteId}/resend`),

  listBetaRequests: () => api.get<BetaAccessRequest[]>('/admin/beta-requests'),
  approveBetaRequest: (requestId: number, familyName?: string) =>
    api.post<BetaAccessApproved>(`/admin/beta-requests/${requestId}/approve`, {
      family_name: familyName ?? null,
    }),
  rejectBetaRequest: (requestId: number) =>
    api.post<BetaAccessRejected>(`/admin/beta-requests/${requestId}/reject`),

  listPermissions: () => api.get<Permission[]>('/admin/permissions'),
  listRoles: () => api.get<AdminRole[]>('/admin/roles'),
  createRole: (body: AdminRoleInput) => api.post<AdminRole>('/admin/roles', body),
  updateRole: (roleId: number, body: Partial<AdminRoleInput>) =>
    api.patch<AdminRole>(`/admin/roles/${roleId}`, body),
  deleteRole: (roleId: number) => api.delete<void>(`/admin/roles/${roleId}`),

  exportBackup: (options?: TransferRequestOptions) =>
    api.download('/admin/backup/export', 'tummytime-backup.zip', options),
  importBackup: async (file: File, options?: TransferRequestOptions) => {
    emitTransfer(options?.onProgress, transferProgress('upload', 'preparing'))
    const form = await formDataWithFile('file', file)
    return api.post<{
      status: string
      format_version: number
      created_at: string
      app_version: string
      message: string
    }>('/admin/backup/import', form, options)
  },
}
