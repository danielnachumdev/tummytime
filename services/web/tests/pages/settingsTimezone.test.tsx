import { fireEvent, screen, waitFor, within } from '@testing-library/react'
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

function timeZoneRow() {
  return screen.getByRole('button', { name: new RegExp(`Time zone`) })
}

describe('Settings time zone', () => {
  it('shows a collapsed row with Automatic and the detected zone', async () => {
    stubFamilyApi({ user: demoUser })
    renderPage('/settings', '/settings', <SettingsPage />)
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()
    const row = timeZoneRow()
    expect(row.getAttribute('aria-expanded')).toBe('false')
    expect(row.textContent).toContain(`Automatic (${detected})`)
    expect(screen.queryByLabelText('Search time zones')).toBeNull()
  })

  it('saves a chosen zone and can switch back to Automatic', async () => {
    const fetchMock = stubFamilyApi({ user: demoUser })
    renderPage('/settings', '/settings', <SettingsPage />)
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()

    fireEvent.click(timeZoneRow())
    expect(timeZoneRow().getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(screen.getByLabelText('Time zone'))
    const menu = screen.getByRole('listbox')
    fireEvent.change(screen.getByLabelText('Search time zones'), {
      target: { value: 'Pacific/Honolulu' },
    })
    fireEvent.click(within(menu).getByRole('option', { name: 'Pacific/Honolulu' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([, init]) => {
          if (init?.method !== 'PATCH' || !init.body) return false
          const body = JSON.parse(String(init.body)) as { timezone?: string; timezone_mode?: string }
          return body.timezone_mode === 'manual' && body.timezone === 'Pacific/Honolulu'
        }),
      ).toBe(true),
    )
    await waitFor(() => expect(timeZoneRow().textContent).toContain('Pacific/Honolulu'))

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
    await waitFor(() => expect(timeZoneRow().textContent).toContain(`Automatic (${detected})`))
  })
})
