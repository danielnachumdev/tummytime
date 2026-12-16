import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type CareEvent } from '../api'
import { useRouteBaby } from '../babies'
import { Button, ButtonLink } from '../components/Button'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { PageHeader } from '../components/PageHeader'
import { careKindMeta } from '../lib/careKinds'
import { formatDate } from '../lib/format'
import { buildWeekSheet, formatDuration } from '../lib/weekSheet'
import './BabyWeekSheetPage.css'

function formatTime(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(
      new Date(iso),
    )
  } catch {
    return iso
  }
}

export function BabyWeekSheetPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t, i18n } = useTranslation()
  useRouteBaby(id)
  const lang = i18n.language
  const [baby, setBaby] = useState<Baby | null>(null)
  const [events, setEvents] = useState<CareEvent[]>([])
  const [error, setError] = useState('')
  const generatedAt = useMemo(() => new Date(), [])

  useEffect(() => {
    let cancelled = false
    Promise.all([api.getBaby(id), api.listEvents(id, 500)])
      .then(([b, ev]) => {
        if (cancelled) return
        setBaby(b)
        setEvents(ev)
        setError('')
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, t('genericError')))
      })
    return () => {
      cancelled = true
    }
  }, [id, t])

  const groups = useMemo(() => buildWeekSheet(events, 7, generatedAt), [events, generatedAt])
  const total = groups.reduce((n, g) => n + g.events.length, 0)

  if (error) {
    return (
      <>
        <PageHeader eyebrow={t('weekSheetEyebrow')} title={t('weekSheetTitle')} />
        <Notice tone="error">{error}</Notice>
      </>
    )
  }
  if (!baby) return <LoadingState />

  return (
    <div className="week-sheet">
      <PageHeader
        eyebrow={t('weekSheetEyebrow')}
        title={t('weekSheetTitle')}
        subtitle={baby.name}
        actions={
          <>
            <Button
              className="week-sheet-print-btn"
              variant="primary"
              size="sm"
              icon="download"
              onClick={() => window.print()}
            >
              {t('weekSheetPrint')}
            </Button>
            <ButtonLink
              className="week-sheet-print-btn"
              to={`/babies/${id}/log`}
              variant="secondary"
              size="sm"
              icon="arrowLeft"
            >
              {t('back')}
            </ButtonLink>
          </>
        }
      />

      <div className="week-sheet-doc">
        <header className="week-sheet-doc-header">
          <h1>{t('weekSheetDocTitle', { name: baby.name })}</h1>
          <p>
            {t('weekSheetDocRange', {
              from: formatDate(groups[0]?.dayKey ?? generatedAt.toISOString(), lang),
              to: formatDate(groups[groups.length - 1]?.dayKey ?? generatedAt.toISOString(), lang),
            })}
          </p>
        </header>

        {total === 0 ? (
          <EmptyState icon="clock" title={t('weekSheetEmptyTitle')} body={t('weekSheetEmptyBody')} />
        ) : (
          groups.map((group) => (
            <section key={group.dayKey} className="week-sheet-day">
              <h2>{formatDate(group.dayKey, lang)}</h2>
              {group.events.length === 0 ? (
                <p className="week-sheet-empty-day">{t('weekSheetNoEvents')}</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>{t('weekSheetColTime')}</th>
                      <th>{t('weekSheetColKind')}</th>
                      <th>{t('weekSheetColDuration')}</th>
                      <th>{t('weekSheetColBy')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.events.map((e) => {
                      const meta = careKindMeta(e.kind)
                      const dur = formatDuration(e.duration_seconds)
                      return (
                        <tr key={e.id}>
                          <td>{formatTime(e.recorded_at, lang)}</td>
                          <td>{meta ? t(meta.labelKey) : e.kind}</td>
                          <td>{dur ?? '—'}</td>
                          <td>{e.reporter_display_name || '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </section>
          ))
        )}

        <footer className="week-sheet-footer">
          {t('weekSheetGenerated', { when: formatDate(generatedAt.toISOString(), lang) })}
        </footer>
      </div>
    </div>
  )
}
