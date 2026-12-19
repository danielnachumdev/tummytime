import type { Milestone, MilestoneMedia } from '../../../src/api'
import type { AlbumBaby, AlbumMediaKind, AlbumMediaSlot } from '../../../src/lib/albumLayout'

let nextMediaId = 100

export const baby: AlbumBaby = {
  id: 1,
  name: 'Demo Baby',
  birth_date: '2026-01-01',
  avatar_url: null,
  sex: 'female',
}

export function media(
  milestoneId: number,
  contentType: string,
  sortIndex = 0,
  includeInAlbum = true,
  dims: { w: number; h: number } | null = null,
): MilestoneMedia {
  const id = nextMediaId++
  return {
    id,
    milestone_id: milestoneId,
    content_type: contentType,
    original_filename: `demo-${id}`,
    content_url: `/api/v1/babies/1/milestones/${milestoneId}/media/${id}/content`,
    thumb_url: null,
    taken_at: null,
    width: dims?.w ?? null,
    height: dims?.h ?? null,
    sort_index: sortIndex,
    include_in_album: includeInAlbum,
    created_at: '2026-01-01T00:00:00',
  }
}

export function milestone(
  id: number,
  achievedAt: string | null,
  types: Array<string | { type: string; dims: { w: number; h: number } }> = [],
  notes: string | null = null,
  albumLayout: string | null = null,
): Milestone {
  return {
    id,
    baby_id: 1,
    kind: 'developmental',
    catalog_key: null,
    title: `Demo milestone ${id}`,
    achieved_at: achievedAt,
    notes,
    album_layout: albumLayout,
    media: types.map((item, index) =>
      typeof item === 'string'
        ? media(id, item, index)
        : media(id, item.type, index, true, item.dims),
    ),
  }
}

export function slot(
  kind: AlbumMediaKind,
  width: number | null = null,
  height: number | null = null,
  mediaId = 1,
): AlbumMediaSlot {
  return {
    kind,
    mediaId,
    milestoneId: 1,
    url: '/x',
    previewUrl: '/x',
    contentType: kind === 'image' ? 'image/jpeg' : kind === 'video' ? 'video/mp4' : 'audio/mpeg',
    filename: null,
    width,
    height,
  }
}
