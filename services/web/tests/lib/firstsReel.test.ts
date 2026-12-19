import { describe, expect, it } from 'vitest'
import { buildFirstsSlides } from '../../src/lib/firstsReel'

describe('buildFirstsSlides', () => {
  it('returns no slides for an empty list', () => {
    expect(buildFirstsSlides([])).toEqual([])
  })

  it('keeps achieved milestones in chronological order', () => {
    const slides = buildFirstsSlides([
      {
        id: 2,
        title: 'First smile',
        achieved_at: '2025-04-01',
        media: [{ content_type: 'image/jpeg', content_url: '/m/smile.jpg' }],
      },
      {
        id: 1,
        title: 'Not yet',
        achieved_at: null,
        media: [],
      },
      {
        id: 3,
        title: 'First roll',
        achieved_at: '2025-03-15',
        media: [{ content_type: 'video/mp4', content_url: '/m/roll.mp4' }],
      },
      {
        id: 4,
        title: 'Same day later id',
        achieved_at: '2025-03-15',
        media: [],
      },
    ])

    expect(slides).toHaveLength(3)
    expect(slides[0].title).toBe('First roll')
    expect(slides[0].imageUrl).toBeNull()
    expect(slides[1].title).toBe('Same day later id')
    expect(slides[2].imageUrl).toBe('/m/smile.jpg')
  })
})
