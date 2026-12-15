import type { Baby, Milestone, MilestoneMedia } from '../api'
import { ageDaysAt, parseApiDate } from './format'

/**
 * Every album page is portrait 4:5 (8×10 in / 20×25 cm print). The renderer and any
 * future print exporter must keep this ratio so digital pages match printed ones.
 */
export const ALBUM_PAGE_ASPECT = { width: 4, height: 5 } as const

/** Most media slots drawn on one page; the rest are summarised as "+N". */
export const ALBUM_MAX_SLOTS = 4

export type AlbumMediaKind = 'image' | 'video' | 'audio'

/**
 * A filled slot keeps a stable media reference so an exporter can render images
 * directly and turn video/audio into a QR code pointing at `url`.
 */
export type AlbumMediaSlot = {
  kind: AlbumMediaKind
  mediaId: number
  milestoneId: number
  url: string
  contentType: string
  filename: string | null
}

export type AlbumEmptySlot = { kind: 'empty'; milestoneId: number }

export type AlbumSlot = AlbumMediaSlot | AlbumEmptySlot

/** empty = placeholder frame, hero = 1, pair = 2 side by side, collage = 3–4. */
export type AlbumLayout = 'empty' | 'hero' | 'pair' | 'collage'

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
  layout: AlbumLayout
  slots: AlbumSlot[]
  /** Media not drawn because of ALBUM_MAX_SLOTS. */
  overflow: number
}

export type AlbumPage = AlbumCoverPage | AlbumMilestonePage

/** Pages in reading order; index 0 is the cover, shown alone. */
export type AlbumSpread = AlbumPage[]

type AlbumBaby = Pick<Baby, 'id' | 'name' | 'birth_date' | 'avatar_url'> & { sex?: string | null }

const KIND_ORDER: Record<AlbumMediaKind, number> = { image: 0, video: 1, audio: 2 }

export function albumMediaKind(contentType: string): AlbumMediaKind | null {
  if (contentType.startsWith('image/')) return 'image'
  if (contentType.startsWith('video/')) return 'video'
  if (contentType.startsWith('audio/')) return 'audio'
  return null
}

export function layoutForCount(count: number): AlbumLayout {
  if (count <= 0) return 'empty'
  if (count === 1) return 'hero'
  if (count === 2) return 'pair'
  return 'collage'
}

function mediaSlots(milestone: Milestone): AlbumMediaSlot[] {
  return (milestone.media ?? [])
    .map((item: MilestoneMedia) => {
      const kind = albumMediaKind(item.content_type)
      if (!kind) return null
      return {
        kind,
        mediaId: item.id,
        milestoneId: milestone.id,
        url: item.content_url,
        contentType: item.content_type,
        filename: item.original_filename,
      }
    })
    .filter((slot): slot is AlbumMediaSlot => slot != null)
    .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.mediaId - b.mediaId)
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
    pages.push({
      type: 'milestone',
      key: `milestone-${m.id}`,
      number: pages.length + 1,
      milestoneId: m.id,
      title: m.title,
      achievedAt: m.achieved_at,
      ageDays: ageDaysAt(baby.birth_date, m.achieved_at),
      notes: m.notes?.trim() ? m.notes.trim() : null,
      layout: layoutForCount(all.length),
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
