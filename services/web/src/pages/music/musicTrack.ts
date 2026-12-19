import type { TFunction } from 'i18next'
import type { Track } from '../../api'
import {
  isYouTubeHost,
  resolveMusicEmbed,
  type MusicEmbed,
} from '../../lib/musicEmbed'

export function sourceLabel(track: Track, t: TFunction): string {
  if (track.source !== 'external') return t('sourceUpload')
  const url = track.external_url ?? ''
  if (/spotify\./i.test(url) || /^spotify:/i.test(url)) return 'Spotify'
  if (/youtu\.?be/i.test(url)) return 'YouTube'
  return t('sourceLink')
}

export function trackEmbed(track: Track): MusicEmbed | null {
  if (track.source !== 'external') return null
  const url = track.external_url ?? track.play_url
  if (!url) return null
  return resolveMusicEmbed(url)
}

export function openExternal(url: string) {
  // YouTube ToS: do not suppress Referer with noreferrer on window.open.
  const features = isYouTubeHost(url) ? 'noopener' : 'noopener,noreferrer'
  window.open(url, '_blank', features)
}
