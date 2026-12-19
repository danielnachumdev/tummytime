import type { MilestoneMedia } from '../api'

/** Grid/list preview URL: thumb when present, else full content. */
export function mediaPreviewUrl(media: Pick<MilestoneMedia, 'content_url' | 'thumb_url'>): string {
  return media.thumb_url || media.content_url
}
