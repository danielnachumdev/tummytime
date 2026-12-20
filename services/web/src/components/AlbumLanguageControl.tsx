import type { AlbumLang } from '../lib/albumLocale'
import { useAlbumLocale } from './AlbumLocaleContext'
import { Button } from './Button'
import './AlbumLanguageControl.css'

type Props = {
  value: AlbumLang
  onChange: (lang: AlbumLang) => void
}

/** Album / share language switch — updates album strings + direction only. */
export function AlbumLanguageControl({ value, onChange }: Props) {
  const { t } = useAlbumLocale()
  return (
    <div className="album-lang" role="group" aria-label={t('albumLanguageLabel')}>
      <Button
        type="button"
        variant={value === 'en' ? 'secondary' : 'ghost'}
        size="sm"
        lang="en"
        aria-pressed={value === 'en'}
        onClick={() => onChange('en')}
      >
        English
      </Button>
      <Button
        type="button"
        variant={value === 'he' ? 'secondary' : 'ghost'}
        size="sm"
        lang="he"
        aria-pressed={value === 'he'}
        onClick={() => onChange('he')}
      >
        עברית
      </Button>
    </div>
  )
}
