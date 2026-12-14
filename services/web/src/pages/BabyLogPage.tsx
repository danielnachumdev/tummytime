import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type CareEvent, type CareStats } from '../api'

const KINDS = [
  { kind: 'pee', labelKey: 'pee' },
  { kind: 'poop', labelKey: 'poop' },
  { kind: 'feed_left', labelKey: 'feedLeft' },
  { kind: 'feed_right', labelKey: 'feedRight' },
] as const

export function BabyLogPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t } = useTranslation()
  const [baby, setBaby] = useState<Baby | null>(null)
  const [events, setEvents] = useState<CareEvent[]>([])
  const [stats, setStats] = useState<CareStats | null>(null)
  const [window, setWindow] = useState('today')
  const [busy, setBusy] = useState(false)

  async function load() {
    const [b, e, s] = await Promise.all([
      api.getBaby(id),
      api.listEvents(id),
      api.stats(id, window),
    ])
    setBaby(b)
    setEvents(e)
    setStats(s)
  }

  useEffect(() => {
    void load()
  }, [id, window])

  async function log(kind: string) {
    setBusy(true)
    try {
      await api.createEvent(id, { kind })
      await load()
    } finally {
      setBusy(false)
    }
  }

  if (!baby) return <p className="muted">{t('loading')}</p>

  return (
    <>
      <div className="row" style={{ marginBottom: '1rem' }}>
        <Link className="btn btn-ghost" to="/">
          ← {t('home')}
        </Link>
        <Link className="btn" to={`/babies/${id}`}>
          {baby.name}
        </Link>
      </div>

      <section className="panel">
        <h2>
          {t('quickLog')} · {baby.name}
        </h2>
        <div className="quick-grid">
          {KINDS.map((k) => (
            <button
              key={k.kind}
              className="quick-btn"
              disabled={busy}
              type="button"
              onClick={() => void log(k.kind)}
            >
              {t(k.labelKey)}
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>{t('stats')}</h2>
        <div className="row">
          {[
            ['today', 'today'],
            ['7d', 'last7'],
            ['30d', 'last30'],
          ].map(([value, key]) => (
            <button
              key={value}
              className={`btn ${window === value ? 'btn-primary' : ''}`}
              type="button"
              onClick={() => setWindow(value)}
            >
              {t(key)}
            </button>
          ))}
        </div>
        {stats && (
          <ul className="list">
            {KINDS.map((k) => (
              <li key={k.kind}>
                <span>{t(k.labelKey)}</span>
                <span>
                  {stats.counts[k.kind] ?? 0}
                  {stats.hours_since[k.kind] != null
                    ? ` · ${t('hoursAgo', { hours: stats.hours_since[k.kind] })}`
                    : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>{t('timeline')}</h2>
        <ul className="list">
          {events.map((e) => (
            <li key={e.id}>
              <span>
                {t(
                  e.kind === 'feed_left'
                    ? 'feedLeft'
                    : e.kind === 'feed_right'
                      ? 'feedRight'
                      : e.kind,
                )}
              </span>
              <span className="muted">{new Date(e.recorded_at).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
