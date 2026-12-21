import { api, formDataWithFile } from './httpRequestManager'

export type FamilyInvite = {
  id: number
  email: string | null
  status: 'pending' | 'accepted' | 'expired'
  expires_at: string
  accepted_at: string | null
  created_at: string
}

export type FamilyInviteCreated = FamilyInvite & {
  token: string
  accept_path: string
}

export type FamilyArchiveStatus = {
  has_records: boolean
}

export type FamilyArchiveImportResult = {
  status: string
  format_version: number
  created_at: string
  app_version: string
  family_name: string
  replaced: boolean
}

export type FamilyMigrationImportResult = {
  status: string
  babies_created: number
  care_events_created: number
  measurements_created: number
  milestones_created: number
  pump_sessions_created: number
}

export const familyApi = {
  listInvites: () => api.get<FamilyInvite[]>('/family/invites'),
  createInvite: (email: string | null) =>
    api.post<FamilyInviteCreated>('/family/invites', { email }),
  revokeInvite: (inviteId: number) => api.delete<void>(`/family/invites/${inviteId}`),
  requestFamilyDeleteCode: (confirmName: string) =>
    api.post<{ required: boolean }>('/family/delete-code', { confirm_name: confirmName }),
  deleteFamilyData: (confirmName: string, code?: string) =>
    api.delete<void>('/family', {
      confirm_name: confirmName,
      ...(code ? { code } : {}),
    }),
  familyArchiveStatus: () => api.get<FamilyArchiveStatus>('/family/archive'),
  exportFamilyArchive: () => api.download('/family/archive/export', 'tummytime-family.zip'),
  importFamilyArchive: async (file: File, confirmReplace: boolean) => {
    const form = await formDataWithFile('file', file)
    form.append('confirm_replace', confirmReplace ? 'true' : 'false')
    return api.post<FamilyArchiveImportResult>('/family/archive/import', form)
  },
  downloadMigrationTemplate: () =>
    api.download('/family/migration/template', 'tummytime-migration-template.zip'),
  importMigrationTemplate: async (file: File) => {
    const form = await formDataWithFile('file', file)
    return api.post<FamilyMigrationImportResult>('/family/migration/import', form)
  },
}
