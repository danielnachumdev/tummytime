import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EmailStatus } from '../../src/api'
import App from '../../src/App'
import { AuthProvider } from '../../src/auth'
import i18n from '../../src/i18n'
import { stubFamilyApi, type ApiOverride } from '../helpers/apiRouter'
import { jsonResponse, type FetchMock } from '../helpers/fetchMock'
import { demoBaby, demoUser } from '../helpers/fixtures'
import { iphoneSafari, restorePush, stubPush } from '../helpers/push'

afterEach(async () => {
  await i18n.changeLanguage('en')
  vi.unstubAllGlobals()
  restorePush()
})

type PrefsPatch = {
  quick_actions?: string[]
  onboarding_complete?: boolean
  pumping_enabled?: boolean
  feed_logging?: string
}

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

function prefsPatches(fetchMock: FetchMock): PrefsPatch[] {
  return fetchMock.mock.calls
    .filter(([url, init]) => String(url).includes('/family/preferences') && init?.method === 'PATCH')
    .map(([, init]) => JSON.parse(String(init?.body)) as PrefsPatch)
}

function stubOnboarding(
  prefs: Record<string, unknown> = {},
  options: {
    babies?: (typeof demoBaby)[]
    failPatch?: boolean
    user?: typeof demoUser
    override?: ApiOverride
  } = {},
) {
  let complete = false
  return stubFamilyApi({
    babies: options.babies,
    user: options.user,
    override: (url, init) => {
      const custom = options.override?.(url, init)
      if (custom) return custom
      if (url === '/api/v1/family/preferences' && (init?.method ?? 'GET') === 'GET') {
        return jsonResponse({
          quick_actions: ['pee', 'sleep'],
          onboarding_complete: complete,
          feed_logging: 'timestamp',
          pumping_enabled: false,
          ...prefs,
        })
      }
      if (url === '/api/v1/family/preferences' && init?.method === 'PATCH') {
        if (options.failPatch) return jsonResponse({ detail: 'Could not save' }, { status: 500 })
        const body = JSON.parse(String(init.body)) as PrefsPatch
        if (body.onboarding_complete) complete = true
        return undefined
      }
      return undefined
    },
  })
}

function tile(name: string) {
  return screen.getByRole('button', { name })
}

