import { uiString } from './uiString'

/** Pure helpers for square avatar crop (pan + zoom). */

export const AVATAR_CROP_OUTPUT_SIZE = 512
export const AVATAR_CROP_MIN_ZOOM = 1
export const AVATAR_CROP_MAX_ZOOM = 3

export type CropOffsets = { x: number; y: number }

export type SourceCropRect = {
  sx: number
  sy: number
  sw: number
  sh: number
}

/** Scale so the image just covers a square viewport (object-fit: cover at zoom 1). */
export function coverScale(
  imageWidth: number,
  imageHeight: number,
  viewportSize: number,
): number {
  const w = Math.max(1, imageWidth)
  const h = Math.max(1, imageHeight)
  const s = Math.max(1, viewportSize)
  return s / Math.min(w, h)
}

/** Keep the square viewport filled — no empty edges while panning. */
export function clampCropOffset(
  imageWidth: number,
  imageHeight: number,
  viewportSize: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
): CropOffsets {
  const z = Math.min(AVATAR_CROP_MAX_ZOOM, Math.max(AVATAR_CROP_MIN_ZOOM, zoom))
  const scale = coverScale(imageWidth, imageHeight, viewportSize) * z
  const dispW = imageWidth * scale
  const dispH = imageHeight * scale
  const maxX = Math.max(0, (dispW - viewportSize) / 2)
  const maxY = Math.max(0, (dispH - viewportSize) / 2)
  return {
    x: Math.min(maxX, Math.max(-maxX, offsetX)),
    y: Math.min(maxY, Math.max(-maxY, offsetY)),
  }
}

/**
 * Map the square viewport back to source-image pixels for canvas drawImage.
 * Image is centered in the viewport, then shifted by offset (viewport px).
 */
export function sourceCropRect(
  imageWidth: number,
  imageHeight: number,
  viewportSize: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
): SourceCropRect {
  const clamped = clampCropOffset(
    imageWidth,
    imageHeight,
    viewportSize,
    zoom,
    offsetX,
    offsetY,
  )
  const z = Math.min(AVATAR_CROP_MAX_ZOOM, Math.max(AVATAR_CROP_MIN_ZOOM, zoom))
  const scale = coverScale(imageWidth, imageHeight, viewportSize) * z
  const dispW = imageWidth * scale
  const dispH = imageHeight * scale
  const left = (viewportSize - dispW) / 2 + clamped.x
  const top = (viewportSize - dispH) / 2 + clamped.y
  const sx = (0 - left) / scale
  const sy = (0 - top) / scale
  const sw = viewportSize / scale
  const sh = viewportSize / scale
  return { sx, sy, sw, sh }
}

function canvasToBlob(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  type: string,
  quality: number,
): Promise<Blob> {
  if (canvas instanceof OffscreenCanvas) {
    return canvas.convertToBlob({ type, quality })
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error(uiString('imageEncodeFailed')))),
      type,
      quality,
    )
  })
}

function naturalSize(
  source: CanvasImageSource,
): { width: number; height: number } {
  if (source instanceof HTMLImageElement) {
    return { width: source.naturalWidth, height: source.naturalHeight }
  }
  if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) {
    return { width: source.width, height: source.height }
  }
  if (source instanceof HTMLCanvasElement) {
    return { width: source.width, height: source.height }
  }
  if (typeof OffscreenCanvas !== 'undefined' && source instanceof OffscreenCanvas) {
    return { width: source.width, height: source.height }
  }
  throw new Error(uiString('imageUnsupported'))
}

/**
 * Render the square crop to a JPEG File (default 512×512).
 * `viewportSize` must match the preview viewport used for pan/zoom.
 */
export async function exportCroppedAvatarFile(
  source: CanvasImageSource,
  opts: {
    viewportSize: number
    zoom: number
    offsetX: number
    offsetY: number
    outputSize?: number
    fileName?: string
  },
): Promise<File> {
  const { width: imageWidth, height: imageHeight } = naturalSize(source)
  if (imageWidth < 1 || imageHeight < 1) throw new Error(uiString('imageNoDimensions'))

  const outputSize = opts.outputSize ?? AVATAR_CROP_OUTPUT_SIZE
  const { sx, sy, sw, sh } = sourceCropRect(
    imageWidth,
    imageHeight,
    opts.viewportSize,
    opts.zoom,
    opts.offsetX,
    opts.offsetY,
  )

  let canvas: HTMLCanvasElement | OffscreenCanvas
  if (typeof OffscreenCanvas !== 'undefined') {
    canvas = new OffscreenCanvas(outputSize, outputSize)
  } else {
    canvas = document.createElement('canvas')
    canvas.width = outputSize
    canvas.height = outputSize
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(uiString('canvasUnavailable'))
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, outputSize, outputSize)

  const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92)
  const base = (opts.fileName ?? 'avatar').replace(/\.[^.]+$/, '') || 'avatar'
  return new File([blob], `${base}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  })
}
