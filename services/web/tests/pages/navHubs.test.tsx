import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ActivitiesPage } from '../../src/pages/ActivitiesPage'
import { BabyMemoriesPage } from '../../src/pages/BabyMemoriesPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('navigation hubs', () => {
  it('lists activities destinations and the age tip', async () => {
    stubFamilyApi()
    renderPage('/activities', '/activities', <ActivitiesPage />)
    expect(await screen.findByRole('heading', { name: 'Activities' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Daily plan/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Exercises/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Music/ })).toBeTruthy()
    expect(await screen.findByText('Demo tummy tip')).toBeTruthy()
  })

  it('shows an empty activities state when the family has no baby', async () => {
    stubFamilyApi({ babies: [] })
    renderPage('/activities', '/activities', <ActivitiesPage />)
    expect(await screen.findByText('No babies yet')).toBeTruthy()
  })

  it('shows a tip empty state when today tip fails', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url.includes('/tips/today')) {
          return jsonResponse({ detail: 'No tip' }, { status: 404, statusText: 'Not Found' })
        }
        return undefined
      },
    })
    renderPage('/activities', '/activities', <ActivitiesPage />)
    expect(await screen.findByText('No tips right now')).toBeTruthy()
  })

  it('lists memories destinations and the milestone timeline', async () => {
    stubFamilyApi()
    renderPage('/babies/7/memories', '/babies/:babyId/memories', <BabyMemoriesPage />)
    expect(await screen.findByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Album' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Firsts' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Wrapped' })).toBeTruthy()
    expect(screen.getByText('First smile')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back' })).toHaveProperty(
      'href',
      expect.stringContaining('/babies/7'),
    )
  })

  it('shows a memories load error', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/babies/7') {
          return jsonResponse({ detail: 'No baby' }, { status: 404, statusText: 'Not Found' })
        }
        return undefined
      },
    })
    renderPage('/babies/7/memories', '/babies/:babyId/memories', <BabyMemoriesPage />)
    expect(await screen.findByText('No baby')).toBeTruthy()
  })
})
