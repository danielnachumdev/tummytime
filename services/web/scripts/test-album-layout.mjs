/**
 * Unit checks for the milestone photo-album page model.
 * Run via: npm run test:album-layout
 */
import {
  ALBUM_MAX_SLOTS,
  ALBUM_PAGE_ASPECT,
  albumMediaKind,
  buildAlbumPages,
  buildAlbumSpreads,
  firstPageOfSpread,
  layoutForCount,
  spreadIndexForPage,
} from '../src/lib/albumLayout.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

let nextMediaId = 100
function media(milestoneId, contentType, sortIndex = 0, includeInAlbum = true) {
  const id = nextMediaId++
  return {
    id,
    milestone_id: milestoneId,
    content_type: contentType,
    original_filename: `demo-${id}`,
    content_url: `/api/babies/1/milestones/${milestoneId}/media/${id}/content`,
    taken_at: null,
    sort_index: sortIndex,
    include_in_album: includeInAlbum,
    created_at: '2026-01-01T00:00:00',
  }
}

function milestone(id, achievedAt, types = [], notes = null) {
  return {
    id,
    baby_id: 1,
    kind: 'developmental',
    catalog_key: null,
    title: `Demo milestone ${id}`,
    achieved_at: achievedAt,
    notes,
    media: types.map((t, i) => media(id, t, i)),
  }
}

const baby = { id: 1, name: 'Demo Baby', birth_date: '2026-01-01', avatar_url: null, sex: 'female' }

assert(ALBUM_PAGE_ASPECT.width === 4 && ALBUM_PAGE_ASPECT.height === 5, 'portrait 4:5 page')
assert(ALBUM_MAX_SLOTS === 4, 'max 4 slots')

assert(albumMediaKind('image/jpeg') === 'image', 'image kind')
assert(albumMediaKind('video/mp4') === 'video', 'video kind')
assert(albumMediaKind('audio/mpeg') === 'audio', 'audio kind')
assert(albumMediaKind('application/pdf') === null, 'unsupported kind')

assert(layoutForCount(0) === 'empty', 'layout 0')
assert(layoutForCount(1) === 'hero', 'layout 1')
assert(layoutForCount(2) === 'pair', 'layout 2')
assert(layoutForCount(3) === 'collage', 'layout 3')
assert(layoutForCount(9) === 'collage', 'layout 9')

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
  milestone(7, '2026-04-20', ['image/jpeg', 'image/jpeg', 'video/mp4', 'image/jpeg', 'audio/mpeg', 'image/jpeg']),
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

// Mixed kinds: sort_index order (not kind-first); unsupported dropped; 3 → collage
{
  const p = pages[2]
  assert(p.layout === 'collage', 'three media → collage')
  assert(p.slots.map((s) => s.kind).join(',') === 'audio,image,video', 'sort_index order among kinds')
  assert(p.overflow === 0, 'no overflow')
  const video = p.slots[2]
  assert(video.mediaId > 0 && video.url.includes(`/media/${video.mediaId}/`), 'stable media reference')
}

assert(pages[3].layout === 'pair' && pages[3].slots.length === 2, 'two images → pair')

// Overflow caps visible slots (sort_index order: image,image,video,image then overflow)
{
  const p = pages[4]
  assert(p.layout === 'collage', 'six media → collage')
  assert(p.slots.length === ALBUM_MAX_SLOTS, 'capped slots')
  assert(p.overflow === 2, `overflow ${p.overflow}`)
  assert(p.slots.map((s) => s.kind).join(',') === 'image,image,video,image', 'visible follow sort_index')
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
