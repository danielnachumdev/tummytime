import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PrivacyPage } from '../../src/pages/PrivacyPage'
import { renderPage } from '../helpers/render'
import { stubFamilyApi } from '../helpers/apiRouter'
import { jsonResponse } from '../helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

function renderPrivacy(site?: { operator_name: string | null; contact_email: string | null }) {
  stubFamilyApi({
    user: null,
    override: (url) =>
      site && url.endsWith('/api/v1/site-info') ? jsonResponse(site) : undefined,
  })
  renderPage('/privacy', '/privacy', <PrivacyPage />, { withBabies: false })
}

describe('PrivacyPage', () => {
  it('renders every policy section in order', async () => {
    renderPrivacy()
    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy policy' })).toBeTruthy()
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titles).toEqual([
      'Who runs this site',
      'What we collect',
      'How we use it',
      'Cookies and local storage',
      'Services that may be involved',
      'How long we keep it',
      'Security',
      'Your choices',
      "Children's data",
      'Links you share',
      'Changes to this policy',
      'Contact',
    ])
    expect(screen.getByText('Last updated: December 23, 2026')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to Tummytime' }).getAttribute('href')).toBe('/')
  })

  it('explains usage counts without claiming the operator cannot see records', async () => {
    renderPrivacy()
    expect(await screen.findByText(/counting, across the whole site/i)).toBeTruthy()
    expect(screen.getByText(/don't use outside analytics, advertising, or tracking tools/i)).toBeTruthy()
    expect(screen.getByText(/they can access what is stored on it/i)).toBeTruthy()
    expect(screen.queryByText(/anonymous/i)).toBeNull()
  })

  it('falls back to generic operator wording when the site sets none', async () => {
    renderPrivacy()
    expect(
      await screen.findByText(/run by the person or organisation that set it up/i),
    ).toBeTruthy()
    expect(screen.getByText(/ask the person who invited you or who runs this site/i)).toBeTruthy()
    expect(screen.queryByRole('link', { name: /@/ })).toBeNull()
  })

  it('names the configured operator and contact email', async () => {
    renderPrivacy({ operator_name: 'Demo Family Hosting', contact_email: 'privacy@example.com' })
    expect(await screen.findByText(/This site is run by Demo Family Hosting\./)).toBeTruthy()
    const mail = screen.getByRole('link', { name: 'privacy@example.com' })
    expect(mail.getAttribute('href')).toBe('mailto:privacy@example.com')
    expect(screen.getByText(/email the operator of this site/i)).toBeTruthy()
  })

  it('names the operator in Contact when only a name is set', async () => {
    renderPrivacy({ operator_name: 'Demo Family Hosting', contact_email: null })
    expect(await screen.findByText(/contact Demo Family Hosting, who runs this site/i)).toBeTruthy()
  })
})
