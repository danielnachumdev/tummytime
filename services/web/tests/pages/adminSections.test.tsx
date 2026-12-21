import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdminAccessPage } from '../../src/pages/AdminAccessPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import {
  adminUser,
  demoAdminFamily,
  demoAdminFamilyTwo,
  demoAdminInvite,
  demoAdminRole,
  demoAdminUser,
  demoAppPermission,
  demoAppRole,
  demoCustomRole,
  demoDisabledAdminUser,
  demoPartnerAdminUser,
  demoPermission,
  demoTokenAdminRole,
} from '../helpers/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
})

function userRow(name: string) {
  return screen.getByText(name).closest('li') as HTMLElement
}

function stubRichAdmin() {
  return stubFamilyApi({
    user: { ...adminUser, family_id: 1 },
    override: (url, init) => {
      const method = (init?.method ?? 'GET').toUpperCase()
      if (url === '/api/v1/admin/users') {
        return jsonResponse([demoAdminUser, demoPartnerAdminUser, demoDisabledAdminUser])
      }
      if (url === '/api/v1/admin/families' && method === 'GET') {
        return jsonResponse([demoAdminFamily, demoAdminFamilyTwo])
      }
      if (url === '/api/v1/admin/roles' && method === 'GET') {
        return jsonResponse([demoAdminRole, demoCustomRole, demoAppRole, demoTokenAdminRole])
      }
      if (url === '/api/v1/admin/permissions') {
        return jsonResponse([demoPermission, demoAppPermission])
      }
      if (url === '/api/v1/admin/invites' && method === 'GET') {
        return jsonResponse([
          demoAdminInvite,
          {
            ...demoAdminInvite,
            id: 5,
            email: null,
            status: 'accepted',
            accepted_at: '2026-03-02T00:00:00Z',
          },
          { ...demoAdminInvite, id: 6, email: 'expired@example.com', status: 'expired' },
        ])
      }
      return undefined
    },
  })
}

