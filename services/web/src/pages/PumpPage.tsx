import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type PumpSession } from '../api'
import { Button } from '../components/Button'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { SelectField, TextField } from '../components/Field'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { Section } from '../components/Section'
import { useToast } from '../components/Toast'
import { useConfirmDialog } from '../hooks/useConfirmDialog'
import {
  datetimeLocalToIso,
  formatDate,
  formatTime,
  parseApiDate,
  toDatetimeLocalValue,
} from '../lib/format'
import { formatDuration } from '../lib/weekSheet'

type Draft = {
  recordedAt: string
  startSide: '' | 'left' | 'right'
  leftMinutes: string
  rightMinutes: string
  leftMl: string
  rightMl: string
  notes: string
}

function emptyDraft(): Draft {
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

function minutesToSeconds(raw: string): number | null {
  const text = raw.trim()
  if (!text) return null
  return Math.max(0, Math.round(Number(text) * 60))
}

function optionalNumber(raw: string): number | null {
  const text = raw.trim()
  if (!text) return null
  return Number(text)
}

export function PumpPage() {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const { confirm, dialog } = useConfirmDialog()
  const [rows, setRows] = useState<PumpSession[] | null>(null)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      setRows(await api.listPumpSessions())
      setError('')
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load])

  function startEdit(row: PumpSession) {
    setEditingId(row.id)
    setDraft({
      recordedAt: toDatetimeLocalValue(parseApiDate(row.recorded_at)),
      startSide: row.start_side === 'left' || row.start_side === 'right' ? row.start_side : '',
      leftMinutes: row.left_duration_seconds != null ? String(row.left_duration_seconds / 60) : '',
      rightMinutes: row.right_duration_seconds != null ? String(row.right_duration_seconds / 60) : '',
      leftMl: row.left_amount_ml != null ? String(row.left_amount_ml) : '',
      rightMl: row.right_amount_ml != null ? String(row.right_amount_ml) : '',
      notes: row.notes ?? '',
    })
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    const body = {
      recorded_at: datetimeLocalToIso(draft.recordedAt),
      start_side: draft.startSide || null,
      left_duration_seconds: minutesToSeconds(draft.leftMinutes),
      right_duration_seconds: minutesToSeconds(draft.rightMinutes),
      left_amount_ml: optionalNumber(draft.leftMl),
      right_amount_ml: optionalNumber(draft.rightMl),
      notes: draft.notes.trim() || null,
    }
    try {
      if (editingId != null) await api.updatePumpSession(editingId, body)
      else await api.createPumpSession(body)
      setEditingId(null)
      setDraft(emptyDraft())
      await load()
      toast({ message: t('pumpSaved') })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setSaving(false)
    }
  }

  async function remove(row: PumpSession) {
    const ok = await confirm({
      title: t('delete'),
      message: t('confirmDeletePump'),
      confirmLabel: t('delete'),
      danger: true,
    })
    if (!ok) return
    try {
      await api.deletePumpSession(row.id)
      if (editingId === row.id) {
        setEditingId(null)
        setDraft(emptyDraft())
      }
      await load()
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }

  if (!rows) return error ? <Notice tone="error">{error}</Notice> : <LoadingState />

  return (
    <>
      {dialog}
      <PageHeader title={t('pumpTitle')} subtitle={t('pumpHint')} />
      {error && <Notice tone="error">{error}</Notice>}
      <Section title={editingId != null ? t('editPump') : t('addPump')}>
        <form className="form" onSubmit={(e) => void onSubmit(e)}>
          <TextField
            label={t('recordedAt')}
            type="datetime-local"
            value={draft.recordedAt}
            onChange={(e) => setDraft({ ...draft, recordedAt: e.target.value })}
            required
          />
          <SelectField
            label={t('startSide')}
            value={draft.startSide}
            onChange={(e) => setDraft({ ...draft, startSide: e.target.value as Draft['startSide'] })}
          >
            <option value="">{t('startSideUnspecified')}</option>
            <option value="left">{t('sideLeft')}</option>
            <option value="right">{t('sideRight')}</option>
          </SelectField>
          <TextField
            label={t('leftMinutes')}
            type="number"
            min="0"
            step="any"
            value={draft.leftMinutes}
            onChange={(e) => setDraft({ ...draft, leftMinutes: e.target.value })}
          />
          <TextField
            label={t('rightMinutes')}
            type="number"
            min="0"
            step="any"
            value={draft.rightMinutes}
            onChange={(e) => setDraft({ ...draft, rightMinutes: e.target.value })}
          />
          <TextField
            label={t('leftMl')}
            type="number"
            min="0"
            step="any"
            value={draft.leftMl}
            onChange={(e) => setDraft({ ...draft, leftMl: e.target.value })}
          />
          <TextField
            label={t('rightMl')}
            type="number"
            min="0"
            step="any"
            value={draft.rightMl}
            onChange={(e) => setDraft({ ...draft, rightMl: e.target.value })}
          />
          <TextField
            label={t('notes')}
            value={draft.notes}
            onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
          />
          <div className="form-actions">
            <Button type="submit" icon="check" disabled={saving}>
              {t('save')}
            </Button>
            {editingId != null && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setEditingId(null)
                  setDraft(emptyDraft())
                }}
              >
                {t('cancel')}
              </Button>
            )}
          </div>
        </form>
      </Section>
      <Section title={t('pumpHistory')}>
        {rows.length === 0 ? (
          <EmptyState icon="drop" title={t('pumpEmpty')} body={t('pumpEmptyHint')} />
        ) : (
          <List label={t('pumpHistory')}>
            {rows.map((row) => {
              const at = parseApiDate(row.recorded_at)
              const meta = [
                `${formatDate(at, i18n.language)} · ${formatTime(at, i18n.language)}`,
                row.total_amount_ml != null ? `${row.total_amount_ml} ml` : null,
                formatDuration(row.total_duration_seconds),
                row.start_side === 'left' ? t('startedLeft') : null,
                row.start_side === 'right' ? t('startedRight') : null,
              ]
                .filter(Boolean)
                .join(' · ')
              return (
                <ListRow
                  key={row.id}
                  icon="drop"
                  title={t('pumpSession')}
                  meta={meta}
                  trailing={
                    <span className="diary-event-actions">
                      <Button
                        variant="ghost"
                        size="sm"
                        icon="edit"
                        iconOnly
                        aria-label={t('edit')}
                        onClick={() => startEdit(row)}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        icon="trash"
                        iconOnly
                        aria-label={t('delete')}
                        onClick={() => void remove(row)}
                      />
                    </span>
                  }
                />
              )
            })}
          </List>
        )}
      </Section>
    </>
  )
}
