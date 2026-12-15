import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type ReminderRule } from '../api'
import { useAuth } from '../auth'
import { Button, ButtonLink } from '../components/Button'
import { Disclosure } from '../components/Disclosure'
import { TextAreaField, TextField } from '../components/Field'
import { EmptyState, errorMessage, Notice } from '../components/Feedback'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { Section } from '../components/Section'
import { SegmentedControl } from '../components/SegmentedControl'
import { Switch } from '../components/Switch'
import { useToast } from '../components/Toast'
import { applyTheme, readThemePreference, type ThemePreference } from '../lib/theme'
import { enableWebPush, pushSupported } from '../lib/webPush'
import type { IconName } from '../components/Icon'
import './SettingsPage.css'

const REMINDER_META: Record<string, { titleKey: string; bodyKey: string; icon: IconName }> = {
  feed_gap: { titleKey: 'reminderFeedGap', bodyKey: 'reminderFeedGapHint', icon: 'breastLeft' },
  diaper_gap: { titleKey: 'reminderDiaperGap', bodyKey: 'reminderDiaperGapHint', icon: 'poop' },
  daily_tip: { titleKey: 'reminderDailyTip', bodyKey: 'reminderDailyTipHint', icon: 'bulb' },
  measurement_cadence: {
    titleKey: 'reminderMeasurement',
    bodyKey: 'reminderMeasurementHint',
    icon: 'scale',
  },
  custom: { titleKey: 'customReminder', bodyKey: 'reminderCustomHint', icon: 'bell' },
}

function pushPermission(): NotificationPermission | 'unsupported' {
  return pushSupported() ? Notification.permission : 'unsupported'
}

