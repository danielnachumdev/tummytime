import { describe, expect, it } from 'vitest'
import { buildGrowthStory } from '../../src/lib/growthStory'

const baby = {
  name: 'Demo Baby',
  birth_date: '2025-01-01',
  birth_weight_kg: 3.2,
  birth_height_cm: 50,
  birth_head_cm: 34.5,
  avatar_url: null,
}

describe('buildGrowthStory', () => {
  it('needs measurements before it can draw arcs', () => {
    const empty = buildGrowthStory(baby, [])
    expect(empty.enough).toBe(false)
    expect(empty.weight).toBeNull()
    expect(empty.height).toBeNull()
  })

  it('starts a weight arc at birth', () => {
    const oneWeight = buildGrowthStory(baby, [
      {
        recorded_at: '2025-06-01T12:00:00Z',
        weight_kg: 7.1,
        height_cm: null,
        weight_percentile: 40,
        height_percentile: null,
      },
    ])
    expect(oneWeight.enough).toBe(true)
    expect(oneWeight.weight?.startValue).toBe(3.2)
    expect(oneWeight.weight?.endValue).toBe(7.1)
    expect(oneWeight.weight?.endPercentile).toBe(40)
  })

  it('builds a height arc from two measurements', () => {
    const twoHeight = buildGrowthStory(
      { ...baby, birth_height_cm: null },
      [
        {
          recorded_at: '2025-03-01T12:00:00Z',
          weight_kg: null,
          height_cm: 55,
          weight_percentile: null,
          height_percentile: 30,
        },
        {
          recorded_at: '2025-09-01T12:00:00Z',
          weight_kg: null,
          height_cm: 68,
          weight_percentile: null,
          height_percentile: 45,
        },
      ],
      new Date('2025-09-10T12:00:00Z'),
    )
    expect(twoHeight.enough).toBe(true)
    expect(twoHeight.height?.startValue).toBe(55)
    expect(twoHeight.height?.endValue).toBe(68)
    expect(twoHeight.daysSinceLast).toBe(9)
    expect(twoHeight.rangeStart).toBe('2025-03-01T12:00:00Z')
    expect(twoHeight.heightPoints.map((p) => p.value)).toEqual([55, 68])
  })

  it('builds weight and height trend points, including birth when present', () => {
    const story = buildGrowthStory(baby, [
      {
        recorded_at: '2025-06-01T12:00:00Z',
        weight_kg: 7.1,
        height_cm: 62,
        weight_percentile: 40,
        height_percentile: 45,
      },
      {
        recorded_at: '2025-09-01T12:00:00Z',
        weight_kg: 8.4,
        height_cm: 68,
        weight_percentile: 48,
        height_percentile: 50,
      },
    ])
    expect(story.weightPoints.map((p) => p.value)).toEqual([3.2, 7.1, 8.4])
    expect(story.heightPoints.map((p) => p.value)).toEqual([50, 62, 68])
    expect(story.weightPoints[0]?.at).toBe('2025-01-01')
  })
})
