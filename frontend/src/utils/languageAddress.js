/**
 * Pages that have their own address in every language, so that search engines can list each one:
 * "/" and "/faq" are English for them, "/lt" and "/ru/faq" are the translations.
 * Visitors who open an address without a language still see their own language.
 */
const PAGES = ['/', '/faq'];
const PREFIXES = ['lt', 'ru'];

/**
 * @param {string} pathname
 * @returns {{page: string, language: string|null}|null} null when the page has one address for all languages
 */
export function parseLanguageAddress(pathname) {
  // The router ignores letter case too
  const path = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const language = PREFIXES.find((prefix) => path === `/${prefix}` || path.startsWith(`/${prefix}/`)) ?? null;
  const page = language ? path.slice(language.length + 1) || '/' : path;
  return PAGES.includes(page) ? { page, language } : null;
}

/** Address of "/" or "/faq" in the given language. */
export function languageAddress(page, language) {
  if (!PREFIXES.includes(language)) return page;
  return page === '/' ? `/${language}` : `/${language}${page}`;
}

/** Every address of a page: "/", "/lt", "/ru". */
export const allAddresses = (page) => [null, ...PREFIXES].map((language) => languageAddress(page, language));

/** For <link rel="alternate" hreflang>. "/" is also for everybody whose language is missing. */
export const languageAlternates = (page) => [
  { hreflang: 'x-default', path: page },
  { hreflang: 'en', path: page },
  ...PREFIXES.map((language) => ({ hreflang: language, path: languageAddress(page, language) })),
];
