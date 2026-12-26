import { fireEvent, screen, waitFor, within } from '@testing-library/react'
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
  it('shows the empty family state and a link to add a baby in Settings', async () => {
    stubFamilyApi({ babies: [] })
    renderPage('/', '/', <HomePage />)
    expect(await screen.findByText('No babies yet')).toBeTruthy()
    expect(screen.queryByLabelText('English name')).toBeNull()
    const add = screen.getByRole('link', { name: 'Add baby' })
    expect(add.getAttribute('href')).toBe('/settings#family-babies')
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
    expect(await screen.findByText('Demo tummy tip')).toBeTruthy()
    expect(await screen.findByText('Demo feed gap')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText('Demo feed gap')).toBeNull()
  })

  it('does not repeat Log, Memories, and Activities as home page rows', async () => {
    stubFamilyApi()
    renderPage('/', '/', <HomePage />)
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Full log' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Log' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Today' })).toBeNull()
    expect(screen.queryByText('Log, memories, and activities for this baby.')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Memories' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Activities' })).toBeNull()
  })

  it('puts the Full log link in the Quick log section header and opens the baby log', async () => {
    stubFamilyApi()
    renderPage('/', '/', <HomePage />)
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()

    const pageHeader = document.querySelector('.page-header')
    expect(pageHeader).toBeTruthy()
    expect(within(pageHeader as HTMLElement).queryByRole('link', { name: 'Full log' })).toBeNull()

    const quickLogHeading = screen.getByRole('heading', { name: /Quick log/ })
    const section = quickLogHeading.closest('section')
    expect(section).toBeTruthy()
    const header = section!.querySelector('.section-header')
    expect(header).toBeTruthy()
    const fullLog = within(header as HTMLElement).getByRole('link', { name: 'Full log' })
    expect(fullLog.getAttribute('href')).toBe('/babies/7/log')

    fireEvent.click(fullLog)
    expect(await screen.findByText('Baby log stub')).toBeTruthy()
  })

  it('puts celebrations, reminders, and the tip in one carousel', async () => {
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
    expect(screen.getByText('Celebration')).toBeTruthy()
    expect(screen.getByText('Reminder')).toBeTruthy()
    expect(screen.getByText('Demo feed gap')).toBeTruthy()
    expect(screen.getByText('Demo tummy tip')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Celebrations' })).toBeNull()
    expect(document.querySelectorAll('.carousel-card')).toHaveLength(3)
    expect(document.querySelector('.carousel-card-celebration')).toBeTruthy()
    expect(document.querySelector('.carousel-card-notice')).toBeTruthy()
    expect(document.querySelector('.carousel-card-tip')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText('One week with Demo Baby')).toBeNull()
    expect(screen.getByText('Demo feed gap')).toBeTruthy()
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

  it('hides the pumping log when pumping is off', async () => {
    stubFamilyApi()
    renderPage('/', '/', <HomePage />)
    expect(await screen.findByRole('button', { name: /Pee/ })).toBeTruthy()
    await waitFor(() => expect(screen.getByRole('link', { name: 'Full log' })).toBeTruthy())
    expect(screen.queryByRole('link', { name: /Pumping/ })).toBeNull()
  })

  it('shows the pumping log once preferences say pumping is on', async () => {
    let release: () => void = () => {}
    const loaded = new Promise<void>((resolve) => {
      release = resolve
    })
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/family/preferences') {
          return loaded.then(() =>
            jsonResponse({
              quick_actions: ['pee'],
              onboarding_complete: true,
              pumping_enabled: true,
            }),
          )
        }
        return undefined
      },
    })
    renderPage('/', '/', <HomePage />)
    await screen.findByRole('heading', { name: 'Demo Baby' })
    expect(screen.queryByRole('link', { name: /Pumping/ })).toBeNull()
    release()
    const row = await screen.findByRole('link', { name: /Pumping/ })
    expect(row.getAttribute('href')).toBe('/pump')
  })

  it('logs a quick care event from the dashboard', async () => {
    stubFamilyApi()
    renderPage('/', '/', <HomePage />)
    await screen.findByRole('heading', { name: 'Demo Baby' })
    fireEvent.click(screen.getByRole('button', { name: /Pee/ }))
    expect(await screen.findByText('Logged: Pee')).toBeTruthy()
  })

  it('logs a bottle as a timestamp after the amount sheet', async () => {
    const fetchMock = stubFamilyApi()
    renderPage('/', '/', <HomePage />)
    await screen.findByRole('heading', { name: 'Demo Baby' })
    fireEvent.click(screen.getByRole('button', { name: /Bottle/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Bottle amount' })
    fireEvent.change(within(dialog).getByLabelText('Amount'), { target: { value: '90' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Logged: Bottle')).toBeTruthy()
    const posted = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith('/events') && (init?.method ?? 'GET') === 'POST',
    )
    expect(JSON.parse(String(posted?.[1]?.body))).toMatchObject({
      kind: 'feed_bottle',
      amount: 90,
    })
    expect(JSON.parse(String(posted?.[1]?.body)).duration_seconds).toBeUndefined()
  })

  it('opens a bottle amount sheet and saves a positive amount', async () => {
    const fetchMock = stubFamilyApi({
      override: (url, init) => {
        if (url.includes('/events') && !url.includes('export') && (init?.method ?? 'GET') === 'GET') {
          return jsonResponse([
            {
              id: 21,
              baby_id: 7,
              kind: 'feed_bottle',
              recorded_at: '2026-03-15T08:00:00Z',
              duration_seconds: null,
              notes: null,
              amount: 90,
              amount_unit: 'ml',
              reporter_user_id: 1,
              reporter_display_name: 'Parent One',
            },
          ])
        }
        return undefined
      },
    })
    renderPage('/', '/', <HomePage />)
    await screen.findByRole('heading', { name: 'Demo Baby' })
    fireEvent.click(screen.getByRole('button', { name: /Bottle/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Bottle amount' })
    const amount = within(dialog).getByLabelText('Amount') as HTMLInputElement
    expect(amount.value).toBe('90')
    fireEvent.change(amount, { target: { value: '' } })
    expect(within(dialog).getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true)
    fireEvent.change(amount, { target: { value: '0' } })
    expect(within(dialog).getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add 10 ml' }))
    expect(amount.value).toBe('10')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Logged: Bottle')).toBeTruthy()
    const posted = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith('/events') && (init?.method ?? 'GET') === 'POST',
    )
    expect(posted).toBeTruthy()
    expect(JSON.parse(String(posted?.[1]?.body))).toMatchObject({
      kind: 'feed_bottle',
      amount: 10,
      amount_unit: 'ml',
    })
  })

  it('starts and stops a shared feed timer', async () => {
    let running = false
    const timer = {
      baby_id: 7,
      kind: 'feed_left',
      started_at: '2026-03-15T10:00:00Z',
      started_by_user_id: 1,
      started_by_display_name: 'Parent One',
      feed_event_id: 41,
    }
    stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/family/preferences') {
          return jsonResponse({
            quick_actions: [
              'feed_left',
              'feed_right',
              'feed_bottle',
              'pee',
              'poop',
              'sleep',
              'wakeup',
              'tummytime',
            ],
            onboarding_complete: true,
          })
        }
        if (url.endsWith('/feed-timer') && (init?.method ?? 'GET') !== 'POST') {
          return jsonResponse({ timer: running ? timer : null })
        }
        if (url.endsWith('/feed-timer/start')) {
          running = true
          return jsonResponse(timer)
        }
        if (url.endsWith('/feed-timer/stop')) {
          running = false
          return jsonResponse({
            id: 41,
            baby_id: 7,
            kind: 'feed_left',
            recorded_at: timer.started_at,
            duration_seconds: 120,
            notes: null,
            reporter_user_id: 1,
            reporter_display_name: 'Parent One',
          })
        }
        return undefined
      },
    })
    renderPage('/', '/', <HomePage />)
    await screen.findByRole('heading', { name: 'Demo Baby' })
    const left = await screen.findByRole('button', { name: /Left breast/ })
    // Sleep and tummy time already say “Tap to start”; wait until feed tiles do too.
    await waitFor(() => expect(within(left).getByText('Tap to start')).toBeTruthy())
    fireEvent.click(left)
    expect(await screen.findByText('Left breast in progress')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(await screen.findByText('Logged feed (2:00)')).toBeTruthy()
  })

  it('hides the sleep banner after a feed while sleep is running', async () => {
    let sleeping = true
    stubFamilyApi({
      override: (url, init) => {
        if (
          url.includes('/sleep-timer') &&
          !url.endsWith('/start') &&
          !url.endsWith('/stop') &&
          !url.endsWith('/cancel')
        ) {
          return jsonResponse({
            timer: sleeping
              ? {
                  baby_id: 7,
                  started_at: '2026-03-15T08:00:00Z',
                  started_by_user_id: 1,
                  started_by_display_name: 'Parent One',
                  sleep_event_id: 21,
                }
              : null,
          })
        }
        if (url.endsWith('/events') && (init?.method ?? 'GET') === 'POST') {
          sleeping = false
          return jsonResponse({
            id: 44,
            baby_id: 7,
            kind: 'feed_bottle',
            recorded_at: new Date().toISOString(),
            duration_seconds: null,
            notes: null,
            reporter_user_id: 1,
            reporter_display_name: 'Parent One',
          })
        }
        return undefined
      },
    })
    renderPage('/', '/', <HomePage />)
    expect(await screen.findByText('Sleeping')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Bottle/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Bottle amount' })
    fireEvent.change(within(dialog).getByLabelText('Amount'), { target: { value: '90' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Logged: Bottle')).toBeTruthy()
    expect(screen.queryByText('Sleeping')).toBeNull()
  })

  it('shows last feed, last diaper, and rest status above Quick log', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-03-15T12:00:00.000Z'))
    try {
      stubFamilyApi({
        override: (url) => {
          if (url.includes('/stats')) {
            return jsonResponse({
              ...emptyStats,
              last_by_kind: {
                feed_left: '2026-03-15T09:00:00Z',
                solids: '2026-03-15T11:00:00Z',
                pee: '2026-03-15T08:00:00Z',
                diaper_dry: '2026-03-15T10:30:00Z',
              },
              sleep_duration_seconds: 5400,
              awake_seconds: 1800,
              sleep_status: 'awake',
              sleep_status_since: '2026-03-15T10:00:00Z',
            })
          }
          return undefined
        },
      })
      renderPage('/', '/', <HomePage />)
      expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
      const feed = await screen.findByRole('link', { name: 'Last feed: 1 hr. ago' })
      const row = feed.closest('[role="group"]') as HTMLElement
      const quickLog = screen.getByRole('heading', { name: /Quick log/ })
      expect(row.compareDocumentPosition(quickLog) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(within(row).getByRole('link', { name: 'Last diaper: 2 hr. ago' })).toBeTruthy()
      expect(within(row).getByRole('link', { name: 'Awake now: 2h' })).toBeTruthy()
      const today = screen.getByLabelText('Today')
      expect(today.compareDocumentPosition(quickLog) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(today.textContent).toContain('Sleep today')
      expect(today.textContent).toContain('1h 30m')
      expect(today.textContent).toContain('Awake today')
      expect(today.textContent).toContain('30m')
      expect(quickLog.closest('section')?.contains(today)).toBe(false)
      expect(feed.getAttribute('href')).toBe('/babies/7/log')
      expect(within(row).getByRole('link', { name: 'Last diaper: 2 hr. ago' }).getAttribute('href')).toBe(
        '/babies/7/log',
      )
      expect(within(row).getByRole('link', { name: 'Awake now: 2h' }).getAttribute('href')).toBe(
        '/babies/7/log',
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows empty status values when feed, diaper, and sleep were never logged', async () => {
    stubFamilyApi()
    renderPage('/', '/', <HomePage />)
    const row = await screen.findByRole('group', { name: 'Care status' })
    expect(within(row).getByRole('link', { name: 'Last feed: Not yet' })).toBeTruthy()
    expect(within(row).getByRole('link', { name: 'Last diaper: Not yet' })).toBeTruthy()
    expect(within(row).getByRole('link', { name: 'Sleep: Not yet' })).toBeTruthy()
  })

  it('shows asleep for how long while the sleep timer is running', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-03-15T12:00:00.000Z'))
    try {
      stubFamilyApi({
        override: (url) => {
          if (
            url.includes('/sleep-timer') &&
            !url.endsWith('/start') &&
            !url.endsWith('/stop') &&
            !url.endsWith('/cancel')
          ) {
            return jsonResponse({
              timer: {
                baby_id: 7,
                started_at: '2026-03-15T10:30:00Z',
                started_by_user_id: 1,
                started_by_display_name: 'Parent One',
                sleep_event_id: 21,
              },
            })
          }
          return undefined
        },
      })
      renderPage('/', '/', <HomePage />)
      const row = await screen.findByRole('group', { name: 'Care status' })
      expect(await within(row).findByRole('link', { name: 'Asleep now: 1h 30m' })).toBeTruthy()
      expect(screen.getByText('Sleeping')).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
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
    const today = await screen.findByLabelText('Today')
    expect(today.textContent).toContain('Sleep today')
    expect(today.textContent).toContain('1h 30m')
    expect(today.textContent).toContain('Awake today')
    expect(today.textContent).toContain('30m')
    expect(screen.getByRole('heading', { name: /Quick log/ }).closest('section')?.contains(today)).toBe(
      false,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Subtract 5 minutes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Subtract 5 minutes' }))
    expect(screen.getByText('10 min ago')).toBeTruthy()
  })

  it('puts Log time above the tiles and shows the chosen time next to Quick log', async () => {
    stubFamilyApi()
    renderPage('/', '/', <HomePage />)
    await screen.findByRole('heading', { name: 'Demo Baby' })

    const heading = screen.getByRole('heading', { name: /Quick log/ })
    expect(heading.textContent).toContain('Now')
    expect(screen.getByRole('group', { name: 'Log time' })).toBeTruthy()

    const chips = screen.getByRole('group', { name: 'Log time' })
    const tiles = screen.getByRole('group', { name: 'Quick log' })
    expect(chips.compareDocumentPosition(tiles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Custom time/ })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Subtract 5 minutes' }))
    expect(heading.textContent).toContain('5 min ago')
  })

  it('logs immediately on one tap while Now is selected', async () => {
    const fetchMock = stubFamilyApi()
    renderPage('/', '/', <HomePage />)
    fireEvent.click(await screen.findByRole('button', { name: /Pee/ }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).endsWith('/events') &&
            init?.method === 'POST' &&
            !String(init.body).includes('recorded_at'),
        ),
      ).toBe(true),
    )
  })

  it('steps the log time and never past now', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-03-15T12:00:00.000Z'))
    try {
      const fetchMock = stubFamilyApi()
      renderPage('/', '/', <HomePage />)
      await screen.findByRole('heading', { name: 'Demo Baby' })
      const shown = () => document.querySelector('.log-when-value strong')?.textContent
      const pressed = (name: string) =>
        screen.getByRole('button', { name }).getAttribute('aria-pressed')
      expect(shown()).toBe('Now')
      expect(pressed('5 minutes')).toBe('true')
      expect(
        (screen.getByRole('button', { name: 'Add 5 minutes' }) as HTMLButtonElement).disabled,
      ).toBe(true)

      fireEvent.click(screen.getByRole('button', { name: '1 hour' }))
      expect(pressed('1 hour')).toBe('true')
      fireEvent.click(screen.getByRole('button', { name: 'Subtract 1 hour' }))
      fireEvent.click(screen.getByRole('button', { name: '5 minutes' }))
      fireEvent.click(screen.getByRole('button', { name: 'Subtract 5 minutes' }))
      expect(shown()).toBe('1h 5m ago')
      fireEvent.click(screen.getByRole('button', { name: 'Add 5 minutes' }))
      expect(shown()).toBe('1h ago')
      fireEvent.click(screen.getByRole('button', { name: '30 minutes' }))
      fireEvent.click(screen.getByRole('button', { name: 'Subtract 30 minutes' }))
      fireEvent.click(screen.getByRole('button', { name: '1 hour' }))
      fireEvent.click(screen.getByRole('button', { name: 'Add 1 hour' }))
      expect(shown()).toBe('30 min ago')
      fireEvent.click(screen.getByRole('button', { name: 'Add 1 hour' }))
      expect(shown()).toBe('Now')
      expect(pressed('Now')).toBe('true')
      expect(
        (screen.getByRole('button', { name: 'Add 1 hour' }) as HTMLButtonElement).disabled,
      ).toBe(true)

      fireEvent.click(screen.getByRole('button', { name: 'Yesterday' }))
      expect(shown()).toBe('Yesterday')
      fireEvent.click(screen.getByRole('button', { name: 'Now' }))
      fireEvent.click(screen.getByRole('button', { name: '30 minutes' }))
      fireEvent.click(screen.getByRole('button', { name: 'Subtract 30 minutes' }))
      fireEvent.click(screen.getByRole('button', { name: '5 minutes' }))
      for (let i = 0; i < 4; i += 1) {
        fireEvent.click(screen.getByRole('button', { name: 'Subtract 5 minutes' }))
      }
      expect(shown()).toBe('50 min ago')
      fireEvent.click(screen.getByRole('button', { name: /Pee/ }))
      await waitFor(() =>
        expect(
          fetchMock.mock.calls.some(
            ([url, init]) =>
              String(url).endsWith('/events') &&
              init?.method === 'POST' &&
              String(init.body).includes('"recorded_at":"2026-03-15T11:10:00.000Z"'),
          ),
        ).toBe(true),
      )
      await waitFor(() => expect(shown()).toBe('Now'))
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not offer add-baby on Home when a baby already exists', async () => {
    stubFamilyApi()
    renderPage('/', '/', <HomePage />)
    await screen.findByRole('heading', { name: 'Demo Baby' })
    expect(screen.queryByRole('heading', { name: 'Babies' })).toBeNull()
    expect(screen.queryByRole('link', { name: /Demo Baby/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add baby' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Add baby' })).toBeNull()
    expect(screen.queryByLabelText('English name')).toBeNull()
  })
})
