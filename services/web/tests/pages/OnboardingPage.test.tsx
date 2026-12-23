import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { AuthProvider } from '../../src/auth'
import i18n from '../../src/i18n'
import { stubFamilyApi } from '../helpers/apiRouter'
import { jsonResponse, type FetchMock } from '../helpers/fetchMock'
import { demoBaby, demoUser } from '../helpers/fixtures'

afterEach(async () => {
  await i18n.changeLanguage('en')
  vi.unstubAllGlobals()
})

type PrefsPatch = {
  quick_actions?: string[]
  onboarding_complete?: boolean
  pumping_enabled?: boolean
  feed_logging?: string
}

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

function prefsPatches(fetchMock: FetchMock): PrefsPatch[] {
  return fetchMock.mock.calls
    .filter(([url, init]) => String(url).includes('/family/preferences') && init?.method === 'PATCH')
    .map(([, init]) => JSON.parse(String(init?.body)) as PrefsPatch)
}

function stubOnboarding(
  prefs: Record<string, unknown> = {},
  options: { babies?: (typeof demoBaby)[]; failPatch?: boolean; user?: typeof demoUser } = {},
) {
  let complete = false
  return stubFamilyApi({
    babies: options.babies,
    user: options.user,
    override: (url, init) => {
      if (url === '/api/v1/family/preferences' && (init?.method ?? 'GET') === 'GET') {
        return jsonResponse({
          quick_actions: ['pee', 'sleep'],
          onboarding_complete: complete,
          feed_logging: 'timestamp',
          pumping_enabled: false,
          ...prefs,
        })
      }
      if (url === '/api/v1/family/preferences' && init?.method === 'PATCH') {
        if (options.failPatch) return jsonResponse({ detail: 'Could not save' }, { status: 500 })
        const body = JSON.parse(String(init.body)) as PrefsPatch
        if (body.onboarding_complete) complete = true
        return undefined
      }
      return undefined
    },
  })
}

function tile(name: string) {
  return screen.getByRole('button', { name })
}

