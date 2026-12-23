import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InvitePage } from '../../src/pages/InvitePage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { demoUser } from '../helpers/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('InvitePage', () => {
  it('accepts a bound invite', async () => {
    stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/auth/accept-invite' && init?.method === 'POST') return jsonResponse(demoUser)
        return undefined
      },
    })
    renderPage('/invite/demo-token', '/invite/:token', <InvitePage />, { withBabies: false })
    expect(await screen.findByRole('heading', { name: 'Join family' })).toBeTruthy()
    const name = await screen.findByLabelText('Your name')
    expect(name.getAttribute('autocomplete')).toBe('name')
    expect(screen.getByText('Shown to your family members.')).toBeTruthy()
    fireEvent.change(name, { target: { value: 'Parent Two' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Join family' }))
    expect(await screen.findByText('Home stub')).toBeTruthy()
  })

  it('locks a bound invite email and submits it', async () => {
    let body: Record<string, unknown> | null = null
    stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/auth/accept-invite' && init?.method === 'POST') {
          body = JSON.parse(String(init.body)) as Record<string, unknown>
          return jsonResponse(demoUser)
        }
        return undefined
      },
    })
    renderPage('/invite/demo-token', '/invite/:token', <InvitePage />, { withBabies: false })
    const email = (await screen.findByLabelText('Email')) as HTMLInputElement
    expect(email.value).toBe('invitee@example.com')
    expect(email.readOnly).toBe(true)
    expect(email.disabled).toBe(false)
    expect(email.getAttribute('aria-readonly')).toBe('true')
    expect(email.classList.contains('input--readonly')).toBe(true)
    expect(email.closest('.input-locked')?.querySelector('.input-locked-icon')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Parent Two' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Join family' }))
    expect(await screen.findByText('Home stub')).toBeTruthy()
    expect(body).toMatchObject({ token: 'demo-token', email: 'invitee@example.com', display_name: 'Parent Two' })
  })

  it('keeps the email editable for an unbound invite', async () => {
    let body: Record<string, unknown> | null = null
    stubFamilyApi({
      override: (url, init) => {
        if (url.startsWith('/api/v1/auth/invites/')) {
          return jsonResponse({
            valid: true,
            email: null,
            email_bound: false,
            expires_at: '2026-04-01T00:00:00Z',
            family_name: 'Demo Family',
          })
        }
        if (url === '/api/v1/auth/accept-invite' && init?.method === 'POST') {
          body = JSON.parse(String(init.body)) as Record<string, unknown>
          return jsonResponse(demoUser)
        }
        return undefined
      },
    })
    renderPage('/invite/demo-token', '/invite/:token', <InvitePage />, { withBabies: false })
    const email = (await screen.findByLabelText('Email')) as HTMLInputElement
    expect(email.readOnly).toBe(false)
    expect(email.hasAttribute('aria-readonly')).toBe(false)
    expect(email.classList.contains('input--readonly')).toBe(false)
    expect(email.closest('.input-locked')).toBeNull()
    fireEvent.change(email, { target: { value: 'coparent@example.com' } })
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Parent Two' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Join family' }))
    expect(await screen.findByText('Home stub')).toBeTruthy()
    expect(body).toMatchObject({ email: 'coparent@example.com' })
  })

  it('sends a pending invitee to the confirmation screen', async () => {
    stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/auth/accept-invite' && init?.method === 'POST') {
          return jsonResponse({ ...demoUser, registration_status: 'pending' })
        }
        return undefined
      },
    })
    renderPage('/invite/demo-token', '/invite/:token', <InvitePage />, { withBabies: false })
    fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Parent Two' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Join family' }))
    expect(await screen.findByText('Confirm email stub')).toBeTruthy()
  })

  it('shows an invalid invite error', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url.startsWith('/api/v1/auth/invites/')) {
          return jsonResponse({ detail: 'Expired' }, { status: 404, statusText: 'Not Found' })
        }
        return undefined
      },
    })
    renderPage('/invite/bad', '/invite/:token', <InvitePage />, { withBabies: false })
    expect(await screen.findByText('Expired')).toBeTruthy()
  })

  it('shows a submit error after a valid preview', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/auth/accept-invite') {
          return jsonResponse({ detail: 'Could not join' }, { status: 400, statusText: 'Bad Request' })
        }
        return undefined
      },
    })
    renderPage('/invite/demo-token', '/invite/:token', <InvitePage />, { withBabies: false })
    await screen.findByLabelText('Your name')
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Parent Two' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Join family' }))
    expect(await screen.findByText('Could not join')).toBeTruthy()
  })
})
