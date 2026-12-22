import type { TFunction } from 'i18next'
import type { Track } from '../../api'
import type { IconName } from '../../components/Icon'
import {
  isYouTubeHost,
  resolveMusicEmbed,
  type MusicEmbed,
} from '../../lib/musicEmbed'

export type TrackSourceKind = 'youtube' | 'spotify' | 'upload' | 'link'

export function trackSourceKind(track: Track): TrackSourceKind {
  if (track.source !== 'external') return 'upload'
  const url = track.external_url ?? ''
  if (/spotify\./i.test(url) || /^spotify:/i.test(url)) return 'spotify'
  if (/youtu\.?be/i.test(url)) return 'youtube'
  return 'link'
}

export function sourceLabel(track: Track, t: TFunction): string {
  const kind = trackSourceKind(track)
  if (kind === 'upload') return t('sourceUpload')
  if (kind === 'spotify') return 'Spotify'
  if (kind === 'youtube') return 'YouTube'
  return t('sourceLink')
}

export function sourceIcon(track: Track): IconName {
  const kind = trackSourceKind(track)
  if (kind === 'youtube') return 'youtube'
  if (kind === 'spotify') return 'spotify'
  if (kind === 'upload') return 'mp3'
  return 'link'
}

export function sourceIconLabel(track: Track, t: TFunction): string {
  const kind = trackSourceKind(track)
  if (kind === 'youtube') return t('sourceYouTube')
  if (kind === 'spotify') return t('sourceSpotify')
  if (kind === 'upload') return t('sourceLocalFile')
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
