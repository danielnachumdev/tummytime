import type { Baby } from '../../api'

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
  /** Every album media item for this event, including ones summarized by overflow. */
  media: AlbumMediaSlot[]
  /** Media not drawn because of ALBUM_MAX_SLOTS. */
  overflow: number
}

export type AlbumGalleryItem = {
  slot: AlbumMediaSlot
  title: string
  pageIndex: number
}

export type AlbumPage = AlbumCoverPage | AlbumMilestonePage

/** Pages in reading order; index 0 is the cover, shown alone. */
export type AlbumSpread = AlbumPage[]

export type AlbumBaby = Pick<Baby, 'id' | 'name' | 'birth_date' | 'avatar_url'> & {
  sex?: string | null
}

export function albumMediaKind(contentType: string): AlbumMediaKind | null {
  if (contentType.startsWith('image/')) return 'image'
  if (contentType.startsWith('video/')) return 'video'
  if (contentType.startsWith('audio/')) return 'audio'
  return null
}
