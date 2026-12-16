/**
 * Unit checks for firsts reel slides.
 * Run via: npm run test:firsts-reel
 */
import { buildFirstsSlides } from '../src/lib/firstsReel.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

assert(buildFirstsSlides([]).length === 0, 'empty')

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

assert(slides.length === 3, 'skips unachieved')
assert(slides[0].title === 'First roll', 'chronological first')
assert(slides[0].imageUrl == null, 'video-only → no imageUrl')
assert(slides[1].title === 'Same day later id', 'same day sorts by id')
assert(slides[2].imageUrl === '/m/smile.jpg', 'picks image media')

console.log('test-firsts-reel: ok')
