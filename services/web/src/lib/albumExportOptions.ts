/**
 * SPA catalog of album share/export strategies (header menu).
 * Export ids (`epb`, `lupa_mcp`) align with API `AlbumExportCatalog` type_ids.
 * `share` is SPA-only (opens share-link management dialog).
 */
export type AlbumExportOptionId = 'share' | 'epb' | 'lupa_mcp'

export type AlbumExportOption = {
  id: AlbumExportOptionId
  /** i18n key for the option label */
  labelKey: string
  /** i18n key for the short hint under the option */
  hintKey: string
  /** Needs Lupa OAuth in Settings before running */
  requiresLupaOauth: boolean
  /** Needs at least one album page before running */
  requiresPages: boolean
}

export const ALBUM_EXPORT_OPTIONS: AlbumExportOption[] = [
  {
    id: 'share',
    labelKey: 'albumExportOptionShare',
    hintKey: 'albumExportShareHint',
    requiresLupaOauth: false,
    requiresPages: false,
  },
  {
    id: 'epb',
    labelKey: 'albumExportOptionEpb',
    hintKey: 'albumExportLupaHint',
    requiresLupaOauth: false,
    requiresPages: true,
  },
  {
    id: 'lupa_mcp',
    labelKey: 'albumExportOptionOnline',
    hintKey: 'albumLupaOnlineHint',
    requiresLupaOauth: true,
    requiresPages: true,
  },
]
