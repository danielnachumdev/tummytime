import { mediaPreviewUrl } from './mediaPreview'

/** Achieved milestones only, chronological firsts reel. */

export type FirstsMediaLike = {
  content_type: string
  content_url: string
  thumb_url?: string | null
}

export type FirstsMilestoneLike = {
  id: number
  title: string
  achieved_at: string | null
  media: FirstsMediaLike[]
}

export type FirstsSlide = {
  id: number
  title: string
  achieved_at: string
  imageUrl: string | null
}

export function buildFirstsSlides(milestones: FirstsMilestoneLike[]): FirstsSlide[] {
  const achieved = milestones.filter((m) => m.achieved_at != null) as Array<
    FirstsMilestoneLike & { achieved_at: string }
  >
  achieved.sort((a, b) => {
    if (a.achieved_at === b.achieved_at) return a.id - b.id
    return a.achieved_at < b.achieved_at ? -1 : 1
  })
  return achieved.map((m) => {
    const image = m.media.find((x) => x.content_type.startsWith('image/'))
    return {
      id: m.id,
      title: m.title,
      achieved_at: m.achieved_at,
      imageUrl: image
        ? mediaPreviewUrl({ content_url: image.content_url, thumb_url: image.thumb_url ?? null })
        : null,
    }
  })
}
