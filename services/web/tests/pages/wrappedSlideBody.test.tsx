import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { WrappedSlideBody } from '../../src/pages/wrapped/WrappedSlideBody'
import { wrappedReport } from '../helpers/fixtures'
import type { WrappedSlideKind } from '../../src/lib/wrappedSlides'

const report = wrappedReport({
  media_count: 2,
  milestones: [
    { id: 1, title: 'First smile', achieved_at: '2026-04-01', image_url: '/media/demo-smile.jpg' },
    { id: 2, title: 'First wave', achieved_at: '2026-05-01', image_url: null },
  ],
  photos: [
    {
      milestone_id: 1,
      title: 'First smile',
      achieved_at: '2026-04-01',
      image_url: '/media/demo-smile.jpg',
    },
  ],
})

function show(kind: WrappedSlideKind, data = report, photoIndex?: number) {
  return render(
    <WrappedSlideBody slide={{ kind, photoIndex }} report={data} lang="en" />,
  )
}

afterEach(() => {
  document.documentElement.dir = 'ltr'
})

describe('WrappedSlideBody', () => {
  it('renders intro, totals, care, and busiest-day slides', () => {
    const { unmount } = show('intro')
    expect(screen.getByRole('heading', { name: 'Demo Baby’s year' })).toBeTruthy()
    unmount()
    const celebration = show('intro', wrappedReport({ period_kind: 'range', year: null }))
    expect(screen.getByRole('heading', { name: 'Demo Baby’s celebration' })).toBeTruthy()
    celebration.unmount()
    const totals = show('totals')
    expect(screen.getByText('20')).toBeTruthy()
    totals.unmount()
    const care = show('feedsDiapers')
    expect(screen.getByRole('heading', { name: 'What you logged most' })).toBeTruthy()
    care.unmount()
    show('busiestDay')
    expect(screen.getByText('5')).toBeTruthy()
  })

  it('renders night, reporters, milestones, growth, and closing slides', () => {
    const night = show('nightShift')
    expect(screen.getByText('3')).toBeTruthy()
    night.unmount()
    const reporters = show('reporters')
    expect(screen.getByText('Parent One')).toBeTruthy()
    expect(screen.getByText('Parent Two')).toBeTruthy()
    reporters.unmount()
    const milestones = show('milestones')
    expect(screen.getByText('First smile')).toBeTruthy()
    expect(screen.getByText('First wave')).toBeTruthy()
    milestones.unmount()
    const photo = show('photo', report, 0)
    expect(screen.getByText('From the album')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'First smile' })).toBeTruthy()
    const img = document.querySelector('.wrapped-photo')
    expect(img?.getAttribute('src')).toBe('/media/demo-smile.jpg')
    expect(img?.getAttribute('loading')).toBe('lazy')
    expect(img?.getAttribute('decoding')).toBe('async')
    photo.unmount()
    const growth = show('growth')
    expect(screen.getByRole('heading', { name: 'From here to there' })).toBeTruthy()
    expect(screen.getByText('4')).toBeTruthy()
    expect(screen.getByText('7')).toBeTruthy()
    expect(document.querySelectorAll('.directional-range-arrow .icon.flip-rtl').length).toBe(2)
    growth.unmount()
    show('closing')
    expect(screen.getByRole('heading', { name: 'Here’s to Demo Baby' })).toBeTruthy()
  })

  it('keeps Hebrew recap growth arrows aligned with the numbers', () => {
    document.documentElement.dir = 'rtl'
    const growth = show('growth', wrappedReport({ period_kind: 'range', year: null }))
    const range = document.querySelector('.wrapped-chip-value .directional-range')
    expect(range?.textContent).toContain('4')
    expect(range?.textContent).toContain('7')
    expect(range?.querySelector('.directional-range-arrow .icon.flip-rtl')).toBeTruthy()
    growth.unmount()
  })

  it('shows the not-enough hint and skips empty growth', () => {
    const empty = show('intro', wrappedReport({ enough_data: false }))
    expect(screen.getByText('Keep logging — Wrapped fills in as your diary grows.')).toBeTruthy()
    empty.unmount()
    const { container } = show('growth', wrappedReport({ growth: null }))
    expect(container.textContent).toBe('')
  })
})
