import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdminAccessPage } from '../../src/pages/AdminAccessPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { chooseSelectOption } from '../helpers/select'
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
          { ...demoAdminInvite, emailed_at: '2026-03-01T00:00:00Z' },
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

type BetaRow = Record<string, unknown>

function betaRequest(overrides: BetaRow = {}): BetaRow {
  return {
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
    ...overrides,
  }
}

function stubBetaRequests(
  requests: BetaRow[],
  extra?: (url: string, method: string) => Response | undefined,
) {
  return stubFamilyApi({
    user: { ...adminUser, family_id: 1 },
    override: (url, init) => {
      const method = (init?.method ?? 'GET').toUpperCase()
      const custom = extra?.(url, method)
      if (custom) return custom
      if (url === '/api/v1/admin/users') return jsonResponse([demoAdminUser])
      if (url === '/api/v1/admin/families' && method === 'GET') {
        return jsonResponse([demoAdminFamily])
      }
      if (url === '/api/v1/admin/roles' && method === 'GET') return jsonResponse([demoAdminRole])
      if (url === '/api/v1/admin/permissions') return jsonResponse([demoPermission])
      if (url === '/api/v1/admin/invites' && method === 'GET') return jsonResponse([])
      if (url === '/api/v1/admin/beta-requests' && method === 'GET') return jsonResponse(requests)
      return undefined
    },
  })
}

