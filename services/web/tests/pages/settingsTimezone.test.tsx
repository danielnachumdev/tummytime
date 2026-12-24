import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SettingsPage } from '../../src/pages/settings/SettingsPage'
import { renderPage } from '../helpers/render'
import { stubFamilyApi } from '../helpers/apiRouter'
import { chooseSelectOption } from '../helpers/select'
import { demoUser } from '../helpers/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
})

const detected = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

describe('Settings time zone', () => {
  it('shows Automatic with the detected zone', async () => {
    stubFamilyApi({ user: demoUser })
    renderPage('/settings', '/settings', <SettingsPage />)
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()
    expect(screen.getByLabelText('Time zone').textContent).toContain(`Automatic (${detected})`)
  })

  it('saves a chosen zone and can switch back to Automatic', async () => {
    const fetchMock = stubFamilyApi({ user: demoUser })
    renderPage('/settings', '/settings', <SettingsPage />)
    expect(await screen.findByLabelText('Time zone')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Search time zones'), {
      target: { value: 'Pacific/Honolulu' },
    })
    chooseSelectOption('Time zone', 'Pacific/Honolulu')
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([, init]) => {
          if (init?.method !== 'PATCH' || !init.body) return false
          const body = JSON.parse(String(init.body)) as { timezone?: string; timezone_mode?: string }
          return body.timezone_mode === 'manual' && body.timezone === 'Pacific/Honolulu'
        }),
      ).toBe(true),
    )
    await waitFor(() =>
      expect(screen.getByLabelText('Time zone').textContent).toContain('Pacific/Honolulu'),
    )

    fireEvent.change(screen.getByLabelText('Search time zones'), { target: { value: '' } })
    chooseSelectOption('Time zone', `Automatic (${detected})`)
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([, init]) => {
          if (init?.method !== 'PATCH' || !init.body) return false
          const body = JSON.parse(String(init.body)) as { timezone_mode?: string }
          return body.timezone_mode === 'auto'
        }),
      ).toBe(true),
    )
    await waitFor(() =>
      expect(screen.getByLabelText('Time zone').textContent).toContain(`Automatic (${detected})`),
    )
  })
})