describe('OnboardingPage', () => {
  it('resumes at the tracking step when a baby already exists', async () => {
    stubOnboarding()
    renderApp('/onboarding')
    expect(
      await screen.findByRole('heading', { name: 'What do you want to track for Demo Baby?' }),
    ).toBeTruthy()
    expect(screen.getByText('Step 2 of 3')).toBeTruthy()
    expect(screen.getByText('You can change these later in Settings.')).toBeTruthy()
    expect(tile('Sleep').getAttribute('aria-pressed')).toBe('true')
    expect(tile('Bath').getAttribute('aria-pressed')).toBe('false')
    expect(tile('Pumping').getAttribute('aria-pressed')).toBe('false')
  })

  it('saves tracking choices, finishes on the done step, and opens home', async () => {
    const fetchMock = stubOnboarding()
    renderApp('/onboarding')
    await screen.findByText('Step 2 of 3')
    expect(screen.queryByRole('radiogroup', { name: 'How do you want to log feeds?' })).toBeNull()
    fireEvent.click(tile('Sleep'))
    expect(tile('Sleep').getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(tile('Left breast'))
    expect(tile('Left breast').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('radiogroup', { name: 'How do you want to log feeds?' })).toBeTruthy()
    expect(screen.getByText('One tap records the time.')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Timer' }))
    expect(screen.getByRole('radio', { name: 'Timer' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(tile('Pumping'))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByRole('heading', { name: "You're all set" })).toBeTruthy()
    expect(screen.getByText('Step 3 of 3')).toBeTruthy()
    expect(prefsPatches(fetchMock)).toEqual([
      { quick_actions: ['feed_left', 'pee'], pumping_enabled: true, feed_logging: 'timer' },
    ])
    const preview = screen.getByRole('list', { name: 'Your quick log' })
    expect(preview.textContent).toContain('Left breast')
    expect(preview.textContent).toContain('Pee')
    expect(preview.textContent).not.toContain('Sleep')
    expect(preview.querySelector('button')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    await screen.findByText('Step 2 of 3')
    expect(tile('Sleep').getAttribute('aria-pressed')).toBe('false')
    expect(tile('Pumping').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Timer' }).getAttribute('aria-checked')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('heading', { name: "You're all set" })
    fireEvent.click(screen.getByRole('button', { name: 'Log your first event' }))
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
    expect(prefsPatches(fetchMock).at(-1)).toEqual({ onboarding_complete: true })
  })

  it('hides the feed choice when every feed tile is off and keeps the saved mode', async () => {
    const fetchMock = stubOnboarding({ quick_actions: ['feed_bottle'], feed_logging: 'timer' })
    renderApp('/onboarding')
    await screen.findByText('Step 2 of 3')
    expect(screen.getByRole('radio', { name: 'Timer' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('Start and stop a timer to see how long each feed took.')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Quick tap' }))
    fireEvent.click(tile('Bottle'))
    expect(screen.queryByRole('radiogroup', { name: 'How do you want to log feeds?' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('No quick actions yet. You can add them in Settings.')).toBeTruthy()
    expect(prefsPatches(fetchMock)).toEqual([
      { quick_actions: [], pumping_enabled: false, feed_logging: 'timestamp' },
    ])
  })

  it('shows the existing baby on the first step with Next enabled', async () => {
    stubOnboarding()
    renderApp('/onboarding')
    await screen.findByText('Step 2 of 3')
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByRole('heading', { name: 'Welcome, Demo Family' })).toBeTruthy()
    expect(screen.getByText('Step 1 of 3')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Babies in your family' })).toBeTruthy()
    expect(screen.getByText('Demo Baby')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    expect(screen.queryByLabelText('Birth date')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Add another baby' }))
    expect(screen.getByLabelText('Birth date')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', false)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Step 2 of 3')).toBeTruthy()
  })

  it('requires a baby before the first step can continue', async () => {
    let babies: (typeof demoBaby)[] = []
    stubFamilyApi({
      override: (url, init) => {
        const method = init?.method ?? 'GET'
        if (url === '/api/v1/family/preferences' && method === 'GET') {
          return jsonResponse({ quick_actions: ['pee'], onboarding_complete: false })
        }
        if (url === '/api/v1/babies' && method === 'GET') return jsonResponse(babies)
        if (url === '/api/v1/babies' && method === 'POST') {
          babies = [demoBaby]
          return jsonResponse(demoBaby, { status: 201 })
        }
        return undefined
      },
    })
    renderApp('/onboarding')
    expect(await screen.findByRole('heading', { name: 'Welcome, Demo Family' })).toBeTruthy()
    expect(screen.getByText('Step 1 of 3')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Add your baby' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true)
    expect(screen.getByText('Baby name').className).toContain('field-label--required')
    expect(screen.getByLabelText('Birth date').getAttribute('aria-required')).toBe('true')
    expect(screen.getByRole('button', { name: /Add birth details/ }).getAttribute('aria-expanded')).toBe('false')

    fireEvent.change(screen.getByLabelText('English name'), { target: { value: 'Demo Baby' } })
    fireEvent.change(screen.getByLabelText('Birth date'), { target: { value: '2026-01-15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add baby' }))
    expect(
      await screen.findByRole('heading', { name: 'What do you want to track for Demo Baby?' }),
    ).toBeTruthy()
    expect(screen.getByText('Step 2 of 3')).toBeTruthy()
  })

  it('shows a save error inline and stays on the step', async () => {
    stubOnboarding({}, { failPatch: true })
    renderApp('/onboarding')
    await screen.findByText('Step 2 of 3')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Could not save')).toBeTruthy()
    expect(screen.getByText('Step 2 of 3')).toBeTruthy()
  })

  it('renders the steps in Hebrew', async () => {
    stubOnboarding({}, { user: { ...demoUser, preferences: { locale: 'he' } } })
    renderApp('/onboarding')
    expect(await screen.findByText('שלב 2 מתוך 3')).toBeTruthy()
    expect(
      await screen.findByRole('heading', { name: 'מה תרצו לתעד עבור תינוק הדגמה?' }),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'חזרה' }))
    expect(await screen.findByRole('heading', { name: 'ברוכים הבאים, Demo Family' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'הבא' })).toBeTruthy()
  })
})
