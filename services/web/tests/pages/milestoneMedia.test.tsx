import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useRef } from 'react'
import { MilestoneMediaGallery } from '../../src/pages/baby-detail/MilestoneMediaGallery'
import { MilestoneMediaLightbox } from '../../src/pages/baby-detail/MilestoneMediaLightbox'
import { MilestoneMediaUploadBar } from '../../src/pages/baby-detail/MilestoneMediaUploadBar'
import { AppProviders } from '../helpers/render'
import { stubFamilyApi } from '../helpers/apiRouter'
import { demoMilestone } from '../helpers/fixtures'
import type { MilestoneMedia } from '../../src/api'

afterEach(() => {
  vi.unstubAllGlobals()
})

const photo: MilestoneMedia = demoMilestone.media[0]!

function UploadProbe({
  upload,
}: {
  upload: { index: number; total: number; phase: 'preparing' | 'uploading'; ratio: number | null } | null
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <MilestoneMediaUploadBar
      inputRef={inputRef}
      busy={Boolean(upload)}
      upload={upload}
      onPick={vi.fn()}
    />
  )
}

describe('milestone media', () => {
  it('opens and closes the photo lightbox', () => {
    const onClose = vi.fn()
    render(
      <AppProviders>
        <MilestoneMediaLightbox preview={photo} onClose={onClose} />
      </AppProviders>,
    )
    expect(screen.getByRole('dialog', { name: 'View photo' })).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose.mock.calls.length).toBeGreaterThan(1)
    fireEvent.click(screen.getByRole('dialog'))
    expect(onClose.mock.calls.length).toBeGreaterThan(2)
  })

  it('shows attach and uploading states', () => {
    const { rerender } = render(
      <AppProviders>
        <UploadProbe upload={null} />
      </AppProviders>,
    )
    expect(screen.getByRole('button', { name: 'Add media' })).toBeTruthy()
    rerender(
      <AppProviders>
        <UploadProbe upload={{ index: 0, total: 2, phase: 'preparing', ratio: null }} />
      </AppProviders>,
    )
    expect(screen.getByRole('status')).toBeTruthy()
    expect(screen.getByText(/Preparing/)).toBeTruthy()
    rerender(
      <AppProviders>
        <UploadProbe upload={{ index: 1, total: 2, phase: 'uploading', ratio: 0.4 }} />
      </AppProviders>,
    )
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('70')
  })

  it('previews, reorders, and excludes album media while editing', async () => {
    stubFamilyApi()
    const onChanged = vi.fn(async () => {})
    const second: MilestoneMedia = {
      ...photo,
      id: 32,
      original_filename: 'demo-wave.jpg',
      sort_index: 1,
      include_in_album: false,
    }
    render(
      <AppProviders>
        <MilestoneMediaGallery
          babyId={7}
          milestone={{ ...demoMilestone, media: [photo, second] }}
          onChanged={onChanged}
          editMode
        />
      </AppProviders>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'demo-smile.jpg' }))
    expect(screen.getByRole('dialog', { name: 'View photo' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Move later' })[0]!)
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: 'Keep internal only (hide from album)' }))
    await waitFor(() => expect(onChanged.mock.calls.length).toBeGreaterThan(1))
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove media' })[0]!)
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(dialog.querySelector('.btn-danger') as HTMLButtonElement)
    await waitFor(() => expect(onChanged.mock.calls.length).toBeGreaterThan(2))
  })
})
