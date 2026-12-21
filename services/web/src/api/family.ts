import { api } from './httpRequestManager'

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

export const familyApi = {
  listInvites: () => api.get<FamilyInvite[]>('/family/invites'),
  createInvite: (email: string | null) =>
    api.post<FamilyInviteCreated>('/family/invites', { email }),
  revokeInvite: (inviteId: number) => api.delete<void>(`/family/invites/${inviteId}`),
  deleteFamilyData: (confirmName: string) =>
    api.delete<void>('/family', { confirm_name: confirmName }),
}
