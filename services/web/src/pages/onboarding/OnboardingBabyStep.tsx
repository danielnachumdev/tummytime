import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Baby } from '../../api'
import { AddBabyForm } from '../../components/AddBabyForm'
import { BabyAvatar } from '../../components/BabyAvatar'
import { BabyNameLabel } from '../../components/BabyNameLabel'
import { Button } from '../../components/Button'
import { displayBabyName } from '../../lib/babyName'
import { formatAge } from '../../lib/format'

type Props = {
  babies: Baby[]
  disabled?: boolean
  onCreated: () => Promise<void>
}

export function OnboardingBabyStep({ babies, disabled, onCreated }: Props) {
  const { t, i18n } = useTranslation()
  const [adding, setAdding] = useState(false)
  const hasBaby = babies.length > 0

  return (
    <>
      {hasBaby && (
        <section className="onboarding-section">
          <h2>{t('onboardingBabyAdded')}</h2>
          <ul className="onboarding-babies">
            {babies.map((baby) => {
              const name = displayBabyName(baby, i18n.language)
              return (
                <li key={baby.id} className="onboarding-baby">
                  <BabyAvatar name={name} avatarUrl={baby.avatar_url} sex={baby.sex} size="lg" />
                  <span className="onboarding-baby-text">
                    <strong className="onboarding-baby-name">
                      <BabyNameLabel name={name} />
                    </strong>
                    <span className="onboarding-baby-age">{formatAge(baby.age_days, t)}</span>
                  </span>
                </li>
              )
            })}
          </ul>
          {!adding && (
            <Button variant="ghost" icon="plus" disabled={disabled} onClick={() => setAdding(true)}>
              {t('onboardingAddAnother')}
            </Button>
          )}
        </section>
      )}
      {(!hasBaby || adding) && (
        <section className="onboarding-section">
          <h2>{t('onboardingBabyTitle')}</h2>
          {!hasBaby && <p>{t('onboardingBabyHint')}</p>}
          <AddBabyForm onCreated={onCreated} />
        </section>
      )}
    </>
  )
}
