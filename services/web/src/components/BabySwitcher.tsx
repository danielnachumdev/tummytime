import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { useBabies } from '../babies'
import { displayBabyName } from '../lib/babyName'
import { BabyAvatar } from './BabyAvatar'
import { Select } from './Select'
import './BabySwitcher.css'

const ADD_BABY = 'add-baby'

/** Where the Settings add-baby form opens from. */
export const ADD_BABY_SETTINGS_PATH = '/settings#add-baby'

/** Rewrites `/babies/:id[/sub]` to the newly selected baby; family routes stay put. */
function retarget(pathname: string, id: number): string | null {
  if (pathname === '/activities' || pathname === '/music' || pathname === '/pump') return null
  const match = pathname.match(/^\/babies\/\d+(\/.*)?$/)
  return match ? `/babies/${id}${match[1] ?? ''}` : null
}

export function BabySwitcher({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation()
  const { babies, selected, select } = useBabies()
  const { pathname } = useLocation()
  const navigate = useNavigate()

  if (!selected) return null

  const selectedName = displayBabyName(selected, i18n.language)
  const avatar = (
    <BabyAvatar
      name={selectedName}
      sex={selected.sex}
      avatarUrl={selected.avatar_url}
      size={compact ? 'sm' : 'md'}
    />
  )

  return (
    <div className={`${compact ? 'baby-switcher compact' : 'baby-switcher'} has-select`}>
      {avatar}
      <Select
        variant="bare"
        triggerRole="button"
        aria-label={t('babyMenu')}
        value={String(selected.id)}
        onChange={(e) => {
          if (e.target.value === ADD_BABY) {
            navigate(ADD_BABY_SETTINGS_PATH)
            return
          }
          const id = Number(e.target.value)
          select(id)
          const next = retarget(pathname, id)
          if (next) navigate(next)
        }}
      >
        {babies.map((b) => (
          <option key={b.id} value={b.id}>
            {displayBabyName(b, i18n.language)}
          </option>
        ))}
        <option value={ADD_BABY}>{t('addBaby')}</option>
      </Select>
    </div>
  )
}
