import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type Track } from '../../api'
import { Badge } from '../../components/Badge'
import { Button } from '../../components/Button'
import { Disclosure } from '../../components/Disclosure'
import { EmptyState, errorMessage, Notice } from '../../components/Feedback'
import { List, ListRow } from '../../components/List'
import { PageHeader } from '../../components/PageHeader'
import { Section } from '../../components/Section'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'
import { useTransferProgress } from '../../hooks/useTransferProgress'
import { TransferProgressBar } from '../../components/TransferProgressBar'
import {
  isLoopbackIpHost,
  localhostMirrorUrl,
  type MusicEmbed,
} from '../../lib/musicEmbed'
import { AddTrackForms, type AddMode } from './AddTrackForms'
import { NowPlaying } from './NowPlaying'
import { openExternal, sourceIcon, sourceIconLabel, sourceLabel, trackEmbed } from './musicTrack'
import './MusicPage.css'

type PlayMode = 'upload' | 'embed' | null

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
  const transfer = useTransferProgress()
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
      await api.uploadTrack(uploadTitle || file.name, file, { onProgress: transfer.onProgress })
      setUploadTitle('')
      form.reset()
      await load()
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      transfer.clearProgress()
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
      <PageHeader title={t('music')} subtitle={t('musicSubtitle')} backTo="/activities" />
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

      <NowPlaying
        current={current}
        playMode={playMode}
        embed={embed}
        audioRef={audioRef}
        youtubePlaying={youtubePlaying}
        spotifyHint={spotifyHint}
        youtubeEmbedHint={youtubeEmbedHint}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onClear={clearPlayer}
      />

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
                  icon={sourceIcon(track)}
                  iconLabel={sourceIconLabel(track, t)}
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

      <Disclosure label={t('addTrack')} icon="plus">
        <AddTrackForms
          mode={mode}
          title={title}
          url={url}
          uploadTitle={uploadTitle}
          busy={busy}
          onMode={setMode}
          onTitle={setTitle}
          onUrl={setUrl}
          onUploadTitle={setUploadTitle}
          onAddExternal={(e) => void addExternal(e)}
          onUpload={(e) => void onUpload(e)}
        />
        <TransferProgressBar progress={transfer.progress} />
      </Disclosure>
    </>
  )
}
