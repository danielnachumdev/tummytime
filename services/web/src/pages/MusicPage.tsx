import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { api, type Track } from '../api'
import { Button } from '../components/Button'
import { TextField } from '../components/Field'
import { EmptyState, errorMessage, Notice } from '../components/Feedback'
import { Icon } from '../components/Icon'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { Section } from '../components/Section'
import { SegmentedControl } from '../components/SegmentedControl'

type AddMode = 'link' | 'upload'

function sourceLabel(track: Track, t: TFunction): string {
  if (track.source !== 'external') return t('sourceUpload')
  const url = track.external_url ?? ''
  if (/spotify\./i.test(url)) return 'Spotify'
  if (/youtu\.?be/i.test(url)) return 'YouTube'
  return t('sourceLink')
}

export function MusicPage() {
  const { t } = useTranslation()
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

  function toggle(track: Track) {
    if (!track.play_url) return
    if (track.source === 'external') {
      window.open(track.play_url, '_blank', 'noopener,noreferrer')
      return
    }
    const audio = audioRef.current
    if (!audio) return
    if (current?.id === track.id) {
      if (audio.paused) void audio.play()
      else audio.pause()
      return
    }
    setCurrent(track)
    audio.src = track.play_url
    void audio.play()
  }

  async function remove(track: Track) {
    if (!window.confirm(t('confirmDeleteTrack', { title: track.title }))) return
    try {
      await api.deleteTrack(track.id)
      if (current?.id === track.id) {
        audioRef.current?.pause()
        setCurrent(null)
      }
      await load()
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }

  return (
    <>
      <PageHeader title={t('music')} subtitle={t('musicSubtitle')} />
      {error && <Notice tone="error">{error}</Notice>}

      <div className={current ? 'now-playing visible' : 'now-playing'} aria-hidden={!current}>
        <span className="now-playing-icon">
          <Icon name="music" size={20} />
        </span>
        <div className="now-playing-text">
          <span className="now-playing-label">{t('nowPlaying')}</span>
          <span className="now-playing-title">{current?.title}</span>
        </div>
        <audio
          ref={audioRef}
          controls
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />
      </div>

      <Section title={t('library')} icon="music" action={<span className="section-count">{tracks.length}</span>}>
        {loaded && tracks.length === 0 ? (
          <EmptyState icon="music" title={t('musicEmpty')} body={t('musicEmptyHint')} />
        ) : (
          <List>
            {tracks.map((track) => {
              const isCurrent = current?.id === track.id
              const external = track.source === 'external'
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
                        icon={external ? 'external' : isCurrent && playing ? 'pause' : 'play'}
                        aria-label={external ? t('open') : isCurrent && playing ? t('pause') : t('play')}
                        title={external ? t('open') : t('play')}
                        onClick={() => toggle(track)}
                      />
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
              placeholder="https://open.spotify.com/…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              hint={t('externalTrack')}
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
