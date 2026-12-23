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
  it('asks for the family name and submits it as family_name', async () => {
    let body: Record<string, unknown> | null = null
    stubFamilyApi({
      user: null,
      override: (url, init) => {
        if (url === '/api/v1/auth/beta-requests' && init?.method === 'POST') {
          body = JSON.parse(String(init.body)) as Record<string, unknown>
          return jsonResponse({ status: 'received' })
        }
        return undefined
      },
    })
    renderPage('/request', '/request', <RequestAccessPage />, { withBabies: false })
    expect(await screen.findByRole('heading', { name: 'Request a family space' })).toBeTruthy()
    expect(screen.queryByLabelText('Your name')).toBeNull()
    const family = screen.getByLabelText('Last name') as HTMLInputElement
    expect(family.getAttribute('aria-required')).toBe('true')
    expect(screen.getByText('(optional)').closest('label')?.textContent).toBe('Note (optional)')
    expect(family.placeholder).toBe('Cohen')
    expect(
      screen.getByText("Your family's last name. We'll name your family space after it, and you'll add your first name when you join."),
    ).toBeTruthy()
    fireEvent.change(family, { target: { value: '  Demo ' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'requester@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText('Request received')).toBeTruthy()
    expect(body).toMatchObject({ family_name: 'Demo', email: 'requester@example.com' })
    expect(body).not.toHaveProperty('display_name')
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
    fireEvent.change(await screen.findByLabelText('Last name'), { target: { value: 'The Demo family' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } })
    fireEvent.change(screen.getByLabelText('Note (optional)'), {
      target: { value: 'Two parents' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText('This email already has an account')).toBeTruthy()
  })
})
