import { describe, expect, it } from 'vitest'
import { mediaPreviewUrl } from '../../src/lib/mediaPreview'

describe('mediaPreviewUrl', () => {
  it('prefers a thumbnail when one exists', () => {
    expect(
      mediaPreviewUrl({ content_url: '/media/full.jpg', thumb_url: '/media/thumb.jpg' }),
    ).toBe('/media/thumb.jpg')
    expect(mediaPreviewUrl({ content_url: '/media/full.jpg', thumb_url: null })).toBe(
      '/media/full.jpg',
    )
  })
})
