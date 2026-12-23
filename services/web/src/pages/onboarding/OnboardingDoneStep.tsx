import { useTranslation } from 'react-i18next'
import { Icon } from '../../components/Icon'
import { enabledQuickKinds, type CareKind } from '../../lib/careKinds'
import '../../components/QuickLogButtons.css'

export function OnboardingDoneStep({ enabled }: { enabled: CareKind[] }) {
  const { t } = useTranslation()
  const kinds = enabledQuickKinds(enabled)

  return (
    <section className="onboarding-section onboarding-preview">
      <h2>{t('onboardingPreviewTitle')}</h2>
      {kinds.length === 0 ? (
        <p>{t('onboardingPreviewEmpty')}</p>
      ) : (
        <ul className="quick-log" aria-label={t('onboardingPreviewTitle')}>
          {kinds.map((row) => (
            <li key={row.kind} className="quick-tile" data-tone={row.tone}>
              <span className="quick-tile-icon">
                <Icon name={row.icon} size={22} />
                {row.side === 'left' && <span className="quick-tile-side" aria-hidden="true">{t('sideLeftShort')}</span>}
                {row.side === 'right' && <span className="quick-tile-side" aria-hidden="true">{t('sideRightShort')}</span>}
              </span>
              <span className="quick-tile-label">{t(row.labelKey)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
