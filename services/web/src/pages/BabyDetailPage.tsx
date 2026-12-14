import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  api,
  type Baby,
  type CatalogMilestone,
  type Measurement,
  type Milestone,
  type Tip,
} from '../api'
import i18n from '../i18n'

export function BabyDetailPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t } = useTranslation()
  const [baby, setBaby] = useState<Baby | null>(null)
  const [measurements, setMeasurements] = useState<Measurement[]>([])
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [catalog, setCatalog] = useState<CatalogMilestone[]>([])
  const [tips, setTips] = useState<Tip[]>([])
  const [weight, setWeight] = useState('')
  const [height, setHeight] = useState('')

  async function load() {
    const [b, m, ms, cat, tipList] = await Promise.all([
      api.getBaby(id),
      api.listMeasurements(id),
      api.listMilestones(id),
      api.milestoneCatalog(),
      api.listTips(id, i18n.language),
    ])
    setBaby(b)
    setMeasurements(m)
    setMilestones(ms)
    setCatalog(cat)
    setTips(tipList)
  }

  useEffect(() => {
    void load()
  }, [id])

  async function onMeasure(e: FormEvent) {
    e.preventDefault()
    await api.createMeasurement(id, {
      weight_kg: weight ? Number(weight) : undefined,
      height_cm: height ? Number(height) : undefined,
    })
    setWeight('')
    setHeight('')
    await load()
  }

  async function addCatalog(key: string, title: string) {
    await api.createMilestone(id, {
      title,
      catalog_key: key,
      achieved_at: new Date().toISOString().slice(0, 10),
    })
    await load()
  }

  if (!baby) return <p className="muted">{t('loading')}</p>

  const age = baby.age_days
  const relevantTips = tips.filter((tip) => tip.days_from <= age && tip.days_to >= age)

  return (
    <>
      <div className="row" style={{ marginBottom: '1rem' }}>
        <Link className="btn btn-ghost" to="/">
          ← {t('home')}
        </Link>
        <Link className="btn btn-primary" to={`/babies/${id}/log`}>
          {t('quickLog')}
        </Link>
      </div>

      <section className="panel">
        <h2>{baby.name}</h2>
        <p className="muted">{t('ageDays', { days: baby.age_days })}</p>
      </section>

      <section className="panel">
        <h2>{t('growth')}</h2>
        <form className="stack" onSubmit={onMeasure}>
          <div className="row">
            <label style={{ flex: 1 }}>
              {t('weightKg')}
              <input
                type="number"
                step="0.01"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
              />
            </label>
            <label style={{ flex: 1 }}>
              {t('heightCm')}
              <input
                type="number"
                step="0.1"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
              />
            </label>
          </div>
          <button className="btn btn-primary" type="submit">
            {t('save')}
          </button>
        </form>
        <ul className="list">
          {measurements.map((m) => (
            <li key={m.id}>
              <span>
                {m.weight_kg != null && `${m.weight_kg} kg`}
                {m.weight_kg != null && m.height_cm != null && ' · '}
                {m.height_cm != null && `${m.height_cm} cm`}
              </span>
              <span className="muted">
                {m.weight_percentile != null &&
                  `${t('percentile')} W ${m.weight_percentile}%`}
                {m.height_percentile != null &&
                  ` H ${m.height_percentile}%`}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>{t('milestones')}</h2>
        <ul className="list">
          {milestones.map((m) => (
            <li key={m.id}>
              <span>{m.title}</span>
              <span className="muted">{m.achieved_at || '—'}</span>
            </li>
          ))}
        </ul>
        <p className="muted">{t('addFromCatalog')}</p>
        <div className="row">
          {catalog.map((c) => (
            <button
              key={c.key}
              className="btn"
              type="button"
              onClick={() =>
                void addCatalog(c.key, i18n.language === 'he' ? c.title_he : c.title_en)
              }
            >
              {i18n.language === 'he' ? c.title_he : c.title_en}
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>{t('tips')}</h2>
        <ul className="list">
          {(relevantTips.length ? relevantTips : tips.slice(0, 3)).map((tip) => (
            <li key={tip.id} style={{ display: 'block' }}>
              <strong>{tip.title}</strong>
              <div className="muted">{tip.body}</div>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
