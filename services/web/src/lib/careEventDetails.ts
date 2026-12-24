import type { TFunction } from 'i18next'
import type { CareEvent } from '../api'
import type { CareKind, MilkKind, StartSide } from './careKinds'

export type CareDetailDraft = {
  amount: string
  amountUnit: string
  label: string
  detail: string
  milkKind: '' | MilkKind
  startSide: '' | StartSide
}

export const EMPTY_CARE_DETAILS: CareDetailDraft = {
  amount: '',
  amountUnit: '',
  label: '',
  detail: '',
  milkKind: '',
  startSide: '',
}

const AMOUNT_KINDS = new Set<CareKind>(['feed_bottle', 'solids', 'medication', 'temperature'])
const LABEL_KINDS = new Set<CareKind>(['solids', 'medication', 'vaccine'])
const DETAIL_KINDS = new Set<CareKind>(['medication', 'vaccine'])

export function careKindUsesAmount(kind: CareKind): boolean {
  return AMOUNT_KINDS.has(kind)
}

export function careKindUsesLabel(kind: CareKind): boolean {
  return LABEL_KINDS.has(kind)
}

export function careKindUsesDetail(kind: CareKind): boolean {
  return DETAIL_KINDS.has(kind)
}

export function careKindUsesMilk(kind: CareKind): boolean {
  return kind === 'feed_bottle'
}

export function careKindUsesSide(kind: CareKind): boolean {
  return kind === 'feed_left' || kind === 'feed_right'
}

export function draftFromEvent(event: CareEvent): CareDetailDraft {
  return {
    amount: event.amount != null ? String(event.amount) : '',
    amountUnit: event.amount_unit ?? '',
    label: event.label ?? '',
    detail: event.detail ?? '',
    milkKind: event.milk_kind === 'formula' || event.milk_kind === 'expressed' ? event.milk_kind : '',
    startSide: event.start_side === 'left' || event.start_side === 'right' ? event.start_side : '',
  }
}

export function detailsPayload(kind: CareKind, draft: CareDetailDraft) {
  const amount = draft.amount.trim() === '' ? null : Number(draft.amount)
  return {
    amount: careKindUsesAmount(kind) ? amount : null,
    amount_unit: careKindUsesAmount(kind) ? draft.amountUnit.trim() || null : null,
    label: careKindUsesLabel(kind) ? draft.label.trim() || null : null,
    detail: careKindUsesDetail(kind) ? draft.detail.trim() || null : null,
    milk_kind: careKindUsesMilk(kind) && draft.milkKind ? draft.milkKind : null,
    start_side: careKindUsesSide(kind) && draft.startSide ? draft.startSide : null,
  }
}

export function careDetailReady(kind: CareKind, draft: CareDetailDraft): boolean {
  if (careKindUsesLabel(kind) && !draft.label.trim()) return false
  if (!careKindUsesAmount(kind)) return true
  if ((kind === 'temperature' || kind === 'feed_bottle') && !(Number(draft.amount) > 0)) return false
  if (draft.amount.trim() && !(Number(draft.amount) > 0)) return false
  return true
}

export function careDetailParts(event: CareEvent, t: TFunction): string[] {
  const parts: string[] = []
  if (event.label) parts.push(event.label)
  if (event.amount != null) {
    parts.push(event.amount_unit ? `${event.amount} ${event.amount_unit}` : String(event.amount))
  }
  if (event.milk_kind === 'formula') parts.push(t('milkFormula'))
  if (event.milk_kind === 'expressed') parts.push(t('milkExpressed'))
  if (event.start_side === 'left') parts.push(t('startedLeft'))
  if (event.start_side === 'right') parts.push(t('startedRight'))
  if (event.detail) parts.push(event.detail)
  return parts
}
