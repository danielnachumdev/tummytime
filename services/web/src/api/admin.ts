import { downloadAttachment, formDataWithFile, request } from './http'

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

export const adminApi = {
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

  exportBackup: () => downloadAttachment('/api/v1/admin/backup/export', 'tummytime-backup.zip'),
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
}
