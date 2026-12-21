import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PumpPage } from '../../src/pages/PumpPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'

afterEach(() => {
  vi.unstubAllGlobals()
})

const demoPump = {
  id: 21,
  family_id: 1,
  recorded_at: '2026-03-03T07:15:00Z',
  start_side: 'left',
  left_duration_seconds: 600,
  right_duration_seconds: 480,
  total_duration_seconds: 1080,
  left_amount_ml: 40,
  right_amount_ml: 35,
  total_amount_ml: 75,
  notes: 'Demo pump',
  reporter_user_id: 1,
  reporter_display_name: 'Parent One',
}

describe('PumpPage', () => {
  it('shows the empty state and keeps save disabled until a value is entered', async () => {
    stubFamilyApi()
    renderPage('/pump', '/pump', <PumpPage />)
    expect(await screen.findByRole('heading', { name: 'Pumping' })).toBeTruthy()
    expect(screen.getByText('No pumping logged yet')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('lists a session with localized amount and notes, then deletes after confirm', async () => {
    const fetchMock = stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/pump-sessions' && (init?.method ?? 'GET') === 'GET') {
          return jsonResponse([demoPump])
        }
        return undefined
      },
    })
    renderPage('/pump', '/pump', <PumpPage />)
    expect(await screen.findByText('Demo pump')).toBeTruthy()
    expect(screen.getByText(/75 ml/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.click((await screen.findByRole('dialog')).querySelector('.btn-danger') as HTMLButtonElement)
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).includes('/pump-sessions/21') && init?.method === 'DELETE',
        ),
      ).toBe(true),
    )
  })

  it('saves a new pumping session', async () => {
    const fetchMock = stubFamilyApi()
    renderPage('/pump', '/pump', <PumpPage />)
    await screen.findByRole('heading', { name: 'Pumping' })
    fireEvent.change(screen.getByLabelText('Left (ml)'), { target: { value: '40' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url) === '/api/v1/pump-sessions' && init?.method === 'POST',
        ),
      ).toBe(true),
    )
  })
})
