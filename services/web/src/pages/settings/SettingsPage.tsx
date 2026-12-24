import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type ReminderRule } from '../../api'
import { useAuth } from '../../auth'
import { Button } from '../../components/Button'
import { DisclosureLink } from '../../components/Disclosure'
import { errorMessage, Notice } from '../../components/Feedback'
import { PageHeader } from '../../components/PageHeader'
import { SegmentedControl } from '../../components/SegmentedControl'
import { useToast } from '../../components/Toast'
import { lupaConnectorAvailable, lupaLocalhostOnly } from '../../lib/lupaAvailability'
import { applyTheme, readThemePreference, type ThemePreference } from '../../lib/theme'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'
import { enableWebPush, pushSupported } from '../../lib/webPush'
import { SettingsAccountPanel } from './SettingsAccountPanel'
import { SettingsDangerZone } from './SettingsDangerZone'
import { SettingsFamilyArchiveSection } from './SettingsFamilyArchiveSection'
import { SettingsFamilyMigrationSection } from './SettingsFamilyMigrationSection'
import { SettingsFamilyBabiesPanel } from './SettingsFamilyBabiesPanel'
import { SettingsFamilyInvitesPanel } from './SettingsFamilyInvitesPanel'
import { SettingsAppearanceSection } from './SettingsAppearanceSection'
import { SettingsTimezoneRow } from './SettingsTimezoneRow'
import { SettingsLupaPanel } from './SettingsLupaPanel'
import { SettingsNudgesPanel, type NudgePrefKey } from './SettingsNudgesPanel'
import { SettingsPushPanel } from './SettingsPushPanel'
import { SettingsFeedLoggingPanel } from './SettingsFeedLoggingPanel'
import { SettingsQuickActionsPanel } from './SettingsQuickActionsPanel'
import { SettingsRemindersPanel } from './SettingsRemindersPanel'
import { isAdvancedPanel, panelFromHash, type PanelId } from './settingsPanels'
import './SettingsPage.css'

function pushPermission(): NotificationPermission | 'unsupported' {
  return pushSupported() ? Notification.permission : 'unsupported'
}

