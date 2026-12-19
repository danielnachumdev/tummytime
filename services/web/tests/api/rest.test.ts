import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../src/api'
import { jsonResponse, lastCall, stubFetch } from '../helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('remaining domain APIs', () => {
  it('covers tokens, reminders, routine, push, lupa, and version', async () => {
    const fetchMock = stubFetch((url) => {
      if (url.includes('/tokens?')) return jsonResponse([])
      if (url.endsWith('/tokens/roles')) return jsonResponse([])
      if (url.endsWith('/reminders') || url.includes('/reminders')) {
        return jsonResponse(url.endsWith('/reminders') ? [] : { id: 1 })
      }
      return jsonResponse({ ok: true, version: '0.1.15' })
    })

    await api.listTokens()
    expect(lastCall(fetchMock).url).toBe('/api/v1/tokens?include_revoked=false')
    await api.listTokens(true)
    expect(lastCall(fetchMock).url).toBe('/api/v1/tokens?include_revoked=true')
    await api.listAssignableRoles()
    await api.createToken({ name: 'agent', role_id: 2 })
    await api.revokeToken(4)

    await api.listReminders()
    await api.createReminder({ kind: 'feed_gap' })
    await api.updateReminder(1, { enabled: false })
    await api.deleteReminder(1)

    await api.routineToday(7, 'en')
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/routine/today?locale=en')
    await api.routineCheck(7, 'tummy/time', true, 'he')
    expect(lastCall(fetchMock).url).toContain('tummy%2Ftime')

    await api.vapidPublicKey()
    await api.listPushSubs()
    await api.subscribePush({
      endpoint: 'https://push.example.com/demo',
      p256dh: 'abc',
      auth: 'def',
    })

    await api.lupaStatus()
    await api.lupaOAuthStart()
    expect(lastCall(fetchMock).init?.method).toBe('POST')
    await api.lupaOAuthDisconnect()
    await api.lupaAlbumExport(7)

    await api.version()
    expect(lastCall(fetchMock).url).toBe('/api/v1/version')
  })

  it('lists, creates, uploads, and deletes tracks', async () => {
    const track = {
      id: 1,
      family_id: 1,
      title: 'Demo lullaby',
      source: 'upload',
      external_url: null,
      content_type: 'audio/mpeg',
      play_url: '/tracks/1',
    }
    const fetchMock = stubFetch((url, init) => {
      if (url.endsWith('/tracks/upload')) {
        if (init?.body instanceof FormData && (init.body.get('title') as string) === 'fail') {
          return new Response('upload failed', { status: 400 })
        }
        return jsonResponse(track)
      }
      if (url.endsWith('/tracks') && init?.method !== 'POST') return jsonResponse([track])
      if (init?.method === 'DELETE') return jsonResponse({ status: 'deleted' })
      return jsonResponse(track)
    })

    await expect(api.listTracks()).resolves.toHaveLength(1)
    await api.createExternalTrack({
      title: 'Demo lullaby',
      external_url: 'https://example.com/demo-lullaby',
    })
    const file = new File(['abc'], 'lullaby.mp3', { type: 'audio/mpeg' })
    await expect(api.uploadTrack('Demo lullaby', file)).resolves.toMatchObject({ id: 1 })
    expect(lastCall(fetchMock).url).toBe('/api/v1/tracks/upload')
    await expect(api.uploadTrack('fail', file)).rejects.toThrow('upload failed')
    await api.deleteTrack(1)
  })
})
