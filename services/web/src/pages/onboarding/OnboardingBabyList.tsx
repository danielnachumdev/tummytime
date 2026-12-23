import { useTranslation } from 'react-i18next'
import type { Baby } from '../../api'
import { BabyAvatar } from '../../components/BabyAvatar'
import { BabyNameLabel } from '../../components/BabyNameLabel'
import { displayBabyName } from '../../lib/babyName'
import { formatAge } from '../../lib/format'

export function OnboardingBabyList({ babies }: { babies: Baby[] }) {
  const { t, i18n } = useTranslation()
  return (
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
  )
}
