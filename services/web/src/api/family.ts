import type { EmailStatus } from './admin'
import { api, formDataWithFile } from './httpRequestManager'
import {
  emitTransfer,
  transferProgress,
  type TransferRequestOptions,
} from '../lib/transferProgress'

export type FamilyInvite = {
  id: number
  email: string | null
  status: 'pending' | 'accepted' | 'expired'
  expires_at: string
  accepted_at: string | null
  created_at: string
  emailed_at?: string | null
}

export type FamilyInviteCreated = FamilyInvite & {
  token: string
  accept_path: string
  email_status: EmailStatus
}

export type FeedLoggingMode = 'timestamp' | 'timer'

export type FamilyPreferences = {
  quick_actions: string[]
  onboarding_complete: boolean
  feed_logging: FeedLoggingMode
  pumping_enabled: boolean
}

export type FamilyPreferencesPatch = {
  quick_actions?: string[]
  onboarding_complete?: boolean
  feed_logging?: FeedLoggingMode
  pumping_enabled?: boolean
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
  familyPreferences: () => api.get<FamilyPreferences>('/family/preferences'),
  patchFamilyPreferences: (body: FamilyPreferencesPatch) =>
    api.patch<FamilyPreferences>('/family/preferences', body),
  listInvites: () => api.get<FamilyInvite[]>('/family/invites'),
  createInvite: (email: string | null) =>
    api.post<FamilyInviteCreated>('/family/invites', { email }),
  revokeInvite: (inviteId: number) => api.delete<void>(`/family/invites/${inviteId}`),
  resendInvite: (inviteId: number) =>
    api.post<FamilyInviteCreated>(`/family/invites/${inviteId}/resend`),
  requestFamilyDeleteCode: (confirmName: string) =>
    api.post<{ required: boolean }>('/family/delete-code', { confirm_name: confirmName }),
  deleteFamilyData: (confirmName: string, code?: string) =>
    api.delete<void>('/family', {
      confirm_name: confirmName,
      ...(code ? { code } : {}),
    }),
  familyArchiveStatus: () => api.get<FamilyArchiveStatus>('/family/archive'),
  exportFamilyArchive: (options?: TransferRequestOptions) =>
    api.download('/family/archive/export', 'tummytime-family.zip', options),
  importFamilyArchive: async (
    file: File,
    confirmReplace: boolean,
    options?: TransferRequestOptions,
  ) => {
    emitTransfer(options?.onProgress, transferProgress('upload', 'preparing'))
    const form = await formDataWithFile('file', file)
    form.append('confirm_replace', confirmReplace ? 'true' : 'false')
    return api.post<FamilyArchiveImportResult>('/family/archive/import', form, options)
  },
  downloadMigrationTemplate: (options?: TransferRequestOptions) =>
    api.download('/family/migration/template', 'tummytime-migration-template.zip', options),
  importMigrationTemplate: async (file: File, options?: TransferRequestOptions) => {
    emitTransfer(options?.onProgress, transferProgress('upload', 'preparing'))
    const form = await formDataWithFile('file', file)
    return api.post<FamilyMigrationImportResult>('/family/migration/import', form, options)
  },
}
