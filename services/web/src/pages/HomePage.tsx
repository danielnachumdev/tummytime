import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type Tip } from '../api'
import { useAuth } from '../auth'
import i18n from '../i18n'

export function HomePage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [babies, setBabies] = useState<Baby[]>([])
  const [tip, setTip] = useState<Tip | null>(null)
  const [name, setName] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [sex, setSex] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    try {
      const list = await api.listBabies()
      setBabies(list)
      const active = list.find((b) => b.active) || list[0]
      if (active) {
        setTip(await api.todayTip(active.id, i18n.language))
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function onAdd(e: FormEvent) {
    e.preventDefault()
    setError('')
    try {
      await api.createBaby({
        name,
        birth_date: birthDate,
        sex: sex || null,
      })
      setName('')
      setBirthDate('')
      setSex('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  if (loading) return <p className="muted">{t('loading')}</p>

  return (
    <>
      {tip && (
        <section className="panel">
          <h2>{t('todayTip')}</h2>
          <strong>{tip.title}</strong>
          <p className="muted">{tip.body}</p>
        </section>
      )}

      <section className="panel">
        <h2>{t('babies')}</h2>
        {babies.length === 0 ? (
          <p className="muted">{t('noBabies')}</p>
        ) : (
          <ul className="list">
            {babies.map((b) => (
              <li key={b.id}>
                <div>
                  <Link to={`/babies/${b.id}`}>
                    <strong>{b.name}</strong>
                  </Link>
                  <div className="muted">{t('ageDays', { days: b.age_days })}</div>
                </div>
                <Link className="btn" to={`/babies/${b.id}/log`}>
                  {t('quickLog')}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>{t('addBaby')}</h2>
        <form className="stack" onSubmit={onAdd}>
          <label>
            {t('babyName')}
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label>
            {t('birthDate')}
            <input
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              required
            />
          </label>
          <label>
            {t('sex')}
            <select value={sex} onChange={(e) => setSex(e.target.value)}>
              <option value="">{t('other')}</option>
              <option value="female">{t('female')}</option>
              <option value="male">{t('male')}</option>
            </select>
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary" type="submit">
            {t('save')}
          </button>
        </form>
        {user && <p className="muted">{user.email}</p>}
      </section>
    </>
  )
}
