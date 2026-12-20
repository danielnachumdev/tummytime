import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubFamilyApi } from './helpers/apiRouter'

afterEach(() => {
  vi.unstubAllGlobals()
  document.getElementById('root')?.remove()
})

describe('app bootstrap', () => {
  it('mounts the signed-in SPA into #root', async () => {
    const root = document.createElement('div')
    root.id = 'root'
    document.body.appendChild(root)
    stubFamilyApi()
    await import('../src/main.tsx')
    const { screen } = await import('@testing-library/react')
    expect(await screen.findByRole('heading', { name: 'Demo Baby' }, { timeout: 4000 })).toBeTruthy()
    expect(document.documentElement.dataset.theme).toBeTruthy()
  }, 15000)
})
