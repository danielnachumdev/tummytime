import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AlbumMediaViewer } from '../../src/components/AlbumMediaViewer'
import type { AlbumGalleryItem } from '../../src/lib/albumLayout'

function item(id: number, title: string, kind: AlbumGalleryItem['slot']['kind'] = 'image'): AlbumGalleryItem {
  return {
    title,
    pageIndex: id,
    slot: {
      kind,
      mediaId: id,
      milestoneId: id,
      url: `/media/demo-${id}.jpg`,
      previewUrl: `/media/demo-${id}.jpg`,
      contentType: kind === 'video' ? 'video/mp4' : 'image/jpeg',
      filename: `demo-${id}.jpg`,
      width: 100,
      height: 100,
    },
  }
}

function photoTransform() {
  return (screen.getByRole('img') as HTMLImageElement).style.transform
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
    fireEvent.pointerDown(viewer, { button: 0, clientX: 180, clientY: 40, pointerId: 1 })
    fireEvent.pointerUp(viewer, { clientX: 40, clientY: 44, pointerId: 1 })
    expect(onIndexChange).toHaveBeenLastCalledWith(1)

    rerender(
      <AlbumMediaViewer items={items} index={1} onIndexChange={onIndexChange} onClose={vi.fn()} />,
    )
    fireEvent.pointerDown(screen.getByRole('dialog'), { button: 0, clientX: 40, clientY: 40, pointerId: 1 })
    fireEvent.pointerUp(screen.getByRole('dialog'), { clientX: 180, clientY: 42, pointerId: 1 })
    expect(onIndexChange).toHaveBeenLastCalledWith(0)
  })

  it('zooms a photo with magnifying-glass buttons and keyboard', () => {
    const items = [item(1, 'First smile'), item(2, 'First laugh')]
    const { rerender } = render(
      <AlbumMediaViewer items={items} index={0} onIndexChange={vi.fn()} onClose={vi.fn()} />,
    )

    expect(screen.getByRole('button', { name: 'Zoom out' })).toHaveProperty('disabled', true)
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(photoTransform()).toContain('scale(1.5)')
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }))
    expect(photoTransform()).toContain('scale(1)')

    fireEvent.keyDown(window, { key: '+' })
    expect(photoTransform()).toContain('scale(1.5)')
    fireEvent.keyDown(window, { key: '-' })
    expect(photoTransform()).toContain('scale(1)')

    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    rerender(
      <AlbumMediaViewer items={items} index={1} onIndexChange={vi.fn()} onClose={vi.fn()} />,
    )
    expect(photoTransform()).toContain('scale(1)')
  })

  it('pinches a photo to zoom and pans while enlarged', () => {
    const onIndexChange = vi.fn()
    render(
      <AlbumMediaViewer
        items={[item(1, 'First smile'), item(2, 'First laugh')]}
        index={0}
        onIndexChange={onIndexChange}
        onClose={vi.fn()}
      />,
    )
    const viewer = screen.getByRole('dialog')
    fireEvent.pointerDown(viewer, { pointerId: 1, pointerType: 'touch', clientX: 40, clientY: 40 })
    fireEvent.pointerDown(viewer, { pointerId: 2, pointerType: 'touch', clientX: 80, clientY: 40 })
    fireEvent.pointerMove(viewer, { pointerId: 1, pointerType: 'touch', clientX: 20, clientY: 40 })
    fireEvent.pointerMove(viewer, { pointerId: 2, pointerType: 'touch', clientX: 120, clientY: 40 })
    expect(photoTransform()).toContain('scale(2.5)')

    fireEvent.pointerUp(viewer, { pointerId: 2, pointerType: 'touch', clientX: 120, clientY: 40 })
    fireEvent.pointerMove(viewer, { pointerId: 1, pointerType: 'touch', clientX: 50, clientY: 70 })
    expect(photoTransform()).toMatch(/translate\(/)
    fireEvent.pointerUp(viewer, { pointerId: 1, pointerType: 'touch', clientX: 50, clientY: 70 })
    expect(onIndexChange).not.toHaveBeenCalled()
  })

  it('keeps the viewer open after panning a zoomed photo', () => {
    const onClose = vi.fn()
    render(
      <AlbumMediaViewer
        items={[item(1, 'First smile')]}
        index={0}
        onIndexChange={vi.fn()}
        onClose={onClose}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    const viewer = screen.getByRole('dialog')
    const photo = screen.getByRole('img')
    fireEvent.pointerDown(photo, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 40, clientY: 40 })
    fireEvent.pointerMove(viewer, { pointerId: 1, pointerType: 'mouse', clientX: 40, clientY: 8 })
    fireEvent.pointerUp(viewer, { pointerId: 1, pointerType: 'mouse', clientX: 40, clientY: 8 })
    fireEvent.click(viewer)
    expect(onClose).not.toHaveBeenCalled()
    expect(photoTransform()).toMatch(/translate\(/)
  })

  it('closes when the backdrop is clicked', () => {
    const onClose = vi.fn()
    render(
      <AlbumMediaViewer
        items={[item(1, 'First smile')]}
        index={0}
        onIndexChange={vi.fn()}
        onClose={onClose}
      />,
    )
    const viewer = screen.getByRole('dialog')
    const stage = viewer.querySelector('.album-viewer-stage')
    expect(stage).toBeTruthy()
    fireEvent.pointerDown(stage!, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 4, clientY: 4 })
    fireEvent.pointerUp(stage!, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 4, clientY: 4 })
    fireEvent.click(stage!)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('hides zoom controls for video', () => {
    render(
      <AlbumMediaViewer
        items={[item(3, 'First steps', 'video')]}
        index={0}
        onIndexChange={vi.fn()}
        onClose={vi.fn()}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Zoom in' })).toBeNull()
    expect(screen.queryByRole('img')).toBeNull()
  })
})
