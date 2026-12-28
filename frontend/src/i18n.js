import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import en from './locales/en.json';
import lt from './locales/lt.json';
import ru from './locales/ru.json';
import { parseLanguageAddress } from './utils/languageAddress';

/** Languages of the site and of its emails. */
export const SITE_LANGUAGES = ['lt', 'en', 'ru'];

const detector = new LanguageDetector();
// /lt and /ru decide the language before the saved choice does
detector.addDetector({
  name: 'address',
  lookup: () => (typeof window === 'undefined' ? undefined : parseLanguageAddress(window.location.pathname)?.language ?? undefined),
});

i18n
  .use(detector)
  .use(initReactI18next)
  .init({
    resources: { en: { translation: en }, lt: { translation: lt }, ru: { translation: ru } },
    fallbackLng: 'lt',
    supportedLngs: SITE_LANGUAGES,
    detection: {
      order: ['address', 'localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'pixelforge_lang',
    },
    interpolation: { escapeValue: false },
  });

export default i18n;
