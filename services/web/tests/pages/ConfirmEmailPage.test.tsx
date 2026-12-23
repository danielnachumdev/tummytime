import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConfirmEmailPage } from '../../src/pages/ConfirmEmailPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { demoUser } from '../helpers/fixtures'

const pendingUser = { ...demoUser, registration_status: 'pending' as const }

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ConfirmEmailPage', () => {
  it('asks for the emailed code and enters the app after confirm', async () => {
    const fetchMock = stubFamilyApi({
      user: pendingUser,
      override: (url, init) => {
        if (url === '/api/v1/auth/email/confirm' && init?.method === 'POST') {
          return jsonResponse({ ...pendingUser, registration_status: 'completed' })
        }
        return undefined
      },
    })
    renderPage('/confirm-email', '/confirm-email', <ConfirmEmailPage />, { withBabies: false })
    expect(await screen.findByRole('heading', { name: 'Confirm your email' })).toBeTruthy()
    expect(screen.getByText(/parent@example.com/)).toBeTruthy()
    const code = screen.getByLabelText('Code')
    expect(code.getAttribute('autocomplete')).toBe('one-time-code')
    expect(screen.getByText(/check it as soon as all digits are in/i)).toBeTruthy()
    fireEvent.change(code, { target: { value: '482913' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(await screen.findByText('Home stub')).toBeTruthy()
    const confirms = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).includes('/auth/email/confirm') && init?.method === 'POST',
    )
    expect(confirms).toHaveLength(1)
    expect(JSON.parse(String(confirms[0]?.[1]?.body))).toEqual({ code: '482913' })
  })

  it('waits for the button until all six digits are in', async () => {
    const fetchMock = stubFamilyApi({
      user: pendingUser,
      override: (url, init) => {
        if (url === '/api/v1/auth/email/confirm' && init?.method === 'POST') {
          return jsonResponse({ ...pendingUser, registration_status: 'completed' })
        }
        return undefined
      },
    })
    renderPage('/confirm-email', '/confirm-email', <ConfirmEmailPage />, { withBabies: false })
    await screen.findByRole('heading', { name: 'Confirm your email' })
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: '4829' } })
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes('/auth/email/confirm')),
    ).toBe(false)
  })

  it('resends a code and can sign out', async () => {
    const fetchMock = stubFamilyApi({ user: pendingUser })
    renderPage('/confirm-email', '/confirm-email', <ConfirmEmailPage />, { withBabies: false })
    await screen.findByRole('heading', { name: 'Confirm your email' })
    fireEvent.click(screen.getByRole('button', { name: 'Send a new code' }))
    expect(await screen.findByText(/new code is on the way/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(await screen.findByText('Login stub')).toBeTruthy()
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => String(url).includes('/auth/email/resend') && init?.method === 'POST',
      ),
    ).toBe(true)
  })

  it('sends a completed account home', async () => {
    stubFamilyApi({ user: demoUser })
    renderPage('/confirm-email', '/confirm-email', <ConfirmEmailPage />, { withBabies: false })
    expect(await screen.findByText('Home stub')).toBeTruthy()
  })

  it('shows a confirm error', async () => {
    stubFamilyApi({
      user: pendingUser,
      override: (url) => {
        if (url === '/api/v1/auth/email/confirm') {
          return jsonResponse(
            { detail: 'That code is not valid or has expired. You can send a new one.' },
            { status: 400, statusText: 'Bad Request' },
          )
        }
        return undefined
      },
    })
    renderPage('/confirm-email', '/confirm-email', <ConfirmEmailPage />, { withBabies: false })
    await screen.findByRole('heading', { name: 'Confirm your email' })
    const code = screen.getByLabelText('Code')
    fireEvent.change(code, { target: { value: '000000' } })
    expect(await screen.findByText(/not valid or has expired/i)).toBeTruthy()
    await waitFor(() => expect(code.getAttribute('aria-invalid')).toBe('true'))
    expect(screen.queryByText('Home stub')).toBeNull()
    fireEvent.change(code, { target: { value: '00000' } })
    expect(code.getAttribute('aria-invalid')).toBeNull()
    expect(screen.queryByText(/not valid or has expired/i)).toBeNull()
  })
})
