import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { Icon, type IconName } from './Icon'
import './Button.css'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'md' | 'sm' | 'lg'

type CommonProps = {
  variant?: Variant
  size?: Size
  icon?: IconName
  iconEnd?: IconName
  block?: boolean
  iconOnly?: boolean
  children?: ReactNode
}

function classes({ variant = 'secondary', size = 'md', block, iconOnly }: CommonProps, extra?: string) {
  return [
    'btn',
    `btn-${variant}`,
    size !== 'md' && `btn-${size}`,
    block && 'btn-block',
    iconOnly && 'btn-icon',
    extra,
  ]
    .filter(Boolean)
    .join(' ')
}

function Content({ icon, iconEnd, children, size }: CommonProps) {
  const iconSize = size === 'sm' ? 16 : 18
  return (
    <>
      {icon && <Icon name={icon} size={iconSize} />}
      {children != null && <span className="btn-label">{children}</span>}
      {iconEnd && <Icon name={iconEnd} size={iconSize} />}
    </>
  )
}

type ButtonProps = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { busy?: boolean }

export function Button({
  variant,
  size,
  icon,
  iconEnd,
  block,
  iconOnly,
  busy,
  className,
  children,
  type = 'button',
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={classes({ variant, size, block, iconOnly }, className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      <Content icon={icon} iconEnd={iconEnd} size={size}>
        {children}
      </Content>
    </button>
  )
}

type ButtonLinkProps = CommonProps & Omit<LinkProps, 'children'>

export function ButtonLink({
  variant,
  size,
  icon,
  iconEnd,
  block,
  iconOnly,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link className={classes({ variant, size, block, iconOnly }, className)} {...rest}>
      <Content icon={icon} iconEnd={iconEnd} size={size}>
        {children}
      </Content>
    </Link>
  )
}
