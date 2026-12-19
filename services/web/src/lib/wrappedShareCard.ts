/**
 * Draw a private share card onto a canvas and return a PNG blob.
 * No network upload — caller downloads or uses Web Share locally.
 */

import type { WrappedReport } from '../api'
import { uiString } from './uiString'

type ShareLabels = {
  brand: string
  title: string
  loggedLine: string
  feedsLine: string
  diapersLine: string
  rangeLine: string
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

export function drawWrappedShareCard(
  report: WrappedReport,
  labels: ShareLabels,
  width = 1080,
  height = 1920,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(uiString('canvasUnavailable'))

  const grad = ctx.createLinearGradient(0, 0, 0, height)
  grad.addColorStop(0, '#1f5444')
  grad.addColorStop(0.55, '#2b6a58')
  grad.addColorStop(1, '#e07a4f')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, height)

  roundRect(ctx, 72, 160, width - 144, height - 320, 48)
  ctx.fillStyle = 'rgba(251, 253, 251, 0.94)'
  ctx.fill()

  ctx.fillStyle = '#2b6a58'
  ctx.font = '600 42px "Source Sans 3", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(labels.brand, width / 2, 280)

  ctx.fillStyle = '#15241e'
  ctx.font = '700 72px Fraunces, Georgia, serif'
  wrapFillText(ctx, labels.title, width / 2, 420, width - 240, 84)

  ctx.fillStyle = '#5c7067'
  ctx.font = '500 36px "Source Sans 3", system-ui, sans-serif'
  ctx.fillText(labels.rangeLine, width / 2, 620)

  ctx.fillStyle = '#15241e'
  ctx.font = '700 120px "Source Sans 3", system-ui, sans-serif'
  ctx.fillText(String(report.total_events), width / 2, 860)

  ctx.fillStyle = '#33463e'
  ctx.font = '600 44px "Source Sans 3", system-ui, sans-serif'
  ctx.fillText(labels.loggedLine, width / 2, 940)

  ctx.font = '500 40px "Source Sans 3", system-ui, sans-serif'
  ctx.fillStyle = '#2b6a58'
  ctx.fillText(labels.feedsLine, width / 2, 1100)
  ctx.fillText(labels.diapersLine, width / 2, 1180)

  ctx.fillStyle = '#5c7067'
  ctx.font = '500 32px "Source Sans 3", system-ui, sans-serif'
  ctx.fillText(report.baby_name, width / 2, height - 280)

  return canvas
}

function wrapFillText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  const words = text.split(/\s+/)
  let line = ''
  let yy = y
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy)
      line = word
      yy += lineHeight
    } else {
      line = test
    }
  }
  if (line) ctx.fillText(line, x, yy)
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error(uiString('imageExportFailed')))
    }, 'image/png')
  })
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
