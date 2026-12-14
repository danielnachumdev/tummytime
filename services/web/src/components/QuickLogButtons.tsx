import { useTranslation } from 'react-i18next'
import type { CareStats } from '../api'
import { CARE_KINDS, type CareKind } from '../lib/careKinds'
import { formatHoursAgo } from '../lib/format'
import { Icon } from './Icon'

type Props = {
  stats?: CareStats | null
  busyKind?: CareKind | null
  onLog: (kind: CareKind) => void
}

export function QuickLogButtons({ stats, busyKind, onLog }: Props) {
  const { t, i18n } = useTranslation()
  return (
    <div className="quick-log" role="group" aria-label={t('quickLog')}>
      {CARE_KINDS.map((k) => {
        const hours = stats?.hours_since[k.kind]
        const count = stats?.counts[k.kind]
        const busy = busyKind === k.kind
        return (
          <button
            key={k.kind}
            type="button"
            className="quick-tile"
            data-tone={k.tone}
            disabled={busyKind != null}
            aria-busy={busy || undefined}
            onClick={() => onLog(k.kind)}
          >
            <span className="quick-tile-icon">
              <Icon name={busy ? 'check' : k.icon} size={24} />
              {k.kind === 'feed_left' && <span className="quick-tile-side">{t('sideLeftShort')}</span>}
              {k.kind === 'feed_right' && (
                <span className="quick-tile-side">{t('sideRightShort')}</span>
              )}
            </span>
            <span className="quick-tile-label">{t(k.labelKey)}</span>
            <span className="quick-tile-meta">
              {hours != null ? formatHoursAgo(hours, i18n.language) : t('notYet')}
            </span>
            {count != null && count > 0 && (
              <span className="quick-tile-count" aria-label={t('countLogged', { count })}>
                {count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
