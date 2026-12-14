/** Resolve Spotify / YouTube share links into official in-app embed URLs (no API keys). */

export type EmbedProvider = 'youtube' | 'spotify'

export type MusicEmbed = {
  provider: EmbedProvider
  /** Official player iframe src */
  embedUrl: string
  /** Canonical page to open externally */
  openUrl: string
  /** Suggested iframe height in CSS pixels (Spotify layouts); YouTube uses aspect-ratio CSS */
  height: number
}

const SPOTIFY_TYPES = new Set(['track', 'album', 'playlist', 'artist', 'show', 'episode'])

function youtubeVideoEmbed(videoId: string, listId?: string | null): MusicEmbed {
  const params = new URLSearchParams({ autoplay: '1', rel: '0' })
  if (listId) params.set('list', listId)
  return {
    provider: 'youtube',
    embedUrl: `https://www.youtube.com/embed/${videoId}?${params.toString()}`,
    openUrl: listId
      ? `https://www.youtube.com/watch?v=${videoId}&list=${listId}`
      : `https://www.youtube.com/watch?v=${videoId}`,
    height: 220,
  }
}

function youtubePlaylistEmbed(listId: string): MusicEmbed {
  const params = new URLSearchParams({ list: listId, autoplay: '1', rel: '0' })
  return {
    provider: 'youtube',
    embedUrl: `https://www.youtube.com/embed/videoseries?${params.toString()}`,
    openUrl: `https://www.youtube.com/playlist?list=${listId}`,
    height: 220,
  }
}

function parseYouTube(url: URL): MusicEmbed | null {
  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  if (!/(^|\.)youtube\.com$|^youtu\.be$|^music\.youtube\.com$/.test(host)) return null

  const listId = url.searchParams.get('list')
  const v = url.searchParams.get('v')

  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0]
    if (id) return youtubeVideoEmbed(id, listId)
  }

  const parts = url.pathname.split('/').filter(Boolean)
  if (parts[0] === 'embed' && parts[1] && parts[1] !== 'videoseries') {
    return youtubeVideoEmbed(parts[1], listId)
  }
  if (parts[0] === 'shorts' && parts[1]) {
    return youtubeVideoEmbed(parts[1], listId)
  }
  if (parts[0] === 'live' && parts[1]) {
    return youtubeVideoEmbed(parts[1], listId)
  }
  if (v) return youtubeVideoEmbed(v, listId)
  if (listId) return youtubePlaylistEmbed(listId)

  return null
}

function spotifyHeight(type: string): number {
  if (type === 'track' || type === 'episode' || type === 'show') return 152
  return 352
}

function spotifyEmbed(type: string, id: string): MusicEmbed {
  return {
    provider: 'spotify',
    embedUrl: `https://open.spotify.com/embed/${type}/${id}`,
    openUrl: `https://open.spotify.com/${type}/${id}`,
    height: spotifyHeight(type),
  }
}

function parseSpotifyUri(raw: string): MusicEmbed | null {
  const m = /^spotify:(track|album|playlist|artist|show|episode):([a-zA-Z0-9]+)$/i.exec(raw.trim())
  if (!m) return null
  return spotifyEmbed(m[1].toLowerCase(), m[2])
}

function parseSpotify(url: URL): MusicEmbed | null {
  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  if (host !== 'open.spotify.com' && host !== 'play.spotify.com') return null

  const parts = url.pathname.split('/').filter(Boolean)
  // intl-xx / embed prefixes
  let i = 0
  if (parts[i] && /^intl-[a-z]{2}$/i.test(parts[i])) i += 1
  if (parts[i] === 'embed') i += 1

  if (parts[i] === 'user' && parts[i + 2] === 'playlist' && parts[i + 3]) {
    return spotifyEmbed('playlist', parts[i + 3].split('?')[0])
  }

  const type = parts[i]?.toLowerCase()
  const id = parts[i + 1]?.split('?')[0]
  if (type && id && SPOTIFY_TYPES.has(type)) {
    return spotifyEmbed(type, id)
  }
  return null
}

/** Return an official embed target, or null if the URL is not a supported Spotify/YouTube link. */
export function resolveMusicEmbed(rawUrl: string): MusicEmbed | null {
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  const fromUri = parseSpotifyUri(trimmed)
  if (fromUri) return fromUri

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }

  return parseYouTube(url) ?? parseSpotify(url)
}

export function isYouTubeHost(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.replace(/^www\./, '').toLowerCase()
    return /(^|\.)youtube\.com$|^youtu\.be$|^music\.youtube\.com$/.test(host)
  } catch {
    return /youtu\.?be/i.test(rawUrl)
  }
}

/**
 * YouTube often shows "This video is unavailable" for embeds when the parent
 * page origin is a raw loopback IP (127.0.0.1 / ::1). The same embed works on
 * `http://localhost` (and on real hostnames). Detect that local-dev trap.
 */
export function isLoopbackIpHost(hostname: string = typeof window !== 'undefined' ? window.location.hostname : ''): boolean {
  const host = hostname.trim().toLowerCase()
  return host === '127.0.0.1' || host === '::1' || host === '[::1]'
}

/** Same path/query/hash on localhost, preserving port (for the loopback-IP workaround). */
export function localhostMirrorUrl(href: string = typeof window !== 'undefined' ? window.location.href : ''): string | null {
  try {
    const url = new URL(href)
    if (!isLoopbackIpHost(url.hostname)) return null
    url.hostname = 'localhost'
    return url.toString()
  } catch {
    return null
  }
}
