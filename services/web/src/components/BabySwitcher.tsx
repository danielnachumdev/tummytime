import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { useBabies } from '../babies'
import { BabyAvatar } from './BabyAvatar'
import { Icon } from './Icon'
import './BabySwitcher.css'

/** Rewrites `/babies/:id[/sub]` to the newly selected baby; other routes stay put. */
function retarget(pathname: string, id: number): string | null {
  const match = pathname.match(/^\/babies\/\d+(\/.*)?$/)
  return match ? `/babies/${id}${match[1] ?? ''}` : null
}

export function BabySwitcher({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation()
  const { babies, selected, select } = useBabies()
  const { pathname } = useLocation()
  const navigate = useNavigate()

  if (!selected) return null

  const className = compact ? 'baby-switcher compact' : 'baby-switcher'
  const avatar = (
    <BabyAvatar
      name={selected.name}
      sex={selected.sex}
      avatarUrl={selected.avatar_url}
      size={compact ? 'sm' : 'md'}
    />
  )

  if (babies.length < 2) {
    return (
      <div className={className}>
        {avatar}
        <span className="baby-switcher-name">{selected.name}</span>
      </div>
    )
  }

  return (
    <label className={`${className} has-select`}>
      {avatar}
      <span className="visually-hidden">{t('switchBaby')}</span>
      <select
        value={selected.id}
        onChange={(e) => {
          const id = Number(e.target.value)
          select(id)
          const next = retarget(pathname, id)
          if (next) navigate(next)
        }}
      >
        {babies.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
      <Icon name="chevronDown" size={16} className="baby-switcher-chevron" />
    </label>
  )
}
