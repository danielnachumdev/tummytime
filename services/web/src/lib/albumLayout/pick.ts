import { albumTemplate, templatesForSlotCount } from './templates'
import {
  ALBUM_MAX_SLOTS,
  type AlbumLayoutId,
  type AlbumMediaSlot,
  type AlbumSlotRole,
  type AlbumTemplate,
} from './types'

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
