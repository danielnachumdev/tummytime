import { useTranslation } from 'react-i18next'
import { Section } from '../../components/Section'
import { SegmentedControl } from '../../components/SegmentedControl'
import { SettingList, SettingRow } from '../../components/SettingRow'
import type { ThemePreference } from '../../lib/theme'
import { SettingsTimezoneRow } from './SettingsTimezoneRow'

type Props = {
  language: string
  theme: ThemePreference
  timezoneMode: string
  timezoneOverride: string | null
  detectedTimezone: string | null
  timezoneBusy?: boolean
  onLocale: (locale: string) => void
  onTheme: (theme: ThemePreference) => void
  onTimeZone: (next: { timezone_mode: 'auto' | 'manual'; timezone?: string }) => void
}

export function SettingsAppearanceSection({
  language,
  theme,
  timezoneMode,
  timezoneOverride,
  detectedTimezone,
  timezoneBusy,
  onLocale,
  onTheme,
  onTimeZone,
}: Props) {
  const { t } = useTranslation()

  return (
    <Section title={t('appearance')} icon="sun" id="appearance">
      <SettingList>
        <SettingRow title={t('language')}>
          <SegmentedControl
            label={t('language')}
            value={language === 'en' ? 'en' : 'he'}
            onChange={onLocale}
            options={[
              { value: 'he', label: <span lang="he">עברית</span> },
              { value: 'en', label: <span lang="en">English</span> },
            ]}
          />
        </SettingRow>
        <SettingRow title={t('theme')}>
          <SegmentedControl<ThemePreference>
            label={t('theme')}
            value={theme}
            onChange={onTheme}
            options={[
              { value: 'light', label: t('light'), icon: 'sun' },
              { value: 'dark', label: t('dark'), icon: 'moon' },
              { value: 'device', label: t('device'), icon: 'monitor' },
              { value: 'smart', label: t('smart'), icon: 'clock' },
            ]}
          />
        </SettingRow>
        <SettingsTimezoneRow
          mode={timezoneMode}
          override={timezoneOverride}
          detected={detectedTimezone}
          disabled={timezoneBusy}
          onChange={onTimeZone}
        />
      </SettingList>
    </Section>
  )
}