describe('OnboardingPage', () => {
  it('resumes at the tracking step when a baby already exists', async () => {
    stubOnboarding()
    renderApp('/onboarding')
    expect(
      await screen.findByRole('heading', { name: 'What do you want to track for Demo Baby?' }),
    ).toBeTruthy()
    expect(screen.getByText('Step 2 of 3')).toBeTruthy()
    expect(screen.getByText('You can change these later in Settings.')).toBeTruthy()
    expect(tile('Sleep').getAttribute('aria-pressed')).toBe('true')
    expect(tile('Bath').getAttribute('aria-pressed')).toBe('false')
    expect(tile('Pumping').getAttribute('aria-pressed')).toBe('false')
  })

  it('saves tracking choices, finishes on the done step, and opens home', async () => {
    const fetchMock = stubOnboarding()
    renderApp('/onboarding')
    await screen.findByText('Step 2 of 3')
    expect(screen.queryByRole('radiogroup', { name: 'How do you want to log feeds?' })).toBeNull()
    fireEvent.click(tile('Sleep'))
    expect(tile('Sleep').getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(tile('Left breast'))
    expect(tile('Left breast').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('radiogroup', { name: 'How do you want to log feeds?' })).toBeTruthy()
    expect(screen.getByText('One tap records the time.')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Timer' }))
    expect(screen.getByRole('radio', { name: 'Timer' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(tile('Pumping'))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByRole('heading', { name: "You're all set" })).toBeTruthy()
    expect(screen.getByText('Step 3 of 3')).toBeTruthy()
    expect(prefsPatches(fetchMock)).toEqual([
      { quick_actions: ['feed_left', 'pee'], pumping_enabled: true, feed_logging: 'timer' },
    ])
    const preview = screen.getByRole('list', { name: 'Your quick log' })
    expect(preview.textContent).toContain('Left breast')
    expect(preview.textContent).toContain('Pee')
    expect(preview.textContent).not.toContain('Sleep')
    expect(preview.querySelector('button')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    await screen.findByText('Step 2 of 3')
    expect(tile('Sleep').getAttribute('aria-pressed')).toBe('false')
    expect(tile('Pumping').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Timer' }).getAttribute('aria-checked')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('heading', { name: "You're all set" })
    fireEvent.click(screen.getByRole('button', { name: 'Log your first event' }))
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
    expect(prefsPatches(fetchMock).at(-1)).toEqual({ onboarding_complete: true })
  })

  it('hides the feed choice when every feed tile is off and keeps the saved mode', async () => {
    const fetchMock = stubOnboarding({ quick_actions: ['feed_bottle'], feed_logging: 'timer' })
    renderApp('/onboarding')
    await screen.findByText('Step 2 of 3')
    expect(screen.getByRole('radio', { name: 'Timer' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('Start and stop a timer to see how long each feed took.')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Quick tap' }))
    fireEvent.click(tile('Bottle'))
    expect(screen.queryByRole('radiogroup', { name: 'How do you want to log feeds?' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('No quick actions yet. You can add them in Settings.')).toBeTruthy()
    expect(prefsPatches(fetchMock)).toEqual([
      { quick_actions: [], pumping_enabled: false, feed_logging: 'timestamp' },
    ])
  })

  it('shows the existing baby on the first step with Next enabled', async () => {
    stubOnboarding()
    renderApp('/onboarding')
    await screen.findByText('Step 2 of 3')
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByRole('heading', { name: 'Welcome, Demo Family' })).toBeTruthy()
    expect(screen.getByText('Step 1 of 3')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Babies in your family' })).toBeTruthy()
    expect(screen.getByText('Demo Baby')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    expect(screen.queryByLabelText('Birth date')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Add another baby' }))
    expect(screen.getByLabelText('Birth date')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', false)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Step 2 of 3')).toBeTruthy()
  })

  it('requires a baby before the first step can continue', async () => {
    let babies: (typeof demoBaby)[] = []
    stubFamilyApi({
      override: (url, init) => {
        const method = init?.method ?? 'GET'
        if (url === '/api/v1/family/preferences' && method === 'GET') {
          return jsonResponse({ quick_actions: ['pee'], onboarding_complete: false })
        }
        if (url === '/api/v1/babies' && method === 'GET') return jsonResponse(babies)
        if (url === '/api/v1/babies' && method === 'POST') {
          babies = [demoBaby]
          return jsonResponse(demoBaby, { status: 201 })
        }
        return undefined
      },
    })
    renderApp('/onboarding')
    expect(await screen.findByRole('heading', { name: 'Welcome, Demo Family' })).toBeTruthy()
    expect(screen.getByText('Step 1 of 3')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Add your baby' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true)
    expect(screen.getByText('Baby name').className).toContain('field-label--required')
    expect(screen.getByLabelText('Birth date').getAttribute('aria-required')).toBe('true')
    expect(screen.getByRole('button', { name: /Add birth details/ }).getAttribute('aria-expanded')).toBe('false')

    fireEvent.change(screen.getByLabelText('English name'), { target: { value: 'Demo Baby' } })
    fireEvent.change(screen.getByLabelText('Birth date'), { target: { value: '2026-01-15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add baby' }))
    expect(
      await screen.findByRole('heading', { name: 'What do you want to track for Demo Baby?' }),
    ).toBeTruthy()
    expect(screen.getByText('Step 2 of 3')).toBeTruthy()
  })

  it('shows a save error inline and stays on the step', async () => {
    stubOnboarding({}, { failPatch: true })
    renderApp('/onboarding')
    await screen.findByText('Step 2 of 3')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Could not save')).toBeTruthy()
    expect(screen.getByText('Step 2 of 3')).toBeTruthy()
  })

  it('renders the steps in Hebrew', async () => {
    stubOnboarding({}, { user: { ...demoUser, preferences: { locale: 'he' } } })
    renderApp('/onboarding')
    expect(await screen.findByText('שלב 2 מתוך 3')).toBeTruthy()
    expect(
      await screen.findByRole('heading', { name: 'מה תרצו לתעד עבור תינוק הדגמה?' }),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'חזרה' }))
    expect(await screen.findByRole('heading', { name: 'ברוכים הבאים, Demo Family' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'הבא' })).toBeTruthy()
  })
})

const inviter = { ...demoUser, permissions: ['family:invite', 'tokens:manage'] }

function inviteCreated(email: string | null, emailStatus: EmailStatus) {
  return jsonResponse(
    {
      id: 11,
      email,
      status: 'pending',
      expires_at: '2026-04-01T00:00:00Z',
      accepted_at: null,
      created_at: '2026-03-01T00:00:00Z',
      token: 'family-invite-token',
      accept_path: '/invite/family-invite-token',
      email_status: emailStatus,
      emailed_at: emailStatus === 'sent' ? '2026-03-01T00:00:00Z' : null,
    },
    { status: 201 },
  )
}

const pushApi: ApiOverride = (url, init) => {
  if (url === '/api/v1/push/vapid-public-key') return jsonResponse({ public_key: 'AQID' })
  if (url === '/api/v1/me/push/subscriptions' && init?.method === 'POST') {
    return jsonResponse({ id: 1, endpoint: 'https://push.example.com/demo' })
  }
  return undefined
}

function invitePosts(fetchMock: FetchMock): unknown[] {
  return fetchMock.mock.calls
    .filter(([url, init]) => String(url).includes('/family/invites') && init?.method === 'POST')
    .map(([, init]) => JSON.parse(String(init?.body)))
}

async function nextFromTrack(step: string) {
  await screen.findByText(step)
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
}

describe('OnboardingPage optional steps', () => {
  it('walks track, invite, reminders, and done for an inviting parent with push', async () => {
    const { notification } = stubPush()
    const fetchMock = stubOnboarding({}, { user: inviter, override: pushApi })
    renderApp('/onboarding')
    await nextFromTrack('Step 2 of 5')

    expect(await screen.findByRole('heading', { name: 'Invite your co-parent' })).toBeTruthy()
    expect(screen.getByText('Step 3 of 5')).toBeTruthy()
    expect(screen.getByText('Recommended')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Send invite by email' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: 'Create a link to share instead' })).toBeTruthy()
    expect(screen.getByText("Anyone with the link can join. They'll confirm their email with a code.")).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
    fireEvent.change(screen.getByLabelText("Co-parent's email"), {
      target: { value: 'partner@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send invite by email' }))
    expect(await screen.findByText('Invite emailed to partner@example.com.')).toBeTruthy()
    expect(invitePosts(fetchMock)).toEqual([{ email: 'partner@example.com' }])
    expect(screen.queryByRole('button', { name: 'Skip for now' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    await nextFromTrack('Step 2 of 5')
    expect(await screen.findByText('Invite emailed to partner@example.com.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(
      await screen.findByRole('heading', { name: 'Get reminders for feeds and more' }),
    ).toBeTruthy()
    expect(screen.getByText('Step 4 of 5')).toBeTruthy()
    expect(notification.requestPermission).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Enable notifications' }))
    expect(await screen.findByText('Push notifications are on for this device')).toBeTruthy()
    expect(notification.requestPermission).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByRole('heading', { name: "You're all set" })).toBeTruthy()
    expect(screen.getByText('Step 5 of 5')).toBeTruthy()
  })

  it.each([
    ['failed', 'partner@example.com', "Couldn't email the invite to partner@example.com."],
    ['not_configured', 'partner@example.com', "Email isn't set up on this server."],
  ] as const)('shows the %s invite outcome with the copy link', async (status, email, text) => {
    stubOnboarding({}, {
      user: inviter,
      override: (url, init) =>
        url === '/api/v1/family/invites' && init?.method === 'POST'
          ? inviteCreated(email, status)
          : undefined,
    })
    renderApp('/onboarding')
    await nextFromTrack('Step 2 of 4')
    fireEvent.change(await screen.findByLabelText("Co-parent's email"), { target: { value: email } })
    fireEvent.click(screen.getByRole('button', { name: 'Send invite by email' }))
    expect(await screen.findByText(text, { exact: false })).toBeTruthy()
    expect(screen.getByDisplayValue(/\/invite\/family-invite-token$/)).toBeTruthy()
    expect(screen.getByText('They\'ll confirm their email with a code when they sign up.')).toBeTruthy()
  })

  it('blocks the email invite until the address is valid', async () => {
    const fetchMock = stubOnboarding({}, { user: inviter })
    renderApp('/onboarding')
    await nextFromTrack('Step 2 of 4')
    const field = await screen.findByLabelText("Co-parent's email")
    const send = screen.getByRole('button', { name: 'Send invite by email' })
    for (const value of ['', '   ', 'partner', 'partner@example']) {
      fireEvent.change(field, { target: { value } })
      expect(send).toHaveProperty('disabled', true)
    }
    fireEvent.submit(field.closest('form')!)
    expect(invitePosts(fetchMock)).toEqual([])
    fireEvent.change(field, { target: { value: ' partner@example.com ' } })
    expect(send).toHaveProperty('disabled', false)
  })

  it('creates a link-only invite from the share-link option', async () => {
    const fetchMock = stubOnboarding({}, {
      user: inviter,
      override: (url, init) =>
        url === '/api/v1/family/invites' && init?.method === 'POST'
          ? inviteCreated(null, 'no_email')
          : undefined,
    })
    renderApp('/onboarding')
    await nextFromTrack('Step 2 of 4')
    fireEvent.change(await screen.findByLabelText("Co-parent's email"), {
      target: { value: 'partner@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create a link to share instead' }))
    expect(await screen.findByDisplayValue(/\/invite\/family-invite-token$/)).toBeTruthy()
    expect(invitePosts(fetchMock)).toEqual([{ email: null }])
    expect(screen.getByText('They\'ll confirm their email with a code when they sign up.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Next' })).toBeTruthy()
  })

  it('skips the invite without creating one', async () => {
    const fetchMock = stubOnboarding({}, { user: inviter })
    renderApp('/onboarding')
    await nextFromTrack('Step 2 of 4')
    await screen.findByRole('heading', { name: 'Invite your co-parent' })
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }))
    expect(await screen.findByRole('heading', { name: "You're all set" })).toBeTruthy()
    expect(screen.getByText('Step 4 of 4')).toBeTruthy()
    expect(invitePosts(fetchMock)).toEqual([])
  })

  it('hides the invite step without family:invite and counts only visible steps', async () => {
    stubPush()
    stubOnboarding()
    renderApp('/onboarding')
    await nextFromTrack('Step 2 of 4')
    expect(
      await screen.findByRole('heading', { name: 'Get reminders for feeds and more' }),
    ).toBeTruthy()
    expect(screen.getByText('Step 3 of 4')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Invite your co-parent' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }))
    expect(await screen.findByText('Step 4 of 4')).toBeTruthy()
  })

  it('explains blocked notifications after the browser denies them', async () => {
    stubPush({ answer: 'denied' })
    stubOnboarding({}, { override: pushApi })
    renderApp('/onboarding')
    await nextFromTrack('Step 2 of 4')
    fireEvent.click(await screen.findByRole('button', { name: 'Enable notifications' }))
    expect(await screen.findByText(/Notifications are blocked for Tummytime/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Enable notifications' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Skip for now' })).toBeTruthy()
  })

  it('hides the reminders step when the browser has no push', async () => {
    stubOnboarding({}, { user: inviter })
    renderApp('/onboarding')
    await nextFromTrack('Step 2 of 4')
    await screen.findByRole('heading', { name: 'Invite your co-parent' })
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }))
    expect(await screen.findByRole('heading', { name: "You're all set" })).toBeTruthy()
    expect(screen.queryByText('Get reminders for feeds and more')).toBeNull()
  })

  it('guides iPhone Safari to the Home Screen instead of asking for permission', async () => {
    stubPush({ supported: false, userAgent: iphoneSafari })
    stubOnboarding()
    renderApp('/onboarding')
    await nextFromTrack('Step 2 of 4')
    expect(
      await screen.findByText('Add Tummytime to your Home Screen to get notifications'),
    ).toBeTruthy()
    expect(screen.getByText(/tap Share, then Add to Home Screen/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Enable notifications' })).toBeNull()
  })

  it('renders the optional steps in Hebrew', async () => {
    stubPush()
    stubOnboarding({}, { user: { ...inviter, preferences: { locale: 'he' } } })
    renderApp('/onboarding')
    await screen.findByText('שלב 2 מתוך 5')
    fireEvent.click(screen.getByRole('button', { name: 'הבא' }))
    expect(await screen.findByRole('heading', { name: 'הזמינו את ההורה השני' })).toBeTruthy()
    expect(screen.getByText('מומלץ')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'שליחת הזמנה במייל' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: 'יצירת קישור לשיתוף במקום' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'דלגו בינתיים' }))
    expect(await screen.findByRole('heading', { name: 'קבלו תזכורות להאכלות ועוד' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'הפעלת התראות' })).toBeTruthy()
  })
})
