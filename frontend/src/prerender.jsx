import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import i18n from './i18n';
import HomePage from './pages/HomePage';
import FaqPage from './pages/FaqPage';

const PAGES = [
  { file: 'home.html', path: '/', Page: HomePage },
  { file: 'faq.html', path: '/faq', Page: FaqPage },
];

/** Used only by scripts/prerender.mjs at build time, never by the site itself. */
export async function renderPublicPages() {
  await i18n.changeLanguage('en');
  return PAGES.map(({ file, path, Page }) => {
    const context = {};
    const body = renderToStaticMarkup(
      <HelmetProvider context={context}>
        <StaticRouter location={path}>
          <Page />
        </StaticRouter>
      </HelmetProvider>
    );
    const { title, meta, link, script } = context.helmet;
    return { file, body, head: [title, meta, link, script].map(String).join('\n') };
  });
}
