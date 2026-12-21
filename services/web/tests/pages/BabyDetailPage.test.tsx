import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BabyDetailPage } from '../../src/pages/baby-detail/BabyDetailPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('BabyDetailPage', () => {
  it('renders growth, moments, and destinations', async () => {
    stubFamilyApi()
    renderPage('/babies/7', '/babies/:babyId', <BabyDetailPage />)
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
    expect(screen.getByText('Growth')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Album' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Daily plan' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /More pages/ }))
    expect(screen.getByRole('link', { name: 'Exercises' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Exercises/ }))
    expect(screen.getByRole('heading', { name: 'Supervised tummy time' })).toBeTruthy()
    expect(screen.getByText('Moments')).toBeTruthy()
    expect(screen.getByText('First smile')).toBeTruthy()
    expect(await screen.findByText('Demo tummy tip')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Edit profile photo' }))
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Edit names' }))
    expect(screen.getByLabelText('English name')).toHaveProperty('value', 'Demo Baby')
    expect(screen.getByLabelText('Hebrew name')).toHaveProperty('value', 'תינוק הדגמה')
  })

  it('opens the measurement form and milestone composer', async () => {
    stubFamilyApi()
    renderPage('/babies/7', '/babies/:babyId', <BabyDetailPage />)
    await screen.findByRole('heading', { name: 'Demo Baby' })
    fireEvent.click(screen.getByRole('button', { name: 'Add measurement' }))
    expect(screen.getByLabelText(/Weight/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add milestone' }))
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy()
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
