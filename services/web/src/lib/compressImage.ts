import { uiString } from './uiString'

/** Match API `AVATAR_MAX_BYTES` / nginx `client_max_body_size 5m`. */
export const AVATAR_UPLOAD_MAX_BYTES = 5 * 1024 * 1024

const MAX_EDGE = 2048
const QUALITIES = [0.92, 0.85, 0.78, 0.7, 0.6, 0.5, 0.4]

function loadImageBitmap(file: Blob): Promise<ImageBitmap> {
  return createImageBitmap(file)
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

function drawScaled(
  source: ImageBitmap,
  maxEdge: number,
): HTMLCanvasElement | OffscreenCanvas {
  const scale = Math.min(1, maxEdge / Math.max(source.width, source.height))
  const w = Math.max(1, Math.round(source.width * scale))
  const h = Math.max(1, Math.round(source.height * scale))
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(w, h)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error(uiString('canvasUnavailable'))
    ctx.drawImage(source, 0, 0, w, h)
    return canvas
  }
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(uiString('canvasUnavailable'))
  ctx.drawImage(source, 0, 0, w, h)
  return canvas
}

/**
 * If `file` is already within `maxBytes`, return it unchanged.
 * Otherwise downscale + JPEG-compress until it fits (or throw).
 */
export async function compressImageIfTooLarge(
  file: File,
  maxBytes: number = AVATAR_UPLOAD_MAX_BYTES,
): Promise<File> {
  if (file.size <= maxBytes) return file

  const bitmap = await loadImageBitmap(file)
  try {
    let edge = MAX_EDGE
    for (let pass = 0; pass < 6; pass++) {
      const canvas = drawScaled(bitmap, edge)
      for (const quality of QUALITIES) {
        const blob = await canvasToBlob(canvas, 'image/jpeg', quality)
        if (blob.size <= maxBytes) {
          const base = file.name.replace(/\.[^.]+$/, '') || 'avatar'
          return new File([blob], `${base}.jpg`, {
            type: 'image/jpeg',
            lastModified: Date.now(),
          })
        }
      }
      edge = Math.max(512, Math.round(edge * 0.75))
    }
  } finally {
    bitmap.close()
  }
  throw new Error(uiString('imageCompressFailed'))
}
