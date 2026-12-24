import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SettingsPage } from '../../src/pages/settings/SettingsPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { adminUser, demoBaby, demoUser } from '../helpers/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('SettingsPage', () => {
  it('shows simple Me and Family settings, then advanced tools', async () => {
    const fetchMock = stubFamilyApi({ user: adminUser })
    renderPage('/settings#account', '/settings', <SettingsPage />)
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Me' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Family' })).toBeTruthy()
    expect(screen.getByText('Everyone in the family shares these settings.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Babies/ })).toBeTruthy()
    expect(screen.getByText('Appearance')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Notifications/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Care nudges/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Family data/ })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Danger zone' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Admin console' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'API tokens' })).toBeNull()
    expect((await screen.findAllByText('admin@example.com')).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('radio', { name: 'Advanced' }))
    expect(await screen.findByRole('button', { name: /Care nudges/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Family data/ })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Danger zone' })).toBeTruthy()
    const you = screen.getByRole('heading', { name: 'Me' }).closest('section')
    expect(you).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Admin console' })).toBeNull()
    expect(within(you as HTMLElement).getByRole('link', { name: 'API tokens' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'App' })).toBeNull()
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).includes('/me/preferences') &&
            init?.method === 'PATCH' &&
            String(init.body).includes('settings_advanced'),
        ),
      ).toBe(true),
    )
  })

  it('puts API tokens under Me in Advanced for a parent', async () => {
    stubFamilyApi({ user: demoUser })
    renderPage('/settings', '/settings', <SettingsPage />)
    await screen.findByRole('heading', { name: 'Settings' })
    expect(screen.queryByRole('link', { name: 'API tokens' })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Advanced' }))
    const you = screen.getByRole('heading', { name: 'Me' }).closest('section') as HTMLElement
    // The mode click can commit after fireEvent returns.
    expect(await within(you).findByRole('link', { name: 'API tokens' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Admin console' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'App' })).toBeNull()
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

  it('switches family feed logging to a timer', async () => {
    const fetchMock = stubFamilyApi()
    renderPage('/settings#feed-logging', '/settings', <SettingsPage />)
    expect(await screen.findByRole('radio', { name: 'Timer' })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Timer' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url, init]) => {
          if (!String(url).includes('/family/preferences') || init?.method !== 'PATCH') return false
          const body = JSON.parse(String(init.body)) as { feed_logging?: string }
          return body.feed_logging === 'timer'
        }),
      ).toBe(true),
    )
  })

  it('toggles a family quick action', async () => {
    const fetchMock = stubFamilyApi()
    renderPage('/settings#quick-actions', '/settings', <SettingsPage />)
    expect(await screen.findByRole('switch', { name: 'Bath' })).toBeTruthy()
    fireEvent.click(screen.getByRole('switch', { name: 'Bath' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).includes('/family/preferences') && init?.method === 'PATCH',
        ),
      ).toBe(true),
    )
  })

  it('turns family pumping on from quick actions', async () => {
    const fetchMock = stubFamilyApi()
    renderPage('/settings#quick-actions', '/settings', <SettingsPage />)
    const toggle = await screen.findByRole('switch', { name: 'Pumping' })
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(screen.queryByText('Show the family pumping log on Home.')).toBeNull()
    fireEvent.click(toggle)
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url, init]) => {
          if (!String(url).includes('/family/preferences') || init?.method !== 'PATCH') return false
          const body = JSON.parse(String(init.body)) as { pumping_enabled?: boolean }
          return body.pumping_enabled === true
        }),
      ).toBe(true),
    )
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('true'))
  })

  it('keeps a pumping toggle made before preferences finish loading', async () => {
    let releaseLoad: () => void = () => {}
    const loadGate = new Promise<void>((resolve) => {
      releaseLoad = resolve
    })
    let firstLoad = true
    stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/family/preferences' && (init?.method ?? 'GET') === 'GET' && firstLoad) {
          firstLoad = false
          return loadGate.then(() =>
            jsonResponse({
              quick_actions: ['pee', 'poop', 'sleep', 'wakeup', 'tummytime'],
              onboarding_complete: true,
              feed_logging: 'timestamp',
              pumping_enabled: false,
            }),
          )
        }
        return undefined
      },
    })
    renderPage('/settings#quick-actions', '/settings', <SettingsPage />)
    const toggle = await screen.findByRole('switch', { name: 'Pumping' })
    fireEvent.click(toggle)
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('true'))
    releaseLoad()
    await loadGate
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.getByRole('switch', { name: 'Pumping' }).getAttribute('aria-checked')).toBe('true')
  })

  it('keeps pumping off when saving the switch fails', async () => {
    stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/family/preferences' && init?.method === 'PATCH') {
          return jsonResponse({ detail: 'Demo failure' }, { status: 500 })
        }
        return undefined
      },
    })
    renderPage('/settings#quick-actions', '/settings', <SettingsPage />)
    const toggle = await screen.findByRole('switch', { name: 'Pumping' })
    fireEvent.click(toggle)
    expect(await screen.findByText('Demo failure')).toBeTruthy()
    expect(toggle.getAttribute('aria-checked')).toBe('false')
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

  it('shows Lupa disabled with a localhost note when the deployment is not localhost', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/lupa/status') {
          return jsonResponse({
            connected: false,
            oauth_available: false,
            availability: 'localhost_only',
            public_base_url: 'https://app.example.com',
          })
        }
        return undefined
      },
    })
    renderPage('/settings#lupa', '/settings', <SettingsPage />)
    expect(await screen.findByRole('button', { name: /Lupa/ })).toBeTruthy()
    expect(
      await screen.findByText(
        'Connecting Lupa only works when this site is deployed on localhost, because of how Lupa MCP works. Desktop .epb export still works here.',
      ),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Connect Lupa' })).toBeNull()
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
              emailed_at: '2026-03-01T00:00:00Z',
            },
          ])
        }
        return undefined
      },
    })
    renderPage('/settings#family-invites', '/settings', <SettingsPage />)
    expect(await screen.findByText('Invite co-parent')).toBeTruthy()
    expect(await screen.findByText('partner@example.com')).toBeTruthy()
    expect(screen.getByText(/· Emailed$/)).toBeTruthy()
    expect(
      screen.getByText('Invite the other parent to this family so you can log care together.'),
    ).toBeTruthy()
    expect(screen.getByText('Recommended')).toBeTruthy()
    expect(
      screen.getByText("They get a sign-up link by email and won't need a verification code."),
    ).toBeTruthy()
    const emailField = screen.getByLabelText("Co-parent's email")
    const sendButton = screen.getByRole('button', { name: 'Send invite by email' })
    expect(sendButton).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: 'Create a link to share instead' })).toHaveProperty('disabled', false)
    fireEvent.change(emailField, { target: { value: 'partner@example' } })
    expect(sendButton).toHaveProperty('disabled', true)
    fireEvent.change(emailField, { target: { value: 'partner@example.com' } })
    expect(sendButton).toHaveProperty('disabled', false)
    expect(screen.getByRole('button', { name: 'Create a link to share instead' })).toBeTruthy()
    fireEvent.click(sendButton)
    expect(await screen.findByDisplayValue(/invite\/family-invite-token/)).toBeTruthy()
    expect(screen.getByText('Invite emailed to partner@example.com.')).toBeTruthy()
    expect(screen.getByText('Or copy the link:')).toBeTruthy()
    expect(screen.getByText('Signing up from the email confirms their address.')).toBeTruthy()
    expect(screen.queryByText("They'll confirm their email with a code when they sign up.")).toBeNull()
    expect(screen.getByRole('button', { name: 'Create a link to share instead' })).toBeTruthy()
    expect(screen.getByLabelText("Co-parent's email")).toHaveProperty('value', '')
    fireEvent.click(screen.getByRole('button', { name: 'Resend email' }))
    expect(await screen.findByDisplayValue(/invite\/family-resent-token/)).toBeTruthy()
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => String(url).includes('/family/invites/11/resend') && init?.method === 'POST',
      ),
    ).toBe(true)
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

  it.each([
    { email: '', status: 'no_email', message: null, button: 'Create a link to share instead' },
    {
      email: 'partner@example.com',
      status: 'failed',
      message: "Couldn't email the invite to partner@example.com. Copy the link below and send it yourself, or try again.",
      button: 'Send invite by email',
    },
    {
      email: 'partner@example.com',
      status: 'not_configured',
      message: "Email isn't set up on this server. Copy the link below and send it yourself.",
      button: 'Send invite by email',
    },
  ])('notes the sign-up code when a $status invite link must be shared', async ({ email, status, message, button }) => {
    let posted: unknown = undefined
    stubFamilyApi({
      user: { ...demoUser, permissions: ['family:invite'] },
      override: (url, init) => {
        if (url !== '/api/v1/family/invites') return undefined
        if ((init?.method ?? 'GET') === 'GET') return jsonResponse([])
        posted = JSON.parse(String(init?.body))
        return jsonResponse(
          {
            id: 12,
            email: email || null,
            status: 'pending',
            expires_at: '2026-04-01T00:00:00Z',
            accepted_at: null,
            created_at: '2026-03-01T00:00:00Z',
            token: 'link-only-token',
            accept_path: '/invite/link-only-token',
            email_status: status,
            emailed_at: null,
          },
          { status: 201 },
        )
      },
    })
    renderPage('/settings#family-invites', '/settings', <SettingsPage />)
    const emailField = await screen.findByLabelText("Co-parent's email")
    if (email) fireEvent.change(emailField, { target: { value: email } })
    fireEvent.click(screen.getByRole('button', { name: button }))
    expect(await screen.findByDisplayValue(/invite\/link-only-token/)).toBeTruthy()
    expect(posted).toEqual({ email: email || null })
    expect(await screen.findByText("They'll confirm their email with a code when they sign up.")).toBeTruthy()
    expect(screen.queryByText('Signing up from the email confirms their address.')).toBeNull()
    if (message) expect(screen.getByText(message)).toBeTruthy()
  })

  it('downloads and imports a family zip from Settings', async () => {
    const fetchMock = stubFamilyApi({ user: demoUser })
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:family-zip'),
      revokeObjectURL: vi.fn(),
    })
    renderPage('/settings', '/settings', <SettingsPage />)
    fireEvent.click(await screen.findByRole('radio', { name: 'Advanced' }))
    fireEvent.click(await screen.findByRole('button', { name: /Family data/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Download zip' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/family/archive/export'))).toBe(true),
    )
    const file = new File(['zip-bytes'], 'family.zip', { type: 'application/zip' })
    const input = document.querySelector('input.settings-archive-file') as HTMLInputElement
    fireEvent.change(input, { target: { files: [file] } })
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/replace the babies, care logs, photos, music/i)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(fetchMock.mock.calls.some(([url, init]) => String(url).includes('/family/archive/import') && init?.method === 'POST')).toBe(
      false,
    )
    fireEvent.change(input, { target: { files: [file] } })
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Replace and import' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).includes('/family/archive/import') && init?.method === 'POST',
        ),
      ).toBe(true),
    )
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([url]) => String(url) === '/api/v1/babies').length).toBeGreaterThan(1),
    )
  })

  it('downloads and imports a migration template from Settings', async () => {
    const fetchMock = stubFamilyApi({ user: demoUser })
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:migration-zip'),
      revokeObjectURL: vi.fn(),
    })
    renderPage('/settings', '/settings', <SettingsPage />)
    fireEvent.click(await screen.findByRole('radio', { name: 'Advanced' }))
    fireEvent.click(await screen.findByRole('button', { name: /Migrate from another app/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Download template' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/family/migration/template'))).toBe(
        true,
      ),
    )
    const file = new File(['zip-bytes'], 'migration.zip', { type: 'application/zip' })
    const input = document.querySelector('input.settings-migration-file') as HTMLInputElement
    fireEvent.change(input, { target: { files: [file] } })
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/add the babies and records from the zip/i)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => String(url).includes('/family/migration/import') && init?.method === 'POST',
      ),
    ).toBe(false)
    fireEvent.change(input, { target: { files: [file] } })
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Import' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).includes('/family/migration/import') && init?.method === 'POST',
        ),
      ).toBe(true),
    )
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([url]) => String(url) === '/api/v1/babies').length).toBeGreaterThan(1),
    )
  })

  it('shows the danger zone and cancels confirmation', async () => {
    const fetchMock = stubFamilyApi({ user: demoUser })
    renderPage('/settings', '/settings', <SettingsPage />)
    fireEvent.click(await screen.findByRole('radio', { name: 'Advanced' }))
    expect(await screen.findByRole('heading', { name: 'Danger zone' })).toBeTruthy()
    expect(screen.getByText(/cannot be undone/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Delete family data' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/deleted immediately/i)).toBeTruthy()
    expect((within(dialog).getByRole('button', { name: 'Delete now' }) as HTMLButtonElement).disabled).toBe(true)
    expect(document.body.style.overflow).toBe('hidden')
    expect(document.activeElement).toBe(within(dialog).getByLabelText('Type “Demo Family” to confirm'))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.style.overflow).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Delete family data' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(fetchMock.mock.calls.some(([url, init]) => String(url).includes('/family') && init?.method === 'DELETE')).toBe(
      false,
    )
  })

  it('deletes family data after the name is typed and signs out', async () => {
    const fetchMock = stubFamilyApi({
      user: demoUser,
      override: (url, init) => {
        if (url === '/api/v1/family' && (init?.method ?? 'GET') === 'DELETE') {
          return new Response(null, { status: 204 })
        }
        return undefined
      },
    })
    renderPage('/settings', '/settings', <SettingsPage />)
    fireEvent.click(await screen.findByRole('radio', { name: 'Advanced' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete family data' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Type “Demo Family” to confirm'), {
      target: { value: 'Demo Family' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete now' }))
    expect(await screen.findByText('Login stub')).toBeTruthy()
    expect(
      fetchMock.mock.calls.some(([url, init]) => String(url).includes('/api/v1/family') && init?.method === 'DELETE'),
    ).toBe(true)
  })

  it('asks for the emailed code before deleting when email is configured', async () => {
    const fetchMock = stubFamilyApi({
      user: demoUser,
      override: (url, init) => {
        if (url === '/api/v1/family/delete-code' && (init?.method ?? 'GET') === 'POST') {
          return jsonResponse({ required: true })
        }
        if (url === '/api/v1/family' && (init?.method ?? 'GET') === 'DELETE') {
          return new Response(null, { status: 204 })
        }
        return undefined
      },
    })
    renderPage('/settings', '/settings', <SettingsPage />)
    fireEvent.click(await screen.findByRole('radio', { name: 'Advanced' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete family data' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Type “Demo Family” to confirm'), {
      target: { value: 'Demo Family' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete now' }))
    expect(await within(dialog).findByLabelText('Code from email')).toBeTruthy()
    expect(
      fetchMock.mock.calls.some(([url, init]) => String(url).includes('/api/v1/family') && init?.method === 'DELETE'),
    ).toBe(false)
    const codeField = within(dialog).getByLabelText('Code from email')
    expect(codeField.getAttribute('autocomplete')).toBe('one-time-code')
    expect(codeField.getAttribute('inputmode')).toBe('numeric')
    fireEvent.change(codeField, { target: { value: '482913' } })
    expect(
      fetchMock.mock.calls.some(([url, init]) => String(url).includes('/api/v1/family') && init?.method === 'DELETE'),
    ).toBe(false)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete now' }))
    expect(await screen.findByText('Login stub')).toBeTruthy()
    const deleteCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url).includes('/api/v1/family') && init?.method === 'DELETE',
    )
    expect(JSON.parse(String(deleteCall?.[1]?.body))).toEqual({
      confirm_name: 'Demo Family',
      code: '482913',
    })
  })

  it('does not show the update notice in Settings even when a newer release exists', async () => {
    const fetchMock = stubFamilyApi({
      user: demoUser,
      override: (url) => {
        if (url === '/api/v1/version') {
          return jsonResponse({
            version: '0.1.15',
            latest_version: '0.2.0',
            update_available: true,
            release_url: 'https://example.com/release',
          })
        }
        return undefined
      },
    })
    renderPage('/settings', '/settings', <SettingsPage />)
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/v1/reminders'))).toBe(true),
    )
    expect(screen.queryByText('Update available')).toBeNull()
    expect(screen.queryByText('v0.1.15 → v0.2.0')).toBeNull()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/v1/version'))).toBe(false)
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

  it('lists family babies in Simple settings and creates another baby', async () => {
    const addedBaby = { ...demoBaby, id: 8, name: 'Sibling Baby', name_en: 'Sibling Baby', name_he: null }
    let babies = [demoBaby]
    const fetchMock = stubFamilyApi({
      babies,
      override: (url, init) => {
        const method = (init?.method ?? 'GET').toUpperCase()
        if (url === '/api/v1/babies' && method === 'GET') return jsonResponse(babies)
        if (url === '/api/v1/babies' && method === 'POST') {
          babies = [...babies, addedBaby]
          return jsonResponse(addedBaby, { status: 201 })
        }
        return undefined
      },
    })
    renderPage('/settings#family-babies', '/settings', <SettingsPage />)
    expect(await screen.findByRole('heading', { name: 'Family' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Simple' }).getAttribute('aria-checked')).toBe('true')
    const demoLink = await screen.findByRole('link', { name: /Demo Baby/ })
    expect(demoLink.getAttribute('href')).toBe('/babies/7')
    expect(screen.getByText('5 wk 5 d')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add baby' }))
    expect(screen.getByRole('combobox', { name: 'Sex (optional)' })).toBeTruthy()
    expect(screen.queryByLabelText('Birth weight (kg) (optional)')).toBeNull()
    fireEvent.change(screen.getByLabelText('English name'), { target: { value: 'Sibling Baby' } })
    fireEvent.change(screen.getByLabelText('Birth date'), { target: { value: '2026-02-01' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Add baby' }).at(-1)!)
    expect(await screen.findByRole('link', { name: /Sibling Baby/ })).toBeTruthy()
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => String(url) === '/api/v1/babies' && init?.method === 'POST',
      ),
    ).toBe(true)
  })

  it('opens the add-baby form directly from the #add-baby link', async () => {
    stubFamilyApi()
    renderPage('/settings#add-baby', '/settings', <SettingsPage />)
    expect(await screen.findByRole('heading', { name: 'Family' })).toBeTruthy()
    expect(await screen.findByRole('link', { name: /Demo Baby/ })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Add baby' })[0]!.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByLabelText('English name')).toBeTruthy()
  })
})
