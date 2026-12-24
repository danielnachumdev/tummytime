import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Disclosure } from '../../components/Disclosure'
import { Select } from '../../components/Select'
import { detectTimeZone, supportedTimeZones } from '../../lib/timezone'

const AUTO = 'auto'

type Props = {
  mode: string
  override: string | null
  detected: string | null
  disabled?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onChange: (next: { timezone_mode: 'auto' | 'manual'; timezone?: string }) => void
}

export function SettingsTimezoneRow({
  mode,
  override,
  detected,
  disabled,
  open,
  onOpenChange,
  onChange,
}: Props) {
  const { t } = useTranslation()
  const browserZone = detected || detectTimeZone()
  const zones = useMemo(() => supportedTimeZones(), [])
  const selected = mode === 'manual' && override ? override : AUTO
  const current =
    selected === AUTO ? t('timeZoneAutomatic', { zone: browserZone }) : selected

  return (
    <Disclosure
      id="timezone"
      icon="globe"
      label={t('timeZone')}
      meta={current}
      open={open}
      onOpenChange={onOpenChange}
    >
      <Select
        aria-label={t('timeZone')}
        value={selected}
        disabled={disabled}
        searchable
        searchLabel={t('timeZoneSearch')}
        onChange={(event) => {
          const value = event.target.value
          if (value === AUTO) onChange({ timezone_mode: 'auto' })
          else onChange({ timezone_mode: 'manual', timezone: value })
        }}
      >
        <option value={AUTO}>{t('timeZoneAutomatic', { zone: browserZone })}</option>
        {zones.map((zone) => (
          <option key={zone} value={zone}>
            {zone}
          </option>
        ))}
      </Select>
    </Disclosure>
  )
}
