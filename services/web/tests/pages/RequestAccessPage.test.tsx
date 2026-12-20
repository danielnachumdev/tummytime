import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RequestAccessPage } from '../../src/pages/RequestAccessPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('RequestAccessPage', () => {
  it('submits a beta access request', async () => {
    stubFamilyApi({ user: null })
    renderPage('/request', '/request', <RequestAccessPage />, { withBabies: false })
    expect(await screen.findByRole('heading', { name: 'Request a family space' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Alex Parent' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText('Request received')).toBeTruthy()
  })

  it('shows an error when the request is rejected', async () => {
    stubFamilyApi({
      user: null,
      override: (url, init) => {
        if (url === '/api/v1/auth/beta-requests' && init?.method === 'POST') {
          return jsonResponse(
            { detail: 'This email already has an account' },
            { status: 409, statusText: 'Conflict' },
          )
        }
        return undefined
      },
    })
    renderPage('/request', '/request', <RequestAccessPage />, { withBabies: false })
    fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Alex Parent' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } })
    fireEvent.change(screen.getByLabelText('Note (optional)'), {
      target: { value: 'Two parents' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText('This email already has an account')).toBeTruthy()
  })
})
