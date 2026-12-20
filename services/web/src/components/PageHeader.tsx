import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '../hooks/usePageTitle'
import { ButtonLink } from './Button'
import './PageHeader.css'

type Props = {
  title: string
  titleClassName?: string
  eyebrow?: ReactNode
  subtitle?: ReactNode
  leading?: ReactNode
  backTo?: string
  actions?: ReactNode
}

export function PageHeader({ title, titleClassName, eyebrow, subtitle, leading, backTo, actions }: Props) {
  const { t } = useTranslation()
  usePageTitle(title)
  return (
    <header className="page-header">
      {backTo && (
        <ButtonLink
          to={backTo}
          variant="ghost"
          size="sm"
          icon="arrowLeft"
          className="page-back"
        >
          {t('back')}
        </ButtonLink>
      )}
      <div className="page-header-main">
        <div className="page-header-identity">
          {leading}
          <div className="page-header-text">
            {eyebrow != null && <p className="page-eyebrow">{eyebrow}</p>}
            <h1 className={titleClassName ? `page-title ${titleClassName}` : 'page-title'}>{title}</h1>
            {subtitle != null && <p className="page-subtitle">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="page-actions">{actions}</div>}
      </div>
    </header>
  )
}
