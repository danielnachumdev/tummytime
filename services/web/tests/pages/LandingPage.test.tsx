import { screen, waitFor } from '@testing-library/react'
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
    await waitFor(() => {
      const startLinks = screen.getAllByRole('link', { name: 'I want to join' })
      expect(startLinks.every((link) => link.getAttribute('href') === '/register')).toBe(true)
    })
    expect(screen.getByRole('link', { name: 'I already have an account' }).getAttribute('href')).toBe(
      '/login',
    )
    expect(screen.getByText('Phone for logging. Desktop for the album.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('/privacy')
    expect(screen.getByRole('link', { name: 'Terms' }).getAttribute('href')).toBe('/terms')
  })

  it('offers a beta request when signup is closed', async () => {
    stubFamilyApi({
      user: null,
      override: (url) => {
        if (url === '/api/v1/auth/registration-open') return jsonResponse({ open: false })
        return undefined
      },
    })
    renderPage('/', '/', <LandingPage />, { withBabies: false })
    expect(await screen.findByText('Request a family space, or log in if you already have an account.')).toBeTruthy()
    const requestLinks = screen.getAllByRole('link', { name: 'I want to join' })
    expect(requestLinks.length).toBeGreaterThan(0)
    expect(requestLinks.every((link) => link.getAttribute('href') === '/request')).toBe(true)
  })

  it('fails closed to a beta request when registration status cannot load', async () => {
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
    expect(await screen.findByText('Request a family space, or log in if you already have an account.')).toBeTruthy()
    const requestLinks = screen.getAllByRole('link', { name: 'I want to join' })
    expect(requestLinks.every((link) => link.getAttribute('href') === '/request')).toBe(true)
  })
})
