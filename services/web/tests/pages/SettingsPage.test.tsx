import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SettingsPage } from '../../src/pages/settings/SettingsPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { adminUser, demoUser } from '../helpers/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('SettingsPage', () => {
  it('shows appearance, destinations, and account details', async () => {
    stubFamilyApi({ user: adminUser })
    renderPage('/settings#account', '/settings', <SettingsPage />)
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()
    expect(screen.getByText('Appearance')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Admin console' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'API tokens' })).toBeTruthy()
    expect((await screen.findAllByText('admin@example.com')).length).toBeGreaterThan(0)
  })

  it('changes theme and language, then logs out', async () => {
    const fetchMock = stubFamilyApi({ user: demoUser })
    renderPage('/settings', '/settings', <SettingsPage />)
    await screen.findByRole('heading', { name: 'Settings' })
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/me/preferences'))).toBe(true),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url, init]) => String(url).includes('/auth/logout') && init?.method === 'POST')).toBe(
        true,
      ),
    )
  })

  it('opens reminder and lupa panels and reports a connect error', async () => {
    stubFamilyApi()
    renderPage('/settings?lupa=error&detail=denied#lupa', '/settings', <SettingsPage />)
    expect(await screen.findByText('Could not connect Lupa: denied')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Reminders/ }))
    expect(await screen.findByText('Feeding gap')).toBeTruthy()
  })

  it('toasts a successful Lupa callback and toggles activity updates', async () => {
    stubFamilyApi()
    renderPage('/settings?lupa=connected', '/settings', <SettingsPage />)
    expect(await screen.findByText('Lupa connected')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))
    fireEvent.click(await screen.findByRole('switch', { name: 'Activity updates' }))
  })

  it('shows a load error', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/reminders') {
          return jsonResponse({ detail: 'Settings down' }, { status: 500, statusText: 'Error' })
        }
        return undefined
      },
    })
    renderPage('/settings', '/settings', <SettingsPage />)
    expect(await screen.findByText('Settings down')).toBeTruthy()
  })
})
