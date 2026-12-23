import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { AuthProvider } from '../../src/auth'
import { stubFamilyApi } from '../helpers/apiRouter'
import { jsonResponse } from '../helpers/fetchMock'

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

describe('OnboardingPage', () => {
  it('saves the chosen quick actions and opens home', async () => {
    let complete = false
    const fetchMock = stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/family/preferences' && (init?.method ?? 'GET') === 'GET') {
          return jsonResponse({
            quick_actions: ['pee', 'sleep'],
            onboarding_complete: complete,
          })
        }
        if (url === '/api/v1/family/preferences' && init?.method === 'PATCH') {
          complete = true
          return jsonResponse({ quick_actions: ['pee'], onboarding_complete: true })
        }
        return undefined
      },
    })
    renderApp('/onboarding')
    expect(await screen.findByRole('heading', { name: 'Set up your family' })).toBeTruthy()
    expect(await screen.findByText('You can change these later in Settings.')).toBeTruthy()
    expect((await screen.findByRole('switch', { name: 'Sleep' })).getAttribute('aria-checked')).toBe(
      'true',
    )
    expect(screen.getByRole('switch', { name: 'Pumping' }).getAttribute('aria-checked')).toBe('false')
    fireEvent.click(screen.getByRole('switch', { name: 'Sleep' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url, init]) => {
          if (!String(url).includes('/family/preferences') || init?.method !== 'PATCH') return false
          const body = JSON.parse(String(init.body)) as {
            quick_actions: string[]
            onboarding_complete: boolean
            pumping_enabled: boolean
          }
          return (
            body.onboarding_complete === true &&
            body.quick_actions.join() === 'pee' &&
            body.pumping_enabled === false
          )
        }),
      ).toBe(true),
    )
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
  })

  it('saves pumping with the quick actions when it is turned on', async () => {
    const fetchMock = stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/family/preferences' && (init?.method ?? 'GET') === 'GET') {
          return jsonResponse({
            quick_actions: ['pee'],
            onboarding_complete: false,
            pumping_enabled: false,
          })
        }
        return undefined
      },
    })
    renderApp('/onboarding')
    const pumping = await screen.findByRole('switch', { name: 'Pumping' })
    fireEvent.click(pumping)
    expect(pumping.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url, init]) => {
          if (!String(url).includes('/family/preferences') || init?.method !== 'PATCH') return false
          const body = JSON.parse(String(init.body)) as {
            quick_actions: string[]
            onboarding_complete: boolean
            pumping_enabled: boolean
          }
          return (
            body.pumping_enabled === true &&
            body.onboarding_complete === true &&
            body.quick_actions.join() === 'pee'
          )
        }),
      ).toBe(true),
    )
  })

  it('asks for a baby before setup can finish', async () => {
    stubFamilyApi({
      babies: [],
      override: (url) => {
        if (url === '/api/v1/family/preferences') {
          return jsonResponse({
            quick_actions: ['pee'],
            onboarding_complete: false,
          })
        }
        return undefined
      },
    })
    renderApp('/onboarding')
    expect(await screen.findByRole('heading', { name: 'Add your baby' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveProperty('disabled', true)
    expect(screen.getByText('Baby name').className).toContain('field-label--required')
    expect(screen.getByLabelText('Birth date').getAttribute('aria-required')).toBe('true')
    expect(screen.getByRole('button', { name: /Add birth details/ }).getAttribute('aria-expanded')).toBe('false')
  })
})
