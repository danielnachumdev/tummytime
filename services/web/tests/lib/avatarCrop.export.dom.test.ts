import { afterEach, describe, expect, it, vi } from 'vitest'
import { exportCroppedAvatarFile } from '../../src/lib/avatarCrop'

afterEach(() => {
  vi.unstubAllGlobals()
})

function stubOffscreen() {
  class FakeOffscreenCanvas {
    width: number
    height: number
    constructor(width: number, height: number) {
      this.width = width
      this.height = height
    }
    getContext() {
      return { drawImage() {} }
    }
    async convertToBlob() {
      return new Blob(['jpeg'], { type: 'image/jpeg' })
    }
  }
  vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas)
}

describe('exportCroppedAvatarFile', () => {
  it('renders a square JPEG from a canvas source', async () => {
    stubOffscreen()
    const source = document.createElement('canvas')
    source.width = 400
    source.height = 200
    const file = await exportCroppedAvatarFile(source, {
      viewportSize: 100,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      fileName: 'demo.photo.png',
    })
    expect(file.name).toBe('demo.photo.jpg')
    expect(file.type).toBe('image/jpeg')
  })

  it('rejects sources without usable dimensions', async () => {
    stubOffscreen()
    const source = document.createElement('canvas')
    source.width = 0
    source.height = 10
    await expect(
      exportCroppedAvatarFile(source, {
        viewportSize: 100,
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
      }),
    ).rejects.toThrow()
  })

  it('rejects unsupported sources', async () => {
    stubOffscreen()
    await expect(
      exportCroppedAvatarFile({} as CanvasImageSource, {
        viewportSize: 100,
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
      }),
    ).rejects.toThrow()
  })
})
