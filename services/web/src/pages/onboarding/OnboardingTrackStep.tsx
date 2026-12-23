import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import type { FeedLoggingMode } from '../../api'
import { Icon, type IconName } from '../../components/Icon'
import { SegmentedControl } from '../../components/SegmentedControl'
import { CARE_KINDS, isFeedKind, type CareKind } from '../../lib/careKinds'
import '../../components/QuickLogButtons.css'

type Props = {
  enabled: CareKind[]
  pumping: boolean
  feedLogging: FeedLoggingMode
  disabled?: boolean
  onEnabledChange: (next: CareKind[]) => void
  onPumpingChange: (next: boolean) => void
  onFeedLoggingChange: (next: FeedLoggingMode) => void
}

type TileProps = {
  label: string
  icon: IconName
  tone: string
  side?: 'left' | 'right'
  pressed: boolean
  disabled?: boolean
  onToggle: () => void
}

function TrackTile({ label, icon, tone, side, pressed, disabled, onToggle }: TileProps) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      className="onboarding-tile"
      data-tone={tone}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onToggle}
    >
      <span className="onboarding-tile-icon">
        <Icon name={icon} size={22} />
        {side === 'left' && <span className="quick-tile-side" aria-hidden="true">{t('sideLeftShort')}</span>}
        {side === 'right' && <span className="quick-tile-side" aria-hidden="true">{t('sideRightShort')}</span>}
      </span>
      <span className="onboarding-tile-label">{label}</span>
      <span className="onboarding-tile-check" aria-hidden="true">
        <Icon name="check" size={14} />
      </span>
    </button>
  )
}

const LAST_FEED_KIND = CARE_KINDS.filter((row) => isFeedKind(row.kind)).at(-1)?.kind

export function OnboardingTrackStep({
  enabled,
  pumping,
  feedLogging,
  disabled,
  onEnabledChange,
  onPumpingChange,
  onFeedLoggingChange,
}: Props) {
  const { t } = useTranslation()
  const feedOn = enabled.some(isFeedKind)

  function toggle(kind: CareKind) {
    const wanted = new Set(enabled)
    if (wanted.has(kind)) wanted.delete(kind)
    else wanted.add(kind)
    onEnabledChange(CARE_KINDS.map((row) => row.kind).filter((item) => wanted.has(item)))
  }

  return (
    <div className="onboarding-tiles" role="group" aria-label={t('quickActions')}>
      {CARE_KINDS.map((row) => (
        <Fragment key={row.kind}>
          <TrackTile
            label={t(row.labelKey)}
            icon={row.icon}
            tone={row.tone}
            side={row.side}
            pressed={enabled.includes(row.kind)}
            disabled={disabled}
            onToggle={() => toggle(row.kind)}
          />
          {row.kind === LAST_FEED_KIND && feedOn && (
            <div className="onboarding-feed">
              <p className="onboarding-feed-title">{t('onboardingFeedTitle')}</p>
              <SegmentedControl
                label={t('onboardingFeedTitle')}
                value={feedLogging}
                stretch
                options={[
                  { value: 'timestamp', label: t('onboardingFeedQuick'), icon: 'check' },
                  { value: 'timer', label: t('onboardingFeedTimer'), icon: 'clock' },
                ]}
                onChange={onFeedLoggingChange}
              />
              <p className="onboarding-feed-hint">
                {feedLogging === 'timer' ? t('onboardingFeedTimerHint') : t('onboardingFeedQuickHint')}
              </p>
            </div>
          )}
        </Fragment>
      ))}
      <TrackTile
        label={t('pumpTitle')}
        icon="drop"
        tone="brand"
        pressed={pumping}
        disabled={disabled}
        onToggle={() => onPumpingChange(!pumping)}
      />
    </div>
  )
}
