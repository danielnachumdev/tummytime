import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { enableWebPush, notificationPermission, type PushAvailability } from '../lib/webPush'
import { Button } from './Button'
import { errorMessage, Notice } from './Feedback'

type Props = {
  availability: Exclude<PushAvailability, 'unsupported'>
  onPermissionChange?: (permission: NotificationPermission) => void
}

export function NotificationsPrompt({ availability, onPermissionChange }: Props) {
  const { t } = useTranslation()
  const [permission, setPermission] = useState(notificationPermission)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function update(next: NotificationPermission) {
    setPermission(next)
    onPermissionChange?.(next)
  }

  async function enable() {
    setBusy(true)
    setError('')
    try {
      await enableWebPush()
      update('granted')
    } catch (err) {
      const next = notificationPermission()
      update(next)
      if (next !== 'denied') setError(errorMessage(err, t('genericError')))
    } finally {
      setBusy(false)
    }
  }

  if (availability === 'install') {
    return (
      <Notice tone="info" title={t('pushInstallTitle')}>
        <p>{t('pushInstallSteps')}</p>
      </Notice>
    )
  }
  if (permission === 'granted') {
    return (
      <Notice tone="success">
        <p>{t('pushEnabled')}</p>
      </Notice>
    )
  }
  if (permission === 'denied') {
    return (
      <Notice tone="warning">
        <p>{t('onboardingPushDenied')}</p>
      </Notice>
    )
  }
  return (
    <div className="notifications-prompt">
      {error && <Notice tone="error">{error}</Notice>}
      <Button variant="primary" icon="bell" busy={busy} onClick={() => void enable()}>
        {t('onboardingPushEnable')}
      </Button>
    </div>
  )
}