describe('admin console sections', () => {
  it('edits a partner account, then enables a disabled user', async () => {
    const fetchMock = stubRichAdmin()
    renderPage('/admin?tab=users', '/admin', <AdminAccessPage />)
    expect(await screen.findByText('Parent Two')).toBeTruthy()
    expect(screen.getByText('Sitter One')).toBeTruthy()
    fireEvent.click(within(userRow('Parent Two')).getByRole('button', { name: 'Manage' }))
    chooseSelectOption('Role', 'sitter', within(userRow('Parent Two')))
    chooseSelectOption('Family', 'Sample Household', within(userRow('Parent Two')))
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
              family_name: 'The Demo family',
              display_name: null,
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
              family_name: null,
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
    expect(await screen.findByText('The Demo family')).toBeTruthy()
    expect(screen.getByText('Two parents, one baby')).toBeTruthy()
    expect(screen.getByText('Sam Parent')).toBeTruthy()
    expect(screen.getByText("(requester's name, older request)")).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    expect(await screen.findByDisplayValue(/invite\/beta-invite-token/)).toBeTruthy()
  })

  it('shows each request family name, email, and full note', async () => {
    const note = 'Two parents and a toddler.\nPlease enable Hebrew reminders.'
    stubBetaRequests([
      betaRequest({ note }),
      betaRequest({ id: 6, family_name: 'The Sample family', email: 'sample@example.com' }),
    ])
    renderPage('/admin?tab=requests', '/admin', <AdminAccessPage />)
    const row = (await screen.findByText('The Demo family')).closest('li') as HTMLElement
    expect(within(row).getByText('Email')).toBeTruthy()
    expect(within(row).getByText('alex@example.com')).toBeTruthy()
    expect(within(row).getByText('Note')).toBeTruthy()
    expect(within(row).getByText((_, el) => el?.textContent === note && el.tagName === 'DD')).toBeTruthy()
    const empty = screen.getByText('The Sample family').closest('li') as HTMLElement
    expect(within(empty).getByText('sample@example.com')).toBeTruthy()
    expect(within(empty).getByText('—')).toBeTruthy()
  })

  it('emails a beta approval, resends it, and keeps a fallback copy link', async () => {
    const fetchMock = stubBetaRequests([betaRequest()])
    renderPage('/admin?tab=requests', '/admin', <AdminAccessPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    expect(await screen.findByText('Invite emailed to alex@example.com.')).toBeTruthy()
    expect(screen.getByText('Or copy the link:')).toBeTruthy()
    expect(screen.getByDisplayValue(/invite\/beta-invite-token/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Resend email' }))
    expect(await screen.findByDisplayValue(/invite\/resent-invite-token/)).toBeTruthy()
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => String(url).includes('/admin/invites/12/resend') && init?.method === 'POST',
      ),
    ).toBe(true)
  })

  it('warns when the approval email fails and shows the link to send manually', async () => {
    stubBetaRequests([betaRequest()], (url, method) => {
      if (/\/approve$/.test(url) && method === 'POST') {
        return jsonResponse({
          request: { ...betaRequest(), status: 'approved' },
          invite: {
            ...demoAdminInvite,
            id: 12,
            email: 'alex@example.com',
            token: 'beta-invite-token',
            accept_path: '/invite/beta-invite-token',
            email_status: 'failed',
          },
        })
      }
      return undefined
    })
    renderPage('/admin?tab=requests', '/admin', <AdminAccessPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    expect(await screen.findByText(/Couldn't email the invite to alex@example.com/)).toBeTruthy()
    expect(screen.getByText('Invite link to share:')).toBeTruthy()
    expect(screen.getByDisplayValue(/invite\/beta-invite-token/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Resend email' })).toBeTruthy()
  })

  it('notes when email is not configured and hides resend', async () => {
    stubBetaRequests([betaRequest()], (url, method) => {
      if (/\/approve$/.test(url) && method === 'POST') {
        return jsonResponse({
          request: { ...betaRequest(), status: 'approved' },
          invite: {
            ...demoAdminInvite,
            id: 12,
            email: 'alex@example.com',
            token: 'beta-invite-token',
            accept_path: '/invite/beta-invite-token',
            email_status: 'not_configured',
          },
        })
      }
      return undefined
    })
    renderPage('/admin?tab=requests', '/admin', <AdminAccessPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    expect(await screen.findByText(/Email isn't set up on this server/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Resend email' })).toBeNull()
  })

  it('groups waitlisted requests and approves from the waitlist', async () => {
    const fetchMock = stubBetaRequests([
      betaRequest({
        id: 7,
        family_name: 'Sam Parent',
        email: 'sam@example.com',
        status: 'waitlisted',
        waitlisted_at: '2026-03-03T00:00:00Z',
      }),
    ])
    renderPage('/admin?tab=requests', '/admin', <AdminAccessPage />)
    expect(await screen.findByRole('heading', { name: 'Waitlist' })).toBeTruthy()
    const row = screen.getByText('Sam Parent').closest('li') as HTMLElement
    expect(within(row).getByText(/Joined waitlist/)).toBeTruthy()
    expect(within(row).queryByRole('button', { name: 'Reject' })).toBeNull()
    fireEvent.click(within(row).getByRole('button', { name: 'Approve' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url]) => String(url).includes('/beta-requests/7/approve')),
      ).toBe(true),
    )
  })

  it('shows the waitlist link when a rejection could not be emailed', async () => {
    stubBetaRequests([betaRequest()])
    renderPage('/admin?tab=requests', '/admin', <AdminAccessPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Reject' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Reject' }))
    expect(await screen.findByText(/The Demo family wasn't notified/)).toBeTruthy()
    expect(screen.getByDisplayValue(/waitlist\/demo-waitlist-token/)).toBeTruthy()
  })

  it('confirms an emailed rejection', async () => {
    stubBetaRequests([betaRequest()], (url, method) => {
      if (/\/reject$/.test(url) && method === 'POST') {
        return jsonResponse({
          request: { ...betaRequest(), status: 'rejected' },
          email_status: 'sent',
          waitlist_path: '/waitlist/demo-waitlist-token',
        })
      }
      if (/\/reject$/.test(url)) return undefined
      return undefined
    })
    renderPage('/admin?tab=requests', '/admin', <AdminAccessPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Reject' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Reject' }))
    expect(
      await screen.findByText('Rejection emailed to alex@example.com with a waitlist link.'),
    ).toBeTruthy()
    expect(screen.queryByDisplayValue(/waitlist\/demo-waitlist-token/)).toBeNull()
  })

  it('emails an admin invite and offers resend', async () => {
    stubRichAdmin()
    renderPage('/admin?tab=invites', '/admin', <AdminAccessPage />)
    fireEvent.change(await screen.findByLabelText('Invitee email (optional)', { selector: '#admin-invites input[type=email]' }), {
      target: { value: 'invitee@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create invite link' }))
    expect(await screen.findByText('Invite emailed to invitee@example.com.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Resend email' }))
    expect(await screen.findByDisplayValue(/invite\/resent-invite-token/)).toBeTruthy()
    expect(screen.getByText(/· Emailed$/)).toBeTruthy()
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
