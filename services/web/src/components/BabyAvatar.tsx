type Size = 'sm' | 'md' | 'lg'

type Props = {
  name: string
  avatarUrl?: string | null
  size?: Size
  className?: string
}

function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '·'
}

export function BabyAvatar({ name, avatarUrl, size = 'md', className }: Props) {
  const classes = ['baby-avatar', `baby-avatar-${size}`, className].filter(Boolean).join(' ')
  if (avatarUrl) {
    return (
      <span className={`${classes} has-photo`} aria-hidden="true">
        <img src={avatarUrl} alt="" />
      </span>
    )
  }
  return (
    <span className={classes} aria-hidden="true">
      {initialOf(name)}
    </span>
  )
}
