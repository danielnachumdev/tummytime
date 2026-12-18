import { mediaPreviewUrl, type Baby, type Milestone, type MilestoneMedia } from '../api'
import { ageDaysAt, parseApiDate } from './format'

/**
 * Every album page is portrait 4:5 (8×10 in / 20×25 cm print). The renderer and any
 * future print exporter must keep this ratio so digital pages match printed ones.
 */
export const ALBUM_PAGE_ASPECT = { width: 4, height: 5 } as const

/** Most media slots drawn on one page; the rest are summarised as "+N". */
export const ALBUM_MAX_SLOTS = 6

export type AlbumMediaKind = 'image' | 'video' | 'audio'

export type AlbumSlotRole = 'hero' | 'wide' | 'tall' | 'square'

/**
 * A filled slot keeps a stable media reference so an exporter can render images
 * directly and turn video/audio into a QR code pointing at `url` (full file).
 * Album grids use `previewUrl` (thumb when available).
 */
export type AlbumMediaSlot = {
  kind: AlbumMediaKind
  mediaId: number
  milestoneId: number
  /** Full-resolution / original file URL (viewer, download, export QR). */
  url: string
  /** Grid/slot preview; thumb for images when the API provides one. */
  previewUrl: string
  contentType: string
  filename: string | null
  width: number | null
  height: number | null
}

export type AlbumEmptySlot = { kind: 'empty'; milestoneId: number }

export type AlbumSlot = AlbumMediaSlot | AlbumEmptySlot

export type AlbumLayoutId =
  | 'empty'
  | 'hero'
  | 'heroBleed'
  | 'pairH'
  | 'pairV'
  | 'heroLeft2'
  | 'heroTop2'
  | 'row3'
  | 'grid2x2'
  | 'heroLeft3'
  | 'heroTop3'
  | 'heroPlus4'
  | 'twoThree'
  | 'grid2x3'
  | 'heroPlus5'

/** @deprecated Prefer AlbumLayoutId; kept as an alias for call sites. */
export type AlbumLayout = AlbumLayoutId

export type AlbumTemplate = {
  id: AlbumLayoutId
  slotCount: number
  /** CSS class suffix: `album-slots-${cssClass}`. */
  cssClass: string
  slotRoles?: AlbumSlotRole[]
}

export const ALBUM_TEMPLATES: readonly AlbumTemplate[] = [
  { id: 'empty', slotCount: 0, cssClass: 'empty' },
  { id: 'hero', slotCount: 1, cssClass: 'hero', slotRoles: ['hero'] },
  { id: 'heroBleed', slotCount: 1, cssClass: 'heroBleed', slotRoles: ['hero'] },
  { id: 'pairH', slotCount: 2, cssClass: 'pairH', slotRoles: ['wide', 'wide'] },
  { id: 'pairV', slotCount: 2, cssClass: 'pairV', slotRoles: ['tall', 'tall'] },
  {
    id: 'heroLeft2',
    slotCount: 3,
    cssClass: 'heroLeft2',
    slotRoles: ['hero', 'square', 'square'],
  },
  {
    id: 'heroTop2',
    slotCount: 3,
    cssClass: 'heroTop2',
    slotRoles: ['wide', 'square', 'square'],
  },
  {
    id: 'row3',
    slotCount: 3,
    cssClass: 'row3',
    slotRoles: ['tall', 'tall', 'tall'],
  },
  {
    id: 'grid2x2',
    slotCount: 4,
    cssClass: 'grid2x2',
    slotRoles: ['square', 'square', 'square', 'square'],
  },
  {
    id: 'heroLeft3',
    slotCount: 4,
    cssClass: 'heroLeft3',
    slotRoles: ['hero', 'square', 'square', 'square'],
  },
  {
    id: 'heroTop3',
    slotCount: 4,
    cssClass: 'heroTop3',
    slotRoles: ['wide', 'square', 'square', 'square'],
  },
  {
    id: 'heroPlus4',
    slotCount: 5,
    cssClass: 'heroPlus4',
    slotRoles: ['hero', 'square', 'square', 'square', 'square'],
  },
  {
    id: 'twoThree',
    slotCount: 5,
    cssClass: 'twoThree',
    slotRoles: ['tall', 'tall', 'square', 'square', 'square'],
  },
  {
    id: 'grid2x3',
    slotCount: 6,
    cssClass: 'grid2x3',
    slotRoles: ['square', 'square', 'square', 'square', 'square', 'square'],
  },
  {
    id: 'heroPlus5',
    slotCount: 6,
    cssClass: 'heroPlus5',
    slotRoles: ['hero', 'square', 'square', 'square', 'square', 'square'],
  },
] as const

const TEMPLATE_BY_ID = new Map(ALBUM_TEMPLATES.map((t) => [t.id, t]))

export type AlbumCoverPage = {
  type: 'cover'
  key: string
  number: number
  babyId: number
  babyName: string
  avatarUrl: string | null
  sex: string | null
  firstDate: string | null
  lastDate: string | null
  milestoneCount: number
}

