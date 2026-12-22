import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HomePage } from '../../src/pages/HomePage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { emptyStats } from '../helpers/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('HomePage', () => {
  it('shows the empty family state and add-baby form', async () => {
    stubFamilyApi({ babies: [] })
    renderPage('/', '/', <HomePage />)
    expect(await screen.findByText('No babies yet')).toBeTruthy()
    expect(screen.getByLabelText('English name')).toBeTruthy()
    expect(screen.getByLabelText('Hebrew name')).toBeTruthy()
  })

  it('renders the selected baby dashboard, tip, and dismisses a nudge', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/me/nudges') {
          return jsonResponse({
            nudges: [
              {
                key: 'feed-gap-7',
                kind: 'feed_gap',
                baby_id: 7,
                baby_name: 'Demo Baby',
                title: 'Demo feed gap',
                body: 'A fictional nudge for tests.',
                url: '/babies/7/log',
              },
            ],
          })
        }
        return undefined
      },
    })
    renderPage('/', '/', <HomePage />)
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Full log' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Pumping/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Memories' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Activities' })).toBeTruthy()
    expect(await screen.findByText('Demo tummy tip')).toBeTruthy()
    expect(await screen.findByText('Demo feed gap')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText('Demo feed gap')).toBeNull()
  })

  it('shows a celebration banner and dismisses it', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url.startsWith('/api/v1/babies/7/celebrations')) {
          return jsonResponse([
            {
              baby_id: 7,
              key: 'week1',
              reached_on: '2026-03-08',
              url: '/babies/7/celebrate/week1',
            },
          ])
        }
        return undefined
      },
    })
    renderPage('/', '/', <HomePage />)
    expect(await screen.findByText('One week with Demo Baby')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText('One week with Demo Baby')).toBeNull()
  })

  it('shows only the family quick actions', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/family/preferences') {
          return jsonResponse({ quick_actions: ['bath'] })
        }
        return undefined
      },
    })
    renderPage('/', '/', <HomePage />)
    expect(await screen.findByRole('button', { name: /Bath/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Pee/ })).toBeNull()
  })

  it('logs a quick care event from the dashboard', async () => {
    stubFamilyApi()
    renderPage('/', '/', <HomePage />)
    await screen.findByRole('heading', { name: 'Demo Baby' })
    fireEvent.click(screen.getByRole('button', { name: /Pee/ }))
    expect(await screen.findByText('Logged: Pee')).toBeTruthy()
  })

  it('shows today sleep totals and backfill chips', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url.includes('/stats')) {
          return jsonResponse({
            ...emptyStats,
            sleep_duration_seconds: 5400,
            awake_seconds: 1800,
          })
        }
        return undefined
      },
    })
    renderPage('/', '/', <HomePage />)
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
    expect(await screen.findByText('1h 30m')).toBeTruthy()
    expect(screen.getByText('30m')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '10 min ago' }))
    expect(screen.getByText('Next taps will log at 10 min ago.')).toBeTruthy()
  })

  it('adds another baby from the dashboard form', async () => {
    stubFamilyApi()
    renderPage('/', '/', <HomePage />)
    await screen.findByRole('heading', { name: 'Demo Baby' })
    fireEvent.click(screen.getByRole('button', { name: 'Add baby' }))
    fireEvent.change(screen.getByLabelText('English name'), { target: { value: 'Sibling Baby' } })
    fireEvent.change(screen.getByLabelText('Birth date'), { target: { value: '2026-02-01' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Add baby' }).at(-1)!)
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
  })
})
