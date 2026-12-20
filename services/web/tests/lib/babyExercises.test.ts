import { describe, expect, it } from 'vitest'
import {
  BABY_EXERCISES,
  exerciseBandKey,
  exercisesForAge,
  exercisesForBand,
} from '../../src/lib/babyExercises'

describe('babyExercises', () => {
  it('covers every infographic id used by the catalog', () => {
    const ids = new Set(BABY_EXERCISES.map((item) => item.infographic))
    expect(ids.size).toBe(BABY_EXERCISES.length)
  })

  it('returns the matching age band and four exercises', () => {
    expect(exerciseBandKey(40)).toBe('0_3')
    expect(exercisesForAge(40).map((item) => item.key)).toEqual([
      'exTummyTime',
      'exBicycleLegs',
      'exUprightHold',
      'exSideLying',
    ])
    expect(exerciseBandKey(95)).toBe('3_6')
    expect(exercisesForBand('3_6')).toHaveLength(4)
    expect(exerciseBandKey(800)).toBe('24plus')
    expect(exerciseBandKey(4000)).toBe('24plus')
    expect(exercisesForAge(4000)).toHaveLength(4)
  })

  it('does not overlap day ranges between bands', () => {
    for (let days = 0; days <= 1200; days += 1) {
      expect(exercisesForAge(days)).toHaveLength(4)
    }
  })
})
