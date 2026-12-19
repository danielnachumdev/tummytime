/**
 * Unit checks for the milestone photo-album page model.
 * Run via: npm run test:album-layout
 */
import {
  ALBUM_MAX_SLOTS,
  ALBUM_PAGE_ASPECT,
  ALBUM_TEMPLATES,
  albumMediaKind,
  albumTemplate,
  buildAlbumPages,
  buildAlbumSpreads,
  firstPageOfSpread,
  layoutForCount,
  pickAlbumLayout,
  scoreAlbumTemplate,
  spreadIndexForPage,
  templatesForSlotCount,
} from '../src/lib/albumLayout.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

let nextMediaId = 100
function media(milestoneId, contentType, sortIndex = 0, includeInAlbum = true, dims = null) {
  const id = nextMediaId++
  return {
    id,
    milestone_id: milestoneId,
    content_type: contentType,
    original_filename: `demo-${id}`,
    content_url: `/api/v1/babies/1/milestones/${milestoneId}/media/${id}/content`,
    taken_at: null,
    width: dims?.w ?? null,
    height: dims?.h ?? null,
    sort_index: sortIndex,
    include_in_album: includeInAlbum,
    created_at: '2026-01-01T00:00:00',
  }
}

function milestone(id, achievedAt, types = [], notes = null, albumLayout = null) {
  return {
    id,
    baby_id: 1,
    kind: 'developmental',
    catalog_key: null,
    title: `Demo milestone ${id}`,
    achieved_at: achievedAt,
    notes,
    album_layout: albumLayout,
    media: types.map((t, i) =>
      typeof t === 'string' ? media(id, t, i) : media(id, t.type, i, true, t.dims),
    ),
  }
}

function slot(kind, width = null, height = null, mediaId = 1) {
  return {
    kind,
    mediaId,
    milestoneId: 1,
    url: '/x',
    contentType: kind === 'image' ? 'image/jpeg' : kind === 'video' ? 'video/mp4' : 'audio/mpeg',
    filename: null,
    width,
    height,
  }
}

const baby = { id: 1, name: 'Demo Baby', birth_date: '2026-01-01', avatar_url: null, sex: 'female' }

assert(ALBUM_PAGE_ASPECT.width === 4 && ALBUM_PAGE_ASPECT.height === 5, 'portrait 4:5 page')
assert(ALBUM_MAX_SLOTS === 6, 'max 6 slots')

// Catalog: ~15 named layouts covering 0–6
{
  const byCount = new Map()
  for (const t of ALBUM_TEMPLATES) {
    byCount.set(t.slotCount, (byCount.get(t.slotCount) || 0) + 1)
    assert(albumTemplate(t.id)?.id === t.id, `lookup ${t.id}`)
    assert(t.cssClass, `cssClass for ${t.id}`)
    if (t.slotCount > 0) {
      assert(t.slotRoles?.length === t.slotCount, `roles length ${t.id}`)
    }
  }
  assert(byCount.get(0) === 1, 'one empty')
  assert(byCount.get(1) === 2, 'two 1-slot')
  assert(byCount.get(2) === 2, 'two 2-slot')
  assert(byCount.get(3) === 3, 'three 3-slot')
  assert(byCount.get(4) === 3, 'three 4-slot')
  assert(byCount.get(5) === 2, 'two 5-slot')
  assert(byCount.get(6) === 2, 'two 6-slot')
  assert(ALBUM_TEMPLATES.length === 15, `15 templates, got ${ALBUM_TEMPLATES.length}`)
}

assert(albumMediaKind('image/jpeg') === 'image', 'image kind')
assert(albumMediaKind('video/mp4') === 'video', 'video kind')
assert(albumMediaKind('audio/mpeg') === 'audio', 'audio kind')
assert(albumMediaKind('application/pdf') === null, 'unsupported kind')

assert(layoutForCount(0) === 'empty', 'layout 0')
assert(pickAlbumLayout({ slots: [] }) === 'empty', 'pick empty')
assert(pickAlbumLayout({ slots: [slot('image')] }) === 'hero', 'neutral single → hero (stable)')
assert(pickAlbumLayout({ slots: [slot('image'), slot('image')] }) === 'pairH', 'neutral pair → pairH')

