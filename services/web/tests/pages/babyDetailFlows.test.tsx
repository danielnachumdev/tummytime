import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BabyDetailPage } from '../../src/pages/baby-detail/BabyDetailPage'
import { BabyMemoriesPage } from '../../src/pages/BabyMemoriesPage'
import { renderPage } from '../helpers/render'
import { stubFamilyApi } from '../helpers/apiRouter'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('BabyDetailPage flows', () => {
  it('saves a measurement and edits an existing one', async () => {
    stubFamilyApi()
    renderPage('/babies/7', '/babies/:babyId', <BabyDetailPage />)
    await screen.findByRole('heading', { name: 'Demo Baby' })
    fireEvent.click(screen.getByRole('button', { name: 'Add measurement' }))
    fireEvent.change(screen.getByLabelText('Weight (kg)'), { target: { value: '4.4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add measurement' }))
    await waitFor(() => expect(screen.queryByLabelText('Weight (kg)')).toBeNull())
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0]!)
    expect(screen.getByLabelText('Weight (kg)')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  })
})

describe('BabyMemoriesPage flows', () => {
  it('edits a milestone and shows media chrome', async () => {
    stubFamilyApi()
    renderPage('/babies/7/memories', '/babies/:babyId/memories', <BabyMemoriesPage />)
    await screen.findByText('First smile')
    fireEvent.click(screen.getByRole('button', { name: 'Edit milestone' }))
    expect(screen.getByLabelText(/Title/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add media' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'demo-smile.jpg' }))
    expect(screen.getByRole('dialog', { name: 'View photo' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  })

  it('switches to memories and opens a custom memory form', async () => {
    stubFamilyApi()
    renderPage('/babies/7/memories', '/babies/:babyId/memories', <BabyMemoriesPage />)
    await screen.findByRole('heading', { name: 'Demo Baby' })
    fireEvent.click(screen.getByRole('radio', { name: /Memories/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Add memory' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Add your own memory' }))
    expect(screen.getByLabelText(/Title/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  })
})
