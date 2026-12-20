import type { ReactNode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { AlbumSheet } from '../../src/components/AlbumSheet'
import { AlbumLocaleProvider } from '../../src/components/AlbumLocaleContext'
import type { AlbumCoverPage, AlbumMilestonePage } from '../../src/lib/albumLayout'

const cover: AlbumCoverPage = {
  type: 'cover',
  key: 'cover',
  number: 1,
  babyId: 7,
  babyName: 'Demo Baby',
  avatarUrl: null,
  sex: 'female',
  firstDate: '2026-02-10',
  lastDate: '2026-03-01',
  milestoneCount: 2,
}

const milestone: AlbumMilestonePage = {
  type: 'milestone',
  key: 'm-21',
  number: 2,
  milestoneId: 21,
  title: 'First smile',
  achievedAt: '2026-02-10',
  ageDays: 26,
  notes: 'Demo milestone',
  layout: 'hero',
  layoutOverridden: false,
  overflow: 1,
  media: [
    {
      kind: 'image',
      mediaId: 31,
      milestoneId: 21,
      url: '/media/demo-smile.jpg',
      previewUrl: '/media/demo-smile-thumb.jpg',
      contentType: 'image/jpeg',
      filename: 'demo-smile.jpg',
      width: 800,
      height: 1000,
    },
  ],
  slots: [
    {
      kind: 'image',
      mediaId: 31,
      milestoneId: 21,
      url: '/media/demo-smile.jpg',
      previewUrl: '/media/demo-smile-thumb.jpg',
      contentType: 'image/jpeg',
      filename: 'demo-smile.jpg',
      width: 800,
      height: 1000,
    },
  ],
}

function wrap(ui: ReactNode) {
  return render(
    <MemoryRouter>
      <AlbumLocaleProvider lang="en">{ui}</AlbumLocaleProvider>
    </MemoryRouter>,
  )
}

describe('AlbumSheet', () => {
  it('renders a blank facing page and a cover', () => {
    const { rerender } = wrap(
      <AlbumSheet page={null} babyId={7} onOpenMedia={vi.fn()} />,
    )
    expect(document.querySelector('.album-sheet-blank')).toBeTruthy()
    rerender(
      <MemoryRouter>
        <AlbumLocaleProvider lang="en">
          <AlbumSheet page={cover} babyId={7} onOpenMedia={vi.fn()} />
        </AlbumLocaleProvider>
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Demo Baby' })).toBeTruthy()
    expect(screen.getByText('Our moments')).toBeTruthy()
  })

  it('opens milestone media and shows add-photo on an empty slot', () => {
    const onOpenMedia = vi.fn()
    wrap(<AlbumSheet page={milestone} babyId={7} onOpenMedia={onOpenMedia} />)
    expect(screen.getByText('Demo milestone')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /First smile/ }))
    expect(onOpenMedia).toHaveBeenCalled()

    wrap(
      <AlbumSheet
        page={{
          ...milestone,
          overflow: 0,
          notes: null,
          layout: 'empty',
          slots: [{ kind: 'empty', milestoneId: 21 }],
        }}
        babyId={7}
        onOpenMedia={onOpenMedia}
      />,
    )
    expect(screen.getByText('No photo yet')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Add a photo' })).toBeTruthy()
  })
})