// Scoring: portraits prefer tall layouts; landscapes prefer wide; largest → hero
{
  const portraits = [slot('image', 600, 1200, 1), slot('image', 500, 1000, 2)]
  assert(pickAlbumLayout({ slots: portraits }) === 'pairV', 'two portraits → pairV')

  const landscapes = [slot('image', 1600, 900, 1), slot('image', 1400, 800, 2)]
  assert(pickAlbumLayout({ slots: landscapes }) === 'pairH', 'two landscapes → pairH')

  const oneBigTwoSmall = [
    slot('image', 2000, 3000, 1),
    slot('image', 400, 400, 2),
    slot('image', 500, 500, 3),
  ]
  assert(pickAlbumLayout({ slots: oneBigTwoSmall }) === 'heroLeft2', 'hero + squares → heroLeft2')

  const threePortrait = [
    slot('image', 600, 1000, 1),
    slot('image', 550, 900, 2),
    slot('image', 500, 800, 3),
  ]
  assert(pickAlbumLayout({ slots: threePortrait }) === 'row3', 'three portraits → row3')

  // Video / missing dims are neutral — still picks a valid template
  const mixed = [slot('video'), slot('audio'), slot('image')]
  const mixedLayout = pickAlbumLayout({ slots: mixed })
  assert(templatesForSlotCount(3).some((t) => t.id === mixedLayout), 'neutral 3 still picks')
}

// Override wins when slot count matches; ignored when not
{
  const two = [slot('image', 100, 200), slot('image', 100, 200)]
  assert(pickAlbumLayout({ slots: two, overrideId: 'pairH' }) === 'pairH', 'override pairH')
  assert(pickAlbumLayout({ slots: two, overrideId: 'pairV' }) === 'pairV', 'override pairV')
  assert(pickAlbumLayout({ slots: two, overrideId: 'hero' }) === 'pairV', 'wrong-count override ignored')
  assert(pickAlbumLayout({ slots: two, overrideId: 'nope' }) === 'pairV', 'unknown override ignored')
}

// Stable tie-break by template id among equal scores
{
  const a = albumTemplate('grid2x2')
  const b = albumTemplate('heroLeft3')
  const squares = [
    slot('image', 100, 100, 1),
    slot('image', 100, 100, 2),
    slot('image', 100, 100, 3),
    slot('image', 100, 100, 4),
  ]
  const sa = scoreAlbumTemplate(a, squares)
  const sb = scoreAlbumTemplate(b, squares)
  const picked = pickAlbumLayout({ slots: squares })
  if (sa === sb) {
    assert(picked === 'grid2x2', 'tie-break prefers earlier id lexicographically when scores equal')
  } else {
    assert(templatesForSlotCount(4).some((t) => t.id === picked), '4-slot pick valid')
  }
}

// Empty album → cover only
{
  const pages = buildAlbumPages(baby, [])
  assert(pages.length === 1 && pages[0].type === 'cover', 'cover only')
  assert(pages[0].firstDate === null && pages[0].milestoneCount === 0, 'empty cover meta')
  assert(buildAlbumSpreads(pages).length === 1, 'one spread')
}

const input = [
  milestone(5, '2026-03-10', ['image/jpeg', 'image/png']),
  milestone(2, '2026-02-01', [], '  First demo note  '),
  milestone(9, null, ['image/jpeg']),
  milestone(3, '2026-02-01', ['audio/mpeg', 'image/jpeg', 'video/mp4', 'application/pdf']),
  milestone(7, '2026-04-20', [
    'image/jpeg',
    'image/jpeg',
    'video/mp4',
    'image/jpeg',
    'audio/mpeg',
    'image/jpeg',
    'image/webp',
  ]),
  milestone(8, '2026-05-02', ['image/webp']),
]
const pages = buildAlbumPages(baby, input)

// Chronological, ties by id, undated skipped
assert(pages.length === 6, `expected cover + 5 pages, got ${pages.length}`)
assert(
  pages.slice(1).map((p) => p.milestoneId).join(',') === '2,3,5,7,8',
  'chronological order with id tie-break',
)
assert(pages.every((p, i) => p.number === i + 1), 'page numbers are 1-based reading order')

const cover = pages[0]
assert(cover.type === 'cover' && cover.babyName === 'Demo Baby', 'cover name')
assert(cover.firstDate === '2026-02-01' && cover.lastDate === '2026-05-02', 'cover date range')
assert(cover.milestoneCount === 5, 'cover counts dated milestones')

