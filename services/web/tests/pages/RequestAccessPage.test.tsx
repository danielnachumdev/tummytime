import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../src/i18n'
import { RequestAccessPage } from '../../src/pages/RequestAccessPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'

afterEach(async () => {
  await i18n.changeLanguage('en')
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
    expect(document.querySelector(`label[for="${family.id}"]`)?.className).toContain('field-label--required')
    expect(screen.getByText('(optional)').closest('label')?.textContent).toBe('Note (optional)')
    expect(family.placeholder).toBe('Cohen')
    expect(
      screen.getByText("Your family's last name. We'll name your family space after it, and you'll add your first name when you join."),
    ).toBeTruthy()
    fireEvent.change(family, { target: { value: '  Demo ' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'requester@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText('Request received')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Send request' })).toBeNull()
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

  it('tells the requester to expect an email reply and what happens next', async () => {
    stubAccepted()
    renderPage('/request', '/request', <RequestAccessPage />, { withBabies: false })
    fireEvent.change(await screen.findByLabelText('Last name'), { target: { value: 'Demo' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: ' requester@example.com ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))
    const address = await screen.findByText('requester@example.com')
    expect(address.tagName).toBe('BDI')
    expect(address.parentElement?.textContent).toBe("We'll reply by email to requester@example.com.")
    const next = screen.getByRole('region', { name: 'What happens next' })
    expect(within(next).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'We review your request.',
      "If it's approved, you'll get an email from Tummytime with a link to set up your family space.",
      "Don't see it? Check your spam or promotions folder.",
    ])
  })

  it('shows the email reply and next steps in Hebrew', async () => {
    await i18n.changeLanguage('he')
    stubAccepted()
    renderPage('/request', '/request', <RequestAccessPage />, { withBabies: false })
    fireEvent.change(await screen.findByLabelText('שם המשפחה'), { target: { value: 'הדגמה' } })
    fireEvent.change(screen.getByLabelText('אימייל'), { target: { value: 'requester@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'שליחת בקשה' }))
    expect(await screen.findByText('הבקשה התקבלה')).toBeTruthy()
    expect(screen.getByText('requester@example.com').parentElement?.textContent).toBe(
      'נחזור אליכם במייל לכתובת requester@example.com.',
    )
    const next = screen.getByRole('region', { name: 'מה קורה עכשיו' })
    expect(within(next).getAllByRole('listitem')).toHaveLength(3)
    expect(within(next).getByText('נעבור על הבקשה שלכם.')).toBeTruthy()
  })
})

function stubAccepted() {
  stubFamilyApi({
    user: null,
    override: (url, init) =>
      url === '/api/v1/auth/beta-requests' && init?.method === 'POST'
        ? jsonResponse({ status: 'received' })
        : undefined,
  })
}

describe('RequestAccessPage legal note', () => {
  it('points to the privacy policy and says the terms come at sign-up, without a checkbox', async () => {
    stubFamilyApi({ user: null })
    renderPage('/request', '/request', <RequestAccessPage />, { withBabies: false })
    await screen.findByRole('heading', { name: 'Request a family space' })
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.getByText(/when you create your account/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Privacy policy' }).getAttribute('href')).toBe('/privacy')
    expect(screen.getByRole('link', { name: 'Terms of use' }).getAttribute('href')).toBe('/terms')
    expect(screen.getByRole('link', { name: 'Terms' }).getAttribute('href')).toBe('/terms')
  })
})
