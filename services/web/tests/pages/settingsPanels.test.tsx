import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SettingsAccountPanel } from '../../src/pages/settings/SettingsAccountPanel'
import { SettingsAppearanceSection } from '../../src/pages/settings/SettingsAppearanceSection'
import { SettingsLupaPanel } from '../../src/pages/settings/SettingsLupaPanel'
import { SettingsNudgesPanel } from '../../src/pages/settings/SettingsNudgesPanel'
import { SettingsPushPanel } from '../../src/pages/settings/SettingsPushPanel'
import { SettingsRemindersPanel } from '../../src/pages/settings/SettingsRemindersPanel'
import { AppProviders } from '../helpers/render'
import { demoReminder, demoUser } from '../helpers/fixtures'

describe('settings panels', () => {
  it('changes appearance preferences', () => {
    const onLocale = vi.fn()
    const onTheme = vi.fn()
    render(<SettingsAppearanceSection language="en" theme="light" onLocale={onLocale} onTheme={onTheme} />)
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
          lupaConnected={false}
          busy={null}
          run={(_key, action) => void action()}
          onDisconnected={vi.fn()}
        />
        <SettingsAccountPanel open onOpenChange={vi.fn()} user={demoUser} canAdmin={false} />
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
})
