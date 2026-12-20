import { fireEvent, screen, waitFor, within } from '@testing-library/react'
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

  it('lets a parent mint and revoke a co-parent invite', async () => {
    const fetchMock = stubFamilyApi({
      user: { ...demoUser, permissions: ['tokens:manage', 'family:invite'] },
      override: (url, init) => {
        if (url === '/api/v1/family/invites' && (init?.method ?? 'GET') === 'GET') {
          return jsonResponse([
            {
              id: 11,
              email: 'partner@example.com',
              status: 'pending',
              expires_at: '2026-04-01T00:00:00Z',
              accepted_at: null,
              created_at: '2026-03-01T00:00:00Z',
            },
          ])
        }
        return undefined
      },
    })
    renderPage('/settings#family-invites', '/settings', <SettingsPage />)
    expect(await screen.findByText('Invite co-parent')).toBeTruthy()
    expect(await screen.findByText('partner@example.com')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Invitee email (optional)'), {
      target: { value: 'partner@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create invite link' }))
    expect(await screen.findByDisplayValue(/invite\/family-invite-token/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Revoke' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).includes('/family/invites/11') && init?.method === 'DELETE',
        ),
      ).toBe(true),
    )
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
