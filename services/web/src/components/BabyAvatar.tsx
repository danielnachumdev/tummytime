import { useAlbumLocale } from './AlbumLocaleContext'
import { Icon } from './Icon'
import './BabyAvatar.css'

type Size = 'sm' | 'md' | 'lg'
type Sex = 'female' | 'male' | 'other' | string | null | undefined

type Props = {
  name: string
  avatarUrl?: string | null
  sex?: Sex
  size?: Size
  className?: string
}

const ICON_SIZE: Record<Size, number> = {
  sm: 15,
  md: 18,
  lg: 24,
}

function sexTone(sex: Sex): 'female' | 'male' | 'neutral' {
  if (sex === 'female' || sex === 'male') return sex
  return 'neutral'
}

export function BabyAvatar({ name, avatarUrl, sex, size = 'md', className }: Props) {
  const { t } = useAlbumLocale()
  const tone = sexTone(sex)
  const classes = [
    'baby-avatar',
    `baby-avatar-${size}`,
    avatarUrl ? 'has-photo' : `baby-avatar-sex-${tone}`,
    className,
  ]
    .filter(Boolean)
    .join(' ')

  if (avatarUrl) {
    return (
      <span className={classes} aria-hidden="true">
        <img src={avatarUrl} alt="" />
      </span>
    )
  }

  return (
    <span className={classes} role="img" aria-label={t('babyAvatar', { name: name.trim() || t('babies') })}>
      <Icon name="baby" size={ICON_SIZE[size]} />
    </span>
  )
}
