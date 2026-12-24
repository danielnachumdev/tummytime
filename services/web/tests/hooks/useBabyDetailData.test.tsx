import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { useBabyDetailData } from '../../src/hooks/useBabyDetailData'
import { BabiesProvider } from '../../src/babies'
import { AppProviders } from '../helpers/render'
import { jsonResponse, stubFetch } from '../helpers/fetchMock'

const baby = {
  id: 7,
  family_id: 1,
  name: 'Demo Baby',
  birth_date: '2025-12-01',
  sex: null,
  birth_weight_kg: null,
  birth_height_cm: null,
  birth_head_cm: null,
  notes: null,
  active: true,
  age_days: 100,
  avatar_url: null,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function wrapper({ children }: { children: ReactNode }) {
  return (
    <AppProviders>
      <BabiesProvider>{children}</BabiesProvider>
    </AppProviders>
  )
}

describe('useBabyDetailData', () => {
  it('loads baby detail collections and updates the avatar', async () => {
    stubFetch((url, init) => {
      if (url === '/api/v1/babies') return jsonResponse([baby])
      if (url.endsWith('/measurements') || url.endsWith('/milestones') || url.includes('catalog')) {
        return jsonResponse([])
      }
      if (url.includes('/tips')) return jsonResponse([])
      if (url.endsWith('/avatar') && init?.method === 'DELETE') {
        return jsonResponse({ ...baby, avatar_url: null })
      }
      if (url.endsWith('/avatar')) return jsonResponse({ ...baby, avatar_url: '/a.jpg' })
      return jsonResponse(baby)
    })

    const { result } = renderHook(() => useBabyDetailData(7), { wrapper })
    await waitFor(() => expect(result.current.baby?.name).toBe('Demo Baby'))

    const file = new File(['tiny'], 'demo.jpg', { type: 'image/jpeg' })
    await act(async () => {
      await result.current.uploadAvatar(file)
    })
    expect(result.current.baby?.avatar_url).toBe('/a.jpg')

    await act(async () => {
      await result.current.removeAvatar()
    })
    expect(result.current.baby?.avatar_url).toBeNull()
  })
})
