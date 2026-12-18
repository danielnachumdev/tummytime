import type { Milestone } from '../api'

export type AlbumLang = 'en' | 'he'

export type CatalogTitleRow = {
  key: string
  title_en: string
  title_he: string
}

export function normalizeAlbumLang(raw: string | null | undefined): AlbumLang {
  if (!raw) return 'en'
  return raw.toLowerCase().startsWith('he') ? 'he' : 'en'
}

export function albumDir(lang: AlbumLang): 'rtl' | 'ltr' {
  return lang === 'he' ? 'rtl' : 'ltr'
}

/** Catalog milestone/memory title for the album language; custom titles stay as stored. */
export function resolveAlbumMilestoneTitle(
  milestone: Pick<Milestone, 'title' | 'catalog_key'>,
  lang: AlbumLang,
  catalogByKey: ReadonlyMap<string, CatalogTitleRow>,
): string {
  if (milestone.catalog_key) {
    const row = catalogByKey.get(milestone.catalog_key)
    if (row) return lang === 'he' ? row.title_he : row.title_en
  }
  return milestone.title
}

/** Shallow-copy milestones with titles resolved for album locale (does not mutate API rows). */
export function milestonesForAlbumLocale(
  milestones: Milestone[],
  lang: AlbumLang,
  catalogByKey: ReadonlyMap<string, CatalogTitleRow>,
): Milestone[] {
  return milestones.map((m) => ({
    ...m,
    title: resolveAlbumMilestoneTitle(m, lang, catalogByKey),
  }))
}

export function catalogTitleMap(
  rows: CatalogTitleRow[],
): Map<string, CatalogTitleRow> {
  return new Map(rows.map((row) => [row.key, row]))
}
