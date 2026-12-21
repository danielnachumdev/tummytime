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
import { datetimeLocalToIso, formatDate, formatTime, parseApiDate } from '../lib/format'
import {
  draftFromPump,
  emptyPumpDraft,
  pumpDraftError,
  pumpDraftPayload,
  type PumpDraft,
} from '../lib/pumpDraft'
import { formatDuration } from '../lib/weekSheet'

export function PumpPage() {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const { confirm, dialog } = useConfirmDialog()
  const [rows, setRows] = useState<PumpSession[] | null>(null)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<PumpDraft>(emptyPumpDraft)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const draftIssue = pumpDraftError(draft)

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
    setDraft(draftFromPump(row))
    setError('')
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const issue = pumpDraftError(draft)
    if (issue === 'invalid') {
      setError(t('pumpInvalidNumber'))
      return
    }
    if (issue === 'empty') {
      setError(t('pumpNeedDetails'))
      return
    }
    setSaving(true)
    try {
      const body = {
        recorded_at: datetimeLocalToIso(draft.recordedAt),
        ...pumpDraftPayload(draft),
      }
      if (editingId != null) await api.updatePumpSession(editingId, body)
      else await api.createPumpSession(body)
      setEditingId(null)
      setDraft(emptyPumpDraft())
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
        setDraft(emptyPumpDraft())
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
      <PageHeader title={t('pumpTitle')} subtitle={t('pumpHint')} backTo="/" />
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
            onChange={(e) => setDraft({ ...draft, startSide: e.target.value as PumpDraft['startSide'] })}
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
            <Button type="submit" icon="check" busy={saving} disabled={draftIssue != null}>
              {t('save')}
            </Button>
            {editingId != null && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setEditingId(null)
                  setDraft(emptyPumpDraft())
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
                row.total_amount_ml != null ? t('pumpAmountMl', { n: row.total_amount_ml }) : null,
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
                >
                  {row.notes}
                </ListRow>
              )
            })}
          </List>
        )}
      </Section>
    </>
  )
}
