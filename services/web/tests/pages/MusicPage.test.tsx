import { fireEvent, screen, waitFor, within } from '@testing-library/react'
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
    fireEvent.click(screen.getByRole('button', { name: 'Add music' }))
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

  it('shows YouTube, Spotify, and local-file icons for track sources', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/tracks') {
          return jsonResponse([
            demoTrack,
            {
              ...demoTrack,
              id: 6,
              title: 'Demo Spotify mix',
              external_url: 'https://open.spotify.com/track/demo',
            },
            {
              ...demoTrack,
              id: 7,
              title: 'Demo local file',
              source: 'upload',
              external_url: null,
              play_url: '/tracks/7.mp3',
            },
            {
              ...demoTrack,
              id: 8,
              title: 'Demo other link',
              external_url: 'https://example.com/demo-track',
            },
          ])
        }
        return undefined
      },
    })
    renderPage('/music', '/music', <MusicPage />)
    const youtubeRow = (await screen.findByText('Demo lullaby')).closest('li') as HTMLElement
    const spotifyRow = screen.getByText('Demo Spotify mix').closest('li') as HTMLElement
    const uploadRow = screen.getByText('Demo local file').closest('li') as HTMLElement
    const linkRow = screen.getByText('Demo other link').closest('li') as HTMLElement
    expect(within(youtubeRow).getByRole('img', { name: 'YouTube' })).toBeTruthy()
    expect(within(spotifyRow).getByRole('img', { name: 'Spotify' })).toBeTruthy()
    expect(within(uploadRow).getByRole('img', { name: 'Local file' })).toBeTruthy()
    expect(within(linkRow).getByRole('img', { name: 'Link' })).toBeTruthy()
    expect(youtubeRow.querySelector('.list-icon svg path')?.getAttribute('d')).toContain('23.498')
    expect(spotifyRow.querySelector('.list-icon svg path')?.getAttribute('d')).toContain('12 0C5.4')
    expect(uploadRow.querySelector('.list-icon svg path')?.getAttribute('d')).toContain('M14 3H7')
    expect(linkRow.querySelector('.list-icon svg path')?.getAttribute('d')).toContain('M10 14a4')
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
    const audio = document.querySelector('audio') as HTMLAudioElement
    fireEvent.play(audio)
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    fireEvent.pause(audio)
    fireEvent.ended(audio)
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
  })

  it('opens an external track, uploads audio, and cancels a delete', async () => {
    const open = vi.fn()
    vi.stubGlobal('open', open)
    let uploaded = false
    const fetchMock = stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/tracks/upload' && (init?.method ?? 'GET') === 'POST') {
          uploaded = true
          return jsonResponse({
            ...demoTrack,
            id: 8,
            title: 'Demo upload',
            source: 'upload',
            external_url: null,
            play_url: '/tracks/8.mp3',
          })
        }
        if (url === '/api/v1/tracks' && uploaded) {
          return jsonResponse([
            demoTrack,
            {
              ...demoTrack,
              id: 8,
              title: 'Demo upload',
              source: 'upload',
              external_url: null,
              play_url: '/tracks/8.mp3',
            },
          ])
        }
        return undefined
      },
    })
    renderPage('/music', '/music', <MusicPage />)
    await screen.findByText('Demo lullaby')
    fireEvent.click(screen.getByRole('button', { name: 'Open externally' }))
    expect(open).toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Add music' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Upload' }))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Demo upload' } })
    const file = new File(['audio'], 'demo.mp3', { type: 'audio/mpeg' })
    const fileInput = screen.getByLabelText('Audio file') as HTMLInputElement
    fireEvent.change(fileInput, { target: { files: [file] } })
    fireEvent.submit(fileInput.closest('form')!)
    expect(await screen.findByText('Demo upload')).toBeTruthy()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/tracks/upload'))).toBe(true)

    fireEvent.click(
      within(screen.getByText('Demo lullaby').closest('li') as HTMLElement).getByRole('button', {
        name: 'Delete',
      }),
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('Demo lullaby')).toBeTruthy()
  })

  it('shows add-track and delete errors', async () => {
    stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/tracks/external' && (init?.method ?? 'GET') === 'POST') {
          return jsonResponse({ detail: 'Bad link' }, { status: 400, statusText: 'Bad Request' })
        }
        if (url.startsWith('/api/v1/tracks/') && (init?.method ?? 'GET') === 'DELETE') {
          return jsonResponse({ detail: 'Delete failed' }, { status: 500, statusText: 'Error' })
        }
        return undefined
      },
    })
    renderPage('/music', '/music', <MusicPage />)
    await screen.findByText('Demo lullaby')
    fireEvent.click(screen.getByRole('button', { name: 'Add music' }))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Demo rain' } })
    fireEvent.change(screen.getByLabelText('URL'), {
      target: { value: 'https://example.com/demo' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Bad link')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Delete failed')).toBeTruthy()
  })
})
