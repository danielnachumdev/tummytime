import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import type { User } from '../../src/api'
import { AuthProvider } from '../../src/auth'
import i18n from '../../src/i18n'
import { stubFamilyApi } from '../helpers/apiRouter'
import { jsonResponse, type FetchMock } from '../helpers/fetchMock'
import { demoUser } from '../helpers/fixtures'
import { restorePush, stubPush } from '../helpers/push'

afterEach(async () => {
  await i18n.changeLanguage('en')
  vi.unstubAllGlobals()
  restorePush()
})

const joiner: User = { ...demoUser, id: 2, email: 'newparent@example.com', preferences: { welcome_seen: false } }

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

function preferencePatches(fetchMock: FetchMock): unknown[] {
  return fetchMock.mock.calls
    .filter(([url, init]) => String(url).includes('/me/preferences') && init?.method === 'PATCH')
    .map(([, init]) => JSON.parse(String(init?.body)))
}

describe('CoParentWelcomePage', () => {
  it('greets a new joiner once and opens home on Get started', async () => {
    const fetchMock = stubFamilyApi({ user: joiner })
    renderApp('/babies/7/log')
    expect(await screen.findByRole('heading', { name: 'Welcome to Demo Family' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Babies in your family' })).toBeTruthy()
    expect(screen.getByText('Demo Baby')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Enable notifications' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Get started' }))
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
    expect(preferencePatches(fetchMock)).toEqual([{ welcome_seen: true }])
    expect(screen.queryByRole('heading', { name: 'Welcome to Demo Family' })).toBeNull()
  })

  it('offers notifications on a push browser without prompting on load', async () => {
    const { notification } = stubPush()
    stubFamilyApi({ user: joiner })
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'Get reminders for feeds and more' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Enable notifications' })).toBeTruthy()
    expect(notification.requestPermission).not.toHaveBeenCalled()
  })

  it('keeps legacy users without the flag on home', async () => {
    stubFamilyApi()
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Welcome to Demo Family' })).toBeNull()
  })

  it('skips the welcome for the parent who finishes family setup', async () => {
    let complete = false
    stubFamilyApi({
      user: joiner,
      override: (url, init) => {
        if (url !== '/api/v1/family/preferences') return undefined
        if (init?.method === 'PATCH') {
          if ((JSON.parse(String(init.body)) as { onboarding_complete?: boolean }).onboarding_complete) {
            complete = true
          }
          return undefined
        }
        return jsonResponse({ quick_actions: ['pee'], onboarding_complete: complete })
      },
    })
    renderApp('/onboarding')
    await screen.findByText('Step 2 of 3')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Log your first event' }))
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Welcome to Demo Family' })).toBeNull()
  })

  it('shows the Hebrew title with a separate preposition', async () => {
    stubFamilyApi({ user: { ...joiner, preferences: { welcome_seen: false, locale: 'he' } } })
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'ברוכים הבאים אל Demo Family' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'בואו נתחיל' })).toBeTruthy()
  })

  it('switches language in place without reloading the gate', async () => {
    const fetchMock = stubFamilyApi({ user: { ...joiner, preferences: { welcome_seen: false, locale: 'en' } } })
    renderApp('/')
    await screen.findByRole('heading', { name: 'Welcome to Demo Family' })
    fireEvent.click(screen.getByRole('button', { name: 'עברית' }))
    expect(await screen.findByRole('heading', { name: 'ברוכים הבאים אל Demo Family' })).toBeTruthy()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.getByRole('heading', { name: 'ברוכים הבאים אל Demo Family' })).toBeTruthy()
    const prefLoads = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith('/family/preferences') && (init?.method ?? 'GET') === 'GET',
    )
    expect(prefLoads).toHaveLength(1)
  })

  it('keeps the welcome open when saving fails', async () => {
    stubFamilyApi({
      user: joiner,
      override: (url, init) =>
        url === '/api/v1/me/preferences' && init?.method === 'PATCH'
          ? jsonResponse({ detail: 'Could not save' }, { status: 500 })
          : undefined,
    })
    renderApp('/')
    fireEvent.click(await screen.findByRole('button', { name: 'Get started' }))
    expect(await screen.findByText('Could not save')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Welcome to Demo Family' })).toBeTruthy()
  })
})
