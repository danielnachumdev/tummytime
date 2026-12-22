import { afterEach, describe, expect, it, vi } from 'vitest'
import type { WrappedReport } from '../../src/api'
import {
  canvasToPngBlob,
  downloadBlob,
  drawWrappedShareCard,
} from '../../src/lib/wrappedShareCard'

const report: WrappedReport = {
  baby_id: 1,
  baby_name: 'Demo Baby',
  avatar_url: null,
  period_kind: 'year',
  year: 2026,
  range_start: '2026-01-01',
  range_end: '2026-12-31',
  total_events: 42,
  counts_by_kind: {},
  feeds_total: 10,
  diapers_total: 8,
  sleep_total: 6,
  sleep_duration_seconds: 100,
  feed_left: 4,
  feed_right: 3,
  feed_bottle: 3,
  busiest_day: null,
  busiest_day_count: 0,
  busiest_hour: null,
  night_events: 0,
  night_share: null,
  feed_streak_days: 2,
  reporters: [],
  milestones: [],
  photos: [],
  milestone_count: 0,
  media_count: 0,
  growth: null,
  enough_data: true,
}

function stubCanvas() {
  const fillText = vi.fn()
  const ctx = {
    createLinearGradient: () => ({ addColorStop() {} }),
    fillRect() {},
    beginPath() {},
    moveTo() {},
    arcTo() {},
    closePath() {},
    fill() {},
    fillText,
    measureText: (text: string) => ({ width: text.length * 20 }),
    fillStyle: '',
    font: '',
    textAlign: 'left',
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
    cb(new Blob(['png'], { type: 'image/png' }))
  })
  return { fillText }
}

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('wrapped share card', () => {
  it('draws labels and wraps a long title', () => {
    const { fillText } = stubCanvas()
    const canvas = drawWrappedShareCard(report, {
      brand: 'Tummytime',
      title: 'A very long demo year in tiny moments together',
      loggedLine: 'moments logged',
      feedsLine: 'feeds',
      diapersLine: 'diapers',
      rangeLine: '2026',
    })
    expect(canvas.width).toBe(1080)
    expect(canvas.height).toBe(1920)
    expect(fillText.mock.calls.some((call) => String(call[0]).includes('Demo Baby'))).toBe(true)
  })

  it('exports a PNG blob and triggers a download', async () => {
    stubCanvas()
    const canvas = document.createElement('canvas')
    const blob = await canvasToPngBlob(canvas)
    expect(blob.type).toBe('image/png')

    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:demo')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    downloadBlob(blob, 'demo-wrapped.png')
    expect(createObjectURL).toHaveBeenCalled()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:demo')
  })
})
