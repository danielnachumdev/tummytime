import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { AuthProvider } from '../src/auth'
import i18n from '../src/i18n'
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
    expect(screen.queryByText('Log, memories, and activities for this baby.')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Today' })).toBeNull()
    const navs = screen.getAllByRole('navigation', { name: 'Main navigation' })
    expect(navs.length).toBeGreaterThan(0)
    for (const nav of navs) {
      expect(within(nav).getByRole('link', { name: 'Log' })).toBeTruthy()
      expect(within(nav).getByRole('link', { name: 'Memories' })).toBeTruthy()
      expect(within(nav).getByRole('link', { name: 'Activities' })).toBeTruthy()
    }
  })

  it('opens the activities and memories hubs', async () => {
    stubFamilyApi()
    const activities = renderApp('/activities')
    expect(await screen.findByRole('heading', { name: 'Activities' })).toBeTruthy()
    activities.unmount()
    renderApp('/babies/7/memories')
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Album' })).toBeTruthy()
  })

  it('sends a new family to setup before the home dashboard', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/family/preferences') {
          return jsonResponse({
            quick_actions: ['pee', 'sleep'],
            onboarding_complete: false,
          })
        }
        return undefined
      },
    })
    renderApp('/')
    expect(
      await screen.findByRole('heading', { name: 'What do you want to track for Demo Baby?' }),
    ).toBeTruthy()
    expect(screen.getByText('Step 2 of 3')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Demo Baby' })).toBeNull()
  })

  it('keeps a pending account on the confirmation screen', async () => {
    stubFamilyApi({
      user: {
        id: 1,
        email: 'parent@example.com',
        display_name: 'Parent One',
        family_id: 1,
        family_name: 'Demo Family',
        role: 'parent',
        registration_status: 'pending',
        preferences: {},
        permissions: ['tokens:manage'],
        is_app_admin: false,
      },
    })
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'Confirm your email' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Demo Baby' })).toBeNull()
  })

  it('opens the public album share route without a session', async () => {
    stubFamilyApi({ user: null })
    renderApp('/share/album/demo-share')
    expect((await screen.findAllByText('Demo Baby')).length).toBeGreaterThan(0)
  })

  it('opens the public celebration share route without a session', async () => {
    stubFamilyApi({ user: null })
    renderApp('/share/celebration/demo-share')
    expect(await screen.findByRole('heading', { name: 'Shared celebration' })).toBeTruthy()
  })

  it('renders a public celebration share in the requested language', async () => {
    await i18n.changeLanguage('he')
    stubFamilyApi({ user: null })
    renderApp('/share/celebration/demo-share?lang=en')
    expect(await screen.findByRole('heading', { name: 'Shared celebration' })).toBeTruthy()
    expect(await screen.findByRole('heading', { name: 'Demo Baby’s celebration' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Next slide' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Album language' })).toBeTruthy()
  })
})
