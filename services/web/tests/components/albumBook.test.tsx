import type { ReactNode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AlbumBook } from '../../src/components/album-book/AlbumBook'
import { AlbumLocaleProvider } from '../../src/components/AlbumLocaleContext'
import type { AlbumCoverPage, AlbumMilestonePage, AlbumPage } from '../../src/lib/albumLayout'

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

function milestone(id: number, title: string, number: number): AlbumMilestonePage {
  return {
    type: 'milestone',
    key: `m-${id}`,
    number,
    milestoneId: id,
    title,
    achievedAt: '2026-02-10',
    ageDays: 26,
    notes: 'Demo milestone',
    layout: 'hero',
    layoutOverridden: false,
    overflow: 0,
    media: [
      {
        kind: 'image',
        mediaId: id,
        milestoneId: id,
        url: `/media/demo-${id}.jpg`,
        previewUrl: `/media/demo-${id}-thumb.jpg`,
        contentType: 'image/jpeg',
        filename: `demo-${id}.jpg`,
        width: 800,
        height: 1000,
      },
    ],
    slots: [
      {
        kind: 'image',
        mediaId: id,
        milestoneId: id,
        url: `/media/demo-${id}.jpg`,
        previewUrl: `/media/demo-${id}-thumb.jpg`,
        contentType: 'image/jpeg',
        filename: `demo-${id}.jpg`,
        width: 800,
        height: 1000,
      },
    ],
  }
}

const pages: AlbumPage[] = [cover, milestone(21, 'First smile', 2), milestone(22, 'First laugh', 3)]

function wrap(ui: ReactNode) {
  return render(
    <MemoryRouter>
      <AlbumLocaleProvider lang="en">{ui}</AlbumLocaleProvider>
    </MemoryRouter>,
  )
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('AlbumBook', () => {
  it('turns pages with controls, keyboard, and swipe', () => {
    const onPageIndexChange = vi.fn()
    wrap(
      <AlbumBook
        pages={pages}
        babyId={7}
        pageIndex={0}
        onPageIndexChange={onPageIndexChange}
        onOpenMedia={vi.fn()}
      />,
    )
    expect(screen.getByRole('region', { name: 'Milestone photo album' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(onPageIndexChange).toHaveBeenCalled()

    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    fireEvent.keyDown(document.body, { key: 'End' })
    fireEvent.keyDown(document.body, { key: 'Home' })
    expect(onPageIndexChange.mock.calls.length).toBeGreaterThan(1)

    const book = document.querySelector('.album-book') as HTMLElement
    fireEvent.touchStart(book, { touches: [{ clientX: 180, clientY: 20 }] })
    fireEvent.touchEnd(book, { changedTouches: [{ clientX: 80, clientY: 22 }] })
    expect(onPageIndexChange.mock.calls.length).toBeGreaterThan(2)
  })

  it('animates a turn when reduced motion is off, then settles', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent() {
        return false
      },
    }))
    vi.useFakeTimers()
    const onPageIndexChange = vi.fn()
    wrap(
      <AlbumBook
        pages={pages}
        babyId={7}
        pageIndex={0}
        onPageIndexChange={onPageIndexChange}
        onOpenMedia={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(document.querySelector('.album-flip-leaf')).toBeTruthy()
    const leaf = document.querySelector('.album-flip-leaf') as HTMLElement
    fireEvent.transitionEnd(leaf, { propertyName: 'transform' })
    expect(document.querySelector('.album-flip-leaf')).toBeNull()
    vi.useRealTimers()
  })

  it('ignores keyboard turns while navigation is paused', () => {
    const onPageIndexChange = vi.fn()
    wrap(
      <AlbumBook
        pages={pages}
        babyId={7}
        pageIndex={1}
        onPageIndexChange={onPageIndexChange}
        onOpenMedia={vi.fn()}
        navigationPaused
      />,
    )
    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    expect(onPageIndexChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }))
    expect(onPageIndexChange).toHaveBeenCalled()
  })
})
