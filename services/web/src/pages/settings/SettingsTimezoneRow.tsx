import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Select } from '../../components/Select'
import { SettingRow } from '../../components/SettingRow'
import { detectTimeZone, supportedTimeZones } from '../../lib/timezone'
import './SettingsTimezoneRow.css'

const AUTO = 'auto'

type Props = {
  mode: string
  override: string | null
  detected: string | null
  disabled?: boolean
  onChange: (next: { timezone_mode: 'auto' | 'manual'; timezone?: string }) => void
}

export function SettingsTimezoneRow({ mode, override, detected, disabled, onChange }: Props) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const browserZone = detected || detectTimeZone()
  const zones = useMemo(() => supportedTimeZones(), [])
  const needle = query.trim().toLowerCase()
  const filtered = needle
    ? zones.filter((zone) => zone.toLowerCase().includes(needle))
    : zones
  const selected = mode === 'manual' && override ? override : AUTO
  const visible =
    selected !== AUTO && !filtered.includes(selected) ? [selected, ...filtered] : filtered

  return (
    <SettingRow title={t('timeZone')}>
      <div className="settings-timezone">
        <input
          className="input settings-timezone-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('timeZoneSearch')}
          aria-label={t('timeZoneSearch')}
        />
        <Select
          aria-label={t('timeZone')}
          value={selected}
          disabled={disabled}
          onChange={(event) => {
            const value = event.target.value
            if (value === AUTO) onChange({ timezone_mode: 'auto' })
            else onChange({ timezone_mode: 'manual', timezone: value })
          }}
        >
          <option value={AUTO}>{t('timeZoneAutomatic', { zone: browserZone })}</option>
          {visible.map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </Select>
      </div>
    </SettingRow>
  )
}
