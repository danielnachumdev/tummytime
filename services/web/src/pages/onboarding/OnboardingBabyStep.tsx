import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Baby } from '../../api'
import { AddBabyForm } from '../../components/AddBabyForm'
import { Button } from '../../components/Button'
import { OnboardingBabyList } from './OnboardingBabyList'

type Props = {
  babies: Baby[]
  disabled?: boolean
  onCreated: () => Promise<void>
}

export function OnboardingBabyStep({ babies, disabled, onCreated }: Props) {
  const { t } = useTranslation()
  const [adding, setAdding] = useState(false)
  const hasBaby = babies.length > 0

  return (
    <>
      {hasBaby && (
        <section className="onboarding-section">
          <h2>{t('onboardingBabyAdded')}</h2>
          <OnboardingBabyList babies={babies} />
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
