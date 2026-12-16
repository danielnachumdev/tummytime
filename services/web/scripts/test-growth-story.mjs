/**
 * Unit checks for growth story model.
 * Run via: npm run test:growth-story
 */
import { buildGrowthStory } from '../src/lib/growthStory.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

const baby = {
  name: 'Demo Baby',
  birth_date: '2025-01-01',
  birth_weight_kg: 3.2,
  birth_height_cm: 50,
  avatar_url: null,
}

const empty = buildGrowthStory(baby, [])
assert(!empty.enough, 'no measurements → not enough')
assert(empty.weight == null && empty.height == null, 'empty arcs')

const oneWeight = buildGrowthStory(baby, [
  {
    recorded_at: '2025-06-01T12:00:00Z',
    weight_kg: 7.1,
    height_cm: null,
    weight_percentile: 40,
    height_percentile: null,
  },
])
assert(oneWeight.enough, 'birth + one weight → enough')
assert(oneWeight.weight?.startValue === 3.2, 'weight starts at birth')
assert(oneWeight.weight?.endValue === 7.1, 'weight ends at latest')
assert(oneWeight.weight?.endPercentile === 40, 'keeps end percentile')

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
assert(twoHeight.enough && twoHeight.height, 'two heights enough')
assert(twoHeight.height.startValue === 55 && twoHeight.height.endValue === 68, 'height arc')
assert(twoHeight.daysSinceLast === 9, 'days since last')
assert(twoHeight.rangeStart === '2025-03-01T12:00:00Z', 'range start')

console.log('test-growth-story: ok')
