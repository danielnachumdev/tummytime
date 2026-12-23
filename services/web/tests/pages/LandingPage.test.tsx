import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../src/i18n'
import { LandingPage } from '../../src/pages/LandingPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'

afterEach(async () => {
  await i18n.changeLanguage('en')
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

  it('shows screenshots in the active language and swaps them on toggle', async () => {
    stubFamilyApi({ user: null })
    renderPage('/', '/', <LandingPage />, { withBabies: false })
    const phone = await screen.findByRole('img', { name: 'Demo care log on a phone' })
    const album = screen.getByRole('img', { name: 'Demo milestone album on a desktop' })
    expect(phone.getAttribute('src')).toBe('/landing/phone-log.en.webp')
    expect(album.getAttribute('src')).toBe('/landing/desktop-album.en.webp')
    expect(phone.getAttribute('width')).toBe('390')
    expect(album.getAttribute('height')).toBe('900')

    fireEvent.click(screen.getByRole('button', { name: 'עברית' }))

    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'יומן טיפול לדוגמה בטלפון' }).getAttribute('src')).toBe(
        '/landing/phone-log.he.webp',
      )
    })
    expect(screen.getByRole('img', { name: 'אלבום אבני דרך לדוגמה במחשב' }).getAttribute('src')).toBe(
      '/landing/desktop-album.he.webp',
    )
  })
})
