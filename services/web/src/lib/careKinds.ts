import type { IconName } from '../components/Icon'

export type CareKind = 'pee' | 'poop' | 'feed_left' | 'feed_right'

export type CareKindMeta = {
  kind: CareKind
  labelKey: string
  icon: IconName
  tone: string
}

export const CARE_KINDS: CareKindMeta[] = [
  { kind: 'feed_left', labelKey: 'feedLeft', icon: 'heart', tone: 'feed-left' },
  { kind: 'feed_right', labelKey: 'feedRight', icon: 'heart', tone: 'feed-right' },
  { kind: 'pee', labelKey: 'pee', icon: 'drop', tone: 'pee' },
  { kind: 'poop', labelKey: 'poop', icon: 'diaper', tone: 'poop' },
]

export function careKindMeta(kind: string): CareKindMeta | undefined {
  return CARE_KINDS.find((k) => k.kind === kind)
}
