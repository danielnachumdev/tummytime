import type { IconName } from '../components/Icon'

export type CareKind =
  | 'pee'
  | 'poop'
  | 'diaper_dry'
  | 'feed_left'
  | 'feed_right'
  | 'feed_bottle'
  | 'solids'
  | 'sleep'
  | 'wakeup'
  | 'tummytime'
  | 'bath'
  | 'temperature'
  | 'medication'
  | 'vaccine'

export type MilkKind = 'formula' | 'expressed'
export type StartSide = 'left' | 'right'

export type CareKindMeta = {
  kind: CareKind
  labelKey: string
  icon: IconName
  tone: string
  side?: 'left' | 'right'
  /** Quick-log starts a shared timer instead of creating an event immediately. */
  startsTimer?: boolean
  /** One-tap quick log. Other kinds open the detail form. */
  quick?: boolean
}

export const CARE_KINDS: CareKindMeta[] = [
  { kind: 'feed_left', labelKey: 'feedLeft', icon: 'breastLeft', tone: 'feed-left', side: 'left', startsTimer: true, quick: true },
  { kind: 'feed_right', labelKey: 'feedRight', icon: 'breastRight', tone: 'feed-right', side: 'right', startsTimer: true, quick: true },
  { kind: 'feed_bottle', labelKey: 'feedBottle', icon: 'bottle', tone: 'feed-bottle', quick: true },
  { kind: 'pee', labelKey: 'pee', icon: 'drop', tone: 'pee', quick: true },
  { kind: 'poop', labelKey: 'poop', icon: 'poop', tone: 'poop', quick: true },
  { kind: 'diaper_dry', labelKey: 'diaperDry', icon: 'diaper', tone: 'diaper-dry' },
  { kind: 'solids', labelKey: 'solids', icon: 'sprout', tone: 'solids' },
  { kind: 'sleep', labelKey: 'sleep', icon: 'moon', tone: 'sleep', startsTimer: true, quick: true },
  { kind: 'wakeup', labelKey: 'wakeup', icon: 'sun', tone: 'wakeup', quick: true },
  { kind: 'tummytime', labelKey: 'tummytime', icon: 'baby', tone: 'tummytime', startsTimer: true, quick: true },
  { kind: 'bath', labelKey: 'bath', icon: 'drop', tone: 'bath' },
  { kind: 'temperature', labelKey: 'temperature', icon: 'sun', tone: 'temperature' },
  { kind: 'medication', labelKey: 'medication', icon: 'plus', tone: 'medication' },
  { kind: 'vaccine', labelKey: 'vaccine', icon: 'check', tone: 'vaccine' },
]

export const QUICK_LOG_KINDS = CARE_KINDS.filter((row) => row.quick)

/** Tiles families already had before quick actions became configurable. */
export const DEFAULT_QUICK_ACTIONS: CareKind[] = QUICK_LOG_KINDS.map((row) => row.kind)

const DETAIL_FIRST_KINDS = new Set<CareKind>(['solids', 'temperature', 'medication', 'vaccine'])

export function careKindMeta(kind: string): CareKindMeta | undefined {
  return CARE_KINDS.find((k) => k.kind === kind)
}

export function isCareKind(value: string): value is CareKind {
  return CARE_KINDS.some((k) => k.kind === value)
}

export function isQuickLogKind(value: string): value is CareKind {
  return QUICK_LOG_KINDS.some((k) => k.kind === value)
}

/** Kinds that cannot be saved from a single tap without the detail form. */
export function careKindNeedsDetails(kind: CareKind): boolean {
  return DETAIL_FIRST_KINDS.has(kind)
}

export function isFeedKind(kind: CareKind): kind is 'feed_left' | 'feed_right' | 'feed_bottle' {
  return kind === 'feed_left' || kind === 'feed_right' || kind === 'feed_bottle'
}

export function isNursingKind(kind: CareKind): kind is 'feed_left' | 'feed_right' {
  return kind === 'feed_left' || kind === 'feed_right'
}

export function enabledQuickKinds(enabled: readonly string[]): CareKindMeta[] {
  const wanted = new Set(enabled)
  return CARE_KINDS.filter((row) => wanted.has(row.kind))
}
