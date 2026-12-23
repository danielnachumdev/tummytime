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
})
