import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from '../locales/en/common.json'
import he from '../locales/he/common.json'

const saved = (() => {
  try {
    return localStorage.getItem('tummytime.locale')
  } catch {
    return null
  }
})()

void i18n.use(initReactI18next).init({
  resources: {
    en: { common: en },
    he: { common: he },
  },
  lng: saved || 'he',
  fallbackLng: 'en',
  ns: ['common'],
  defaultNS: 'common',
  interpolation: { escapeValue: false },
})

i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng
  document.documentElement.dir = lng === 'he' ? 'rtl' : 'ltr'
  try {
    localStorage.setItem('tummytime.locale', lng)
  } catch {
    /* ignore */
  }
})

export default i18n
