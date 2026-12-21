import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TokensPage } from '../../src/pages/TokensPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { demoToken } from '../helpers/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('TokensPage', () => {
  it('lists tokens, creates one, and reveals the secret', async () => {
    stubFamilyApi()
    renderPage('/tokens', '/tokens', <TokensPage />)
    expect(await screen.findByRole('heading', { name: 'API tokens' })).toBeTruthy()
    expect(await screen.findByText('Demo agent')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Create token/ }))
    fireEvent.change(screen.getByLabelText('Token name'), { target: { value: 'Night agent' } })
    fireEvent.click(screen.getAllByRole('button', { name: /Create token/ }).at(-1)!)
    expect(await screen.findByDisplayValue('tt_demo_secret')).toBeTruthy()
  })

  it('revokes a token after confirmation', async () => {
    stubFamilyApi()
    renderPage('/tokens', '/tokens', <TokensPage />)
    await screen.findByText('Demo agent')
    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(dialog.querySelector('.btn-danger') as HTMLButtonElement)
    await waitFor(() => expect(screen.getByText(/revoked/i, { exact: false })).toBeTruthy())
  })

  it('shows empty and error states', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url.includes('/api/v1/tokens?')) return jsonResponse([])
        return undefined
      },
    })
    const { unmount } = renderPage('/tokens', '/tokens', <TokensPage />)
    expect(await screen.findByText('No tokens yet')).toBeTruthy()
    unmount()

    stubFamilyApi({
      override: (url) => {
        if (url.includes('/api/v1/tokens')) {
          return jsonResponse({ detail: 'Tokens down' }, { status: 500, statusText: 'Error' })
        }
        return undefined
      },
    })
    renderPage('/tokens', '/tokens', <TokensPage />)
    expect(await screen.findByText('Tokens down')).toBeTruthy()
  })

  it('shows revoked tokens when the switch is on', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url.includes('include_revoked=true')) {
          return jsonResponse([{ ...demoToken, revoked_at: '2026-03-16T00:00:00Z' }])
        }
        return undefined
      },
    })
    renderPage('/tokens', '/tokens', <TokensPage />)
    await screen.findByText('Demo agent')
    fireEvent.click(screen.getByRole('switch', { name: 'Show revoked' }))
    expect(await screen.findByText('Revoked')).toBeTruthy()
  })
})
