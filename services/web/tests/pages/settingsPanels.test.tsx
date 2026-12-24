import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SettingsAccountPanel } from '../../src/pages/settings/SettingsAccountPanel'
import { SettingsAppearanceSection } from '../../src/pages/settings/SettingsAppearanceSection'
import { SettingsLupaPanel } from '../../src/pages/settings/SettingsLupaPanel'
import { SettingsNudgesPanel } from '../../src/pages/settings/SettingsNudgesPanel'
import { SettingsPushPanel } from '../../src/pages/settings/SettingsPushPanel'
import { SettingsRemindersPanel } from '../../src/pages/settings/SettingsRemindersPanel'
import { AppProviders } from '../helpers/render'
import { stubFamilyApi } from '../helpers/apiRouter'
import { demoReminder, demoUser } from '../helpers/fixtures'

describe('settings panels', () => {
  it('changes appearance preferences', () => {
    const onLocale = vi.fn()
    const onTheme = vi.fn()
    render(
      <SettingsAppearanceSection
        language="en"
        theme="light"
        onLocale={onLocale}
        onTheme={onTheme}
      />,
    )
    fireEvent.click(screen.getByRole('radio', { name: 'עברית' }))
    expect(onLocale).toHaveBeenCalledWith('he')
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(onTheme).toHaveBeenCalledWith('dark')
  })

  it('renders push, nudges, reminders, lupa, and account panels', () => {
    const onPush = vi.fn()
    const onPref = vi.fn()
    const onUpdate = vi.fn()
    const onDelete = vi.fn()
    render(
      <AppProviders>
        <SettingsPushPanel
          open
          onOpenChange={vi.fn()}
          permission="unsupported"
          busy={null}
          activityUpdatesEnabled
          onPush={onPush}
          onActivityUpdates={vi.fn()}
        />
        <SettingsNudgesPanel
          open
          onOpenChange={vi.fn()}
          busy={null}
          nudgesEnabled
          nudgesInApp
          nudgesPush
          nudgeFeedGap
          nudgeDiaperGap
          nudgeMeasurementGap
          onPref={onPref}
        />
        <SettingsRemindersPanel
          open
          onOpenChange={vi.fn()}
          rules={[demoReminder, { ...demoReminder, id: 8, kind: 'custom', custom_title: 'Demo reminder', custom_body: 'Note' }]}
          enabledReminders={2}
          busy={null}
          customTitle=""
          customBody=""
          fireAt=""
          onCustomTitle={vi.fn()}
          onCustomBody={vi.fn()}
          onFireAt={vi.fn()}
          onUpdateRule={onUpdate}
          onDeleteRule={onDelete}
          onAddCustom={vi.fn()}
        />
        <SettingsLupaPanel
          open
          onOpenChange={vi.fn()}
          lupaOauthAvailable
          lupaLocalhostOnly={false}
          lupaConnected={false}
          busy={null}
          run={(_key, action) => void action()}
          onDisconnected={vi.fn()}
        />
        <SettingsAccountPanel
          open
          onOpenChange={vi.fn()}
          user={demoUser}
          canAdmin={false}
          canInvite={false}
        />
      </AppProviders>,
    )
    expect(screen.getByText(/does not support push/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('switch', { name: 'Enable care nudges' }))
    expect(onPref).toHaveBeenCalled()
    fireEvent.click(screen.getAllByRole('switch', { name: 'Enabled' })[0]!)
    expect(onUpdate).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDelete).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Connect Lupa' })).toBeTruthy()
    expect(screen.getAllByText('parent@example.com').length).toBeGreaterThan(0)
  })

  it('shows denied push and connected or unavailable Lupa states', () => {
    const { rerender } = render(
      <AppProviders>
        <SettingsPushPanel
          open
          onOpenChange={vi.fn()}
          permission="denied"
          busy={null}
          activityUpdatesEnabled={false}
          onPush={vi.fn()}
          onActivityUpdates={vi.fn()}
        />
        <SettingsLupaPanel
          open
          onOpenChange={vi.fn()}
          lupaOauthAvailable={false}
          lupaLocalhostOnly={false}
          lupaConnected={false}
          busy={null}
          run={vi.fn()}
          onDisconnected={vi.fn()}
        />
        <SettingsRemindersPanel
          open
          onOpenChange={vi.fn()}
          rules={[]}
          enabledReminders={0}
          busy={null}
          customTitle=""
          customBody=""
          fireAt=""
          onCustomTitle={vi.fn()}
          onCustomBody={vi.fn()}
          onFireAt={vi.fn()}
          onUpdateRule={vi.fn()}
          onDeleteRule={vi.fn()}
          onAddCustom={vi.fn()}
        />
      </AppProviders>,
    )
    expect(screen.getByText('Notifications are blocked. Allow them in your browser settings.')).toBeTruthy()
    rerender(
      <AppProviders>
        <SettingsLupaPanel
          open
          onOpenChange={vi.fn()}
          lupaOauthAvailable
          lupaLocalhostOnly={false}
          lupaConnected
          busy={null}
          run={(_key, action) => void action()}
          onDisconnected={vi.fn()}
        />
        <SettingsPushPanel
          open
          onOpenChange={vi.fn()}
          permission="default"
          busy={null}
          activityUpdatesEnabled
          onPush={vi.fn()}
          onActivityUpdates={vi.fn()}
        />
      </AppProviders>,
    )
    expect(screen.getByRole('button', { name: 'Disconnect' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Enable' })).toBeTruthy()
  })

  it('keeps Lupa visible and disabled when the site is not on localhost', () => {
    render(
      <AppProviders>
        <SettingsLupaPanel
          open
          onOpenChange={vi.fn()}
          lupaOauthAvailable={false}
          lupaLocalhostOnly
          lupaConnected={false}
          busy={null}
          run={vi.fn()}
          onDisconnected={vi.fn()}
        />
      </AppProviders>,
    )
    expect(screen.getByText('Lupa')).toBeTruthy()
    expect(screen.getAllByText('Only on localhost').length).toBeGreaterThan(0)
    expect(
      screen.getByText(
        'Connecting Lupa only works when this site is deployed on localhost, because of how Lupa MCP works. Desktop .epb export still works here.',
      ),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Connect Lupa' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Disconnect' })).toBeNull()
  })

  it('connects or disconnects Lupa and toggles every nudge switch', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign, origin: window.location.origin })
    const onDisconnected = vi.fn()
    const onPref = vi.fn()
    const { rerender } = render(
      <AppProviders>
        <SettingsLupaPanel
          open
          onOpenChange={vi.fn()}
          lupaOauthAvailable
          lupaLocalhostOnly={false}
          lupaConnected={false}
          busy={null}
          run={(_key, action) => void action()}
          onDisconnected={onDisconnected}
        />
        <SettingsNudgesPanel
          open
          onOpenChange={vi.fn()}
          busy={null}
          nudgesEnabled
          nudgesInApp
          nudgesPush
          nudgeFeedGap
          nudgeDiaperGap
          nudgeMeasurementGap
          onPref={onPref}
        />
      </AppProviders>,
    )
    stubFamilyApi()
    fireEvent.click(screen.getByRole('button', { name: 'Connect Lupa' }))
    await vi.waitFor(() => expect(assign).toHaveBeenCalled())

    rerender(
      <AppProviders>
        <SettingsLupaPanel
          open
          onOpenChange={vi.fn()}
          lupaOauthAvailable
          lupaLocalhostOnly={false}
          lupaConnected
          busy={null}
          run={(_key, action) => void action()}
          onDisconnected={onDisconnected}
        />
      </AppProviders>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    await vi.waitFor(() => expect(onDisconnected).toHaveBeenCalled())

    rerender(
      <AppProviders>
        <SettingsNudgesPanel
          open
          onOpenChange={vi.fn()}
          busy={null}
          nudgesEnabled
          nudgesInApp
          nudgesPush
          nudgeFeedGap
          nudgeDiaperGap
          nudgeMeasurementGap
          onPref={onPref}
        />
      </AppProviders>,
    )
    for (const name of [
      'Show on Home',
      'Push care nudges',
      'Feed log gaps',
      'Diaper log gaps',
      'Measurement gaps',
    ]) {
      fireEvent.click(screen.getByRole('switch', { name }))
    }
    expect(onPref).toHaveBeenCalled()
  })

  it('edits reminder thresholds, quiet hours, and the custom form', () => {
    const onUpdate = vi.fn()
    const onAdd = vi.fn((e: { preventDefault: () => void }) => e.preventDefault())
    const onTitle = vi.fn()
    render(
      <AppProviders>
        <SettingsRemindersPanel
          open
          onOpenChange={vi.fn()}
          rules={[
            {
              ...demoReminder,
              quiet_hours_start: 22,
              quiet_hours_end: 7,
            },
            {
              ...demoReminder,
              id: 9,
              kind: 'measurement_cadence',
              threshold_hours: null,
              cadence_days: 14,
            },
          ]}
          enabledReminders={2}
          busy={null}
          customTitle="Demo reminder"
          customBody="Note"
          fireAt="2026-03-20T09:00"
          onCustomTitle={onTitle}
          onCustomBody={vi.fn()}
          onFireAt={vi.fn()}
          onUpdateRule={onUpdate}
          onDeleteRule={vi.fn()}
          onAddCustom={onAdd}
        />
      </AppProviders>,
    )
    expect(screen.getByText(/Quiet hours: 22:00/)).toBeTruthy()
    fireEvent.blur(screen.getByLabelText('Hours threshold'), { target: { value: '4' } })
    fireEvent.blur(screen.getByLabelText('Days between measurements'), { target: { value: '21' } })
    expect(onUpdate).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Custom reminder/ }))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Night check' } })
    expect(onTitle).toHaveBeenCalled()
    fireEvent.submit(screen.getByRole('button', { name: 'Save' }).closest('form')!)
    expect(onAdd).toHaveBeenCalled()
  })
})