// No media → empty template, not skipped
{
  const p = pages[1]
  assert(p.layout === 'empty', 'empty layout')
  assert(p.slots.length === 1 && p.slots[0].kind === 'empty', 'one empty slot')
  assert(p.slots[0].milestoneId === 2, 'empty slot links back to milestone')
  assert(p.notes === 'First demo note', 'notes trimmed')
  assert(p.ageDays === 31, `age days ${p.ageDays}`)
}

// Mixed kinds: sort_index order; unsupported dropped; 3 → template for 3
{
  const p = pages[2]
  assert(templatesForSlotCount(3).some((t) => t.id === p.layout), 'three media → 3-slot layout')
  assert(p.slots.map((s) => s.kind).join(',') === 'audio,image,video', 'sort_index order among kinds')
  assert(p.overflow === 0, 'no overflow')
  const video = p.slots[2]
  assert(video.mediaId > 0 && video.url.includes(`/media/${video.mediaId}/`), 'stable media reference')
}

assert(templatesForSlotCount(2).some((t) => t.id === pages[3].layout), 'two images → 2-slot')
assert(pages[3].slots.length === 2, 'two slots')

// Overflow caps visible slots at 6
{
  const p = pages[4]
  assert(templatesForSlotCount(6).some((t) => t.id === p.layout), 'seven media → 6-slot layout')
  assert(p.slots.length === ALBUM_MAX_SLOTS, 'capped slots')
  assert(p.overflow === 1, `overflow ${p.overflow}`)
  assert(
    p.slots.map((s) => s.kind).join(',') === 'image,image,video,image,audio,image',
    'visible follow sort_index',
  )
}

// Persisted override on milestone
{
  const custom = milestone(60, '2026-08-01', ['image/jpeg', 'image/png'], null, 'pairV')
  const page = buildAlbumPages(baby, [custom])[1]
  assert(page.layout === 'pairV', 'override pairV applied')
  assert(page.layoutOverridden === true, 'layoutOverridden flag')
}

{
  const custom = milestone(61, '2026-08-02', ['image/jpeg'], null, 'pairV')
  const page = buildAlbumPages(baby, [custom])[1]
  assert(page.layout === 'hero', 'wrong-count override falls back')
  assert(page.layoutOverridden === false, 'not overridden when count mismatch')
}

// Explicit sort_index overrides upload/id order among images
{
  const custom = milestone(42, '2026-06-01', [])
  const late = media(42, 'image/jpeg', 2)
  const early = media(42, 'image/png', 0)
  const mid = media(42, 'image/webp', 1)
  custom.media = [late, early, mid]
  const page = buildAlbumPages(baby, [custom])[1]
  assert(
    page.slots.map((s) => s.mediaId).join(',') === `${early.id},${mid.id},${late.id}`,
    'slots ordered by sort_index not insert order',
  )
}

assert(pages[5].layout === 'hero' && pages[5].slots.length === 1, 'one image → hero')

// include_in_album=false is omitted from album slots (still on the milestone)
{
  const custom = milestone(50, '2026-07-01', [])
  const keep = media(50, 'image/jpeg', 0, true)
  const hide = media(50, 'image/png', 1, false)
  custom.media = [keep, hide]
  const page = buildAlbumPages(baby, [custom])[1]
  assert(page.layout === 'hero', 'one album-visible image → hero')
  assert(page.slots.length === 1 && page.slots[0].mediaId === keep.id, 'excludes internal-only media')
}

// Spreads: cover alone, then pairs, trailing single
{
  const spreads = buildAlbumSpreads(pages)
  assert(spreads.map((s) => s.length).join(',') === '1,2,2,1', 'spread shape')
  assert(spreads[0][0].type === 'cover', 'cover spread')
  assert(spreads[3][0].milestoneId === 8, 'trailing page')
  for (let i = 0; i < pages.length; i += 1) {
    const s = spreadIndexForPage(i)
    assert(spreads[s].includes(pages[i]), `page ${i} in spread ${s}`)
  }
  assert(firstPageOfSpread(0) === 0 && firstPageOfSpread(1) === 1 && firstPageOfSpread(3) === 5, 'spread starts')
}

console.log('test-album-layout: ok')
