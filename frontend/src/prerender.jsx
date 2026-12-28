import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import i18n, { SITE_LANGUAGES } from './i18n';
import HomePage from './pages/HomePage';
import FaqPage from './pages/FaqPage';
import { languageAddress } from './utils/languageAddress';

const PAGES = [
  { name: 'home', page: '/', Page: HomePage },
  { name: 'faq', page: '/faq', Page: FaqPage },
];

function render({ name, page, Page }, language) {
  const context = {};
  const body = renderToStaticMarkup(
    <HelmetProvider context={context}>
      <StaticRouter location={languageAddress(page, language)}>
        <Page />
      </StaticRouter>
    </HelmetProvider>
  );
  const { title, meta, link, script } = context.helmet;
  return {
    file: language === 'en' ? `${name}.html` : `${name}-${language}.html`,
    language,
    body,
    head: [title, meta, link, script].map(String).join('\n'),
  };
}

/** Used only by scripts/prerender.mjs at build time, never by the site itself. */
export async function renderPublicPages() {
  const files = [];
  for (const language of SITE_LANGUAGES) {
    await i18n.changeLanguage(language);
    files.push(...PAGES.map((page) => render(page, language)));
  }
  return files;
}
