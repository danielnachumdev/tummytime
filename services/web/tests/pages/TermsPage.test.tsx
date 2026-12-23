import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TermsPage } from '../../src/pages/TermsPage'
import { renderPage } from '../helpers/render'
import { stubFamilyApi } from '../helpers/apiRouter'

afterEach(() => {
  vi.unstubAllGlobals()
})

const SECTION_TITLES = [
  'Who runs this site',
  'Who can use it',
  'Your account',
  'Family spaces and invites',
  'Your content',
  'Fair use',
  'A beta, provided as is',
  'Not medical advice',
  'Limits on responsibility',
  'Leaving, and account suspension',
  'Changes to these terms',
  'Privacy',
  'Questions',
]

describe('TermsPage', () => {
  it('lists every section with the date and the API terms version', async () => {
    stubFamilyApi({ user: null })
    renderPage('/terms', '/terms', <TermsPage />, { withBabies: false })
    expect(await screen.findByRole('heading', { level: 1, name: 'Terms of use' })).toBeTruthy()
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings).toEqual(SECTION_TITLES)
    await waitFor(() =>
      expect(document.querySelector('.terms-meta')?.textContent).toBe('Last updated Dec 23, 2026 · Version 1'),
    )
  })

  it('makes the family organiser responsible for invitees and keeps everyone accepting for themselves', async () => {
    stubFamilyApi({ user: null })
    renderPage('/terms', '/terms', <TermsPage />, { withBabies: false })
    await screen.findByRole('heading', { level: 1, name: 'Terms of use' })
    const family = document.getElementById('family')
    expect(family?.textContent).toMatch(/accept these terms for that family space/)
    expect(family?.textContent).toMatch(/you are responsible for who you invite/)
    expect(family?.textContent).toMatch(/agrees to these terms themselves/)
    expect(document.getElementById('medical')?.textContent).toMatch(/not medical advice/)
    expect(document.getElementById('operator')?.textContent).toMatch(/operator of this site/)
    expect(screen.getByRole('link', { name: 'Privacy policy' }).getAttribute('href')).toBe('/privacy')
    expect(screen.getByRole('link', { name: 'Back to Tummytime' }).getAttribute('href')).toBe('/')
  })
})
