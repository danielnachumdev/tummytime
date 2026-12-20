/** Pan + pinch helpers for the album photo lightbox. */

export const ALBUM_ZOOM_MIN = 1
export const ALBUM_ZOOM_MAX = 4
export const ALBUM_ZOOM_STEP = 0.5

export type AlbumZoomPoint = { x: number; y: number }

export function clampAlbumZoom(scale: number): number {
  if (!Number.isFinite(scale)) return ALBUM_ZOOM_MIN
  return Math.min(ALBUM_ZOOM_MAX, Math.max(ALBUM_ZOOM_MIN, scale))
}

export function pointerDistance(a: AlbumZoomPoint, b: AlbumZoomPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function pointerMidpoint(a: AlbumZoomPoint, b: AlbumZoomPoint): AlbumZoomPoint {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

/** Keep a zoomed photo from being dragged fully off the stage. */
export function clampAlbumPan(
  panX: number,
  panY: number,
  scale: number,
  imageWidth: number,
  imageHeight: number,
  stageWidth: number,
  stageHeight: number,
): AlbumZoomPoint {
  const z = clampAlbumZoom(scale)
  if (z <= ALBUM_ZOOM_MIN) return { x: 0, y: 0 }
  if (imageWidth <= 0 || imageHeight <= 0) return { x: panX, y: panY }
  const maxX = Math.max(0, (imageWidth * z - stageWidth) / 2)
  const maxY = Math.max(0, (imageHeight * z - stageHeight) / 2)
  return {
    x: Math.min(maxX, Math.max(-maxX, panX)),
    y: Math.min(maxY, Math.max(-maxY, panY)),
  }
}
