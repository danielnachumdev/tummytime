import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AlbumMediaViewer } from '../../src/components/AlbumMediaViewer'
import type { AlbumGalleryItem } from '../../src/lib/albumLayout'

function item(id: number, title: string): AlbumGalleryItem {
  return {
    title,
    pageIndex: id,
    slot: {
      kind: 'image',
      mediaId: id,
      milestoneId: id,
      url: `/media/demo-${id}.jpg`,
      previewUrl: `/media/demo-${id}.jpg`,
      contentType: 'image/jpeg',
      filename: `demo-${id}.jpg`,
      width: 100,
      height: 100,
    },
  }
}

describe('AlbumMediaViewer', () => {
  it('moves through album photos with arrows, keys, and swipes', () => {
    const onIndexChange = vi.fn()
    const items = [item(1, 'First smile'), item(2, 'First laugh')]
    const { rerender } = render(
      <AlbumMediaViewer items={items} index={0} onIndexChange={onIndexChange} onClose={vi.fn()} />,
    )

    expect(screen.getByRole('button', { name: 'Previous photo' })).toHaveProperty('disabled', true)
    fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))
    expect(onIndexChange).toHaveBeenCalledWith(1)

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(onIndexChange).toHaveBeenCalledWith(1)

    const viewer = screen.getByRole('dialog')
    fireEvent.pointerDown(viewer, { button: 0, clientX: 180, clientY: 40 })
    fireEvent.pointerUp(viewer, { clientX: 40, clientY: 44 })
    expect(onIndexChange).toHaveBeenLastCalledWith(1)

    rerender(
      <AlbumMediaViewer items={items} index={1} onIndexChange={onIndexChange} onClose={vi.fn()} />,
    )
    fireEvent.pointerDown(screen.getByRole('dialog'), { button: 0, clientX: 40, clientY: 40 })
    fireEvent.pointerUp(screen.getByRole('dialog'), { clientX: 180, clientY: 42 })
    expect(onIndexChange).toHaveBeenLastCalledWith(0)
  })
})
