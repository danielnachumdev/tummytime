import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider, useAuth } from '../src/auth'
import { BabiesProvider, useBabies, useRouteBaby } from '../src/babies'
import { stubFamilyApi } from './helpers/apiRouter'
import { jsonResponse } from './helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

function AuthProbe() {
  const { user, loading } = useAuth()
  if (loading) return <p>auth-loading</p>
  return <p>{user?.display_name ?? 'signed-out'}</p>
}

function BabyProbe() {
  const { selected, loading, select } = useBabies()
  useRouteBaby(7)
  if (loading) return <p>babies-loading</p>
  return (
    <button type="button" onClick={() => select(7)}>
      {selected?.name ?? 'none'}
    </button>
  )
}

describe('auth and babies providers', () => {
  it('loads the current user', async () => {
    stubFamilyApi()
    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    )
    expect(await screen.findByText('Parent One')).toBeTruthy()
  })

  it('treats a failed me() as signed out', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/auth/me') {
          return jsonResponse({ detail: 'nope' }, { status: 401, statusText: 'Unauthorized' })
        }
        return undefined
      },
    })
    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    )
    expect(await screen.findByText('signed-out')).toBeTruthy()
  })

  it('selects a route baby after the list loads', async () => {
    stubFamilyApi()
    render(
      <BabiesProvider>
        <BabyProbe />
      </BabiesProvider>,
    )
    expect(await screen.findByText('Demo Baby')).toBeTruthy()
  })

  it('throws outside providers', () => {
    expect(() => render(<AuthProbe />)).toThrow(/useAuth outside provider/)
    expect(() => render(<BabyProbe />)).toThrow(/useBabies outside provider/)
  })

  it('clears babies when the list request fails', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/babies') {
          return jsonResponse({ detail: 'down' }, { status: 500, statusText: 'Error' })
        }
        return undefined
      },
    })
    render(
      <BabiesProvider>
        <BabyProbe />
      </BabiesProvider>,
    )
    await waitFor(() => expect(screen.getByText('none')).toBeTruthy())
  })
})