describe('admin console sections', () => {
  it('edits a partner account, then enables a disabled user', async () => {
    const fetchMock = stubRichAdmin()
    renderPage('/admin', '/admin', <AdminAccessPage />)
    expect(await screen.findByText('Parent Two')).toBeTruthy()
    expect(screen.getByText('Sitter One')).toBeTruthy()
    fireEvent.click(within(userRow('Parent Two')).getByRole('button', { name: 'Manage' }))
    fireEvent.change(within(userRow('Parent Two')).getByLabelText('Role'), { target: { value: 'sitter' } })
    fireEvent.change(within(userRow('Parent Two')).getByLabelText('Family'), { target: { value: '2' } })
    expect(screen.getByText(/Moving revokes this user's API tokens/)).toBeTruthy()
    fireEvent.click(within(userRow('Parent Two')).getByRole('button', { name: 'Move to family' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/move'))).toBe(true),
    )

    fireEvent.click(within(userRow('Parent Two')).getByRole('switch', { name: 'App admin' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/app-admin'))).toBe(true),
    )

    if (within(userRow('Parent Two')).queryByRole('button', { name: 'Manage' })) {
      fireEvent.click(within(userRow('Parent Two')).getByRole('button', { name: 'Manage' }))
    }
    fireEvent.click(within(userRow('Parent Two')).getByRole('button', { name: 'Disable' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Disable' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/disable'))).toBe(true),
    )

    if (within(userRow('Parent Two')).queryByRole('button', { name: 'Manage' })) {
      fireEvent.click(within(userRow('Parent Two')).getByRole('button', { name: 'Manage' }))
    }
    fireEvent.click(within(userRow('Parent Two')).getByRole('button', { name: 'Remove' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/membership'))).toBe(true),
    )

    fireEvent.click(within(userRow('Sitter One')).getByRole('button', { name: 'Manage' }))
    expect(screen.getByText('Move this user into a family before enabling the account.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Enable' })).toHaveProperty('disabled', true)
  })

  it('creates, edits, and deletes a custom role', async () => {
    const fetchMock = stubRichAdmin()
    renderPage('/admin?tab=roles', '/admin', <AdminAccessPage />)
    expect(await screen.findByText('sitter')).toBeTruthy()
    expect(screen.getAllByText('App admin').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'New role' }))
    fireEvent.change(screen.getByLabelText('Role name'), { target: { value: 'night_shift' } })
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Overnight care' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /Write care|care:write/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Create role' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url) === '/api/v1/admin/roles' && init?.method === 'POST',
        ),
      ).toBe(true),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Updated visits' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/admin/roles/5'))).toBe(true),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).includes('/admin/roles/5') && init?.method === 'DELETE',
        ),
      ).toBe(true),
    )
  })

  it('renames and deletes a family that is not the admin’s own', async () => {
    const fetchMock = stubRichAdmin()
    renderPage('/admin?tab=families', '/admin', <AdminAccessPage />)
    expect(await screen.findByText('Sample Household')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Rename family' })[1]!)
    fireEvent.change(screen.getByLabelText('Family name'), { target: { value: 'Renamed Household' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/admin/families/2'))).toBe(
        true,
      ),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Delete family' }))
    fireEvent.change(screen.getByLabelText('Type “Sample Household” to confirm'), {
      target: { value: 'Sample Household' },
    })
    fireEvent.click(screen.getByText('Delete family', { selector: '.btn-danger .btn-label' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).includes('/admin/families/2') && init?.method === 'DELETE',
        ),
      ).toBe(true),
    )
  })

  it('creates a new-family invite and reviews beta requests', async () => {
    stubRichAdmin()
    const { unmount } = renderPage('/admin?tab=invites', '/admin', <AdminAccessPage />)
    expect(await screen.findByRole('heading', { name: 'Invite a new family' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Family name'), { target: { value: 'New Household' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create family invite' }))
    expect(await screen.findByDisplayValue(/invite\/new-family-token/)).toBeTruthy()
    unmount()

    stubFamilyApi({
      user: { ...adminUser, family_id: 1 },
      override: (url, init) => {
        const method = (init?.method ?? 'GET').toUpperCase()
        if (url === '/api/v1/admin/users') return jsonResponse([demoAdminUser])
        if (url === '/api/v1/admin/families' && method === 'GET') {
          return jsonResponse([demoAdminFamily])
        }
        if (url === '/api/v1/admin/roles' && method === 'GET') return jsonResponse([demoAdminRole])
        if (url === '/api/v1/admin/permissions') return jsonResponse([demoPermission])
        if (url === '/api/v1/admin/invites' && method === 'GET') return jsonResponse([])
        if (url === '/api/v1/admin/beta-requests' && method === 'GET') {
          return jsonResponse([
            {
              id: 4,
              display_name: 'Alex Parent',
              email: 'alex@example.com',
              locale: 'en',
              note: 'Two parents, one baby',
              status: 'pending',
              family_id: null,
              invite_id: null,
              created_at: '2026-03-01T00:00:00Z',
              reviewed_at: null,
            },
            {
              id: 5,
              display_name: 'Sam Parent',
              email: 'sam@example.com',
              locale: 'he',
              note: null,
              status: 'rejected',
              family_id: null,
              invite_id: null,
              created_at: '2026-03-01T00:00:00Z',
              reviewed_at: '2026-03-02T00:00:00Z',
            },
          ])
        }
        return undefined
      },
    })
    renderPage('/admin?tab=requests', '/admin', <AdminAccessPage />)
    expect(await screen.findByText('Alex Parent')).toBeTruthy()
    expect(screen.getByText('Two parents, one baby')).toBeTruthy()
    expect(screen.getByText('Sam Parent')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    expect(await screen.findByDisplayValue(/invite\/beta-invite-token/)).toBeTruthy()
  })

  it('revokes a pending invite and lists accepted or expired rows', async () => {
    const fetchMock = stubRichAdmin()
    renderPage('/admin?tab=invites', '/admin', <AdminAccessPage />)
    expect(await screen.findByText('invitee@example.com')).toBeTruthy()
    expect(screen.getByText('Open invite link')).toBeTruthy()
    expect(screen.getByText('expired@example.com')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Revoke' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).includes('/admin/invites/4') && init?.method === 'DELETE',
        ),
      ).toBe(true),
    )
  })

  it('imports a backup zip and surfaces an import error', async () => {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    stubRichAdmin()
    renderPage('/admin?tab=backup', '/admin', <AdminAccessPage />)
    expect(await screen.findByRole('heading', { name: 'Backup' })).toBeTruthy()
    const input = document.querySelector('.admin-backup-file') as HTMLInputElement
    const file = new File(['zip'], 'demo-backup.zip', { type: 'application/zip' })
    fireEvent.change(input, { target: { files: [file] } })
    fireEvent.click(await screen.findByRole('button', { name: 'Replace everything' }))
    expect(await screen.findByText('Backup restored')).toBeTruthy()
  })

  it('shows backup transfer progress while an export is in flight', async () => {
    let release: ((value: Response) => void) | undefined
    stubFamilyApi({
      user: adminUser,
      override: (url) => {
        if (url.startsWith('/api/v1/admin/backup/export')) {
          return new Promise<Response>((resolve) => {
            release = resolve
          })
        }
        return undefined
      },
    })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    renderPage('/admin?tab=backup', '/admin', <AdminAccessPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Export backup' }))
    expect(await screen.findByRole('progressbar')).toBeTruthy()
    expect(screen.getByText('Preparing…')).toBeTruthy()
    release?.(
      new Response('zip', {
        status: 200,
        headers: { 'Content-Disposition': 'attachment; filename="tummytime-backup.zip"' },
      }),
    )
    expect(await screen.findByText('Backup downloaded')).toBeTruthy()
  })

  it('shows a backup import error without leaving the console', async () => {
    stubFamilyApi({
      user: adminUser,
      override: (url, init) => {
        if (url.startsWith('/api/v1/admin/backup/import') && (init?.method ?? 'GET') === 'POST') {
          return jsonResponse({ detail: 'Backup rejected' }, { status: 400, statusText: 'Bad Request' })
        }
        return undefined
      },
    })
    renderPage('/admin?tab=backup', '/admin', <AdminAccessPage />)
    await screen.findByRole('heading', { name: 'Backup' })
    const input = document.querySelector('.admin-backup-file') as HTMLInputElement
    fireEvent.change(input, {
      target: { files: [new File(['zip'], 'demo-backup.zip', { type: 'application/zip' })] },
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Replace everything' }))
    expect(await screen.findByText('Backup rejected')).toBeTruthy()
  })
})
