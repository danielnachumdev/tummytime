import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdminAccessPage } from '../../src/pages/AdminAccessPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { adminUser, demoUser } from '../helpers/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AdminAccessPage', () => {
  it('redirects non-admins home', async () => {
    stubFamilyApi({ user: demoUser })
    renderPage('/admin', '/admin', <AdminAccessPage />)
    expect(await screen.findByText('Home stub')).toBeTruthy()
  })

  it('loads the admin console and switches tabs', async () => {
    stubFamilyApi({ user: adminUser })
    renderPage('/admin', '/admin', <AdminAccessPage />)
    expect(await screen.findByRole('heading', { name: 'Admin console' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Back' })).toBeNull()
    expect(await screen.findByRole('heading', { name: 'Usage overview' })).toBeTruthy()
    const tabs = screen.getByRole('radiogroup', { name: 'Admin console' })
    expect(within(tabs).getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      'Overview',
      'Requests',
      'Invites',
      'Families',
      'Users',
      'Roles',
      'Backup',
    ])
    fireEvent.click(screen.getByRole('radio', { name: 'Users' }))
    expect(await screen.findByText('Parent One')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Roles' }))
    expect(await screen.findByRole('heading', { name: 'Roles' })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Families' }))
    expect(await screen.findByText('Demo Family')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Invites' }))
    expect(await screen.findByText('invitee@example.com')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Backup' }))
    expect(await screen.findByRole('heading', { name: 'Backup' })).toBeTruthy()
  })

  it('opens Requests when a beta request is waiting, unless a tab is named', async () => {
    stubFamilyApi({
      user: adminUser,
      override: (url, init) => {
        if (url === '/api/v1/admin/beta-requests' && (init?.method ?? 'GET') === 'GET') {
          return jsonResponse([
            {
              id: 4,
              family_name: 'The Demo family',
              display_name: null,
              email: 'alex@example.com',
              locale: 'en',
              note: null,
              status: 'pending',
              family_id: null,
              invite_id: null,
              created_at: '2026-03-01T00:00:00Z',
              reviewed_at: null,
            },
          ])
        }
        return undefined
      },
    })
    const pending = renderPage('/admin', '/admin', <AdminAccessPage />)
    expect(await screen.findByRole('heading', { name: 'Beta requests' })).toBeTruthy()
    pending.unmount()

    renderPage('/admin?tab=users', '/admin', <AdminAccessPage />)
    expect(await screen.findByText('Parent One')).toBeTruthy()
  })

  it('shows the update notice at the top of the admin console when a newer release exists', async () => {
    stubFamilyApi({
      user: adminUser,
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
    renderPage('/admin', '/admin', <AdminAccessPage />)
    const banner = await screen.findByText('Update available')
    const heading = screen.getByRole('heading', { name: 'Admin console' })
    expect(heading.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('v0.1.15 → v0.2.0')).toBeTruthy()
    const tabs = await screen.findByRole('radiogroup', { name: 'Admin console' })
    expect(banner.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows no update notice in the admin console when already on the latest release', async () => {
    stubFamilyApi({
      user: adminUser,
      override: (url) =>
        url === '/api/v1/version'
          ? jsonResponse({
              version: '0.2.0',
              latest_version: '0.2.0',
              update_available: false,
              release_url: 'https://example.com/release',
            })
          : undefined,
    })
    renderPage('/admin', '/admin', <AdminAccessPage />)
    expect(await screen.findByRole('heading', { name: 'Usage overview' })).toBeTruthy()
    expect(screen.queryByText('Update available')).toBeNull()
  })
})
