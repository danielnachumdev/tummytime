import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BabyLogPage } from '../../src/pages/log/BabyLogPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { chooseSelectOption } from '../helpers/select'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.removeItem('tummytime.journalView')
})

describe('BabyLogPage', () => {
  it('lists every care kind in the detail form', async () => {
    stubFamilyApi()
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    await screen.findByRole('heading', { name: 'Log' })
    fireEvent.click(screen.getByRole('button', { name: /Log with details/ }))
    fireEvent.click(await screen.findByLabelText('Kind'))
    expect(screen.getByRole('option', { name: 'Pee' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'Vaccine' })).toBeTruthy()
  })

  it('has no pumping entry on the log when pumping is off', async () => {
    stubFamilyApi()
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    await screen.findByRole('heading', { name: 'Log' })
    expect(await screen.findByRole('button', { name: /^Pee,/ })).toBeTruthy()
    expect(screen.queryByText(/Pumping/)).toBeNull()
  })

  it('opens the detail form for a quick action that needs details', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/family/preferences') {
          return jsonResponse({ quick_actions: ['solids'] })
        }
        return undefined
      },
    })
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    fireEvent.click(await screen.findByRole('button', { name: /Solids/ }))
    expect((await screen.findByLabelText('Kind')).textContent).toContain('Solids')
  })

  it('starts a nursing timer from the log and logs a bottle as a timestamp', async () => {
    let running = false
    const timer = {
      baby_id: 7,
      kind: 'feed_left',
      started_at: '2026-03-15T10:00:00Z',
      started_by_user_id: 1,
      started_by_display_name: 'Parent One',
      feed_event_id: 41,
    }
    const fetchMock = stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/family/preferences') {
          return jsonResponse({
            quick_actions: ['feed_left', 'feed_bottle', 'pee'],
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
        return undefined
      },
    })
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    const left = await screen.findByRole('button', { name: /Left breast/ })
    await waitFor(() => expect(within(left).getByText('Tap to start')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /Bottle/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Bottle amount' })
    fireEvent.change(within(dialog).getByLabelText('Amount'), { target: { value: '90' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Logged: Bottle')).toBeTruthy()
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => String(url).endsWith('/events') && init?.method === 'POST',
      ),
    ).toBe(true)
    fireEvent.click(left)
    expect(await screen.findByText('Left breast in progress')).toBeTruthy()
  })

  it('saves a nursing timestamp and a timed bottle from log with details', async () => {
    const fetchMock = stubFamilyApi()
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    await screen.findByRole('heading', { name: 'Log' })
    fireEvent.click(screen.getByRole('button', { name: /Log with details/ }))
    await chooseSelectOption('Kind', 'Left breast')
    fireEvent.click(screen.getAllByRole('button', { name: 'Log with details' }).at(-1)!)
    expect(await screen.findByText('Logged: Left breast')).toBeTruthy()
    const nursing = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith('/events') && init?.method === 'POST',
    )
    expect(JSON.parse(String(nursing?.[1]?.body))).toMatchObject({ kind: 'feed_left' })
    expect(JSON.parse(String(nursing?.[1]?.body)).duration_seconds).toBeUndefined()

    await chooseSelectOption('Kind', 'Bottle')
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '90' } })
    fireEvent.change(screen.getByLabelText('Duration (seconds)'), { target: { value: '180' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Log with details' }).at(-1)!)
    expect(await screen.findByText('Logged: Bottle')).toBeTruthy()
    const bottle = fetchMock.mock.calls
      .filter(([url, init]) => String(url).endsWith('/events') && init?.method === 'POST')
      .at(-1)
    expect(JSON.parse(String(bottle?.[1]?.body))).toMatchObject({
      kind: 'feed_bottle',
      amount: 90,
      duration_seconds: 180,
    })
  })

  it('puts Log time above the tiles and shows the chosen time next to Quick log', async () => {
    stubFamilyApi()
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    await screen.findByRole('heading', { name: 'Log' })

    const heading = screen.getByRole('heading', { name: /Quick log/ })
    expect(heading.textContent).toContain('Now')
    const chips = screen.getByRole('group', { name: 'Log time' })
    const tiles = screen.getByRole('group', { name: 'Quick log' })
    expect(chips.compareDocumentPosition(tiles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const custom = screen.getByRole('button', { name: /Custom time/ })
    expect(custom.textContent).toContain('Exact date and time')
    expect(chips.compareDocumentPosition(custom) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(custom.compareDocumentPosition(tiles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Subtract 5 minutes' }))
    expect(heading.textContent).toContain('5 min ago')
  })

  it('saves the chosen earlier time when a tile is tapped', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-03-15T12:00:00.000Z'))
    try {
      const fetchMock = stubFamilyApi()
      renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
      await screen.findByRole('heading', { name: 'Log' })
      fireEvent.click(screen.getByRole('button', { name: '30 minutes' }))
      fireEvent.click(screen.getByRole('button', { name: 'Subtract 30 minutes' }))
      fireEvent.click(screen.getByRole('button', { name: /Pee/ }))
      await waitFor(() =>
        expect(
          fetchMock.mock.calls.some(
            ([url, init]) =>
              String(url).endsWith('/events') &&
              init?.method === 'POST' &&
              String(init.body).includes('"recorded_at":"2026-03-15T11:30:00.000Z"'),
          ),
        ).toBe(true),
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('loads the log, quick-logs, and shows the diary', async () => {
    stubFamilyApi()
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    expect(await screen.findByRole('heading', { name: 'Log' })).toBeTruthy()
    expect(screen.getByText('Demo Baby')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Print week' })).toBeTruthy()
    expect(await screen.findByRole('button', { name: /^Pee,/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Choose a day' }).textContent).toMatch(/Today/)
    fireEvent.click(screen.getByRole('button', { name: /Poop/ }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Log' })).toBeTruthy())
  })

  it('remembers the journal list view and cannot step past today', async () => {
    localStorage.setItem('tummytime.journalView', 'list')
    stubFamilyApi()
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    expect(await screen.findByRole('list', { name: 'Care entries for this day' })).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Next day' }) as HTMLButtonElement).disabled).toBe(
      true,
    )
    fireEvent.click(screen.getByRole('radio', { name: 'Timeline' }))
    expect(localStorage.getItem('tummytime.journalView')).toBe('timeline')
    localStorage.removeItem('tummytime.journalView')
  })

  it('steps a custom time and clamps it to now', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 2, 15, 0, 20, 30))
    try {
      stubFamilyApi()
      renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
      await screen.findByRole('heading', { name: 'Log' })
      fireEvent.click(screen.getByRole('button', { name: /Custom time/ }))
      expect(
        screen.getByText('Use this for an exact date and time. Log time above is faster for a few minutes ago.'),
      ).toBeTruthy()
      const field = screen.getByLabelText('Date & time') as HTMLInputElement
      fireEvent.change(field, { target: { value: '2026-03-15T00:10' } })
      fireEvent.click(screen.getByRole('button', { name: '30 minutes' }))
      fireEvent.click(screen.getByRole('button', { name: 'Subtract 30 minutes' }))
      expect(field.value).toBe('2026-03-14T23:40')
      expect(screen.getByText('Next quick-log taps will use this time.')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: '1 hour' }))
      fireEvent.click(screen.getByRole('button', { name: 'Add 1 hour' }))
      expect(field.value).toBe('2026-03-15T00:20')
      expect(
        (screen.getByRole('button', { name: 'Add 1 hour' }) as HTMLButtonElement).disabled,
      ).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('deletes a diary event after confirmation', async () => {
    stubFamilyApi()
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    fireEvent.click(await screen.findByRole('button', { name: /^Pee,/ }))
    const details = await screen.findByRole('dialog', { name: 'Entry details' })
    fireEvent.click(within(details).getByRole('button', { name: 'Delete' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete' })
    fireEvent.click(dialog.querySelector('.btn-danger') as HTMLButtonElement)
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Log' })).toBeTruthy())
  })

  it('shows a load error', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/babies/7') {
          return jsonResponse({ detail: 'Baby missing' }, { status: 404, statusText: 'Not Found' })
        }
        return undefined
      },
    })
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    expect(await screen.findByText('Baby missing')).toBeTruthy()
  })

  it('shares one kind filter between the journal and stats', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url.includes('/events') && !url.includes('export') && !url.includes('import')) {
          return jsonResponse([
            {
              id: 11,
              baby_id: 7,
              kind: 'pee',
              recorded_at: new Date().toISOString(),
              duration_seconds: null,
              notes: 'Demo note',
              reporter_user_id: 1,
              reporter_display_name: 'Parent One',
            },
            {
              id: 12,
              baby_id: 7,
              kind: 'sleep',
              recorded_at: new Date().toISOString(),
              duration_seconds: 1800,
              notes: null,
              reporter_user_id: 1,
              reporter_display_name: 'Parent One',
            },
            {
              id: 13,
              baby_id: 7,
              kind: 'feed_left',
              recorded_at: new Date().toISOString(),
              duration_seconds: 600,
              notes: null,
              reporter_user_id: 1,
              reporter_display_name: 'Parent One',
            },
          ])
        }
        return undefined
      },
    })
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    expect(await screen.findByRole('button', { name: /^Pee,/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Sleep,/ })).toBeTruthy()
    const journalFilter = screen.getByRole('radiogroup', { name: 'Care filter' })
    fireEvent.click(within(journalFilter).getByRole('radio', { name: 'Sleep' }))
    expect(screen.queryByRole('button', { name: /^Pee,/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^Sleep,/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Stats/ }))
    expect(screen.queryByText('Diapers')).toBeNull()
    expect(screen.getAllByRole('radio', { name: 'Sleep' }).every((el) => el.getAttribute('aria-checked') === 'true')).toBe(
      true,
    )
    const statsFilter = screen.getAllByRole('radiogroup', { name: 'Care filter' }).at(-1)!
    fireEvent.click(within(statsFilter).getByRole('radio', { name: 'All' }))
    expect(await screen.findByRole('button', { name: /^Pee,/ })).toBeTruthy()
    expect(screen.getAllByText('Diapers').length).toBeGreaterThan(0)
  })

  it('switches the stats window', async () => {
    stubFamilyApi()
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    await screen.findByRole('heading', { name: 'Log' })
    fireEvent.click(screen.getByRole('button', { name: /Stats/ }))
    fireEvent.click(screen.getByRole('radio', { name: /7/ }))
    fireEvent.click(screen.getByRole('button', { name: /Backup & import/ }))
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeTruthy()
  })

  it('logs a detail event and reports a save error', async () => {
    const fetchMock = stubFamilyApi({
      override: (url, init) => {
        if (url.endsWith('/events') && (init?.method ?? 'GET') === 'POST') {
          return jsonResponse({ detail: 'Solids need a label' }, { status: 400, statusText: 'Bad Request' })
        }
        return undefined
      },
    })
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    await screen.findByRole('heading', { name: 'Log' })
    fireEvent.click(screen.getByRole('button', { name: 'Log with details' }))
    chooseSelectOption('Kind', 'Solids')
    fireEvent.change(screen.getByLabelText('Food'), { target: { value: 'Pear' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Log with details' }).at(-1)!)
    expect(await screen.findByText('Solids need a label')).toBeTruthy()
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => String(url).includes('/events') && init?.method === 'POST',
      ),
    ).toBe(true)
  })

  it('keeps the bottle detail save disabled until the amount is greater than zero', async () => {
    stubFamilyApi()
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    await screen.findByRole('heading', { name: 'Log' })
    fireEvent.click(screen.getByRole('button', { name: 'Log with details' }))
    chooseSelectOption('Kind', 'Bottle')
    const save = screen.getAllByRole('button', { name: 'Log with details' }).at(-1)!
    expect(save).toHaveProperty('disabled', true)
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '0' } })
    expect(save).toHaveProperty('disabled', true)
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '90' } })
    expect(save).toHaveProperty('disabled', false)
  })

  it('opens a bottle amount sheet from the log quick action', async () => {
    stubFamilyApi()
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    fireEvent.click(await screen.findByRole('button', { name: /Bottle/ }))
    expect(await screen.findByRole('dialog', { name: 'Bottle amount' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true)
  })
})
