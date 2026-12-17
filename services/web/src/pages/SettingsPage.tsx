import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type ReminderRule } from '../api'
import { useAuth } from '../auth'
import { AppVersion, useAppVersion } from '../components/AppVersion'
import { Badge } from '../components/Badge'
import { Button, ButtonLink } from '../components/Button'
import { Disclosure } from '../components/Disclosure'
import { TextAreaField, TextField } from '../components/Field'
import { EmptyState, errorMessage, Notice } from '../components/Feedback'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { Section } from '../components/Section'
import { SegmentedControl } from '../components/SegmentedControl'
import { SettingList, SettingRow } from '../components/SettingRow'
import { Switch } from '../components/Switch'
import { useToast } from '../components/Toast'
import { applyTheme, readThemePreference, type ThemePreference } from '../lib/theme'
import { useConfirmDialog } from '../lib/useConfirmDialog'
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

type PanelId = 'push' | 'care-nudges' | 'reminders' | 'lupa' | 'account'

const PANEL_IDS: PanelId[] = ['push', 'care-nudges', 'reminders', 'lupa', 'account']

function pushPermission(): NotificationPermission | 'unsupported' {
  return pushSupported() ? Notification.permission : 'unsupported'
}

function panelFromHash(hash: string): PanelId | null {
  const id = decodeURIComponent(hash.replace(/^#/, ''))
  // Legacy #access deep link opened the family/admin section; now account.
  if (id === 'access') return 'account'
  return PANEL_IDS.includes(id as PanelId) ? (id as PanelId) : null
}

export function SettingsPage() {
  const { t, i18n } = useTranslation()
  const { user, setUser, refresh } = useAuth()
  const toast = useToast()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const appVersion = useAppVersion()
  const { hash } = useLocation()
  const [rules, setRules] = useState<ReminderRule[]>([])
  const [error, setError] = useState('')
  const [theme, setThemeState] = useState<ThemePreference>(readThemePreference)
  const [permission, setPermission] = useState(pushPermission)
  const [customTitle, setCustomTitle] = useState('')
  const [customBody, setCustomBody] = useState('')
  const [fireAt, setFireAt] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [lupaConnected, setLupaConnected] = useState(false)
  const [lupaOauthAvailable, setLupaOauthAvailable] = useState(true)
  const [searchParams, setSearchParams] = useSearchParams()
  const [openPanel, setOpenPanel] = useState<PanelId | null>(() => panelFromHash(hash))

  const load = useCallback(async () => {
    try {
      const [reminderRows, lupa] = await Promise.all([api.listReminders(), api.lupaStatus()])
      setRules(reminderRows)
      setLupaConnected(Boolean(lupa.connected))
      setLupaOauthAvailable(lupa.oauth_available !== false && lupa.availability !== 'tbd')
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const flag = searchParams.get('lupa')
    if (!flag) return
    if (flag === 'connected') {
      toast({ message: t('lupaConnectedToast') })
      void load()
      setOpenPanel('lupa')
    } else if (flag === 'error') {
      const detail = searchParams.get('detail')
      setError(detail ? `${t('lupaConnectError')}: ${detail}` : t('lupaConnectError'))
      setOpenPanel('lupa')
    }
    const next = new URLSearchParams(searchParams)
    next.delete('lupa')
    next.delete('detail')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams, t, toast, load])

  useEffect(() => {
    const panel = panelFromHash(hash)
    if (panel) setOpenPanel(panel)
  }, [hash])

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
  const nudgesEnabled = user?.preferences?.nudges_enabled === true
  const nudgesPush = user?.preferences?.nudges_push !== false
  const nudgesInApp = user?.preferences?.nudges_in_app !== false
  const nudgeFeedGap = user?.preferences?.nudge_feed_gap !== false
  const nudgeDiaperGap = user?.preferences?.nudge_diaper_gap !== false
  const nudgeMeasurementGap = user?.preferences?.nudge_measurement_gap !== false
  const canAdmin = Boolean(user?.permissions?.includes('app:admin'))
  const canTokens = Boolean(user?.permissions?.includes('tokens:manage'))
  const enabledReminders = useMemo(() => rules.filter((r) => r.enabled).length, [rules])

  function setActivityUpdates(enabled: boolean) {
    void run('activity_updates', async () => {
      setUser(await api.patchPreferences({ activity_updates: enabled }))
    })
  }

  function setNudgePref(
    key:
      | 'nudges_enabled'
      | 'nudges_push'
      | 'nudges_in_app'
      | 'nudge_feed_gap'
      | 'nudge_diaper_gap'
      | 'nudge_measurement_gap',
    enabled: boolean,
  ) {
    void run(key, async () => {
      setUser(await api.patchPreferences({ [key]: enabled }))
    })
  }

  function updateRule(rule: ReminderRule, body: Partial<ReminderRule>) {
    void run(`rule-${rule.id}`, async () => {
      const updated = await api.updateReminder(rule.id, body)
      setRules((list) => list.map((r) => (r.id === updated.id ? updated : r)))
    })
  }

  function deleteRule(rule: ReminderRule) {
    void (async () => {
      const ok = await confirm({
        title: t('delete'),
        message: t('confirmDeleteReminder'),
        confirmLabel: t('delete'),
        danger: true,
      })
      if (!ok) return
      await run(`rule-${rule.id}`, async () => {
        await api.deleteReminder(rule.id)
        await load()
      })
    })()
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

  function togglePanel(id: PanelId, next: boolean) {
    setOpenPanel(next ? id : openPanel === id ? null : openPanel)
  }

  const pushMeta =
    permission === 'unsupported'
      ? t('pushUnsupportedShort')
      : permission === 'denied'
        ? t('pushDeniedShort')
        : permission === 'granted'
          ? t('pushStatusOn')
          : t('pushStatusOff')

  const lupaMeta = !lupaOauthAvailable
    ? t('lupaTbd')
    : lupaConnected
      ? t('lupaConnected')
      : t('lupaNotConnected')

  const headerSubtitle = [user?.display_name, user?.family_name].filter(Boolean).join(' · ')

  return (
    <div className="settings">
      {confirmDialog}
      <PageHeader
        title={t('settings')}
        subtitle={headerSubtitle || undefined}
        actions={
          <Button variant="danger" size="sm" icon="logout" busy={busy === 'logout'} onClick={logout}>
            {t('logout')}
          </Button>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}

      {(canAdmin || canTokens) && (
        <nav className="settings-destinations" aria-label={t('settingsDestinationsLabel')}>
          {canAdmin && (
            <ButtonLink to="/admin" variant="secondary" size="sm" icon="user">
              {t('destAdmin')}
            </ButtonLink>
          )}
          {canTokens && (
            <ButtonLink to="/tokens" variant="secondary" size="sm" icon="key">
              {t('destTokens')}
            </ButtonLink>
          )}
        </nav>
      )}

      <Section title={t('appearance')} icon="sun" id="appearance">
        <SettingList>
          <SettingRow title={t('language')}>
            <SegmentedControl
              label={t('language')}
              value={i18n.language === 'en' ? 'en' : 'he'}
              onChange={setLocale}
              options={[
                { value: 'he', label: <span lang="he">עברית</span> },
                { value: 'en', label: <span lang="en">English</span> },
              ]}
            />
          </SettingRow>
          <SettingRow title={t('theme')}>
            <SegmentedControl<ThemePreference>
              label={t('theme')}
              value={theme}
              onChange={setTheme}
              options={[
                { value: 'light', label: t('light'), icon: 'sun' },
                { value: 'dark', label: t('dark'), icon: 'moon' },
                { value: 'device', label: t('device'), icon: 'monitor' },
                { value: 'smart', label: t('smart'), icon: 'clock' },
              ]}
            />
          </SettingRow>
        </SettingList>
      </Section>

      <div className="settings-panels">
        <Disclosure
          id="push"
          icon="bell"
          label={t('notifications')}
          meta={pushMeta}
          open={openPanel === 'push'}
          onOpenChange={(open) => togglePanel('push', open)}
        >
          <p className="settings-panel-hint">{t('pushHint')}</p>
          {permission === 'unsupported' ? (
            <Notice tone="info">{t('pushUnsupported')}</Notice>
          ) : permission === 'denied' ? (
            <Notice tone="error">{t('pushDenied')}</Notice>
          ) : null}
          <SettingList>
            {permission !== 'unsupported' && permission !== 'denied' && (
              <SettingRow
                title={t('enablePush')}
                hint={permission === 'granted' ? t('pushStatusOn') : t('pushStatusOff')}
              >
                <Button
                  variant={permission === 'granted' ? 'secondary' : 'primary'}
                  icon="bell"
                  busy={busy === 'push'}
                  onClick={onPush}
                >
                  {permission === 'granted' ? t('pushResubscribe') : t('enable')}
                </Button>
              </SettingRow>
            )}
            <SettingRow title={t('activityUpdates')} hint={t('activityUpdatesHint')}>
              <Switch
                checked={activityUpdatesEnabled}
                onChange={setActivityUpdates}
                label={t('activityUpdates')}
                disabled={busy === 'activity_updates'}
              />
            </SettingRow>
          </SettingList>
        </Disclosure>

        <Disclosure
          id="care-nudges"
          icon="bell"
          label={t('careNudges')}
          meta={nudgesEnabled ? t('nudgesStatusOn') : t('nudgesStatusOff')}
          open={openPanel === 'care-nudges'}
          onOpenChange={(open) => togglePanel('care-nudges', open)}
        >
          <p className="settings-panel-hint">{t('careNudgesHint')}</p>
          <SettingList>
            <SettingRow title={t('nudgesEnabled')} hint={t('nudgesEnabledHint')}>
              <Switch
                checked={nudgesEnabled}
                onChange={(v) => setNudgePref('nudges_enabled', v)}
                label={t('nudgesEnabled')}
                disabled={busy === 'nudges_enabled'}
              />
            </SettingRow>
            <SettingRow title={t('nudgesInApp')} hint={t('nudgesInAppHint')}>
              <Switch
                checked={nudgesInApp}
                onChange={(v) => setNudgePref('nudges_in_app', v)}
                label={t('nudgesInApp')}
                disabled={!nudgesEnabled || busy === 'nudges_in_app'}
              />
            </SettingRow>
            <SettingRow title={t('nudgesPush')} hint={t('nudgesPushHint')}>
              <Switch
                checked={nudgesPush}
                onChange={(v) => setNudgePref('nudges_push', v)}
                label={t('nudgesPush')}
                disabled={!nudgesEnabled || busy === 'nudges_push'}
              />
            </SettingRow>
            <SettingRow title={t('nudgeFeedGap')} hint={t('nudgeFeedGapHint')}>
              <Switch
                checked={nudgeFeedGap}
                onChange={(v) => setNudgePref('nudge_feed_gap', v)}
                label={t('nudgeFeedGap')}
                disabled={!nudgesEnabled || busy === 'nudge_feed_gap'}
              />
            </SettingRow>
            <SettingRow title={t('nudgeDiaperGap')} hint={t('nudgeDiaperGapHint')}>
              <Switch
                checked={nudgeDiaperGap}
                onChange={(v) => setNudgePref('nudge_diaper_gap', v)}
                label={t('nudgeDiaperGap')}
                disabled={!nudgesEnabled || busy === 'nudge_diaper_gap'}
              />
            </SettingRow>
            <SettingRow title={t('nudgeMeasurementGap')} hint={t('nudgeMeasurementGapHint')}>
              <Switch
                checked={nudgeMeasurementGap}
                onChange={(v) => setNudgePref('nudge_measurement_gap', v)}
                label={t('nudgeMeasurementGap')}
                disabled={!nudgesEnabled || busy === 'nudge_measurement_gap'}
              />
            </SettingRow>
          </SettingList>
        </Disclosure>

        <Disclosure
          id="reminders"
          icon="clock"
          label={t('reminders')}
          meta={
            rules.length === 0
              ? t('remindersEmpty')
              : t('remindersStatus', { enabled: enabledReminders, total: rules.length })
          }
          open={openPanel === 'reminders'}
          onOpenChange={(open) => togglePanel('reminders', open)}
        >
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
                    title={
                      rule.kind === 'custom' && rule.custom_title
                        ? rule.custom_title
                        : t(meta.titleKey)
                    }
                    meta={
                      rule.kind === 'custom' && rule.custom_body
                        ? rule.custom_body
                        : t(meta.bodyKey)
                    }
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
                            updateRule(
                              rule,
                              isGap ? { threshold_hours: value } : { cadence_days: value },
                            )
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
              <TextField
                label={t('title')}
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                required
              />
              <TextAreaField
                label={t('notes')}
                value={customBody}
                rows={2}
                onChange={(e) => setCustomBody(e.target.value)}
              />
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
        </Disclosure>

        <Disclosure
          id="lupa"
          icon="link"
          label={t('lupa')}
          meta={lupaMeta}
          open={openPanel === 'lupa'}
          onOpenChange={(open) => togglePanel('lupa', open)}
        >
          <p className="settings-panel-hint">
            {lupaOauthAvailable ? t('lupaHint') : t('lupaTbdHint')}
          </p>
          <SettingList>
            <SettingRow
              title={t('lupaConnection')}
              hint={
                !lupaOauthAvailable
                  ? t('lupaTbd')
                  : lupaConnected
                    ? t('lupaConnected')
                    : t('lupaNotConnected')
              }
            >
              {!lupaOauthAvailable ? (
                <Badge variant="tag">{t('lupaTbd')}</Badge>
              ) : lupaConnected ? (
                <Button
                  variant="secondary"
                  icon="logout"
                  busy={busy === 'lupa-disconnect'}
                  onClick={() =>
                    void run('lupa-disconnect', async () => {
                      await api.lupaOAuthDisconnect()
                      setLupaConnected(false)
                      toast({ message: t('lupaDisconnectedToast') })
                    })
                  }
                >
                  {t('lupaDisconnect')}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  icon="external"
                  busy={busy === 'lupa-connect'}
                  onClick={() =>
                    void run('lupa-connect', async () => {
                      const { authorize_url } = await api.lupaOAuthStart()
                      window.location.assign(authorize_url)
                    })
                  }
                >
                  {t('lupaConnect')}
                </Button>
              )}
            </SettingRow>
          </SettingList>
        </Disclosure>

        <Disclosure
          id="account"
          icon="user"
          label={t('account')}
          meta={user?.email ?? undefined}
          open={openPanel === 'account'}
          onOpenChange={(open) => togglePanel('account', open)}
        >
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
          <p className="settings-panel-hint">
            {canAdmin ? t('familyAccessAdminHint') : t('familyAccessHint')}
          </p>
        </Disclosure>
      </div>

      <AppVersion info={appVersion} />
    </div>
  )
}
