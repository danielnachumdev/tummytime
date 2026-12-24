import { useTranslation } from 'react-i18next'
import { api } from '../../api'
import { Badge } from '../../components/Badge'
import { Button } from '../../components/Button'
import { Disclosure } from '../../components/Disclosure'
import { SettingList, SettingRow } from '../../components/SettingRow'
import { useToast } from '../../components/Toast'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  lupaOauthAvailable: boolean
  lupaLocalhostOnly: boolean
  lupaConnected: boolean
  busy: string | null
  run: (key: string, action: () => Promise<void>) => void
  onDisconnected: () => void
}

export function SettingsLupaPanel({
  open,
  onOpenChange,
  lupaOauthAvailable,
  lupaLocalhostOnly,
  lupaConnected,
  busy,
  run,
  onDisconnected,
}: Props) {
  const { t } = useTranslation()
  const toast = useToast()
  const unavailableLabel = lupaLocalhostOnly ? t('lupaLocalhostOnly') : t('lupaTbd')
  const unavailableHint = lupaLocalhostOnly ? t('lupaLocalhostOnlyHint') : t('lupaTbdHint')
  const lupaMeta = !lupaOauthAvailable
    ? unavailableLabel
    : lupaConnected
      ? t('lupaConnected')
      : t('lupaNotConnected')

  return (
    <Disclosure
      id="lupa"
      icon="link"
      label={t('lupa')}
      meta={lupaMeta}
      open={open}
      onOpenChange={onOpenChange}
    >
      <p className="settings-panel-hint">
        {lupaOauthAvailable ? t('lupaHint') : unavailableHint}
      </p>
      <SettingList>
        <SettingRow
          title={t('lupaConnection')}
          hint={
            !lupaOauthAvailable
              ? unavailableLabel
              : lupaConnected
                ? t('lupaConnected')
                : t('lupaNotConnected')
          }
        >
          {!lupaOauthAvailable ? (
            <Badge variant="tag">{unavailableLabel}</Badge>
          ) : lupaConnected ? (
            <Button
              variant="secondary"
              icon="logout"
              busy={busy === 'lupa-disconnect'}
              onClick={() =>
                run('lupa-disconnect', async () => {
                  await api.lupaOAuthDisconnect()
                  onDisconnected()
                  toast({ message: t('lupaDisconnectedToast') })
                })
              }
            >
              {t('lupaDisconnect')}
            </Button>
          ) : (
            <Button
              variant="primary"
              icon="external"
              busy={busy === 'lupa-connect'}
              onClick={() =>
                run('lupa-connect', async () => {
                  const { authorize_url } = await api.lupaOAuthStart()
                  window.location.assign(authorize_url)
                })
              }
            >
              {t('lupaConnect')}
            </Button>
          )}
        </SettingRow>
      </SettingList>
    </Disclosure>
  )
}
