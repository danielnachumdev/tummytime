/**
 * Unit checks for album locale title resolution.
 * Run via: node --experimental-strip-types scripts/test-album-locale.mjs
 * (or npm run test:album-locale when wired)
 */
import {
  albumDir,
  catalogTitleMap,
  milestonesForAlbumLocale,
  normalizeAlbumLang,
  resolveAlbumMilestoneTitle,
} from '../src/lib/albumLocale.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

assert(normalizeAlbumLang('he') === 'he', 'he')
assert(normalizeAlbumLang('he-IL') === 'he', 'he-IL')
assert(normalizeAlbumLang('en') === 'en', 'en')
assert(normalizeAlbumLang(null) === 'en', 'null → en')
assert(albumDir('he') === 'rtl' && albumDir('en') === 'ltr', 'dir')

const catalog = catalogTitleMap([
  { key: 'first_smile', title_en: 'First smile', title_he: 'חיוך ראשון' },
  { key: 'memory_trip', title_en: 'Family trip', title_he: 'טיול משפחתי' },
])

assert(
  resolveAlbumMilestoneTitle({ title: 'First smile', catalog_key: 'first_smile' }, 'he', catalog) ===
    'חיוך ראשון',
  'catalog he',
)
assert(
  resolveAlbumMilestoneTitle({ title: 'First smile', catalog_key: 'first_smile' }, 'en', catalog) ===
    'First smile',
  'catalog en',
)
assert(
  resolveAlbumMilestoneTitle({ title: 'Custom note', catalog_key: null }, 'he', catalog) ===
    'Custom note',
  'custom stays',
)

const localized = milestonesForAlbumLocale(
  [
    {
      id: 1,
      baby_id: 1,
      kind: 'developmental',
      catalog_key: 'first_smile',
      title: 'First smile',
      achieved_at: '2026-01-01',
      notes: null,
      album_layout: null,
      media: [],
    },
  ],
  'he',
  catalog,
)
assert(localized[0].title === 'חיוך ראשון', 'milestone localized')

console.log('test-album-locale: ok')
