import type { Milestone, MilestoneMedia } from '../../api'
import { ageDaysAt, parseApiDate } from '../format'
import { mediaPreviewUrl } from '../mediaPreview'
import { pickAlbumLayout } from './pick'
import { albumTemplate } from './templates'
import {
  ALBUM_MAX_SLOTS,
  albumMediaKind,
  type AlbumBaby,
  type AlbumCoverPage,
  type AlbumGalleryItem,
  type AlbumMediaSlot,
  type AlbumPage,
  type AlbumSpread,
} from './types'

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
  const shown = chronologicalMilestones(milestones)
    .map((milestone) => ({ milestone, media: mediaSlots(milestone) }))
    .filter((row) => row.media.length > 0)
  const cover: AlbumCoverPage = {
    type: 'cover',
    key: 'cover',
    number: 1,
    babyId: baby.id,
    babyName: baby.name,
    avatarUrl: baby.avatar_url ?? null,
    sex: baby.sex ?? null,
    firstDate: shown[0]?.milestone.achieved_at ?? null,
    lastDate: shown[shown.length - 1]?.milestone.achieved_at ?? null,
    milestoneCount: shown.length,
  }
  const pages: AlbumPage[] = [cover]
  for (const { milestone: m, media: all } of shown) {
    const visible = all.slice(0, ALBUM_MAX_SLOTS)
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
      slots: visible,
      media: all,
      overflow: all.length - visible.length,
    })
  }
  return pages
}

/** Album media in page order, including items hidden behind the +N overflow badge. */
export function albumGallery(pages: AlbumPage[]): AlbumGalleryItem[] {
  const items: AlbumGalleryItem[] = []
  pages.forEach((page, pageIndex) => {
    if (page.type !== 'milestone') return
    for (const slot of page.media) {
      items.push({ slot, title: page.title, pageIndex })
    }
  })
  return items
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
