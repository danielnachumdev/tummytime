import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { api, type Track } from '../api'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { TextField } from '../components/Field'
import { EmptyState, errorMessage, Notice } from '../components/Feedback'
import { Icon } from '../components/Icon'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { Section } from '../components/Section'
import { SegmentedControl } from '../components/SegmentedControl'
import { useConfirmDialog } from '../lib/useConfirmDialog'
import {
  isLoopbackIpHost,
  isYouTubeHost,
  localhostMirrorUrl,
  resolveMusicEmbed,
  type MusicEmbed,
} from '../musicEmbed'
import './MusicPage.css'

type AddMode = 'link' | 'upload'
type PlayMode = 'upload' | 'embed' | null

function sourceLabel(track: Track, t: TFunction): string {
  if (track.source !== 'external') return t('sourceUpload')
  const url = track.external_url ?? ''
  if (/spotify\./i.test(url) || /^spotify:/i.test(url)) return 'Spotify'
  if (/youtu\.?be/i.test(url)) return 'YouTube'
  return t('sourceLink')
}

function trackEmbed(track: Track): MusicEmbed | null {
  if (track.source !== 'external') return null
  const url = track.external_url ?? track.play_url
  if (!url) return null
  return resolveMusicEmbed(url)
}

function openExternal(url: string) {
  // YouTube ToS: do not suppress Referer with noreferrer on window.open.
  const features = isYouTubeHost(url) ? 'noopener' : 'noopener,noreferrer'
  window.open(url, '_blank', features)
}

