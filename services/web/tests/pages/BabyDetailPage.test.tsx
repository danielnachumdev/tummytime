import { fireEvent, render, screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BabyDetailPage } from '../../src/pages/baby-detail/BabyDetailPage'
import { renderPage, SessionProviders } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('BabyDetailPage', () => {
  it('renders growth and links to memories and the growth story', async () => {
    stubFamilyApi()
    renderPage('/babies/7', '/babies/:babyId', <BabyDetailPage />)
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
    expect(screen.getByText('Growth')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Memories' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Growth story' })).toBeTruthy()
    expect(screen.queryByText('Moments')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Daily plan' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Edit profile photo' }))
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Edit names' }))
    expect(screen.getByLabelText('English name')).toHaveProperty('value', 'Demo Baby')
    expect(screen.getByLabelText('Hebrew name')).toHaveProperty('value', 'תינוק הדגמה')
  })

  it('opens the measurement form', async () => {
    stubFamilyApi()
    renderPage('/babies/7', '/babies/:babyId', <BabyDetailPage />)
    await screen.findByRole('heading', { name: 'Demo Baby' })
    fireEvent.click(screen.getByRole('button', { name: 'Add measurement' }))
    expect(screen.getByLabelText(/Weight/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  })

  it('redirects old milestone hashes to Memories', async () => {
    stubFamilyApi()
    render(
      <SessionProviders route="/babies/7#milestones">
        <Routes>
          <Route path="/babies/:babyId" element={<BabyDetailPage />} />
          <Route path="/babies/:babyId/memories" element={<p>Memories hub</p>} />
        </Routes>
      </SessionProviders>,
    )
    expect(await screen.findByText('Memories hub')).toBeTruthy()
  })

  it('shows a load error', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/babies/7') {
          return jsonResponse({ detail: 'No baby' }, { status: 404, statusText: 'Not Found' })
        }
        return undefined
      },
    })
    renderPage('/babies/7', '/babies/:babyId', <BabyDetailPage />)
    expect(await screen.findByText('No baby')).toBeTruthy()
  })
})
