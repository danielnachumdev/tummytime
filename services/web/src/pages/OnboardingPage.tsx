import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type FeedLoggingMode } from '../api'
import { useAuth } from '../auth'
import { useBabies } from '../babies'
import { Brand } from '../components/Brand'
import { Button } from '../components/Button'
import { errorMessage, LoadingState, Notice } from '../components/Feedback'
import type { InviteDeliveryState } from '../components/InviteDelivery'
import { LanguageToggle } from '../components/LanguageToggle'
import { NotificationsPrompt } from '../components/NotificationsPrompt'
import { usePageTitle } from '../hooks/usePageTitle'
import { displayBabyName } from '../lib/babyName'
import { applyTheme, coerceThemePreference } from '../lib/theme'
import { CARE_KINDS, DEFAULT_QUICK_ACTIONS, type CareKind } from '../lib/careKinds'
import { notificationPermission, pushAvailability } from '../lib/webPush'
import { OnboardingBabyStep } from './onboarding/OnboardingBabyStep'
import { OnboardingDoneStep } from './onboarding/OnboardingDoneStep'
import { OnboardingInviteStep } from './onboarding/OnboardingInviteStep'
import { OnboardingProgress } from './onboarding/OnboardingProgress'
import { OnboardingTrackStep } from './onboarding/OnboardingTrackStep'
import './OnboardingPage.css'

type StepId = 'baby' | 'track' | 'invite' | 'reminders' | 'done'

type OnboardingStep = {
  id: StepId
  title: ReactNode
  lead?: ReactNode
  body: ReactNode
  nextLabel: string
  nextIcon?: 'arrowRight'
  skipLabel?: string
  hidden?: boolean
  canNext: boolean
  onNext: () => void | Promise<void>
}

function knownKinds(kinds: string[]): CareKind[] {
  return CARE_KINDS.map((row) => row.kind).filter((kind) => kinds.includes(kind))
}

