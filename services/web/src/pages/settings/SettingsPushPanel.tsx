import { useTranslation } from 'react-i18next'
import { Button } from '../../components/Button'
import { Disclosure } from '../../components/Disclosure'
import { Notice } from '../../components/Feedback'
import { SettingList, SettingRow } from '../../components/SettingRow'
import { Switch } from '../../components/Switch'
type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  permission: NotificationPermission | 'unsupported'
  busy: string | null
  activityUpdatesEnabled: boolean
  onPush: () => void
  onActivityUpdates: (enabled: boolean) => void
}

export function SettingsPushPanel({
  open,
  onOpenChange,
  permission,
  busy,
  activityUpdatesEnabled,
  onPush,
  onActivityUpdates,
}: Props) {
  const { t } = useTranslation()
  const pushMeta =
    permission === 'unsupported'
      ? t('pushUnsupportedShort')
      : permission === 'denied'
        ? t('pushDeniedShort')
        : permission === 'granted'
          ? t('pushStatusOn')
          : t('pushStatusOff')

  return (
    <Disclosure
      id="push"
      icon="bell"
      label={t('notifications')}
      meta={pushMeta}
      open={open}
      onOpenChange={onOpenChange}
    >
      <p className="settings-panel-hint">{t('pushHint')}</p>
      {permission === 'unsupported' ? (
        <Notice tone="info">{t('pushUnsupported')}</Notice>
      ) : permission === 'denied' ? (
        <Notice tone="error">{t('pushDenied')}</Notice>
      ) : null}
      <SettingList>
        {permission !== 'unsupported' && permission !== 'denied' && (
          <SettingRow
            title={t('enablePush')}
            hint={permission === 'granted' ? t('pushStatusOn') : t('pushStatusOff')}
          >
            <Button
              variant={permission === 'granted' ? 'secondary' : 'primary'}
              icon="bell"
              busy={busy === 'push'}
              onClick={onPush}
            >
              {permission === 'granted' ? t('pushResubscribe') : t('enable')}
            </Button>
          </SettingRow>
        )}
        <SettingRow title={t('activityUpdates')} hint={t('activityUpdatesHint')}>
          <Switch
            checked={activityUpdatesEnabled}
            onChange={onActivityUpdates}
            label={t('activityUpdates')}
            disabled={busy === 'activity_updates'}
          />
        </SettingRow>
      </SettingList>
    </Disclosure>
  )
}
