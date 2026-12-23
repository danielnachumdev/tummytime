import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthPage } from '../../src/pages/AuthPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { demoUser } from '../helpers/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AuthPage', () => {
  it('logs in and navigates home', async () => {
    stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/auth/login' && init?.method === 'POST') return jsonResponse(demoUser)
        return undefined
      },
    })
    renderPage('/login', '/login', <AuthPage mode="login" />, { withBabies: false })
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy()
    expect(screen.getByLabelText('Email').getAttribute('aria-required')).toBe('true')
    expect(screen.getByLabelText('Password').getAttribute('aria-required')).toBe('true')
    expect(document.querySelector('.field-label--required')).toBeNull()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'parent@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Home stub')).toBeTruthy()
  })

  it('returns a pending sign-in to the confirmation screen', async () => {
    stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/auth/login' && init?.method === 'POST') {
          return jsonResponse({ ...demoUser, registration_status: 'pending' })
        }
        return undefined
      },
    })
    renderPage('/login', '/login', <AuthPage mode="login" />, { withBabies: false })
    await screen.findByRole('heading', { name: 'Welcome back' })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'parent@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Confirm email stub')).toBeTruthy()
  })

  it('shows an error when login fails', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/auth/login') {
          return jsonResponse({ detail: 'Invalid credentials' }, { status: 401, statusText: 'Unauthorized' })
        }
        return undefined
      },
    })
    renderPage('/login', '/login', <AuthPage mode="login" />, { withBabies: false })
    await screen.findByRole('heading', { name: 'Welcome back' })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'parent@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Invalid credentials')).toBeTruthy()
  })

  it('does not render a submitted password from a validation error blob', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/auth/login') {
          return jsonResponse(
            {
              detail: [
                {
                  type: 'missing',
                  loc: ['body', 'strategy'],
                  msg: 'Field required',
                  input: { email: 'parent@example.com', password: 'dummy-secret-password' },
                },
              ],
            },
            { status: 422, statusText: 'Unprocessable' },
          )
        }
        return undefined
      },
    })
    renderPage('/login', '/login', <AuthPage mode="login" />, { withBabies: false })
    await screen.findByRole('heading', { name: 'Welcome back' })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'parent@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Something went wrong. Please try again.')).toBeTruthy()
    expect(screen.queryByText(/dummy-secret-password/)).toBeNull()
  })

  it('shows a safe message when the API rejects a malformed login body', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/auth/login') {
          return jsonResponse({ detail: 'Invalid request' }, { status: 422, statusText: 'Unprocessable' })
        }
        return undefined
      },
    })
    renderPage('/login', '/login', <AuthPage mode="login" />, { withBabies: false })
    await screen.findByRole('heading', { name: 'Welcome back' })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'parent@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Check the details and try again.')).toBeTruthy()
  })

  it('registers when signup is open and blocks closed registration', async () => {
    stubFamilyApi()
    const { unmount } = renderPage('/register', '/register', <AuthPage mode="register" />, {
      withBabies: false,
    })
    expect(await screen.findByRole('heading', { name: 'Create family' })).toBeTruthy()
    fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Parent One' } })
    expect(screen.getByLabelText('Family name').getAttribute('aria-required')).toBe('true')
    expect(document.querySelector('.field-label--required')).toBeNull()
    fireEvent.change(screen.getByLabelText('Family name'), { target: { value: 'Demo Family' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'parent@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the Terms of use/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Create family' }))
    expect(await screen.findByText('Home stub')).toBeTruthy()
    unmount()

    stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/auth/register' && init?.method === 'POST') {
          return jsonResponse({ ...demoUser, registration_status: 'pending' })
        }
        return undefined
      },
    })
    const pending = renderPage('/register', '/register', <AuthPage mode="register" />, {
      withBabies: false,
    })
    fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Parent One' } })
    fireEvent.change(screen.getByLabelText('Family name'), { target: { value: 'Demo Family' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'parent@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the Terms of use/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Create family' }))
    expect(await screen.findByText('Confirm email stub')).toBeTruthy()
    pending.unmount()

    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/auth/registration-open') return jsonResponse({ open: false })
        return undefined
      },
    })
    renderPage('/register', '/register', <AuthPage mode="register" />, { withBabies: false })
    expect(await screen.findByRole('heading', { name: 'Invite only' })).toBeTruthy()
    expect(screen.queryByLabelText('Email')).toBeNull()
  })

  it('hides the register link when signup is closed on login', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/auth/registration-open') return jsonResponse({ open: false })
        return undefined
      },
    })
    renderPage('/login', '/login', <AuthPage mode="login" />, { withBabies: false })
    expect(await screen.findByRole('link', { name: 'Request a family space' })).toBeTruthy()
  })

  it('fails closed if registration status cannot load', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/auth/registration-open') {
          return jsonResponse({ detail: 'down' }, { status: 500, statusText: 'Error' })
        }
        return undefined
      },
    })
    renderPage('/register', '/register', <AuthPage mode="register" />, { withBabies: false })
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Invite only' })).toBeTruthy())
  })
})

describe('AuthPage terms consent', () => {
  it('blocks family sign-up until the terms box is ticked and sends accept_terms', async () => {
    let body: Record<string, unknown> | null = null
    let calls = 0
    stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/auth/register' && init?.method === 'POST') {
          calls += 1
          body = JSON.parse(String(init.body)) as Record<string, unknown>
          return jsonResponse(demoUser)
        }
        return undefined
      },
    })
    renderPage('/register', '/register', <AuthPage mode="register" />, { withBabies: false })
    fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Parent One' } })
    fireEvent.change(screen.getByLabelText('Family name'), { target: { value: 'Demo Family' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'parent@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password12' } })
    const consent = screen.getByRole('checkbox', {
      name: /I agree to the Terms of use, also for the family space I manage and the people I invite/,
    }) as HTMLInputElement
    expect(consent.checked).toBe(false)
    expect(consent.required).toBe(true)
    const termsLink = screen.getByRole('link', { name: 'Terms of use' })
    expect(termsLink.getAttribute('href')).toBe('/terms')
    expect(termsLink.getAttribute('target')).toBe('_blank')
    expect(
      screen.getByRole('link', { name: 'for the family space I manage and the people I invite' }).getAttribute('href'),
    ).toBe('/terms#family')
    expect(screen.getByRole('link', { name: 'Privacy policy' }).getAttribute('href')).toBe('/privacy')

    fireEvent.submit(consent.form as HTMLFormElement)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(calls).toBe(0)

    fireEvent.click(consent)
    fireEvent.click(screen.getByRole('button', { name: 'Create family' }))
    expect(await screen.findByText('Home stub')).toBeTruthy()
    expect(body).toMatchObject({ family_name: 'Demo Family', accept_terms: true })
  })

  it('has no terms checkbox on login and links the terms in the footer', async () => {
    stubFamilyApi()
    renderPage('/login', '/login', <AuthPage mode="login" />, { withBabies: false })
    await screen.findByRole('heading', { name: 'Welcome back' })
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.getByRole('link', { name: 'Terms' }).getAttribute('href')).toBe('/terms')
    expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('/privacy')
  })
})
