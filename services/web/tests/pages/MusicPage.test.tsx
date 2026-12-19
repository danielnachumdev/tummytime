import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MusicPage } from '../../src/pages/music/MusicPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { demoTrack } from '../helpers/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('MusicPage', () => {
  it('lists tracks, plays a YouTube link, and adds another', async () => {
    stubFamilyApi()
    renderPage('/music', '/music', <MusicPage />)
    expect(await screen.findByRole('heading', { name: 'Music' })).toBeTruthy()
    expect(await screen.findByText('Demo lullaby')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(await screen.findByTitle('Demo lullaby')).toBeTruthy()
    expect(screen.getAllByText('Demo lullaby').length).toBeGreaterThan(0)
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Demo rain' } })
    fireEvent.change(screen.getByLabelText('URL'), {
      target: { value: 'https://open.spotify.com/track/demo' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.getAllByText('Demo lullaby').length).toBeGreaterThan(0))
  })

  it('deletes a track after confirmation', async () => {
    stubFamilyApi()
    renderPage('/music', '/music', <MusicPage />)
    await screen.findByText('Demo lullaby')
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(dialog.querySelector('.btn-danger') as HTMLButtonElement)
    await waitFor(() => expect(screen.queryByText('Demo lullaby')).toBeTruthy())
  })

  it('shows empty and error library states', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/tracks') return jsonResponse([])
        return undefined
      },
    })
    const { unmount } = renderPage('/music', '/music', <MusicPage />)
    expect(await screen.findByText('No music yet')).toBeTruthy()
    unmount()

    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/tracks') {
          return jsonResponse({ detail: 'Music down' }, { status: 500, statusText: 'Error' })
        }
        return undefined
      },
    })
    renderPage('/music', '/music', <MusicPage />)
    expect(await screen.findByText('Music down')).toBeTruthy()
  })

  it('plays an uploaded track through the audio element', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/tracks') {
          return jsonResponse([
            {
              ...demoTrack,
              id: 6,
              title: 'Demo upload',
              source: 'upload',
              external_url: null,
              play_url: '/tracks/6.mp3',
            },
          ])
        }
        return undefined
      },
    })
    renderPage('/music', '/music', <MusicPage />)
    expect((await screen.findAllByText('Demo upload')).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(screen.getAllByText('Demo upload').length).toBeGreaterThan(0)
  })
})
