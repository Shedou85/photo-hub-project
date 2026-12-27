/** Languages a photographer can choose; the backend accepts the same codes. */
export const PROFILE_LANGUAGES = ['lt', 'en', 'ru', 'pl', 'lv', 'et', 'uk', 'de', 'fr', 'es'];

/** Name of a language written in the interface language, e.g. 'lt' in English is 'Lithuanian'. */
export function languageName(code, locale) {
  const name = new Intl.DisplayNames([locale], { type: 'language' }).of(code);
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}