export function SettingsPage() {
  const { t, i18n } = useTranslation()
  const { user, setUser, refresh } = useAuth()
  const toast = useToast()
  const [rules, setRules] = useState<ReminderRule[]>([])
  const [error, setError] = useState('')
  const [inviteLink, setInviteLink] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [theme, setThemeState] = useState<ThemePreference>(readThemePreference)
  const [permission, setPermission] = useState(pushPermission)
  const [customTitle, setCustomTitle] = useState('')
  const [customBody, setCustomBody] = useState('')
  const [fireAt, setFireAt] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setRules(await api.listReminders())
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load])

  async function run(key: string, action: () => Promise<void>) {
    setError('')
    setBusy(key)
    try {
      await action()
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setBusy(null)
    }
  }

  function setLocale(locale: string) {
    void run('locale', async () => {
      await i18n.changeLanguage(locale)
      setUser(await api.patchPreferences({ locale }))
    })
  }

  function setTheme(next: ThemePreference) {
    setThemeState(next)
    applyTheme(next)
    void run('theme', async () => {
      setUser(await api.patchPreferences({ theme: next }))
    })
  }

  function createInvite() {
    void run('invite', async () => {
      const inv = await api.createInvite({
        email: inviteEmail.trim() ? inviteEmail.trim() : null,
      })
      setInviteLink(`${window.location.origin}${inv.accept_path}`)
      setInviteEmail('')
    })
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteLink)
      toast({ message: t('copyInvite') })
    } catch {
      toast({ tone: 'error', message: t('copyFailed') })
    }
  }

  function onPush() {
    void run('push', async () => {
      try {
        await enableWebPush()
        toast({ message: t('pushEnabled') })
      } finally {
        setPermission(pushPermission())
      }
    })
  }

  const activityUpdatesEnabled = user?.preferences?.activity_updates !== false

  function setActivityUpdates(enabled: boolean) {
    void run('activity_updates', async () => {
      setUser(await api.patchPreferences({ activity_updates: enabled }))
    })
  }

  function updateRule(rule: ReminderRule, body: Partial<ReminderRule>) {
    void run(`rule-${rule.id}`, async () => {
      const updated = await api.updateReminder(rule.id, body)
      setRules((list) => list.map((r) => (r.id === updated.id ? updated : r)))
    })
  }

  function deleteRule(rule: ReminderRule) {
    if (!window.confirm(t('confirmDeleteReminder'))) return
    void run(`rule-${rule.id}`, async () => {
      await api.deleteReminder(rule.id)
      await load()
    })
  }

  function addCustom(e: FormEvent) {
    e.preventDefault()
    void run('custom', async () => {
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
      toast({ message: t('reminderSaved') })
    })
  }

  function logout() {
    void run('logout', async () => {
      await api.logout()
      setUser(null)
      await refresh()
    })
  }

  return (
    <>
      <PageHeader title={t('settings')} subtitle={user?.family_name ?? undefined} />
      {error && <Notice tone="error">{error}</Notice>}

      <Section title={t('appearance')} icon="sun" id="appearance">
        <div className="setting-row">
          <div className="setting-text">
            <span className="setting-title">{t('language')}</span>
          </div>
          <SegmentedControl
            label={t('language')}
            value={i18n.language === 'en' ? 'en' : 'he'}
            onChange={setLocale}
            options={[
              { value: 'he', label: <span lang="he">עברית</span> },
              { value: 'en', label: <span lang="en">English</span> },
            ]}
          />
        </div>
        <div className="setting-row">
          <div className="setting-text">
            <span className="setting-title">{t('theme')}</span>
          </div>
          <SegmentedControl<ThemePreference>
            label={t('theme')}
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'light', label: t('light'), icon: 'sun' },
              { value: 'dark', label: t('dark'), icon: 'moon' },
              { value: 'system', label: t('system'), icon: 'monitor' },
            ]}
          />
        </div>
      </Section>

      {user?.permissions?.includes('users:admin') && (
        <Section title={t('adminTitle')} icon="sliders" id="admin" description={t('adminSettingsHint')}>
          <ButtonLink to="/admin" variant="secondary" icon="user" iconEnd="chevronRight">
            {t('adminManage')}
          </ButtonLink>
        </Section>
      )}

      <Section title={t('family')} icon="userPlus" id="invite" description={t('inviteHint')}>
        <TextField
          label={t('inviteEmailOptional')}
          type="email"
          inputMode="email"
          autoComplete="email"
          value={inviteEmail}
          onChange={(e) => setInviteEmail(e.target.value)}
          hint={t('inviteEmailOptionalHint')}
          placeholder="partner@example.com"
          maxLength={320}
        />
        <Button variant="primary" icon="link" busy={busy === 'invite'} onClick={createInvite}>
          {t('createInviteLink')}
        </Button>
        {inviteLink ? (
          <div className="copy-field">
            <input className="input" readOnly value={inviteLink} aria-label={t('inviteLink')} onFocus={(e) => e.target.select()} />
            <Button variant="primary" icon="copy" onClick={() => void copyInvite()}>
              {t('copy')}
            </Button>
          </div>
        ) : null}
      </Section>

      {user?.permissions?.includes('tokens:manage') && (
        <Section title={t('tokensTitle')} icon="key" id="api-tokens" description={t('tokensSettingsHint')}>
          <ButtonLink to="/tokens" variant="secondary" icon="key" iconEnd="chevronRight">
            {t('tokensManage')}
          </ButtonLink>
        </Section>
      )}

      <Section title={t('notifications')} icon="bell" id="push" description={t('pushHint')}>
        {permission === 'unsupported' ? (
          <Notice tone="info">{t('pushUnsupported')}</Notice>
        ) : permission === 'denied' ? (
          <Notice tone="error">{t('pushDenied')}</Notice>
        ) : (
          <div className="setting-row">
            <div className="setting-text">
              <span className="setting-title">{t('enablePush')}</span>
              <span className="setting-hint">
                {permission === 'granted' ? t('pushStatusOn') : t('pushStatusOff')}
              </span>
            </div>
            <Button
              variant={permission === 'granted' ? 'secondary' : 'primary'}
              icon="bell"
              busy={busy === 'push'}
              onClick={onPush}
            >
              {permission === 'granted' ? t('pushResubscribe') : t('enable')}
            </Button>
          </div>
        )}
        <div className="setting-row">
          <div className="setting-text">
            <span className="setting-title">{t('activityUpdates')}</span>
            <span className="setting-hint">{t('activityUpdatesHint')}</span>
          </div>
          <Switch
            checked={activityUpdatesEnabled}
            onChange={setActivityUpdates}
            label={t('activityUpdates')}
            disabled={busy === 'activity_updates'}
          />
        </div>
      </Section>

      <Section title={t('reminders')} icon="clock" id="reminders">
        {rules.length === 0 ? (
          <EmptyState icon="bell" title={t('remindersEmpty')} />
        ) : (
          <List>
            {rules.map((rule) => {
              const meta = REMINDER_META[rule.kind] ?? REMINDER_META.custom
              const isGap = rule.kind === 'feed_gap' || rule.kind === 'diaper_gap'
              return (
                <ListRow
                  key={rule.id}
                  icon={meta.icon}
                  tone={rule.enabled ? 'brand' : undefined}
                  title={rule.kind === 'custom' && rule.custom_title ? rule.custom_title : t(meta.titleKey)}
                  meta={rule.kind === 'custom' && rule.custom_body ? rule.custom_body : t(meta.bodyKey)}
                  trailing={
                    <>
                      {rule.kind === 'custom' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          icon="trash"
                          aria-label={t('delete')}
                          title={t('delete')}
                          onClick={() => deleteRule(rule)}
                        />
                      )}
                      <Switch
                        checked={rule.enabled}
                        label={t('enabled')}
                        disabled={busy === `rule-${rule.id}`}
                        onChange={(enabled) => updateRule(rule, { enabled })}
                      />
                    </>
                  }
                >
                  {(isGap || rule.kind === 'measurement_cadence') && (
                    <label className="inline-number">
                      <span>{isGap ? t('thresholdHours') : t('cadenceDays')}</span>
                      <input
                        className="input"
                        type="number"
                        inputMode="decimal"
                        min={isGap ? 0.5 : 1}
                        step={isGap ? 0.5 : 1}
                        defaultValue={(isGap ? rule.threshold_hours : rule.cadence_days) ?? undefined}
                        onBlur={(e) => {
                          const value = Number(e.target.value)
                          if (!value) return
                          updateRule(rule, isGap ? { threshold_hours: value } : { cadence_days: value })
                        }}
                      />
                    </label>
                  )}
                  {rule.quiet_hours_start != null && rule.quiet_hours_end != null && (
                    <span className="list-meta">
                      {t('quietHours')}: {rule.quiet_hours_start}:00–{rule.quiet_hours_end}:00
                    </span>
                  )}
                </ListRow>
              )
            })}
          </List>
        )}
        <Disclosure label={t('customReminder')} icon="plus">
          <form className="form" onSubmit={addCustom}>
            <TextField label={t('title')} value={customTitle} onChange={(e) => setCustomTitle(e.target.value)} required />
            <TextAreaField label={t('notes')} value={customBody} rows={2} onChange={(e) => setCustomBody(e.target.value)} />
            <TextField
              label={t('when')}
              type="datetime-local"
              value={fireAt}
              onChange={(e) => setFireAt(e.target.value)}
              required
            />
            <Button variant="primary" type="submit" icon="plus" busy={busy === 'custom'}>
              {t('save')}
            </Button>
          </form>
        </Disclosure>
      </Section>

      <Section title={t('account')} icon="user" id="account">
        {user && (
          <dl className="account-details">
            <div>
              <dt>{t('displayName')}</dt>
              <dd>{user.display_name}</dd>
            </div>
            <div>
              <dt>{t('email')}</dt>
              <dd>
                <bdi>{user.email}</bdi>
              </dd>
            </div>
            {user.family_name && (
              <div>
                <dt>{t('familyName')}</dt>
                <dd>{user.family_name}</dd>
              </div>
            )}
          </dl>
        )}
        <Button variant="danger" icon="logout" busy={busy === 'logout'} onClick={logout}>
          {t('logout')}
        </Button>
      </Section>
    </>
  )
}
