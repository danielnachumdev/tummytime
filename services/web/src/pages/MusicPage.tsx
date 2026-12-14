import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type Track } from '../api'

export function MusicPage() {
  const { t } = useTranslation()
  const [tracks, setTracks] = useState<Track[]>([])
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [uploadTitle, setUploadTitle] = useState('')
  const [error, setError] = useState('')
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [current, setCurrent] = useState<string | null>(null)

  async function load() {
    setTracks(await api.listTracks())
  }

  useEffect(() => {
    void load()
  }, [])

  async function addExternal(e: FormEvent) {
    e.preventDefault()
    setError('')
    try {
      await api.createExternalTrack({ title, external_url: url })
      setTitle('')
      setUrl('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  async function onUpload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const fileInput = form.elements.namedItem('file') as HTMLInputElement
    const file = fileInput.files?.[0]
    if (!file) return
    setError('')
    try {
      await api.uploadTrack(uploadTitle || file.name, file)
      setUploadTitle('')
      form.reset()
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  function play(track: Track) {
    if (!track.play_url) return
    if (track.source === 'external') {
      window.open(track.play_url, '_blank', 'noopener,noreferrer')
      return
    }
    setCurrent(track.play_url)
    const audio = audioRef.current
    if (audio) {
      audio.src = track.play_url
      void audio.play()
    }
  }

  return (
    <>
      <section className="panel">
        <h2>{t('music')}</h2>
        <audio ref={audioRef} controls style={{ width: '100%' }} src={current || undefined} />
        <ul className="list">
          {tracks.map((track) => (
            <li key={track.id}>
              <div>
                <strong>{track.title}</strong>
                <div className="muted">{track.source}</div>
              </div>
              <div className="row">
                <button className="btn" type="button" onClick={() => play(track)}>
                  {track.source === 'external' ? t('open') : t('play')}
                </button>
                <button
                  className="btn"
                  type="button"
                  onClick={() => void api.deleteTrack(track.id).then(load)}
                >
                  {t('delete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>{t('externalTrack')}</h2>
        <form className="stack" onSubmit={addExternal}>
          <label>
            {t('title')}
            <input value={title} onChange={(e) => setTitle(e.target.value)} required />
          </label>
          <label>
            {t('url')}
            <input value={url} onChange={(e) => setUrl(e.target.value)} required />
          </label>
          <button className="btn btn-primary" type="submit">
            {t('save')}
          </button>
        </form>
      </section>

      <section className="panel">
        <h2>{t('uploadTrack')}</h2>
        <form className="stack" onSubmit={onUpload}>
          <label>
            {t('title')}
            <input value={uploadTitle} onChange={(e) => setUploadTitle(e.target.value)} />
          </label>
          <label>
            Audio
            <input name="file" type="file" accept="audio/*" required />
          </label>
          <button className="btn btn-primary" type="submit">
            {t('save')}
          </button>
        </form>
        {error && <p className="error">{error}</p>}
      </section>
    </>
  )
}
