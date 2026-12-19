import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { Track } from '../../api'
import { Button } from '../../components/Button'
import { Icon } from '../../components/Icon'
import type { MusicEmbed } from '../../lib/musicEmbed'
import { openExternal } from './musicTrack'

type PlayMode = 'upload' | 'embed' | null

type Props = {
  current: Track | null
  playMode: PlayMode
  embed: MusicEmbed | null
  audioRef: RefObject<HTMLAudioElement | null>
  youtubePlaying: boolean
  spotifyHint: string | null
  youtubeEmbedHint: string | null
  onPlay: () => void
  onPause: () => void
  onEnded: () => void
  onClear: () => void
}

export function NowPlaying({
  current,
  playMode,
  embed,
  audioRef,
  youtubePlaying,
  spotifyHint,
  youtubeEmbedHint,
  onPlay,
  onPause,
  onEnded,
  onClear,
}: Props) {
  const { t } = useTranslation()
  const showPlayer = Boolean(current && playMode)

  return (
    <div className={showPlayer ? 'now-playing visible' : 'now-playing'} aria-hidden={!showPlayer}>
      <span className="now-playing-icon">
        <Icon name="music" size={20} />
      </span>
      <div className="now-playing-text">
        <span className="now-playing-label">{t('nowPlaying')}</span>
        <span className="now-playing-title">{current?.title}</span>
      </div>
      <div className="now-playing-actions">
        {embed && (
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            icon="external"
            aria-label={t('openExternally')}
            title={t('openExternally')}
            onClick={() => openExternal(embed.openUrl)}
          />
        )}
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          icon="x"
          aria-label={t('stopPlayback')}
          title={t('stopPlayback')}
          onClick={onClear}
        />
      </div>

      <audio
        ref={audioRef}
        className={playMode === 'upload' ? undefined : 'now-playing-audio-hidden'}
        controls={playMode === 'upload'}
        playsInline
        preload="metadata"
        onPlay={onPlay}
        onPause={onPause}
        onEnded={onEnded}
      />

      {youtubePlaying && embed && (
        <div className="now-playing-embed now-playing-embed-youtube">
          <iframe
            key={embed.embedUrl}
            title={current?.title ?? 'YouTube'}
            src={embed.embedUrl}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      )}

      {playMode === 'embed' && embed?.provider === 'spotify' && (
        <div className="now-playing-embed now-playing-embed-spotify">
          <iframe
            key={embed.embedUrl}
            title={current?.title ?? 'Spotify'}
            src={embed.embedUrl}
            height={embed.height}
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            loading="lazy"
          />
        </div>
      )}

      {spotifyHint && <p className="now-playing-hint">{spotifyHint}</p>}
      {youtubeEmbedHint && <p className="now-playing-hint">{youtubeEmbedHint}</p>}
    </div>
  )
}
