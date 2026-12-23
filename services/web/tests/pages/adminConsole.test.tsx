import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdminAccessPage } from '../../src/pages/AdminAccessPage'
import { renderPage } from '../helpers/render'
import { stubFamilyApi } from '../helpers/apiRouter'
import { adminUser } from '../helpers/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('admin console actions', () => {
  it('manages a user and creates a family', async () => {
    stubFamilyApi({ user: adminUser })
    renderPage('/admin?tab=users', '/admin', <AdminAccessPage />)
    await screen.findByText('Parent One')
    fireEvent.click(screen.getByRole('button', { name: 'Manage' }))
    expect(screen.getByLabelText('Family')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Families' }))
    fireEvent.click(await screen.findByRole('button', { name: 'New family' }))
    fireEvent.change(screen.getByLabelText('Family name'), { target: { value: 'Second Family' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create family' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Families' })).toBeTruthy())
  })

  it('creates an invite link and exports a backup', async () => {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    stubFamilyApi({ user: adminUser })
    renderPage('/admin', '/admin', <AdminAccessPage />)
    await screen.findByRole('heading', { name: 'Admin console' })
    fireEvent.click(await screen.findByRole('radio', { name: 'Invites' }))
    const inviteSection = (await screen.findByRole('heading', { name: 'Invites' })).closest(
      'section',
    ) as HTMLElement
    fireEvent.change(within(inviteSection).getByLabelText('Invitee email (optional)'), {
      target: { value: 'invitee@example.com' },
    })
    fireEvent.click(within(inviteSection).getByRole('button', { name: 'Create invite link' }))
    expect(await screen.findByDisplayValue(/invite\/demo-invite-token/)).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Backup' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Export backup' }))
    expect(await screen.findByText('Backup downloaded')).toBeTruthy()
  })
})
