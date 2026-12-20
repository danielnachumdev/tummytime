import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BabyExercisesPage } from '../../src/pages/BabyExercisesPage'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { renderPage } from '../helpers/render'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('BabyExercisesPage', () => {
  it('shows the age-matched infographic cards', async () => {
    stubFamilyApi()
    renderPage('/babies/7/exercises', '/babies/:babyId/exercises', <BabyExercisesPage />)
    expect(await screen.findByRole('heading', { name: 'Exercises' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Supervised tummy time' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Bicycle legs' })).toBeTruthy()
    expect(document.querySelectorAll('.exercise-figure').length).toBe(4)
  })

  it('lets a parent browse another age band', async () => {
    stubFamilyApi()
    renderPage('/babies/7/exercises', '/babies/:babyId/exercises', <BabyExercisesPage />)
    await screen.findByRole('heading', { name: 'Exercises' })
    fireEvent.click(screen.getByRole('tab', { name: '12–18 months' }))
    expect(screen.getByRole('heading', { name: 'Supported walking' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Supervised tummy time' })).toBeNull()
  })

  it('renders an infographic for every age band', async () => {
    stubFamilyApi()
    renderPage('/babies/7/exercises', '/babies/:babyId/exercises', <BabyExercisesPage />)
    await screen.findByRole('heading', { name: 'Exercises' })
    for (const band of [
      '0–3 months',
      '3–6 months',
      '6–9 months',
      '9–12 months',
      '12–18 months',
      '18–24 months',
      '24+ months',
    ]) {
      fireEvent.click(screen.getByRole('tab', { name: band }))
      expect(document.querySelectorAll('.exercise-figure').length).toBe(4)
    }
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
    renderPage('/babies/7/exercises', '/babies/:babyId/exercises', <BabyExercisesPage />)
    expect(await screen.findByText('No baby')).toBeTruthy()
  })
})
