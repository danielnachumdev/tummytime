import type { AlbumLayoutId, AlbumTemplate } from './types'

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

export function albumTemplate(id: AlbumLayoutId | string | null | undefined): AlbumTemplate | null {
  if (!id) return null
  return TEMPLATE_BY_ID.get(id as AlbumLayoutId) ?? null
}

export function templatesForSlotCount(count: number): AlbumTemplate[] {
  return ALBUM_TEMPLATES.filter((t) => t.slotCount === count)
}