export function SettingsPage() {
  const { t, i18n } = useTranslation()
  const { user, setUser, refresh } = useAuth()
  const toast = useToast()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const { hash } = useLocation()
  const navigate = useNavigate()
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
  const [lupaOnlyLocalhost, setLupaOnlyLocalhost] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()
  const [openPanel, setOpenPanel] = useState<PanelId | null>(() => panelFromHash(hash))
  const [advanced, setAdvanced] = useState(user?.preferences?.settings_advanced === true)

  const load = useCallback(async () => {
    try {
      const [reminderRows, lupa] = await Promise.all([api.listReminders(), api.lupaStatus()])
      setRules(reminderRows)
      setLupaConnected(Boolean(lupa.connected))
      setLupaOauthAvailable(lupaConnectorAvailable(lupa))
      setLupaOnlyLocalhost(lupaLocalhostOnly(lupa))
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

  useEffect(() => {
    setAdvanced(user?.preferences?.settings_advanced === true)
  }, [user?.preferences?.settings_advanced])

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
  const canInvite = Boolean(user?.permissions?.includes('family:invite'))
  const enabledReminders = useMemo(() => rules.filter((r) => r.enabled).length, [rules])

  function setActivityUpdates(enabled: boolean) {
    void run('activity_updates', async () => {
      setUser(await api.patchPreferences({ activity_updates: enabled }))
    })
  }

  function setNudgePref(key: NudgePrefKey, enabled: boolean) {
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

  const lupaCallback = searchParams.get('lupa') === 'connected' || searchParams.get('lupa') === 'error'
  const showAdvanced = advanced || isAdvancedPanel(openPanel) || lupaCallback

  function setSettingsMode(next: 'simple' | 'advanced') {
    const on = next === 'advanced'
    setAdvanced(on)
    if (!on && (isAdvancedPanel(openPanel) || lupaCallback)) {
      setOpenPanel(null)
      navigate('/settings', { replace: true })
    }
    void run('settings_advanced', async () => {
      setUser(await api.patchPreferences({ settings_advanced: on }))
    })
  }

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
      <div className="settings-mode">
        <SegmentedControl<'simple' | 'advanced'>
          label={t('settingsMode')}
          value={showAdvanced ? 'advanced' : 'simple'}
          stretch
          onChange={setSettingsMode}
          options={[
            { value: 'simple', label: t('settingsSimple') },
            { value: 'advanced', label: t('settingsAdvanced') },
          ]}
        />
      </div>

      <section className="settings-scope" aria-labelledby="settings-you">
        <h2 id="settings-you">{t('settingsYou')}</h2>
        <p>{t('settingsYouHint')}</p>
        <SettingsAppearanceSection
          language={i18n.language}
          theme={theme}
          onLocale={setLocale}
          onTheme={setTheme}
        />
        <div className="settings-panels">
          <SettingsTimezoneRow
            mode={String(user?.preferences?.timezone_mode ?? 'auto')}
            override={
              typeof user?.preferences?.timezone === 'string' ? user.preferences.timezone : null
            }
            detected={
              typeof user?.preferences?.detected_timezone === 'string'
                ? user.preferences.detected_timezone
                : null
            }
            disabled={busy === 'timezone'}
            open={openPanel === 'timezone'}
            onOpenChange={(open) => togglePanel('timezone', open)}
            onChange={(next) => {
              void run('timezone', async () => {
                setUser(await api.patchPreferences(next))
              })
            }}
          />
          <SettingsPushPanel
            open={openPanel === 'push'}
            onOpenChange={(open) => togglePanel('push', open)}
            permission={permission}
            busy={busy}
            activityUpdatesEnabled={activityUpdatesEnabled}
            onPush={onPush}
            onActivityUpdates={setActivityUpdates}
          />
          <SettingsAccountPanel
            open={openPanel === 'account'}
            onOpenChange={(open) => togglePanel('account', open)}
            user={user}
            canAdmin={canAdmin}
            canInvite={canInvite}
          />
          {showAdvanced && (
            <>
              <SettingsNudgesPanel
                open={openPanel === 'care-nudges'}
                onOpenChange={(open) => togglePanel('care-nudges', open)}
                busy={busy}
                nudgesEnabled={nudgesEnabled}
                nudgesInApp={nudgesInApp}
                nudgesPush={nudgesPush}
                nudgeFeedGap={nudgeFeedGap}
                nudgeDiaperGap={nudgeDiaperGap}
                nudgeMeasurementGap={nudgeMeasurementGap}
                onPref={setNudgePref}
              />
              <SettingsLupaPanel
                open={openPanel === 'lupa'}
                onOpenChange={(open) => togglePanel('lupa', open)}
                lupaOauthAvailable={lupaOauthAvailable}
                lupaLocalhostOnly={lupaOnlyLocalhost}
                lupaConnected={lupaConnected}
                busy={busy}
                run={(key, action) => void run(key, action)}
                onDisconnected={() => setLupaConnected(false)}
              />
            </>
          )}
          {showAdvanced && canTokens && (
            <nav className="settings-destinations" aria-label={t('settingsDestinationsLabel')}>
              <DisclosureLink to="/tokens" icon="key" label={t('destTokens')} />
            </nav>
          )}
        </div>
      </section>

      <section className="settings-scope" aria-labelledby="settings-family">
        <h2 id="settings-family">{t('settingsFamily')}</h2>
        <p>{t('settingsFamilyHint')}</p>
        <div className="settings-panels">
          <SettingsFamilyBabiesPanel
            open={openPanel === 'family-babies'}
            onOpenChange={(open) => togglePanel('family-babies', open)}
            addOpen={hash === '#add-baby'}
          />
          <SettingsQuickActionsPanel
            open={openPanel === 'quick-actions'}
            onOpenChange={(open) => togglePanel('quick-actions', open)}
          />
          <SettingsFeedLoggingPanel
            open={openPanel === 'feed-logging'}
            onOpenChange={(open) => togglePanel('feed-logging', open)}
          />
          <SettingsRemindersPanel
            open={openPanel === 'reminders'}
            onOpenChange={(open) => togglePanel('reminders', open)}
            rules={rules}
            enabledReminders={enabledReminders}
            busy={busy}
            customTitle={customTitle}
            customBody={customBody}
            fireAt={fireAt}
            onCustomTitle={setCustomTitle}
            onCustomBody={setCustomBody}
            onFireAt={setFireAt}
            onUpdateRule={updateRule}
            onDeleteRule={deleteRule}
            onAddCustom={addCustom}
          />
          {canInvite && (
            <SettingsFamilyInvitesPanel
              open={openPanel === 'family-invites'}
              onOpenChange={(open) => togglePanel('family-invites', open)}
            />
          )}
          {showAdvanced && (
            <>
              <SettingsFamilyArchiveSection
                open={openPanel === 'family-archive'}
                onOpenChange={(open) => togglePanel('family-archive', open)}
              />
              <SettingsFamilyMigrationSection
                open={openPanel === 'family-migration'}
                onOpenChange={(open) => togglePanel('family-migration', open)}
              />
            </>
          )}
        </div>
        {showAdvanced && <SettingsDangerZone familyName={user?.family_name} />}
      </section>
    </div>
  )
}
