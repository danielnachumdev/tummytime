import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { albumDir, normalizeAlbumLang, type AlbumLang } from '../lib/albumLocale'

type AlbumLocaleValue = {
  lang: AlbumLang
  dir: 'rtl' | 'ltr'
  t: TFunction
}

const AlbumLocaleContext = createContext<AlbumLocaleValue | null>(null)

/** Scoped i18n + direction for album / public share (does not change the app chrome language). */
export function AlbumLocaleProvider({
  lang,
  children,
}: {
  lang: AlbumLang
  children: ReactNode
}) {
  const { i18n } = useTranslation()
  const value = useMemo<AlbumLocaleValue>(() => {
    const normalized = normalizeAlbumLang(lang)
    return {
      lang: normalized,
      dir: albumDir(normalized),
      t: i18n.getFixedT(normalized),
    }
  }, [i18n, lang])
  return <AlbumLocaleContext.Provider value={value}>{children}</AlbumLocaleContext.Provider>
}

/** Prefer album scope; fall back to the app language when outside a provider. */
export function useAlbumLocale(): AlbumLocaleValue {
  const ctx = useContext(AlbumLocaleContext)
  const { t, i18n } = useTranslation()
  return useMemo(() => {
    if (ctx) return ctx
    const lang = normalizeAlbumLang(i18n.language)
    return { lang, dir: albumDir(lang), t }
  }, [ctx, i18n.language, t])
}
