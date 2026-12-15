/** Pure helpers for Settings / shell version display (Waymark-style). */

export type AppVersionInfo = {
  version: string
  latest_version: string | null
  update_available: boolean
  release_url: string | null
}

export function hasUsableVersion(info: AppVersionInfo | null | undefined): info is AppVersionInfo {
  return Boolean(info?.version?.trim())
}

export function showVersionUpgrade(info: AppVersionInfo): boolean {
  return Boolean(info.update_available && info.latest_version?.trim())
}

/** Label without i18n wrapper — tests the upgrade vs current shape. */
export function appVersionLabelParts(info: AppVersionInfo): {
  kind: 'current' | 'upgrade'
  current: string
  latest?: string
} {
  if (showVersionUpgrade(info)) {
    return {
      kind: 'upgrade',
      current: info.version,
      latest: info.latest_version as string,
    }
  }
  return { kind: 'current', current: info.version }
}
