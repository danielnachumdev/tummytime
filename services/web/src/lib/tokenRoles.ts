import type { i18n as I18n, TFunction } from 'i18next'

/** Locale key for a mintable role name, or null for the undownscoped “full” option. */
export function tokenRoleDescKey(roleName: string | null | undefined): string {
  if (!roleName) return 'tokensRoleDescFull'
  return `tokensRoleDesc_${roleName}`
}

/**
 * Human-readable explanation for a token role.
 * Prefers i18n copy for known roles; falls back to API description when present.
 */
export function tokenRoleDescription(
  t: TFunction,
  i18n: I18n,
  roleName: string | null | undefined,
  apiDescription?: string | null,
): string {
  const key = tokenRoleDescKey(roleName)
  if (i18n.exists(key)) return t(key)
  const fromApi = apiDescription?.trim()
  if (fromApi) return fromApi
  if (roleName) return t('tokensRoleDescUnknown', { name: roleName })
  return t('tokensRoleDescFull')
}
