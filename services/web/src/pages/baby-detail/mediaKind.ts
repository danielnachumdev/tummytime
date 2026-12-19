export function mediaKind(contentType: string): 'image' | 'video' | 'audio' | 'other' {
  if (contentType.startsWith('image/')) return 'image'
  if (contentType.startsWith('video/')) return 'video'
  if (contentType.startsWith('audio/')) return 'audio'
  return 'other'
}
