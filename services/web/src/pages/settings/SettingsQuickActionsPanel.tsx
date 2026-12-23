import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../api'
import { Disclosure } from '../../components/Disclosure'
import { errorMessage, Notice } from '../../components/Feedback'
import { SettingList, SettingRow } from '../../components/SettingRow'
import { Switch } from '../../components/Switch'
import { CARE_KINDS, DEFAULT_QUICK_ACTIONS, type CareKind } from '../../lib/careKinds'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SettingsQuickActionsPanel({ open, onOpenChange }: Props) {
  const { t } = useTranslation()
  const [enabled, setEnabled] = useState<CareKind[]>(DEFAULT_QUICK_ACTIONS)
  const [pumping, setPumping] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const edited = useRef(false)

  useEffect(() => {
    let cancelled = false
    void api
      .familyPreferences()
      .then((prefs) => {
        if (!cancelled && !edited.current) {
          setEnabled(prefs.quick_actions.filter((kind): kind is CareKind => CARE_KINDS.some((row) => row.kind === kind)))
          setPumping(prefs.pumping_enabled === true)
        }
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, t('genericError')))
      })
    return () => {
      cancelled = true
    }
  }, [t])

  function toggle(kind: CareKind, next: boolean) {
    const wanted = new Set(enabled)
    if (next) wanted.add(kind)
    else wanted.delete(kind)
    const quickActions = CARE_KINDS.map((row) => row.kind).filter((item) => wanted.has(item))
    const previous = enabled
    edited.current = true
    setEnabled(quickActions)
    setBusy(true)
    setError('')
    void api
      .patchFamilyPreferences({ quick_actions: quickActions })
      .then((prefs) => {
        setEnabled(prefs.quick_actions.filter((item): item is CareKind => CARE_KINDS.some((row) => row.kind === item)))
      })
      .catch((err) => {
        setEnabled(previous)
        setError(errorMessage(err, t('genericError')))
      })
      .finally(() => setBusy(false))
  }

  function togglePumping(next: boolean) {
    const previous = pumping
    edited.current = true
    setPumping(next)
    setBusy(true)
    setError('')
    void api
      .patchFamilyPreferences({ pumping_enabled: next })
      .then((prefs) => setPumping(prefs.pumping_enabled === true))
      .catch((err) => {
        setPumping(previous)
        setError(errorMessage(err, t('genericError')))
      })
      .finally(() => setBusy(false))
  }

  return (
    <Disclosure
      id="quick-actions"
      icon="plus"
      label={t('quickActions')}
      meta={t('quickActionsStatus', { count: enabled.length })}
      open={open}
      onOpenChange={onOpenChange}
    >
      <p className="settings-panel-hint">{t('quickActionsHint')}</p>
      {error && <Notice tone="error">{error}</Notice>}
      <SettingList>
        {CARE_KINDS.map((row) => (
          <SettingRow key={row.kind} title={t(row.labelKey)}>
            <Switch
              label={t(row.labelKey)}
              checked={enabled.includes(row.kind)}
              disabled={busy}
              onChange={(next) => toggle(row.kind, next)}
            />
          </SettingRow>
        ))}
        <SettingRow title={t('pumpTitle')}>
          <Switch label={t('pumpTitle')} checked={pumping} disabled={busy} onChange={togglePumping} />
        </SettingRow>
      </SettingList>
    </Disclosure>
  )
}
