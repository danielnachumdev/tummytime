import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { AuthProvider } from '../src/auth'
import { stubFamilyApi } from './helpers/apiRouter'
import { jsonResponse } from './helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('App routing', () => {
  it('sends signed-out users to login', async () => {
    stubFamilyApi({
      user: null,
      override: (url) => {
        if (url === '/api/v1/auth/me') return jsonResponse({ detail: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' })
        return undefined
      },
    })
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy()
  })

  it('renders the signed-in home dashboard', async () => {
    stubFamilyApi()
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
  })

  it('opens the public album share route without a session', async () => {
    stubFamilyApi({ user: null })
    render(
      <MemoryRouter initialEntries={['/share/album/demo-share']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    )
    expect((await screen.findAllByText('Demo Baby')).length).toBeGreaterThan(0)
  })
})
