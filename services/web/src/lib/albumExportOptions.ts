import type { AlbumExportCatalogRow } from '../api'

/**
 * SPA copy for album share/export strategies.
 * Which options exist comes from GET .../album/export-options.
 */

export type { AlbumExportCatalogRow }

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

const OPTION_COPY: Record<
  AlbumExportOptionId,
  { labelKey: string; hintKey: string }
> = {
  share: {
    labelKey: 'albumExportOptionShare',
    hintKey: 'albumExportShareHint',
  },
  epb: {
    labelKey: 'albumExportOptionEpb',
    hintKey: 'albumExportLupaHint',
  },
  lupa_mcp: {
    labelKey: 'albumExportOptionOnline',
    hintKey: 'albumLupaOnlineHint',
  },
}

export function albumExportOptionsFromCatalog(
  rows: AlbumExportCatalogRow[],
): AlbumExportOption[] {
  const options: AlbumExportOption[] = []
  for (const row of rows) {
    if (!isAlbumExportOptionId(row.type_id)) continue
    const copy = OPTION_COPY[row.type_id]
    options.push({
      id: row.type_id,
      labelKey: copy.labelKey,
      hintKey: copy.hintKey,
      requiresLupaOauth: row.requires_lupa_oauth,
      requiresPages: row.requires_pages,
    })
  }
  return options
}

function isAlbumExportOptionId(value: string): value is AlbumExportOptionId {
  return value === 'share' || value === 'epb' || value === 'lupa_mcp'
}
