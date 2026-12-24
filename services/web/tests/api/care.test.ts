import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../src/api'
import { jsonResponse, lastCall, stubFetch } from '../helpers/fetchMock'

const event = {
  id: 3,
  baby_id: 7,
  kind: 'pee',
  recorded_at: '2026-03-15T10:00:00Z',
  duration_seconds: null,
  notes: null,
  reporter_user_id: 1,
  reporter_display_name: 'Parent One',
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('careApi', () => {
  it('creates, updates, lists, and deletes events with a clamped limit', async () => {
    const fetchMock = stubFetch((url) => {
      if (url.includes('/events?')) return jsonResponse([event])
      if (url.endsWith('/events/3') ) return jsonResponse({ status: 'deleted' })
      return jsonResponse(event)
    })
    await api.createEvent(7, { kind: 'pee' })
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/events')
    await api.updateEvent(7, 3, { notes: 'demo' })
    expect(lastCall(fetchMock).init?.method).toBe('PATCH')
    await api.listEvents(7, 999)
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/events?limit=500')
    await api.listEvents(7, 0)
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/events?limit=1')
    await api.listEventsInRange(7, '2026-03-15T00:00:00.000Z', '2026-03-16T00:00:00.000Z')
    expect(lastCall(fetchMock).url).toBe(
      '/api/v1/babies/7/events?from=2026-03-15T00%3A00%3A00.000Z&to=2026-03-16T00%3A00%3A00.000Z',
    )
    await api.deleteEvent(7, 3)
    expect(lastCall(fetchMock).init?.method).toBe('DELETE')
  })

  it('reads stats, brief, wrapped, timer, and nudges', async () => {
    const fetchMock = stubFetch((url) => jsonResponse({ url }))
    await api.stats(7, '7d', -120)
    expect(lastCall(fetchMock).url).toBe(
      '/api/v1/babies/7/stats?window=7d&tz_offset_minutes=-120',
    )
    await api.stats(7)
    expect(lastCall(fetchMock).url).toContain('/api/v1/babies/7/stats?window=today')
    expect(lastCall(fetchMock).url).toContain(
      `tz_offset_minutes=${new Date().getTimezoneOffset()}`,
    )
    await api.brief(7, 99)
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/brief?recent_limit=50')
    await api.wrapped(7, 2026, -120)
    expect(lastCall(fetchMock).url).toContain('year=2026')
    expect(lastCall(fetchMock).url).toContain('tz_offset_minutes=-120')
    await api.getTummytimeTimer(7)
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/tummytime-timer')
    await api.getSleepTimer(7)
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/sleep-timer')
    await api.startSleepTimer(7, '2026-03-15T10:00:00Z')
    expect(JSON.parse(String(lastCall(fetchMock).init?.body))).toEqual({
      started_at: '2026-03-15T10:00:00Z',
    })
    await api.stopSleepTimer(7)
    await api.cancelSleepTimer(7)
    await api.getFeedTimer(7)
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/feed-timer')
    await api.startFeedTimer(7, 'feed_left', '2026-03-15T10:00:00Z')
    expect(JSON.parse(String(lastCall(fetchMock).init?.body))).toEqual({
      kind: 'feed_left',
      started_at: '2026-03-15T10:00:00Z',
    })
    await api.stopFeedTimer(7, { amount: 90, amount_unit: 'ml' })
    await api.cancelFeedTimer(7)
    await api.startTummytimeTimer(7)
    expect(JSON.parse(String(lastCall(fetchMock).init?.body))).toEqual({})
    await api.startTummytimeTimer(7, 'demo')
    expect(JSON.parse(String(lastCall(fetchMock).init?.body))).toEqual({ notes: 'demo' })
    await api.stopTummytimeTimer(7)
    await api.listNudges()
    expect(lastCall(fetchMock).url).toBe('/api/v1/me/nudges')
  })

  it('exports and imports care CSV files', async () => {
    stubFetch((url) => {
      if (url.endsWith('.csv')) {
        return new Response('kind,recorded_at\npee,2026-03-15', {
          status: 200,
          headers: { 'Content-Disposition': 'attachment; filename="care.csv"' },
        })
      }
      return jsonResponse({ created: 1, skipped: 0, errors: [] })
    })
    await expect(api.exportEventsCsv(7)).resolves.toMatchObject({ filename: 'care.csv' })
    const file = new File(['kind,recorded_at\n'], 'care.csv', { type: 'text/csv' })
    await expect(api.importEventsCsv(7, file)).resolves.toEqual({
      created: 1,
      skipped: 0,
      errors: [],
    })
  })
})
