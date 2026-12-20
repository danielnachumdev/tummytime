import { api, formDataWithFile } from './httpRequestManager'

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
  revokeInvite: (inviteId: number) => api.delete<void>(`/admin/invites/${inviteId}`),

  listPermissions: () => api.get<Permission[]>('/admin/permissions'),
  listRoles: () => api.get<AdminRole[]>('/admin/roles'),
  createRole: (body: AdminRoleInput) => api.post<AdminRole>('/admin/roles', body),
  updateRole: (roleId: number, body: Partial<AdminRoleInput>) =>
    api.patch<AdminRole>(`/admin/roles/${roleId}`, body),
  deleteRole: (roleId: number) => api.delete<void>(`/admin/roles/${roleId}`),

  exportBackup: () => api.download('/admin/backup/export', 'tummytime-backup.zip'),
  importBackup: async (file: File) => {
    const form = await formDataWithFile('file', file)
    return api.post<{
      status: string
      format_version: number
      created_at: string
      app_version: string
      message: string
    }>('/admin/backup/import', form)
  },
}
