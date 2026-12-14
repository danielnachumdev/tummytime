import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '../lib/usePageTitle'
import { ButtonLink } from './Button'

type Props = {
  title: string
  eyebrow?: ReactNode
  subtitle?: ReactNode
  backTo?: string
  actions?: ReactNode
}

export function PageHeader({ title, eyebrow, subtitle, backTo, actions }: Props) {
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
        <div className="page-header-text">
          {eyebrow != null && <p className="page-eyebrow">{eyebrow}</p>}
          <h1 className="page-title">{title}</h1>
          {subtitle != null && <p className="page-subtitle">{subtitle}</p>}
        </div>
        {actions && <div className="page-actions">{actions}</div>}
      </div>
    </header>
  )
}
