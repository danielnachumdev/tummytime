import { api } from './httpRequestManager'

export type TokenRole = {
  id: number
  name: string
  description: string
}

export type ApiToken = {
  id: number
  name: string
  role_id: number | null
  role_name: string | null
  created_at: string
  last_used_at: string | null
  revoked_at: string | null
}

export type ApiTokenCreated = ApiToken & {
  token: string
}

export const tokensApi = {
  listTokens: (includeRevoked = false) =>
    api.get<ApiToken[]>(`/tokens?include_revoked=${includeRevoked}`),
  listAssignableRoles: () => api.get<TokenRole[]>('/tokens/roles'),
  createToken: (body: { name: string; role_id?: number | null }) =>
    api.post<ApiTokenCreated>('/tokens', body),
  revokeToken: (id: number) => api.post<ApiToken>(`/tokens/${id}/revoke`),
}
