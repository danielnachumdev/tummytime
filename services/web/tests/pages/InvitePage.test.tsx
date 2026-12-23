import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../src/i18n'
import { InvitePage } from '../../src/pages/InvitePage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { demoUser } from '../helpers/fixtures'

afterEach(async () => {
  await i18n.changeLanguage('en')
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
    expect(name.getAttribute('aria-required')).toBe('true')
    expect(document.querySelector('.field-label--required')).toBeNull()
    expect(screen.getByText('Shown to your family members.')).toBeTruthy()
    fireEvent.change(name, { target: { value: 'Parent Two' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the Terms of use/ }))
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
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the Terms of use/ }))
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
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the Terms of use/ }))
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
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the Terms of use/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Join family' }))
    expect(await screen.findByText('Confirm email stub')).toBeTruthy()
  })

  it('welcomes a valid invitee to the family above the form', async () => {
    stubFamilyApi()
    renderPage('/invite/demo-token', '/invite/:token', <InvitePage />, { withBabies: false })
    expect(
      await screen.findByRole('heading', { level: 1, name: "You're invited to join Demo Family" }),
    ).toBeTruthy()
    expect(screen.queryByText('Every feed, nap and first — in one shared place.')).toBeNull()
    expect(
      screen.getByText(
        'Track feeds, sleep and diapers together, so everyone caring for your baby stays in sync.',
      ),
    ).toBeTruthy()
    const points = document.querySelectorAll('.invite-welcome-points li')
    expect([...points].map((li) => li.textContent)).toEqual([
      'One-tap care log',
      'Gentle reminders',
      'Growth, routine, firsts, and Wrapped',
      'Private milestone album',
    ])
    expect(document.querySelectorAll('.invite-welcome-points svg')).toHaveLength(4)
    expect(screen.getByText(/Joining takes under a minute\. Your invite is valid until/)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Join family' })).toBeTruthy()
    expect(screen.getByLabelText('Your name')).toBeTruthy()
    expect(screen.getByLabelText('Email')).toBeTruthy()
    expect(screen.getByLabelText('Password')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Join family' })).toBeTruthy()
  })

  it('keeps the Hebrew family name apart from the preposition', async () => {
    await i18n.changeLanguage('he')
    stubFamilyApi({
      override: (url) => {
        if (url.startsWith('/api/v1/auth/invites/')) {
          return jsonResponse({
            valid: true,
            email: 'invitee@example.com',
            email_bound: true,
            expires_at: '2026-04-01T00:00:00Z',
            family_name: 'המשפחה של נועה',
          })
        }
        return undefined
      },
    })
    renderPage('/invite/demo-token', '/invite/:token', <InvitePage />, { withBabies: false })
    expect(
      await screen.findByRole('heading', { level: 1, name: 'הוזמנתם להצטרף אל המשפחה של נועה' }),
    ).toBeTruthy()
    expect(screen.getByText(/^הצטרפות אל המשפחה של נועה\./)).toBeTruthy()
    expect(document.body.textContent).not.toContain('להמשפחה')
  })

  it('welcomes an invitee without a family name', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url.startsWith('/api/v1/auth/invites/')) {
          return jsonResponse({
            valid: true,
            email: 'invitee@example.com',
            email_bound: true,
            expires_at: '2026-04-01T00:00:00Z',
            family_name: null,
          })
        }
        return undefined
      },
    })
    renderPage('/invite/demo-token', '/invite/:token', <InvitePage />, { withBabies: false })
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: "You're invited to join your family on Tummytime",
      }),
    ).toBeTruthy()
    expect(screen.getByLabelText('Your name')).toBeTruthy()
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
    expect(screen.queryByText(/You're invited to join/)).toBeNull()
    expect(document.querySelector('.invite-welcome')).toBeNull()
    expect(screen.queryByLabelText('Your name')).toBeNull()
    expect(screen.getByText('Every feed, nap and first — in one shared place.')).toBeTruthy()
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
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the Terms of use/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Join family' }))
    expect(await screen.findByText('Could not join')).toBeTruthy()
  })
})

describe('InvitePage terms consent', () => {
  function stubInvite(newFamily: boolean, onAccept: (body: Record<string, unknown>) => void) {
    stubFamilyApi({
      user: null,
      override: (url, init) => {
        if (url.startsWith('/api/v1/auth/invites/')) {
          return jsonResponse({
            valid: true,
            email: 'invitee@example.com',
            email_bound: true,
            expires_at: '2026-04-01T00:00:00Z',
            family_name: 'Demo Family',
            new_family: newFamily,
          })
        }
        if (url === '/api/v1/auth/accept-invite' && init?.method === 'POST') {
          onAccept(JSON.parse(String(init.body)) as Record<string, unknown>)
          return jsonResponse(demoUser)
        }
        return undefined
      },
    })
  }

  it('asks a joining co-parent to accept the terms themselves before joining', async () => {
    const bodies: Record<string, unknown>[] = []
    stubInvite(false, (body) => bodies.push(body))
    renderPage('/invite/demo-token', '/invite/:token', <InvitePage />, { withBabies: false })
    fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Parent Two' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    const consent = screen.getByRole('checkbox', {
      name: 'I agree to the Terms of use and have read the Privacy policy.',
    }) as HTMLInputElement
    expect(consent.checked).toBe(false)
    expect(consent.required).toBe(true)
    expect(screen.queryByRole('link', { name: /family space I manage/ })).toBeNull()
    fireEvent.submit(consent.form as HTMLFormElement)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(bodies).toHaveLength(0)
    fireEvent.click(consent)
    fireEvent.click(screen.getByRole('button', { name: 'Join family' }))
    expect(await screen.findByText('Home stub')).toBeTruthy()
    expect(bodies[0]).toMatchObject({ accept_terms: true })
  })

  it('asks the parent setting up a new family space to accept for it', async () => {
    stubInvite(true, () => undefined)
    renderPage('/invite/demo-token', '/invite/:token', <InvitePage />, { withBabies: false })
    expect(
      await screen.findByRole('checkbox', {
        name: /also for the family space I manage and the people I invite/,
      }),
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Terms' }).getAttribute('href')).toBe('/terms')
  })
})
