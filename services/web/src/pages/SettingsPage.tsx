import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type ReminderRule } from '../api'
import { useAuth } from '../auth'
import { enableWebPush, pushSupported } from '../lib/webPush'

export function SettingsPage() {
  const { t, i18n: i18next } = useTranslation()
  const { user, setUser, refresh } = useAuth()
  const [rules, setRules] = useState<ReminderRule[]>([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [customTitle, setCustomTitle] = useState('')
  const [customBody, setCustomBody] = useState('')
  const [fireAt, setFireAt] = useState('')

  async function load() {
    setRules(await api.listReminders())
  }

  useEffect(() => {
    void load()
  }, [])

  async function invite() {
    setError('')
    try {
      const inv = await api.createInvite()
      const link = `${window.location.origin}${inv.accept_path}`
      await navigator.clipboard.writeText(link)
      setMessage(`${t('copyInvite')}: ${link}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  async function onPush() {
    setError('')
    try {
      await enableWebPush()
      setMessage(t('enablePush'))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  async function setLocale(locale: string) {
    await i18next.changeLanguage(locale)
    const updated = await api.patchPreferences({ locale })
    setUser(updated)
  }

  async function setTheme(theme: string) {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('tummytime.theme', theme)
    } catch {
      /* ignore */
    }
    const updated = await api.patchPreferences({ theme })
    setUser(updated)
  }

  async function toggleRule(rule: ReminderRule) {
    await api.updateReminder(rule.id, { enabled: !rule.enabled })
    await load()
  }

  async function saveThreshold(rule: ReminderRule, value: number) {
    await api.updateReminder(rule.id, { threshold_hours: value })
    await load()
  }

  async function saveCadence(rule: ReminderRule, value: number) {
    await api.updateReminder(rule.id, { cadence_days: value })
    await load()
  }

  async function addCustom(e: FormEvent) {
    e.preventDefault()
    await api.createReminder({
      kind: 'custom',
      custom_title: customTitle,
      custom_body: customBody,
      fire_at: fireAt ? new Date(fireAt).toISOString() : null,
      enabled: true,
    })
    setCustomTitle('')
    setCustomBody('')
    setFireAt('')
    await load()
  }

  async function logout() {
    await api.logout()
    setUser(null)
    await refresh()
  }

  return (
    <>
      <section className="panel stack" id="invite">
        <h2>{t('settings')}</h2>
        <div className="row">
          <button className="btn" type="button" onClick={() => void setLocale('he')}>
            עברית
          </button>
          <button className="btn" type="button" onClick={() => void setLocale('en')}>
            English
          </button>
          <button className="btn" type="button" onClick={() => void setTheme('light')}>
            {t('light')}
          </button>
          <button className="btn" type="button" onClick={() => void setTheme('dark')}>
            {t('dark')}
          </button>
        </div>
        <button className="btn btn-primary" type="button" onClick={() => void invite()}>
          {t('invite')}
        </button>
        {pushSupported() && (
          <>
            <button className="btn" type="button" onClick={() => void onPush()}>
              {t('enablePush')}
            </button>
            <p className="muted">{t('pushHint')}</p>
          </>
        )}
        <button className="btn" type="button" onClick={() => void logout()}>
          {t('logout')}
        </button>
        {user && <p className="muted">{user.email}</p>}
        {message && <p>{message}</p>}
        {error && <p className="error">{error}</p>}
      </section>

      <section className="panel" id="reminders">
        <h2>{t('reminders')}</h2>
        <ul className="list">
          {rules.map((rule) => (
            <li key={rule.id} style={{ display: 'block' }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <strong>{rule.kind}</strong>
                <label className="row" style={{ margin: 0 }}>
                  {t('enabled')}
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={() => void toggleRule(rule)}
                  />
                </label>
              </div>
              {rule.kind === 'feed_gap' || rule.kind === 'diaper_gap' ? (
                <label>
                  {t('thresholdHours')}
                  <input
                    type="number"
                    step="0.5"
                    defaultValue={rule.threshold_hours ?? undefined}
                    onBlur={(e) => void saveThreshold(rule, Number(e.target.value))}
                  />
                </label>
              ) : null}
              {rule.kind === 'measurement_cadence' ? (
                <label>
                  {t('cadenceDays')}
                  <input
                    type="number"
                    defaultValue={rule.cadence_days ?? undefined}
                    onBlur={(e) => void saveCadence(rule, Number(e.target.value))}
                  />
                </label>
              ) : null}
              {rule.quiet_hours_start != null && (
                <p className="muted">
                  {t('quietHours')}: {rule.quiet_hours_start}–{rule.quiet_hours_end}
                </p>
              )}
              {rule.kind === 'custom' && (
                <button
                  className="btn"
                  type="button"
                  onClick={() => void api.deleteReminder(rule.id).then(load)}
                >
                  {t('delete')}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>{t('customReminder')}</h2>
        <form className="stack" onSubmit={addCustom}>
          <label>
            {t('title')}
            <input value={customTitle} onChange={(e) => setCustomTitle(e.target.value)} required />
          </label>
          <label>
            {t('notes')}
            <textarea value={customBody} onChange={(e) => setCustomBody(e.target.value)} />
          </label>
          <label>
            When
            <input
              type="datetime-local"
              value={fireAt}
              onChange={(e) => setFireAt(e.target.value)}
              required
            />
          </label>
          <button className="btn btn-primary" type="submit">
            {t('save')}
          </button>
        </form>
      </section>
    </>
  )
}
