import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  AVATAR_UPLOAD_MAX_BYTES,
  compressImageIfTooLarge,
} from '../../src/lib/compressImage'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('avatar upload size gate', () => {
  it('caps uploads at 5MB', () => {
    expect(AVATAR_UPLOAD_MAX_BYTES).toBe(5 * 1024 * 1024)
    expect(AVATAR_UPLOAD_MAX_BYTES).toBe(5242880)
  })

  it('returns a file that already fits', async () => {
    const file = new File(['tiny'], 'demo-baby.jpg', { type: 'image/jpeg' })
    await expect(compressImageIfTooLarge(file, 1024)).resolves.toBe(file)
  })
})

describe('compressImageIfTooLarge', () => {
  it('downscales and re-encodes until the blob fits', async () => {
    const close = vi.fn()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 3000, height: 2000, close })),
    )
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
        return new Blob(['jpeg-bytes'], { type: 'image/jpeg' })
      }
    }
    vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas)

    const file = new File([new Uint8Array(2048)], 'portrait.png', { type: 'image/png' })
    const compressed = await compressImageIfTooLarge(file, 1024)
    expect(compressed).not.toBe(file)
    expect(compressed.type).toBe('image/jpeg')
    expect(compressed.name).toBe('portrait.jpg')
    expect(close).toHaveBeenCalled()
  })

  it('throws when every quality pass stays too large', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 800, height: 800, close() {} })),
    )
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
        return new Blob([new Uint8Array(4096)], { type: 'image/jpeg' })
      }
    }
    vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas)

    const file = new File([new Uint8Array(2048)], 'huge.jpg', { type: 'image/jpeg' })
    await expect(compressImageIfTooLarge(file, 100)).rejects.toThrow()
  })
})

