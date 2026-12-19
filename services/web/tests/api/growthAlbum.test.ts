import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../src/api'
import { jsonResponse, lastCall, stubFetch } from '../helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('growthApi', () => {
  it('lists and mutates measurements', async () => {
    const row = {
      id: 2,
      baby_id: 7,
      recorded_at: '2026-03-15',
      weight_kg: 6.1,
      height_cm: 62,
      notes: null,
      weight_percentile: 50,
      height_percentile: 40,
    }
    const fetchMock = stubFetch((url, init) => {
      if (init?.method === 'DELETE') return jsonResponse({ status: 'deleted' })
      if (url.endsWith('/measurements') && init?.method !== 'POST') return jsonResponse([row])
      return jsonResponse(row)
    })
    await expect(api.listMeasurements(7)).resolves.toHaveLength(1)
    await api.createMeasurement(7, { weight_kg: 6.1, recorded_at: '2026-03-15' })
    expect(lastCall(fetchMock).init?.method).toBe('POST')
    await api.updateMeasurement(7, 2, { height_cm: 63 })
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/measurements/2')
    await api.deleteMeasurement(7, 2)
    expect(lastCall(fetchMock).init?.method).toBe('DELETE')
  })
})

describe('albumApi', () => {
  it('lists export options, shares, public albums, and epb downloads', async () => {
    const fetchMock = stubFetch((url) => {
      if (url.endsWith('.epb')) {
        return new Response('epb', {
          status: 200,
          headers: { 'Content-Disposition': 'attachment; filename="album.epb"' },
        })
      }
      if (url.includes('export-options')) return jsonResponse([])
      if (url.includes('/public/')) {
        return jsonResponse({
          share_name: 'Demo share',
          baby: { id: 7, name: 'Demo Baby', birth_date: '2025-12-01', sex: null, avatar_url: null },
          milestones: [],
        })
      }
      if (url.endsWith('/shares')) return jsonResponse([])
      return jsonResponse({ id: 1, token: 'share-token', share_path: '/s/share-token' })
    })
    await api.listAlbumExportOptions(7)
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/album/export-options')
    await api.listAlbumShares(7)
    await api.createAlbumShare(7, { name: 'Grandparents' })
    expect(lastCall(fetchMock).init?.method).toBe('POST')
    await api.revokeAlbumShare(7, 4)
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/album/shares/4/revoke')
    await api.getPublicAlbumShare('tok/en')
    expect(lastCall(fetchMock).url).toBe('/api/v1/public/album-shares/tok%2Fen')
    await expect(api.exportAlbumEpb(7)).resolves.toMatchObject({ filename: 'album.epb' })
  })
})
