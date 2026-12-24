import { useTranslation } from 'react-i18next'
import { Icon, type IconName } from '../../components/Icon'
import { CARE_KINDS, type CareKind } from '../../lib/careKinds'
import '../../components/QuickLogButtons.css'

type Props = {
  enabled: CareKind[]
  pumping: boolean
  disabled?: boolean
  onEnabledChange: (next: CareKind[]) => void
  onPumpingChange: (next: boolean) => void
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

export function OnboardingTrackStep({
  enabled,
  pumping,
  disabled,
  onEnabledChange,
  onPumpingChange,
}: Props) {
  const { t } = useTranslation()

  function toggle(kind: CareKind) {
    const wanted = new Set(enabled)
    if (wanted.has(kind)) wanted.delete(kind)
    else wanted.add(kind)
    onEnabledChange(CARE_KINDS.map((row) => row.kind).filter((item) => wanted.has(item)))
  }

  return (
    <div className="onboarding-tiles" role="group" aria-label={t('quickActions')}>
      {CARE_KINDS.map((row) => (
        <TrackTile
          key={row.kind}
          label={t(row.labelKey)}
          icon={row.icon}
          tone={row.tone}
          side={row.side}
          pressed={enabled.includes(row.kind)}
          disabled={disabled}
          onToggle={() => toggle(row.kind)}
        />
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
