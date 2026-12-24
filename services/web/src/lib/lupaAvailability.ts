import type { LupaStatus } from '../api'

/** True when the Lupa MCP connector can be started or used. */
export function lupaConnectorAvailable(
  lupa: Pick<LupaStatus, 'oauth_available' | 'availability'> | null | undefined,
): boolean {
  if (lupa == null) return true
  return lupa.oauth_available !== false && lupa.availability !== 'tbd' && lupa.availability !== 'localhost_only'
}

/** True when the deployment's public host is not localhost. */
export function lupaLocalhostOnly(
  lupa: Pick<LupaStatus, 'availability'> | null | undefined,
): boolean {
  return lupa?.availability === 'localhost_only'
}