export function OnboardingPage({ onComplete }: { onComplete: () => void }) {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const { babies, selected, loading: babiesLoading, refresh } = useBabies()
  const [enabled, setEnabled] = useState<CareKind[]>(DEFAULT_QUICK_ACTIONS)
  const [pumping, setPumping] = useState(false)
  const [feedLogging, setFeedLogging] = useState<FeedLoggingMode>('timestamp')
  const [ready, setReady] = useState(false)
  const [stepIndex, setStepIndex] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [invite, setInvite] = useState<InviteDeliveryState | null>(null)
  const [push] = useState(pushAvailability)
  const [permission, setPermission] = useState(notificationPermission)
  const headingRef = useRef<HTMLHeadingElement>(null)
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
          setFeedLogging(prefs.feed_logging === 'timer' ? 'timer' : 'timestamp')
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

  const baby = selected ?? babies[0] ?? null
  const babyName = baby ? displayBabyName(baby, i18n.language) : ''

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setBusy(false)
    }
  }

  function go(index: number) {
    setError('')
    setStepIndex(index)
  }

  function advance() {
    go((current ?? 0) + 1)
  }

  const canInvite = Boolean(user?.permissions?.includes('family:invite'))

  const allSteps: OnboardingStep[] = [
    {
      id: 'baby',
      title: user?.family_name
        ? t('onboardingWelcomeFamily', { family: user.family_name })
        : t('onboardingWelcome'),
      lead: t('onboardingWelcomeLead'),
      body: (
        <OnboardingBabyStep
          babies={babies}
          disabled={busy}
          onCreated={async () => {
            await refresh()
            advance()
          }}
        />
      ),
      nextLabel: t('onboardingNext'),
      nextIcon: 'arrowRight',
      canNext: babies.length > 0,
      onNext: advance,
    },
    {
      id: 'track',
      title: babyName ? t('onboardingTrackTitleBaby', { name: babyName }) : t('onboardingTrackTitle'),
      lead: t('onboardingLater'),
      body: (
        <OnboardingTrackStep
          enabled={enabled}
          pumping={pumping}
          feedLogging={feedLogging}
          disabled={busy}
          onEnabledChange={setEnabled}
          onPumpingChange={setPumping}
          onFeedLoggingChange={setFeedLogging}
        />
      ),
      nextLabel: t('onboardingNext'),
      nextIcon: 'arrowRight',
      canNext: true,
      onNext: () =>
        run(async () => {
          await api.patchFamilyPreferences({
            quick_actions: enabled,
            pumping_enabled: pumping,
            feed_logging: feedLogging,
          })
          advance()
        }),
    },
    {
      id: 'invite',
      hidden: !canInvite,
      title: t('onboardingInviteTitle'),
      lead: t('onboardingInviteLead'),
      body: <OnboardingInviteStep delivery={invite} onDelivery={setInvite} />,
      nextLabel: t('onboardingNext'),
      nextIcon: 'arrowRight',
      skipLabel: invite ? undefined : t('onboardingSkip'),
      canNext: true,
      onNext: advance,
    },
    {
      id: 'reminders',
      hidden: push === 'unsupported',
      title: t('onboardingRemindersTitle'),
      lead: t('onboardingRemindersLead'),
      body: push !== 'unsupported' && (
        <section className="onboarding-section">
          <NotificationsPrompt availability={push} onPermissionChange={setPermission} />
        </section>
      ),
      nextLabel: t('onboardingNext'),
      nextIcon: 'arrowRight',
      skipLabel: push === 'supported' && permission === 'granted' ? undefined : t('onboardingSkip'),
      canNext: true,
      onNext: advance,
    },
    {
      id: 'done',
      title: t('onboardingDoneTitle'),
      lead: t('onboardingDoneLead'),
      body: <OnboardingDoneStep enabled={enabled} />,
      nextLabel: t('onboardingDoneCta'),
      canNext: true,
      onNext: () =>
        run(async () => {
          await api.patchFamilyPreferences({ onboarding_complete: true })
          onComplete()
        }),
    },
  ]
  const steps = allSteps.filter((row) => !row.hidden)

  const loading = !ready || babiesLoading
  const resumeId: StepId = babies.length > 0 ? 'track' : 'baby'
  const current = stepIndex ?? (loading ? null : steps.findIndex((row) => row.id === resumeId))

  useEffect(() => {
    if (stepIndex != null) headingRef.current?.focus()
  }, [stepIndex])

  const step = current == null ? null : steps[current]

  return (
    <div className="onboarding-page">
      <div className="onboarding-topline">
        <Brand static />
        <LanguageToggle />
      </div>
      <main className="onboarding-card">
        {!step || current == null ? (
          <>
            {error && <Notice tone="error">{error}</Notice>}
            <LoadingState />
          </>
        ) : (
          <>
            <OnboardingProgress current={current + 1} total={steps.length} />
            <h1 ref={headingRef} tabIndex={-1} className="onboarding-title">
              {step.title}
            </h1>
            {step.lead && <p className="onboarding-lead">{step.lead}</p>}
            <div className="onboarding-step" data-step={step.id}>
              {step.body}
            </div>
            {error && <Notice tone="error">{error}</Notice>}
            <div className="onboarding-footer">
              {current > 0 && (
                <Button icon="arrowLeft" disabled={busy} onClick={() => go(current - 1)}>
                  {t('back')}
                </Button>
              )}
              {step.skipLabel ? (
                <Button
                  variant="secondary"
                  className="onboarding-next"
                  disabled={busy}
                  onClick={advance}
                >
                  {step.skipLabel}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  className="onboarding-next"
                  iconEnd={step.nextIcon}
                  busy={busy}
                  disabled={!step.canNext || busy}
                  onClick={() => void step.onNext()}
                >
                  {step.nextLabel}
                </Button>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  )
}
