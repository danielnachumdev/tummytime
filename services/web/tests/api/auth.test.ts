import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../src/api'
import { jsonResponse, lastCall, stubFetch } from '../helpers/fetchMock'

const demoUser = {
  id: 1,
  email: 'parent@example.com',
  display_name: 'Parent One',
  family_id: 1,
  family_name: 'Demo Family',
  role: 'parent',
  registration_status: 'completed',
  preferences: {},
  permissions: [],
  is_app_admin: false,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('authApi', () => {
  it('loads the current user and registration flag', async () => {
    const fetchMock = stubFetch((url) => {
      if (url.endsWith('/auth/me')) return jsonResponse(demoUser)
      return jsonResponse({ open: true })
    })
    await expect(api.me()).resolves.toMatchObject({ email: 'parent@example.com' })
    await expect(api.registrationOpen()).resolves.toEqual({ open: true })
    expect(fetchMock.mock.calls.map((call) => String(call[0]))).toEqual([
      '/api/v1/auth/me',
      '/api/v1/auth/registration-open',
    ])
  })

  it('registers, logs in, logs out, and patches preferences', async () => {
    const fetchMock = stubFetch(() => jsonResponse(demoUser))
    await api.register({
      email: 'parent@example.com',
      password: 'password1234',
      display_name: 'Parent One',
      family_name: 'Demo Family',
      accept_terms: true,
    })
    expect(lastCall(fetchMock).init?.method).toBe('POST')
    expect(JSON.parse(String(lastCall(fetchMock).init?.body))).toMatchObject({
      strategy: 'password',
      email: 'parent@example.com',
    })

    await api.login({ email: 'parent@example.com', password: 'password1234' })
    expect(lastCall(fetchMock).url).toBe('/api/v1/auth/login')
    expect(JSON.parse(String(lastCall(fetchMock).init?.body))).toEqual({
      strategy: 'password',
      credentials: { email: 'parent@example.com', password: 'password1234' },
    })

    stubFetch(() => jsonResponse({ status: 'ok' }))
    await expect(api.logout()).resolves.toEqual({ status: 'ok' })

    const prefs = stubFetch(() => jsonResponse(demoUser))
    await api.patchPreferences({ theme: 'dark', locale: 'en' })
    expect(lastCall(prefs).url).toBe('/api/v1/me/preferences')
    expect(lastCall(prefs).init?.method).toBe('PATCH')
  })

  it('submits a closed-beta access request', async () => {
    const fetchMock = stubFetch(() => jsonResponse({ status: 'received' }))
    await expect(
      api.requestBetaAccess({
        family_name: 'The Demo family',
        email: 'alex@example.com',
        locale: 'en',
        note: null,
      }),
    ).resolves.toEqual({ status: 'received' })
    expect(lastCall(fetchMock).url).toBe('/api/v1/auth/beta-requests')
    expect(lastCall(fetchMock).init?.method).toBe('POST')
  })

  it('previews and accepts invites with encoded tokens', async () => {
    const fetchMock = stubFetch((url) => {
      if (url.includes('/invites/')) {
        return jsonResponse({
          valid: true,
          email: 'parent@example.com',
          email_bound: true,
          expires_at: '2026-04-01T00:00:00Z',
          family_name: 'Demo Family',
        })
      }
      return jsonResponse(demoUser)
    })
    await api.previewInvite('tok/en+1')
    expect(lastCall(fetchMock).url).toBe('/api/v1/auth/invites/tok%2Fen%2B1')
    await api.joinWaitlist('wait/list')
    expect(lastCall(fetchMock).url).toBe('/api/v1/auth/waitlist/wait%2Flist')
    await api.acceptInvite({
      token: 'tok/en+1',
      email: 'parent@example.com',
      password: 'password1234',
      display_name: 'Parent One',
      accept_terms: true,
    })
    expect(lastCall(fetchMock).url).toBe('/api/v1/auth/accept-invite')
  })
})
