import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type RoutineItem, type RoutineToday } from '../api'
import { useRouteBaby } from '../babies'
import { BabyAvatar } from '../components/BabyAvatar'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/PageHeader'
import { BabyNameLabel } from '../components/BabyNameLabel'
import { displayBabyName } from '../lib/babyName'
import { formatAge } from '../lib/format'
import './BabyRoutinePage.css'

const BAND_LABEL: Record<string, string> = {
  '0_3': 'catalogAgeBand0_3',
  '3_6': 'catalogAgeBand3_6',
  '6_9': 'catalogAgeBand6_9',
  '9_12': 'catalogAgeBand9_12',
  '12_18': 'catalogAgeBand12_18',
  '18_24': 'catalogAgeBand18_24',
  '24plus': 'catalogAgeBand24plus',
}

function categoryLabelKey(category: string): string {
  switch (category) {
    case 'motor':
      return 'categoryMotor'
    case 'language':
      return 'categoryLanguage'
    case 'social':
      return 'categorySocial'
    case 'sensory':
      return 'categorySensory'
    case 'care':
      return 'categoryCare'
    default:
      return 'categoryCare'
  }
}

function mediaIcon(type: RoutineItem['media'][number]['type']) {
  if (type === 'video') return 'play' as const
  if (type === 'image') return 'image' as const
  return 'external' as const
}

export function BabyRoutinePage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t, i18n } = useTranslation()
  useRouteBaby(id)
  const locale = i18n.language
  const [routine, setRoutine] = useState<RoutineToday | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [sex, setSex] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [openKey, setOpenKey] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([api.getBaby(id), api.routineToday(id, locale)])
      .then(([baby, today]) => {
        if (cancelled) return
        setAvatarUrl(baby.avatar_url)
        setSex(baby.sex)
        setRoutine({ ...today, baby_name: displayBabyName(baby, locale) })
        setError('')
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, t('genericError')))
      })
    return () => {
      cancelled = true
    }
  }, [id, locale, t])

  async function toggle(item: RoutineItem) {
    if (!routine || busyKey) return
    setBusyKey(item.key)
    const next = !item.checked
    setRoutine({
      ...routine,
      items: routine.items.map((row) =>
        row.key === item.key ? { ...row, checked: next } : row,
      ),
      checked_count: routine.checked_count + (next ? 1 : -1),
    })
    try {
      const updated = await api.routineCheck(id, item.key, next, locale)
      setRoutine((prev) => {
        if (!prev) return prev
        const items = prev.items.map((row) => (row.key === updated.key ? updated : row))
        return {
          ...prev,
          items,
          checked_count: items.filter((row) => row.checked).length,
        }
      })
    } catch (err) {
      setRoutine((prev) => {
        if (!prev) return prev
        const items = prev.items.map((row) =>
          row.key === item.key ? { ...row, checked: item.checked } : row,
        )
        return {
          ...prev,
          items,
          checked_count: items.filter((row) => row.checked).length,
        }
      })
      setError(errorMessage(err, t('genericError')))
    } finally {
      setBusyKey(null)
    }
  }

  if (error && !routine) {
    return (
      <>
        <PageHeader eyebrow={t('routineEyebrow')} title={t('routineTitle')} />
        <Notice tone="error">{error}</Notice>
      </>
    )
  }
  if (!routine) return <LoadingState />

  const bandKey = BAND_LABEL[routine.age_band] ?? 'catalogAgeBand0_3'

  return (
    <div className="routine">
      <PageHeader
        eyebrow={t('routineEyebrow')}
        title={t('routineTitle')}
        subtitle={
          <>
            <BabyNameLabel name={routine.baby_name} />
            {` · ${formatAge(routine.age_days, t)}`}
          </>
        }
        leading={
          <BabyAvatar
            name={routine.baby_name}
            sex={sex}
            avatarUrl={avatarUrl}
            size="lg"
          />
        }
        backTo={`/babies/${id}`}
      />

      {error && <Notice tone="error">{error}</Notice>}

      <p className="routine-band">
        {t('routineAgeBand', { band: t(bandKey) })}
      </p>
      <p className="routine-progress">
        {t('routineProgress', {
          checked: routine.checked_count,
          total: routine.total_count,
        })}
      </p>
      <Notice tone="info" title={t('routineDisclaimerTitle')}>
        {t('routineDisclaimer')}
      </Notice>

      {routine.items.length === 0 ? (
        <EmptyState
          icon="calendar"
          title={t('routineEmptyTitle')}
          body={t('routineEmptyBody')}
        />
      ) : (
        <ul className="routine-list">
          {routine.items.map((item) => {
            const expanded = openKey === item.key
            return (
              <li
                key={item.key}
                className={item.checked ? 'routine-item routine-item-done' : 'routine-item'}
              >
                <div className="routine-item-row">
                  <label className="routine-check">
                    <input
                      type="checkbox"
                      checked={item.checked}
                      disabled={busyKey === item.key}
                      onChange={() => void toggle(item)}
                    />
                    <span className="routine-check-box" aria-hidden="true">
                      {item.checked ? <Icon name="check" size={16} /> : null}
                    </span>
                    <span className="routine-item-text">
                      <span className="routine-item-title">{item.title}</span>
                      <span className="routine-item-cat">{t(categoryLabelKey(item.category))}</span>
                    </span>
                  </label>
                  <button
                    type="button"
                    className="routine-expand"
                    aria-expanded={expanded}
                    aria-controls={`routine-detail-${item.key}`}
                    onClick={() => setOpenKey(expanded ? null : item.key)}
                  >
                    <Icon name={expanded ? 'chevronDown' : 'chevronRight'} size={18} />
                    <span className="sr-only">{expanded ? t('routineHideDetail') : t('routineShowDetail')}</span>
                  </button>
                </div>
                {expanded && (
                  <div className="routine-detail" id={`routine-detail-${item.key}`}>
                    <p className="routine-body">{item.body}</p>
                    {item.media.length > 0 && (
                      <ul className="routine-media">
                        {item.media.map((media) => (
                          <li key={`${media.type}-${media.url}`}>
                            <a
                              href={media.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="routine-media-link"
                            >
                              <Icon name={mediaIcon(media.type)} size={16} />
                              <span>{media.label}</span>
                              <Icon name="external" size={14} />
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
