import { request } from './http'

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
    request<ApiToken[]>(`/api/v1/tokens?include_revoked=${includeRevoked}`),
  listAssignableRoles: () => request<TokenRole[]>('/api/v1/tokens/roles'),
  createToken: (body: { name: string; role_id?: number | null }) =>
    request<ApiTokenCreated>('/api/v1/tokens', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  revokeToken: (id: number) =>
    request<ApiToken>(`/api/v1/tokens/${id}/revoke`, { method: 'POST' }),
}
