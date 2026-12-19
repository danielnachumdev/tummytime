import { describe, expect, it } from 'vitest'
import {
  appVersionLabelParts,
  hasUsableVersion,
  showVersionUpgrade,
} from '../../src/lib/appVersion'

describe('app version helpers', () => {
  it('requires a non-empty version string', () => {
    expect(hasUsableVersion(null)).toBe(false)
    expect(
      hasUsableVersion({
        version: '',
        latest_version: null,
        update_available: false,
        release_url: null,
      }),
    ).toBe(false)
    expect(
      hasUsableVersion({
        version: '0.1.15',
        latest_version: null,
        update_available: false,
        release_url: null,
      }),
    ).toBe(true)
  })

  it('labels the current version when no upgrade is available', () => {
    const current = {
      version: '0.1.15',
      latest_version: '0.1.15',
      update_available: false,
      release_url: null,
    }
    expect(showVersionUpgrade(current)).toBe(false)
    expect(appVersionLabelParts(current)).toEqual({ kind: 'current', current: '0.1.15' })
  })

  it('labels an available upgrade', () => {
    const upgrade = {
      version: '0.1.15',
      latest_version: '0.1.20',
      update_available: true,
      release_url: 'https://github.com/danielnachumdev/tummytime/releases/tag/v0.1.20',
    }
    expect(showVersionUpgrade(upgrade)).toBe(true)
    expect(appVersionLabelParts(upgrade)).toEqual({
      kind: 'upgrade',
      current: '0.1.15',
      latest: '0.1.20',
    })
  })

  it('does not invent an upgrade when latest is missing', () => {
    expect(
      showVersionUpgrade({
        version: '0.1.15',
        latest_version: null,
        update_available: false,
        release_url: null,
      }),
    ).toBe(false)
  })
})
