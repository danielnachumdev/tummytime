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

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('App routing', () => {
  it('shows the product landing page when signed out at /', async () => {
    stubFamilyApi({
      user: null,
      override: (url) => {
        if (url === '/api/v1/auth/me') {
          return jsonResponse({ detail: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' })
        }
        return undefined
      },
    })
    renderApp('/')
    expect(
      await screen.findByRole('heading', {
        name: 'Know the last feed, nap, and first — without digging through chat.',
      }),
    ).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Welcome back' })).toBeNull()
  })

  it('keeps the login form on /login when signed out', async () => {
    stubFamilyApi({ user: null })
    renderApp('/login')
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy()
  })

  it('sends signed-out users from protected routes to login', async () => {
    stubFamilyApi({ user: null })
    renderApp('/settings')
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy()
  })

  it('renders the signed-in home dashboard', async () => {
    stubFamilyApi()
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
  })

  it('opens the public album share route without a session', async () => {
    stubFamilyApi({ user: null })
    renderApp('/share/album/demo-share')
    expect((await screen.findAllByText('Demo Baby')).length).toBeGreaterThan(0)
  })
})
