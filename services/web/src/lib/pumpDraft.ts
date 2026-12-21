import type { PumpSession, PumpSessionInput } from '../api'
import { parseApiDate, toDatetimeLocalValue } from './format'

export type PumpDraft = {
  recordedAt: string
  startSide: '' | 'left' | 'right'
  leftMinutes: string
  rightMinutes: string
  leftMl: string
  rightMl: string
  notes: string
}

export function emptyPumpDraft(): PumpDraft {
  return {
    recordedAt: toDatetimeLocalValue(),
    startSide: '',
    leftMinutes: '',
    rightMinutes: '',
    leftMl: '',
    rightMl: '',
    notes: '',
  }
}

export function draftFromPump(row: PumpSession): PumpDraft {
  return {
    recordedAt: toDatetimeLocalValue(parseApiDate(row.recorded_at)),
    startSide: row.start_side === 'left' || row.start_side === 'right' ? row.start_side : '',
    leftMinutes: row.left_duration_seconds != null ? String(row.left_duration_seconds / 60) : '',
    rightMinutes: row.right_duration_seconds != null ? String(row.right_duration_seconds / 60) : '',
    leftMl: row.left_amount_ml != null ? String(row.left_amount_ml) : '',
    rightMl: row.right_amount_ml != null ? String(row.right_amount_ml) : '',
    notes: row.notes ?? '',
  }
}

export function pumpDraftError(draft: PumpDraft): 'invalid' | 'empty' | null {
  const values = [
    parseMinutes(draft.leftMinutes),
    parseMinutes(draft.rightMinutes),
    parseAmount(draft.leftMl),
    parseAmount(draft.rightMl),
  ]
  if (values.some((value) => value === 'invalid')) return 'invalid'
  const hasValue = values.some((value) => typeof value === 'number') || Boolean(draft.notes.trim())
  return hasValue ? null : 'empty'
}

export function pumpDraftPayload(draft: PumpDraft): PumpSessionInput {
  return {
    start_side: draft.startSide || null,
    left_duration_seconds: minutesToSeconds(draft.leftMinutes),
    right_duration_seconds: minutesToSeconds(draft.rightMinutes),
    left_amount_ml: numberOrNull(parseAmount(draft.leftMl)),
    right_amount_ml: numberOrNull(parseAmount(draft.rightMl)),
    notes: draft.notes.trim() || null,
  }
}

function parseMinutes(raw: string): number | null | 'invalid' {
  const text = raw.trim()
  if (!text) return null
  const value = Number(text)
  if (!Number.isFinite(value) || value < 0) return 'invalid'
  return value
}

function parseAmount(raw: string): number | null | 'invalid' {
  return parseMinutes(raw)
}

function minutesToSeconds(raw: string): number | null {
  const minutes = numberOrNull(parseMinutes(raw))
  return minutes == null ? null : Math.round(minutes * 60)
}

function numberOrNull(value: number | null | 'invalid'): number | null {
  return typeof value === 'number' ? value : null
}
