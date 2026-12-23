import { useTranslation } from 'react-i18next'

export function OnboardingProgress({ current, total }: { current: number; total: number }) {
  const { t } = useTranslation()
  return (
    <div className="onboarding-progress">
      <p className="onboarding-progress-label">{t('onboardingStepOf', { current, total })}</p>
      <ol className="onboarding-progress-bar" aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <li key={index} className={index < current ? 'is-reached' : undefined} />
        ))}
      </ol>
    </div>
  )
}
