import { describe, expect, it } from 'vitest'
import type { Milestone } from '../../src/api'
import {
  albumDir,
  catalogTitleMap,
  milestonesForAlbumLocale,
  normalizeAlbumLang,
  resolveAlbumMilestoneTitle,
} from '../../src/lib/albumLocale'

const catalog = catalogTitleMap([
  { key: 'first_smile', title_en: 'First smile', title_he: 'חיוך ראשון' },
  { key: 'memory_trip', title_en: 'Family trip', title_he: 'טיול משפחתי' },
])

function milestone(overrides: Partial<Milestone> = {}): Milestone {
  return {
    id: 1,
    baby_id: 1,
    kind: 'developmental',
    catalog_key: 'first_smile',
    title: 'First smile',
    achieved_at: '2026-01-01',
    notes: null,
    album_layout: null,
    media: [],
    ...overrides,
  }
}

describe('album locale', () => {
  it('normalizes language and direction', () => {
    expect(normalizeAlbumLang('he')).toBe('he')
    expect(normalizeAlbumLang('he-IL')).toBe('he')
    expect(normalizeAlbumLang('en')).toBe('en')
    expect(normalizeAlbumLang(null)).toBe('en')
    expect(albumDir('he')).toBe('rtl')
    expect(albumDir('en')).toBe('ltr')
  })

  it('resolves catalog titles and keeps custom titles', () => {
    expect(
      resolveAlbumMilestoneTitle({ title: 'First smile', catalog_key: 'first_smile' }, 'he', catalog),
    ).toBe('חיוך ראשון')
    expect(
      resolveAlbumMilestoneTitle({ title: 'First smile', catalog_key: 'first_smile' }, 'en', catalog),
    ).toBe('First smile')
    expect(
      resolveAlbumMilestoneTitle({ title: 'Custom note', catalog_key: null }, 'he', catalog),
    ).toBe('Custom note')
  })

  it('localizes milestone copies', () => {
    const localized = milestonesForAlbumLocale([milestone()], 'he', catalog)
    expect(localized[0].title).toBe('חיוך ראשון')
  })
})
