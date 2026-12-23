import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '../hooks/usePageTitle'
import { Brand } from './Brand'
import { LanguageToggle } from './LanguageToggle'
import './AuthShell.css'

type Props = {
  title: string
  subtitle?: ReactNode
  footer?: ReactNode
  hero?: ReactNode
  children: ReactNode
}

export function AuthShell({ title, subtitle, footer, hero, children }: Props) {
  const { t } = useTranslation()
  usePageTitle(title)
  return (
    <div className="auth-shell">
      <div className="auth-topline">
        <Brand />
        <LanguageToggle />
      </div>
      <div className="auth-grid">
        {hero === undefined ? (
          <section className="auth-hero">
            <p className="auth-kicker">{t('authKicker')}</p>
            <h1 className="auth-headline">{t('authHeadline')}</h1>
            <p className="auth-lede">{t('tagline')}</p>
            <ul className="auth-points">
              <li>
                <span data-tone="feed-left" />
                {t('authPointLog')}
              </li>
              <li>
                <span data-tone="pee" />
                {t('authPointGrowth')}
              </li>
              <li>
                <span data-tone="poop" />
                {t('authPointFamily')}
              </li>
            </ul>
          </section>
        ) : (
          hero
        )}
        <section className="auth-card">
          <h2 className="auth-title">{title}</h2>
          {subtitle != null && <p className="auth-subtitle">{subtitle}</p>}
          {children}
          {footer != null && <div className="auth-footer">{footer}</div>}
        </section>
      </div>
    </div>
  )
}
