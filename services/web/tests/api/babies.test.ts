import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../src/api'
import { jsonResponse, lastCall, stubFetch } from '../helpers/fetchMock'

const demoBaby = {
  id: 7,
  family_id: 1,
  name: 'Demo Baby',
  birth_date: '2025-12-01',
  sex: null,
  birth_weight_kg: 3.2,
  birth_height_cm: 50,
  birth_head_cm: 34.5,
  notes: null,
  active: true,
  age_days: 100,
  avatar_url: null,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('babiesApi', () => {
  it('lists, creates, reads, and updates babies', async () => {
    const fetchMock = stubFetch((url, init) => {
      if (init?.method === 'POST' || init?.method === 'PATCH') return jsonResponse(demoBaby)
      if (url === '/api/v1/babies') return jsonResponse([demoBaby])
      return jsonResponse(demoBaby)
    })
    await expect(api.listBabies()).resolves.toHaveLength(1)
    await api.createBaby({ name: 'Demo Baby', birth_date: '2025-12-01' })
    expect(lastCall(fetchMock).init?.method).toBe('POST')
    await api.getBaby(7)
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7')
    await api.updateBaby(7, { notes: 'Demo notes' })
    expect(lastCall(fetchMock).init?.method).toBe('PATCH')
  })

  it('uploads and deletes an avatar', async () => {
    const fetchMock = stubFetch(() => jsonResponse({ ...demoBaby, avatar_url: '/avatars/7.jpg' }))
    const file = new File(['tiny'], 'demo.jpg', { type: 'image/jpeg' })
    await api.uploadBabyAvatar(7, file)
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/avatar')
    expect(lastCall(fetchMock).init?.method).toBe('POST')
    expect(lastCall(fetchMock).init?.body).toBeInstanceOf(FormData)

    await api.deleteBabyAvatar(7)
    expect(lastCall(fetchMock).init?.method).toBe('DELETE')
  })
})
