import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PrivacyPage } from '../../src/pages/PrivacyPage'
import { renderPage } from '../helpers/render'
import { stubFamilyApi } from '../helpers/apiRouter'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('PrivacyPage', () => {
  it('explains what the site keeps and who can see it', async () => {
    stubFamilyApi({ user: null })
    renderPage('/privacy', '/privacy', <PrivacyPage />, { withBabies: false })
    expect(await screen.findByRole('heading', { name: 'Privacy' })).toBeTruthy()
    expect(screen.getByText('What this site keeps')).toBeTruthy()
    expect(screen.getByText('Who can see it')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to Tummytime' }).getAttribute('href')).toBe('/')
    expect(screen.getByText(/delete this family's stored records from Settings/i)).toBeTruthy()
  })
})
