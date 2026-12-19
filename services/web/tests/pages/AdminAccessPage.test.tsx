import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdminAccessPage } from '../../src/pages/AdminAccessPage'
import { renderPage } from '../helpers/render'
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
})
