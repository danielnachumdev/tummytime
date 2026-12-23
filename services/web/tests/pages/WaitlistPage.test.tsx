import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WaitlistPage } from '../../src/pages/WaitlistPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'

afterEach(() => {
  vi.unstubAllGlobals()
})

function stubWaitlist(status: number) {
  return stubFamilyApi({
    override: (url, init) => {
      if (url.startsWith('/api/v1/auth/waitlist/') && init?.method === 'POST') {
        return status === 200
          ? jsonResponse({ status: 'waitlisted' })
          : jsonResponse({ detail: 'nope' }, { status })
      }
      return undefined
    },
  })
}

describe('WaitlistPage', () => {
  it('joins the waitlist from the emailed link', async () => {
    const fetchMock = stubWaitlist(200)
    renderPage('/waitlist/demo-token', '/waitlist/:token', <WaitlistPage />, { withBabies: false })
    expect(await screen.findByText("You're on the waitlist")).toBeTruthy()
    expect(screen.getByText(/We'll email you when spots open/)).toBeTruthy()
    expect(
      fetchMock.mock.calls.some(([url]) => String(url) === '/api/v1/auth/waitlist/demo-token'),
    ).toBe(true)
  })

  it('explains an invalid link', async () => {
    stubWaitlist(404)
    renderPage('/waitlist/bad-token', '/waitlist/:token', <WaitlistPage />, { withBabies: false })
    expect(await screen.findByText("This link isn't valid")).toBeTruthy()
  })

  it('explains an expired link', async () => {
    stubWaitlist(410)
    renderPage('/waitlist/old-token', '/waitlist/:token', <WaitlistPage />, { withBabies: false })
    expect(await screen.findByText('This link has expired')).toBeTruthy()
  })

  it('shows a generic error when the server fails', async () => {
    stubWaitlist(500)
    renderPage('/waitlist/demo-token', '/waitlist/:token', <WaitlistPage />, { withBabies: false })
    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})
