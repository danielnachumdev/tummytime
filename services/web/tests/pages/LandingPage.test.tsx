import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LandingPage } from '../../src/pages/LandingPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('LandingPage', () => {
  it('offers family signup when registration is open', async () => {
    stubFamilyApi({ user: null })
    renderPage('/', '/', <LandingPage />, { withBabies: false })
    const startLinks = await screen.findAllByRole('link', { name: 'Start your family space' })
    expect(startLinks.length).toBeGreaterThan(0)
    expect(startLinks.every((link) => link.getAttribute('href') === '/register')).toBe(true)
    expect(screen.getByRole('link', { name: 'I already have an account' }).getAttribute('href')).toBe(
      '/login',
    )
    expect(screen.getByText('Phone for logging. Desktop for the album.')).toBeTruthy()
  })

  it('fails closed to login and invite-only copy when signup is closed', async () => {
    stubFamilyApi({
      user: null,
      override: (url) => {
        if (url === '/api/v1/auth/registration-open') return jsonResponse({ open: false })
        return undefined
      },
    })
    renderPage('/', '/', <LandingPage />, { withBabies: false })
    expect(await screen.findByText(/join with an invite/i)).toBeTruthy()
    const loginLinks = screen.getAllByRole('link', { name: 'Log in' })
    expect(loginLinks.length).toBeGreaterThan(0)
    expect(loginLinks.every((link) => link.getAttribute('href') === '/login')).toBe(true)
    expect(screen.queryByRole('link', { name: 'Start your family space' })).toBeNull()
  })

  it('fails closed when registration status cannot load', async () => {
    stubFamilyApi({
      user: null,
      override: (url) => {
        if (url === '/api/v1/auth/registration-open') {
          return jsonResponse({ detail: 'down' }, { status: 500, statusText: 'Error' })
        }
        return undefined
      },
    })
    renderPage('/', '/', <LandingPage />, { withBabies: false })
    expect(await screen.findByText(/join with an invite/i)).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Start your family space' })).toBeNull()
  })
})
