import { describe, expect, it } from 'vitest'
import {
  isLoopbackIpHost,
  isYouTubeHost,
  localhostMirrorUrl,
  resolveMusicEmbed,
} from '../../src/lib/musicEmbed'

const cases: Array<[string, string | null, string?]> = [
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
  ['', null],
  ['   ', null],
  ['not a url', null],
  ['https://www.youtube.com/watch?v=9PhtxqKLvVc&list=PLdemo', 'youtube', 'list=PLdemo'],
  ['https://youtu.be/9PhtxqKLvVc?list=PLdemo', 'youtube', 'list=PLdemo'],
  ['https://www.youtube.com/embed/videoseries?list=PLdemo', 'youtube', 'videoseries'],
  ['https://www.youtube.com/', null],
  ['https://play.spotify.com/playlist/4cOdK2wGLETKBW3PvgPWqT', 'spotify', 'embed/playlist'],
  ['https://open.spotify.com/embed/track/4cOdK2wGLETKBW3PvgPWqT', 'spotify', 'embed/track'],
  ['https://open.spotify.com/user/demo/playlist/4cOdK2wGLETKBW3PvgPWqT', 'spotify', 'embed/playlist'],
  ['spotify:album:4aawyAB9vmqN3uQ7FjRGTy', 'spotify', 'embed/album'],
  ['spotify:episode:4cOdK2wGLETKBW3PvgPWqT', 'spotify', 'embed/episode'],
  ['https://open.spotify.com/artist/4cOdK2wGLETKBW3PvgPWqT', 'spotify', 'embed/artist'],
  ['https://open.spotify.com/show/4cOdK2wGLETKBW3PvgPWqT', 'spotify', 'embed/show'],
]

describe('resolveMusicEmbed', () => {
  it.each(cases)('maps %s', (raw, provider, needle) => {
    const got = resolveMusicEmbed(raw)
    if (provider === null) {
      expect(got).toBeNull()
      return
    }
    expect(got?.provider).toBe(provider)
    expect(got?.embedUrl).toContain(needle)
  })
})

describe('loopback helpers', () => {
  it('detects loopback IP hosts', () => {
    expect(isLoopbackIpHost('127.0.0.1')).toBe(true)
    expect(isLoopbackIpHost('::1')).toBe(true)
    expect(isLoopbackIpHost('localhost')).toBe(false)
    expect(isLoopbackIpHost('tummytime.example.com')).toBe(false)
  })

  it('mirrors a loopback IP origin onto localhost', () => {
    expect(isLoopbackIpHost('[::1]')).toBe(true)
    expect(localhostMirrorUrl('http://127.0.0.1:8088/music?x=1')).toBe(
      'http://localhost:8088/music?x=1',
    )
    expect(localhostMirrorUrl('http://[::1]:8088/music')).toBe('http://localhost:8088/music')
    expect(localhostMirrorUrl('http://localhost:8088/')).toBeNull()
    expect(localhostMirrorUrl('not a url')).toBeNull()
  })

  it('recognizes YouTube hosts and falls back for non-URLs', () => {
    expect(isYouTubeHost('https://music.youtube.com/watch?v=abc')).toBe(true)
    expect(isYouTubeHost('https://example.com/watch')).toBe(false)
    expect(isYouTubeHost('youtu.be/abc')).toBe(true)
    expect(isYouTubeHost('spotify:track:abc')).toBe(false)
  })

  it('uses compact Spotify heights for tracks and taller frames for albums', () => {
    expect(resolveMusicEmbed('spotify:track:4cOdK2wGLETKBW3PvgPWqT')?.height).toBe(152)
    expect(resolveMusicEmbed('spotify:album:4aawyAB9vmqN3uQ7FjRGTy')?.height).toBe(352)
    expect(resolveMusicEmbed('https://www.youtube.com/watch?v=9PhtxqKLvVc')?.openUrl).toBe(
      'https://www.youtube.com/watch?v=9PhtxqKLvVc',
    )
  })
})
