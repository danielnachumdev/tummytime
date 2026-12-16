/**
 * SPA catalog of album export strategies.
 * Keep `id` values aligned with API `AlbumExportCatalog` type_ids.
 * New format = new entry here (+ backend strategy module).
 */
export type AlbumExportOptionId = 'epb' | 'lupa_mcp'

export type AlbumExportOption = {
  id: AlbumExportOptionId
  /** i18n key for the option label */
  labelKey: string
  /** i18n key for the short hint under the option */
  hintKey: string
  /** Needs Lupa OAuth in Settings before running */
  requiresLupaOauth: boolean
}

export const ALBUM_EXPORT_OPTIONS: AlbumExportOption[] = [
  {
    id: 'epb',
    labelKey: 'albumExportOptionEpb',
    hintKey: 'albumExportLupaHint',
    requiresLupaOauth: false,
  },
  {
    id: 'lupa_mcp',
    labelKey: 'albumExportOptionOnline',
    hintKey: 'albumLupaOnlineHint',
    requiresLupaOauth: true,
  },
]
