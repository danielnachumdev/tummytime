import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api'
import { useAuth } from '../auth'
import { useBabies } from '../babies'
import { AddBabyForm } from '../components/AddBabyForm'
import { Brand } from '../components/Brand'
import { Button } from '../components/Button'
import { errorMessage, LoadingState, Notice } from '../components/Feedback'
import { LanguageToggle } from '../components/LanguageToggle'
import { SettingList, SettingRow } from '../components/SettingRow'
import { Switch } from '../components/Switch'
import { usePageTitle } from '../hooks/usePageTitle'
import { applyTheme, coerceThemePreference } from '../lib/theme'
import { CARE_KINDS, DEFAULT_QUICK_ACTIONS, type CareKind } from '../lib/careKinds'
import './OnboardingPage.css'

function knownKinds(kinds: string[]): CareKind[] {
  return CARE_KINDS.map((row) => row.kind).filter((kind) => kinds.includes(kind))
}

export function OnboardingPage({ onComplete }: { onComplete: () => void }) {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const { babies, loading: babiesLoading, refresh } = useBabies()
  const [enabled, setEnabled] = useState<CareKind[]>(DEFAULT_QUICK_ACTIONS)
  const [pumping, setPumping] = useState(false)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  usePageTitle(t('onboardingTitle'))

  useEffect(() => {
    if (!user) return
    const { theme, locale } = user.preferences ?? {}
    const pref = coerceThemePreference(theme)
    if (pref) applyTheme(pref)
    if ((locale === 'en' || locale === 'he') && locale !== i18n.language) {
      void i18n.changeLanguage(locale)
    }
  }, [user, i18n])

  useEffect(() => {
    let cancelled = false
    void api
      .familyPreferences()
      .then((prefs) => {
        if (!cancelled) {
          setEnabled(knownKinds(prefs.quick_actions))
          setPumping(prefs.pumping_enabled === true)
          setReady(true)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(errorMessage(err, t('genericError')))
          setReady(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [t])

  function toggle(kind: CareKind, next: boolean) {
    const wanted = new Set(enabled)
    if (next) wanted.add(kind)
    else wanted.delete(kind)
    setEnabled(CARE_KINDS.map((row) => row.kind).filter((item) => wanted.has(item)))
  }

  async function finish() {
    setBusy(true)
    setError('')
    try {
      await api.patchFamilyPreferences({
        quick_actions: enabled,
        pumping_enabled: pumping,
        onboarding_complete: true,
      })
      onComplete()
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setBusy(false)
    }
  }

  const needsBaby = !babiesLoading && babies.length === 0

  return (
    <div className="onboarding-page">
      <div className="onboarding-topline">
        <Brand static />
        <LanguageToggle />
      </div>
      <main className="onboarding-card">
        <p className="onboarding-kicker">{user?.family_name}</p>
        <h1>{t('onboardingTitle')}</h1>
        <p className="onboarding-lead">{t('onboardingLead')}</p>
        {error && <Notice tone="error">{error}</Notice>}
        {!ready || babiesLoading ? (
          <LoadingState />
        ) : (
          <>
            <section className="onboarding-section">
              <h2>{t('quickActions')}</h2>
              <p>{t('onboardingLater')}</p>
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
                  <Switch label={t('pumpTitle')} checked={pumping} disabled={busy} onChange={setPumping} />
                </SettingRow>
              </SettingList>
            </section>
            {needsBaby && (
              <section className="onboarding-section">
                <h2>{t('onboardingBabyTitle')}</h2>
                <p>{t('onboardingBabyHint')}</p>
                <AddBabyForm
                  onCreated={async () => {
                    await refresh()
                  }}
                />
              </section>
            )}
            <Button
              variant="primary"
              block
              busy={busy}
              disabled={needsBaby || busy}
              onClick={() => void finish()}
            >
              {t('onboardingContinue')}
            </Button>
          </>
        )}
      </main>
    </div>
  )
}
