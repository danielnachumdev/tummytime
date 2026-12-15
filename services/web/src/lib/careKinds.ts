import type { IconName } from '../components/Icon'

export type CareKind = 'pee' | 'poop' | 'feed_left' | 'feed_right' | 'feed_bottle' | 'sleep'

export type CareKindMeta = {
  kind: CareKind
  labelKey: string
  icon: IconName
  tone: string
  side?: 'left' | 'right'
}

export const CARE_KINDS: CareKindMeta[] = [
  { kind: 'feed_left', labelKey: 'feedLeft', icon: 'breastLeft', tone: 'feed-left', side: 'left' },
  { kind: 'feed_right', labelKey: 'feedRight', icon: 'breastRight', tone: 'feed-right', side: 'right' },
  { kind: 'feed_bottle', labelKey: 'feedBottle', icon: 'bottle', tone: 'feed-bottle' },
  { kind: 'pee', labelKey: 'pee', icon: 'drop', tone: 'pee' },
  { kind: 'poop', labelKey: 'poop', icon: 'poop', tone: 'poop' },
  { kind: 'sleep', labelKey: 'sleep', icon: 'moon', tone: 'sleep' },
]

export function careKindMeta(kind: string): CareKindMeta | undefined {
  return CARE_KINDS.find((k) => k.kind === kind)
}

export function isCareKind(value: string): value is CareKind {
  return CARE_KINDS.some((k) => k.kind === value)
}