export type AlbumMilestonePage = {
  type: 'milestone'
  key: string
  number: number
  milestoneId: number
  title: string
  achievedAt: string
  ageDays: number
  notes: string | null
  layout: AlbumLayoutId
  /** True when layout came from milestones.album_layout rather than auto-pick. */
  layoutOverridden: boolean
  slots: AlbumSlot[]
  /** Media not drawn because of ALBUM_MAX_SLOTS. */
  overflow: number
}

export type AlbumPage = AlbumCoverPage | AlbumMilestonePage

/** Pages in reading order; index 0 is the cover, shown alone. */
export type AlbumSpread = AlbumPage[]

type AlbumBaby = Pick<Baby, 'id' | 'name' | 'birth_date' | 'avatar_url'> & { sex?: string | null }

type PhotoOrientation = 'portrait' | 'landscape' | 'square' | 'neutral'

type PhotoFeatures = {
  area: number
  orientation: PhotoOrientation
  known: boolean
}

const ROLE_RANK: Record<AlbumSlotRole, number> = {
  hero: 4,
  wide: 3,
  tall: 3,
  square: 1,
}

export function albumMediaKind(contentType: string): AlbumMediaKind | null {
  if (contentType.startsWith('image/')) return 'image'
  if (contentType.startsWith('video/')) return 'video'
  if (contentType.startsWith('audio/')) return 'audio'
  return null
}

export function albumTemplate(id: AlbumLayoutId | string | null | undefined): AlbumTemplate | null {
  if (!id) return null
  return TEMPLATE_BY_ID.get(id as AlbumLayoutId) ?? null
}

export function templatesForSlotCount(count: number): AlbumTemplate[] {
  return ALBUM_TEMPLATES.filter((t) => t.slotCount === count)
}

function photoFeatures(slot: AlbumMediaSlot): PhotoFeatures {
  if (slot.kind !== 'image' || slot.width == null || slot.height == null || slot.width <= 0 || slot.height <= 0) {
    return { area: 0, orientation: 'neutral', known: false }
  }
  const { width: w, height: h } = slot
  const ratio = w / h
  let orientation: PhotoOrientation = 'square'
  if (ratio > 1.1) orientation = 'landscape'
  else if (ratio < 1 / 1.1) orientation = 'portrait'
  return { area: w * h, orientation, known: true }
}

function roleMatchScore(role: AlbumSlotRole, photo: PhotoFeatures, isLargest: boolean): number {
  let score = 0
  if (role === 'hero') {
    if (isLargest) score += 10
    else if (photo.known) score += 2
  } else if (role === 'wide') {
    if (photo.orientation === 'landscape') score += 8
    else if (photo.orientation === 'neutral') score += 1
    else if (photo.orientation === 'square') score += 2
    else score -= 3
  } else if (role === 'tall') {
    if (photo.orientation === 'portrait') score += 8
    else if (photo.orientation === 'neutral') score += 1
    else if (photo.orientation === 'square') score += 2
    else score -= 3
  } else if (role === 'square') {
    if (photo.orientation === 'square') score += 5
    else if (photo.orientation === 'neutral') score += 1
    else score += 1
  }
  return score
}

/** Score how well photos fit a template's slot roles (higher is better). */
export function scoreAlbumTemplate(template: AlbumTemplate, slots: AlbumMediaSlot[]): number {
  const roles = template.slotRoles ?? []
  if (roles.length !== slots.length) return Number.NEGATIVE_INFINITY

  const features = slots.map(photoFeatures)
  const maxArea = features.reduce((m, f) => Math.max(m, f.area), 0)

  const roleOrder = roles
    .map((role, index) => ({ role, index, rank: ROLE_RANK[role] }))
    .sort((a, b) => b.rank - a.rank || a.index - b.index)

  const photoOrder = features
    .map((f, index) => ({ f, index }))
    .sort((a, b) => b.f.area - a.f.area || a.index - b.index)

  let score = 0
  const used = new Set<number>()
  for (let i = 0; i < roleOrder.length; i += 1) {
    const { role } = roleOrder[i]
    const photo = photoOrder[i]
    used.add(photo.index)
    const isLargest = photo.f.known && maxArea > 0 && photo.f.area === maxArea
    score += roleMatchScore(role, photo.f, isLargest)
  }
  // Prefer templates whose role ranks align with photo area order.
  for (let i = 0; i < roleOrder.length; i += 1) {
    score += ROLE_RANK[roleOrder[i].role] * 0.01 * (features.length - i)
  }
  void used
  return score
}

export type PickAlbumLayoutInput = {
  slots: AlbumMediaSlot[]
  /** Persisted parent override; ignored when it does not match slot count. */
  overrideId?: string | null
}

/**
 * Choose a layout template for the visible media slots.
 * Override wins when it matches slotCount; otherwise score among candidates
 * (orientation + resolution), with stable id tie-break.
 */
