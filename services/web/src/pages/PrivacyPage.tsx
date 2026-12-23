import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type SiteInfo } from '../api'
import { Brand } from '../components/Brand'
import { LanguageToggle } from '../components/LanguageToggle'
import { usePageTitle } from '../hooks/usePageTitle'
import './PrivacyPage.css'

const PRIVACY_UPDATED = new Date(2026, 11, 23)

type Section = {
  id: string
  title: string
  body?: ReactNode[]
  items?: string[]
  after?: ReactNode[]
}

function ListItem({ text }: { text: string }) {
  const split = text.indexOf(':')
  if (split < 0) return <li>{text}</li>
  return (
    <li>
      <strong>{text.slice(0, split + 1)}</strong>
      {text.slice(split + 1)}
    </li>
  )
}

function useSiteInfo(): SiteInfo | null {
  const [info, setInfo] = useState<SiteInfo | null>(null)

  useEffect(() => {
    let cancelled = false
    void api
      .siteInfo()
      .then((body) => {
        if (!cancelled) setInfo(body)
      })
      .catch(() => {
        if (!cancelled) setInfo(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return info
}

export function PrivacyPage() {
  const { t, i18n } = useTranslation()
  usePageTitle(t('privacyTitle'))
  const site = useSiteInfo()
  const operator = site?.operator_name ?? null
  const email = site?.contact_email ?? null
  const updated = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' }).format(
    PRIVACY_UPDATED,
  )

  const contact = email
    ? t('privacyContactEmail')
    : operator
      ? t('privacyContactNamed', { name: operator })
      : t('privacyContactGeneric')

  const sections: Section[] = [
    {
      id: 'operator',
      title: 'privacyOperatorTitle',
      body: [
        operator
          ? t('privacyOperatorNamed', { name: operator })
          : t('privacyOperatorGeneric'),
        t('privacyOperatorOpenSource'),
      ],
    },
    {
      id: 'collect',
      title: 'privacyCollectTitle',
      body: [t('privacyCollectIntro')],
      items: [
        'privacyCollectAccount',
        'privacyCollectFamily',
        'privacyCollectRequests',
        'privacyCollectInvites',
        'privacyCollectPush',
        'privacyCollectTokens',
        'privacyCollectLupa',
        'privacyCollectLogs',
      ],
    },
    {
      id: 'use',
      title: 'privacyUseTitle',
      items: ['privacyUseService', 'privacyUseSecurity', 'privacyUseImprove'],
      after: [t('privacyUseStats')],
    },
    { id: 'cookies', title: 'privacyCookiesTitle', body: [t('privacyCookiesBody')] },
    {
      id: 'services',
      title: 'privacyServicesTitle',
      body: [t('privacyServicesIntro')],
      items: [
        'privacyServicesEmail',
        'privacyServicesPush',
        'privacyServicesFonts',
        'privacyServicesMusic',
        'privacyServicesLupa',
        'privacyServicesHosting',
      ],
    },
    { id: 'retention', title: 'privacyRetentionTitle', body: [t('privacyRetentionBody')] },
    { id: 'security', title: 'privacySecurityTitle', body: [t('privacySecurityBody')] },
    {
      id: 'choices',
      title: 'privacyRightsTitle',
      body: [t('privacyRightsIntro')],
      items: [
        'privacyRightsExport',
        'privacyRightsCorrect',
        'privacyRightsDelete',
        'privacyRightsNotifications',
        'privacyRightsAsk',
      ],
    },
    { id: 'children', title: 'privacyChildrenTitle', body: [t('privacyChildrenBody')] },
    { id: 'links', title: 'privacyShareTitle', body: [t('privacyShareBody')] },
    { id: 'changes', title: 'privacyChangesTitle', body: [t('privacyChangesBody')] },
    {
      id: 'contact',
      title: 'privacyContactTitle',
      body: [
        contact,
        ...(email
          ? [
              <a key="email" className="privacy-contact-email" href={`mailto:${email}`} dir="ltr">
                {email}
              </a>,
            ]
          : []),
      ],
    },
  ]

  return (
    <div className="privacy">
      <header className="privacy-top">
        <Brand />
        <LanguageToggle />
      </header>
      <main className="privacy-main">
        <p className="privacy-kicker">{t('privacyKicker')}</p>
        <h1>{t('privacyTitle')}</h1>
        <p className="privacy-updated">{t('privacyUpdated', { date: updated })}</p>
        <p className="privacy-lede">{t('privacySummary')}</p>
        {sections.map((section) => (
          <section
            key={section.id}
            id={`privacy-${section.id}`}
            className="privacy-section"
            aria-labelledby={`privacy-${section.id}-title`}
          >
            <h2 id={`privacy-${section.id}-title`}>{t(section.title)}</h2>
            {section.body?.map((line, index) => <p key={index}>{line}</p>)}
            {section.items && (
              <ul>
                {section.items.map((item) => (
                  <ListItem key={item} text={t(item)} />
                ))}
              </ul>
            )}
            {section.after?.map((line, index) => <p key={index}>{line}</p>)}
          </section>
        ))}
        <p className="privacy-back">
          <Link to="/">{t('privacyBack')}</Link>
        </p>
      </main>
    </div>
  )
}
