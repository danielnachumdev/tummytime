import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type FeedLoggingMode } from '../../api'
import { Disclosure } from '../../components/Disclosure'
import { errorMessage, Notice } from '../../components/Feedback'
import { SegmentedControl } from '../../components/SegmentedControl'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SettingsFeedLoggingPanel({ open, onOpenChange }: Props) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<FeedLoggingMode>('timestamp')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    void api
      .familyPreferences()
      .then((prefs) => {
        if (!cancelled) setMode(prefs.feed_logging === 'timer' ? 'timer' : 'timestamp')
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, t('genericError')))
      })
    return () => {
      cancelled = true
    }
  }, [t])

  function choose(next: FeedLoggingMode) {
    if (next === mode || busy) return
    const previous = mode
    setMode(next)
    setBusy(true)
    setError('')
    void api
      .patchFamilyPreferences({ feed_logging: next })
      .then((prefs) => setMode(prefs.feed_logging === 'timer' ? 'timer' : 'timestamp'))
      .catch((err) => {
        setMode(previous)
        setError(errorMessage(err, t('genericError')))
      })
      .finally(() => setBusy(false))
  }

  return (
    <Disclosure
      id="feed-logging"
      icon="bottle"
      label={t('feedLogging')}
      meta={mode === 'timer' ? t('feedLoggingTimer') : t('feedLoggingTimestamp')}
      open={open}
      onOpenChange={onOpenChange}
    >
      <p className="settings-panel-hint">{t('feedLoggingHint')}</p>
      {error && <Notice tone="error">{error}</Notice>}
      <SegmentedControl
        label={t('feedLogging')}
        value={mode}
        stretch
        options={[
          { value: 'timestamp', label: t('feedLoggingTimestamp') },
          { value: 'timer', label: t('feedLoggingTimer') },
        ]}
        onChange={choose}
      />
    </Disclosure>
  )
}