export function pickAlbumLayout({ slots, overrideId }: PickAlbumLayoutInput): AlbumLayoutId {
  const count = slots.length
  if (count <= 0) return 'empty'

  const candidates = templatesForSlotCount(count)
  if (!candidates.length) return 'hero'

  if (overrideId) {
    const override = albumTemplate(overrideId)
    if (override && override.slotCount === count) return override.id
  }

  let best = candidates[0]
  let bestScore = scoreAlbumTemplate(best, slots)
  for (let i = 1; i < candidates.length; i += 1) {
    const candidate = candidates[i]
    const score = scoreAlbumTemplate(candidate, slots)
    if (score > bestScore || (score === bestScore && candidate.id.localeCompare(best.id) < 0)) {
      best = candidate
      bestScore = score
    }
  }
  return best.id
}

/** @deprecated Use pickAlbumLayout; returns a stable default per count. */
export function layoutForCount(count: number): AlbumLayoutId {
  if (count <= 0) return 'empty'
  return pickAlbumLayout({ slots: Array.from({ length: Math.min(count, ALBUM_MAX_SLOTS) }, (_, i) => ({
    kind: 'image',
    mediaId: i,
    milestoneId: 0,
    url: '',
    previewUrl: '',
    contentType: 'image/jpeg',
    filename: null,
    width: null,
    height: null,
  })) })
}

function mediaSlots(milestone: Milestone): AlbumMediaSlot[] {
  return (milestone.media ?? [])
    .filter((item) => item.include_in_album !== false)
    .slice()
    .sort((a, b) => a.sort_index - b.sort_index || a.id - b.id)
    .map((item: MilestoneMedia) => {
      const kind = albumMediaKind(item.content_type)
      if (!kind) return null
      return {
        kind,
        mediaId: item.id,
        milestoneId: milestone.id,
        url: item.content_url,
        previewUrl: mediaPreviewUrl(item),
        contentType: item.content_type,
        filename: item.original_filename,
        width: item.width ?? null,
        height: item.height ?? null,
      }
    })
    .filter((slot): slot is AlbumMediaSlot => slot != null)
}

/** Achieved milestones oldest first (ties by id); undated milestones are left out. */
export function chronologicalMilestones(milestones: Milestone[]): (Milestone & { achieved_at: string })[] {
  return milestones
    .filter((m): m is Milestone & { achieved_at: string } => Boolean(m.achieved_at))
    .slice()
    .sort((a, b) => {
      const diff = parseApiDate(a.achieved_at).getTime() - parseApiDate(b.achieved_at).getTime()
      return diff || a.id - b.id
    })
}

export function buildAlbumPages(baby: AlbumBaby, milestones: Milestone[]): AlbumPage[] {
  const ordered = chronologicalMilestones(milestones)
  const cover: AlbumCoverPage = {
    type: 'cover',
    key: 'cover',
    number: 1,
    babyId: baby.id,
    babyName: baby.name,
    avatarUrl: baby.avatar_url ?? null,
    sex: baby.sex ?? null,
    firstDate: ordered[0]?.achieved_at ?? null,
    lastDate: ordered[ordered.length - 1]?.achieved_at ?? null,
    milestoneCount: ordered.length,
  }
  const pages: AlbumPage[] = [cover]
  for (const m of ordered) {
    const all = mediaSlots(m)
    const visible = all.slice(0, ALBUM_MAX_SLOTS)
    const slots: AlbumSlot[] = visible.length ? visible : [{ kind: 'empty', milestoneId: m.id }]
    const overrideId = m.album_layout ?? null
    const layout = pickAlbumLayout({
      slots: visible,
      overrideId,
    })
    const layoutOverridden = Boolean(
      overrideId && albumTemplate(overrideId)?.slotCount === visible.length,
    )
    pages.push({
      type: 'milestone',
      key: `milestone-${m.id}`,
      number: pages.length + 1,
      milestoneId: m.id,
      title: m.title,
      achievedAt: m.achieved_at,
      ageDays: ageDaysAt(baby.birth_date, m.achieved_at),
      notes: m.notes?.trim() ? m.notes.trim() : null,
      layout,
      layoutOverridden,
      slots,
      overflow: all.length - visible.length,
    })
  }
  return pages
}

/** Cover alone, then facing pairs; a trailing single page faces a blank page. */
export function buildAlbumSpreads(pages: AlbumPage[]): AlbumSpread[] {
  if (!pages.length) return []
  const spreads: AlbumSpread[] = [[pages[0]]]
  for (let i = 1; i < pages.length; i += 2) {
    spreads.push(pages.slice(i, i + 2))
  }
  return spreads
}

/** Index of the spread containing a page index. */
export function spreadIndexForPage(pageIndex: number): number {
  return pageIndex <= 0 ? 0 : Math.floor((pageIndex - 1) / 2) + 1
}

/** First page index shown on a spread. */
export function firstPageOfSpread(spreadIndex: number): number {
  return spreadIndex <= 0 ? 0 : (spreadIndex - 1) * 2 + 1
}
