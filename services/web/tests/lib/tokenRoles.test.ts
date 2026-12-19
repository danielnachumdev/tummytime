import { describe, expect, it } from 'vitest'
import type { i18n as I18n } from 'i18next'
import { tokenRoleDescKey, tokenRoleDescription } from '../../src/lib/tokenRoles'
import { tStub } from '../helpers/tFunction'

function i18nWith(keys: string[]): I18n {
  return {
    exists: (key: string) => keys.includes(key),
  } as I18n
}

describe('token role copy', () => {
  it('maps null roles to the full-access key', () => {
    expect(tokenRoleDescKey(null)).toBe('tokensRoleDescFull')
    expect(tokenRoleDescKey(undefined)).toBe('tokensRoleDescFull')
    expect(tokenRoleDescKey('')).toBe('tokensRoleDescFull')
    expect(tokenRoleDescKey('agent_care')).toBe('tokensRoleDesc_agent_care')
  })

  it('prefers i18n, then API text, then unknown/full fallbacks', () => {
    const known = i18nWith(['tokensRoleDesc_agent_readonly'])
    expect(tokenRoleDescription(tStub, known, 'agent_readonly', 'API copy')).toBe(
      'tokensRoleDesc_agent_readonly',
    )

    const missing = i18nWith([])
    expect(tokenRoleDescription(tStub, missing, 'custom_role', '  Family notes  ')).toBe(
      'Family notes',
    )
    expect(tokenRoleDescription(tStub, missing, 'custom_role', '   ')).toContain(
      'tokensRoleDescUnknown',
    )
    expect(tokenRoleDescription(tStub, missing, null, null)).toBe('tokensRoleDescFull')
  })
})
