import { useTranslation } from 'react-i18next'
import { Disclosure } from '../../components/Disclosure'
import { SettingList, SettingRow } from '../../components/SettingRow'
import { Switch } from '../../components/Switch'

export type NudgePrefKey =
  | 'nudges_enabled'
  | 'nudges_push'
  | 'nudges_in_app'
  | 'nudge_feed_gap'
  | 'nudge_diaper_gap'
  | 'nudge_measurement_gap'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  busy: string | null
  nudgesEnabled: boolean
  nudgesInApp: boolean
  nudgesPush: boolean
  nudgeFeedGap: boolean
  nudgeDiaperGap: boolean
  nudgeMeasurementGap: boolean
  onPref: (key: NudgePrefKey, enabled: boolean) => void
}

export function SettingsNudgesPanel({
  open,
  onOpenChange,
  busy,
  nudgesEnabled,
  nudgesInApp,
  nudgesPush,
  nudgeFeedGap,
  nudgeDiaperGap,
  nudgeMeasurementGap,
  onPref,
}: Props) {
  const { t } = useTranslation()

  return (
    <Disclosure
      id="care-nudges"
      icon="bell"
      label={t('careNudges')}
      meta={nudgesEnabled ? t('nudgesStatusOn') : t('nudgesStatusOff')}
      open={open}
      onOpenChange={onOpenChange}
    >
      <p className="settings-panel-hint">{t('careNudgesHint')}</p>
      <SettingList>
        <SettingRow title={t('nudgesEnabled')} hint={t('nudgesEnabledHint')}>
          <Switch
            checked={nudgesEnabled}
            onChange={(v) => onPref('nudges_enabled', v)}
            label={t('nudgesEnabled')}
            disabled={busy === 'nudges_enabled'}
          />
        </SettingRow>
        <SettingRow title={t('nudgesInApp')} hint={t('nudgesInAppHint')}>
          <Switch
            checked={nudgesInApp}
            onChange={(v) => onPref('nudges_in_app', v)}
            label={t('nudgesInApp')}
            disabled={!nudgesEnabled || busy === 'nudges_in_app'}
          />
        </SettingRow>
        <SettingRow title={t('nudgesPush')} hint={t('nudgesPushHint')}>
          <Switch
            checked={nudgesPush}
            onChange={(v) => onPref('nudges_push', v)}
            label={t('nudgesPush')}
            disabled={!nudgesEnabled || busy === 'nudges_push'}
          />
        </SettingRow>
        <SettingRow title={t('nudgeFeedGap')} hint={t('nudgeFeedGapHint')}>
          <Switch
            checked={nudgeFeedGap}
            onChange={(v) => onPref('nudge_feed_gap', v)}
            label={t('nudgeFeedGap')}
            disabled={!nudgesEnabled || busy === 'nudge_feed_gap'}
          />
        </SettingRow>
        <SettingRow title={t('nudgeDiaperGap')} hint={t('nudgeDiaperGapHint')}>
          <Switch
            checked={nudgeDiaperGap}
            onChange={(v) => onPref('nudge_diaper_gap', v)}
            label={t('nudgeDiaperGap')}
            disabled={!nudgesEnabled || busy === 'nudge_diaper_gap'}
          />
        </SettingRow>
        <SettingRow title={t('nudgeMeasurementGap')} hint={t('nudgeMeasurementGapHint')}>
          <Switch
            checked={nudgeMeasurementGap}
            onChange={(v) => onPref('nudge_measurement_gap', v)}
            label={t('nudgeMeasurementGap')}
            disabled={!nudgesEnabled || busy === 'nudge_measurement_gap'}
          />
        </SettingRow>
      </SettingList>
    </Disclosure>
  )
}
