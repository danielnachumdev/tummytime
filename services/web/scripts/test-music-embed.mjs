/**
 * Fixture checks for musicEmbed URL → official embed mapping (no test-runner dep).
 * Run via: npm test (or: npx tsx scripts/test-music-embed.mjs after renaming — see below)
 */
import {
  isLoopbackIpHost,
  localhostMirrorUrl,
  resolveMusicEmbed,
} from '../src/musicEmbed.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

const cases = [
  ['https://www.youtube.com/watch?v=9PhtxqKLvVc', 'youtube', 'https://www.youtube.com/embed/9PhtxqKLvVc'],
  ['https://youtu.be/9PhtxqKLvVc', 'youtube', 'https://www.youtube.com/embed/9PhtxqKLvVc'],
  ['https://www.youtube.com/shorts/abc123XYZ_0', 'youtube', 'https://www.youtube.com/embed/abc123XYZ_0'],
  ['https://music.youtube.com/watch?v=9PhtxqKLvVc&list=RDtest', 'youtube', 'https://www.youtube.com/embed/9PhtxqKLvVc'],
  ['https://www.youtube.com/playlist?list=PLtest123', 'youtube', 'videoseries'],
  ['https://www.youtube.com/embed/9PhtxqKLvVc', 'youtube', 'https://www.youtube.com/embed/9PhtxqKLvVc'],
  ['https://www.youtube.com/live/liveVideoId01', 'youtube', 'https://www.youtube.com/embed/liveVideoId01'],
  ['https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT', 'spotify', 'embed/track'],
  ['https://open.spotify.com/intl-he/album/4aawyAB9vmqN3uQ7FjRGTy', 'spotify', 'embed/album'],
  ['spotify:track:4cOdK2wGLETKBW3PvgPWqT', 'spotify', 'embed/track'],
  ['https://example.com/demo', null],
]

for (const [raw, provider, needle] of cases) {
  const got = resolveMusicEmbed(raw)
  if (provider === null) {
    assert(got === null, `expected null for ${raw}, got ${JSON.stringify(got)}`)
    continue
  }
  assert(got?.provider === provider, `provider for ${raw}: ${got?.provider}`)
  assert(got?.embedUrl.includes(needle), `embedUrl for ${raw}: ${got?.embedUrl}`)
}

assert(isLoopbackIpHost('127.0.0.1'), '127.0.0.1 is loopback IP')
assert(isLoopbackIpHost('::1'), '::1 is loopback IP')
assert(!isLoopbackIpHost('localhost'), 'localhost is not a loopback IP host')
assert(!isLoopbackIpHost('tummytime.example.com'), 'public host is not loopback IP')

const mirrored = localhostMirrorUrl('http://127.0.0.1:8088/music?x=1')
assert(mirrored === 'http://localhost:8088/music?x=1', `mirror: ${mirrored}`)
assert(localhostMirrorUrl('http://localhost:8088/') === null, 'localhost mirror is null')

console.log(`musicEmbed fixtures ok (${cases.length} URL cases + loopback helpers)`)