export function MusicPage() {
  const { t } = useTranslation()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const [tracks, setTracks] = useState<Track[]>([])
  const [loaded, setLoaded] = useState(false)
  const [mode, setMode] = useState<AddMode>('link')
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [uploadTitle, setUploadTitle] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [current, setCurrent] = useState<Track | null>(null)
  const [playMode, setPlayMode] = useState<PlayMode>(null)
  const [embed, setEmbed] = useState<MusicEmbed | null>(null)
  const [playing, setPlaying] = useState(false)

  async function load() {
    try {
      setTracks(await api.listTracks())
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setLoaded(true)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  function stopUploadAudio() {
    const audio = audioRef.current
    if (!audio) return
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }

  function clearPlayer() {
    stopUploadAudio()
    setCurrent(null)
    setPlayMode(null)
    setEmbed(null)
    setPlaying(false)
  }

  async function addExternal(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api.createExternalTrack({ title, external_url: url })
      setTitle('')
      setUrl('')
      await load()
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setBusy(false)
    }
  }

  async function onUpload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const fileInput = form.elements.namedItem('file') as HTMLInputElement
    const file = fileInput.files?.[0]
    if (!file) return
    setError('')
    setBusy(true)
    try {
      await api.uploadTrack(uploadTitle || file.name, file)
      setUploadTitle('')
      form.reset()
      await load()
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setBusy(false)
    }
  }

  function playUpload(track: Track) {
    const audio = audioRef.current
    if (!audio || !track.play_url) return
    setEmbed(null)
    setPlayMode('upload')
    setCurrent(track)
    if (current?.id === track.id && playMode === 'upload') {
      if (audio.paused) void audio.play()
      else audio.pause()
      return
    }
    stopUploadAudio()
    audio.src = track.play_url
    void audio.play()
  }

  function playEmbed(track: Track, next: MusicEmbed) {
    stopUploadAudio()
    setPlayMode('embed')
    setCurrent(track)
    setEmbed(next)
    setPlaying(true)
  }

  function toggle(track: Track) {
    if (track.source === 'upload') {
      if (!track.play_url) return
      playUpload(track)
      return
    }

    const resolved = trackEmbed(track)
    if (resolved) {
      if (current?.id === track.id && playMode === 'embed') return
      playEmbed(track, resolved)
      return
    }

    const fallback = track.play_url ?? track.external_url
    if (fallback) openExternal(fallback)
  }

  async function remove(track: Track) {
    const ok = await confirm({
      title: t('delete'),
      message: t('confirmDeleteTrack', { title: track.title }),
      confirmLabel: t('delete'),
      danger: true,
    })
    if (!ok) return
    try {
      await api.deleteTrack(track.id)
      if (current?.id === track.id) clearPlayer()
      await load()
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }

  const showPlayer = Boolean(current && playMode)
  const youtubePlaying = playMode === 'embed' && embed?.provider === 'youtube'
  const spotifyHint =
    playMode === 'embed' && embed?.provider === 'spotify' ? t('spotifyEmbedHint') : null
  const youtubeLoopbackHint =
    youtubePlaying && isLoopbackIpHost() ? t('youtubeLoopbackHint') : null
  const youtubeEmbedHint =
    youtubePlaying && !youtubeLoopbackHint ? t('youtubeEmbedHint') : null
  const localhostUrl = youtubeLoopbackHint ? localhostMirrorUrl() : null

  return (
    <>
      {confirmDialog}
      <PageHeader title={t('music')} subtitle={t('musicSubtitle')} />
      {error && <Notice tone="error">{error}</Notice>}
      {youtubeLoopbackHint && (
        <Notice tone="info">
          {youtubeLoopbackHint}
          {localhostUrl && (
            <>
              {' '}
              <a href={localhostUrl}>{localhostUrl.replace(/\/$/, '')}</a>
            </>
          )}
        </Notice>
      )}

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
            onClick={clearPlayer}
          />
        </div>

        <audio
          ref={audioRef}
          className={playMode === 'upload' ? undefined : 'now-playing-audio-hidden'}
          controls={playMode === 'upload'}
          playsInline
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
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

      <Section title={t('library')} icon="music" action={<Badge>{tracks.length}</Badge>}>
        {loaded && tracks.length === 0 ? (
          <EmptyState icon="music" title={t('musicEmpty')} body={t('musicEmptyHint')} />
        ) : (
          <List>
            {tracks.map((track) => {
              const isCurrent = current?.id === track.id
              const external = track.source === 'external'
              const canEmbed = Boolean(trackEmbed(track))
              const showPause = isCurrent && playing && track.source === 'upload'
              return (
                <ListRow
                  key={track.id}
                  icon={external ? 'link' : 'music'}
                  tone={isCurrent ? 'brand' : undefined}
                  title={track.title}
                  meta={sourceLabel(track, t)}
                  trailing={
                    <>
                      <Button
                        variant={isCurrent && playing ? 'primary' : 'secondary'}
                        size="sm"
                        iconOnly
                        icon={showPause ? 'pause' : 'play'}
                        aria-label={showPause ? t('pause') : t('play')}
                        title={showPause ? t('pause') : canEmbed || !external ? t('play') : t('open')}
                        onClick={() => toggle(track)}
                      />
                      {external && (
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          icon="external"
                          aria-label={t('openExternally')}
                          title={t('openExternally')}
                          onClick={() => {
                            const resolved = trackEmbed(track)
                            openExternal(resolved?.openUrl ?? track.play_url ?? track.external_url ?? '')
                          }}
                        />
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        icon="trash"
                        aria-label={t('delete')}
                        title={t('delete')}
                        onClick={() => void remove(track)}
                      />
                    </>
                  }
                />
              )
            })}
          </List>
        )}
      </Section>

      <Section
        title={t('addTrack')}
        icon="plus"
        variant="raised"
        action={
          <SegmentedControl<AddMode>
            label={t('addTrack')}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'link', label: t('linkTab'), icon: 'link' },
              { value: 'upload', label: t('uploadTab'), icon: 'upload' },
            ]}
          />
        }
      >
        {mode === 'link' ? (
          <form className="form" onSubmit={addExternal}>
            <TextField label={t('title')} value={title} onChange={(e) => setTitle(e.target.value)} required />
            <TextField
              label={t('url')}
              type="url"
              inputMode="url"
              placeholder="https://open.spotify.com/… or https://youtu.be/…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              hint={t('externalTrackHint')}
              required
            />
            <Button variant="primary" type="submit" icon="plus" busy={busy}>
              {t('save')}
            </Button>
          </form>
        ) : (
          <form className="form" onSubmit={onUpload}>
            <TextField
              label={t('title')}
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              hint={t('uploadTitleHint')}
            />
            <TextField label={t('audioFile')} name="file" type="file" accept="audio/*" required />
            <Button variant="primary" type="submit" icon="upload" busy={busy}>
              {t('uploadTrack')}
            </Button>
          </form>
        )}
      </Section>
    </>
  )
}
