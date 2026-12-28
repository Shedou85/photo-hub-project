/**
 * Runs after `vite build`: writes the homepage and the FAQ as ready HTML for crawlers
 * in every language (dist/home.html, dist/home-lt.html, dist/faq.html...). Visitors still get
 * index.html; see public/.htaccess. Addresses: src/utils/languageAddress.js.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const ROOT = path.join(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const EMPTY_ROOT = '<div id="root"></div>';

const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
if (!template.includes(EMPTY_ROOT)) throw new Error('dist/index.html has no empty #root');

// The pages are bundled for Node first; the bundle is not published
const BUNDLE = path.join(ROOT, 'node_modules/.prerender');
await build({
  root: ROOT,
  logLevel: 'error',
  build: {
    ssr: 'src/prerender.jsx',
    outDir: BUNDLE,
    emptyOutDir: true,
    copyPublicDir: false,
    // Inside node_modules older Node 20 versions read a .js file as CommonJS
    rollupOptions: { output: { entryFileNames: '[name].mjs' } },
  },
  ssr: { noExternal: true },
});

try {
  const { renderPublicPages } = await import(pathToFileURL(path.join(BUNDLE, 'prerender.mjs')));
  for (const { file, language, head, body } of await renderPublicPages()) {
    if (!head.includes('rel="canonical"') || !body.includes('<h1')) throw new Error(`${file} is incomplete`);
    const html = template
      .replace('<html lang="lt">', `<html lang="${language}">`)
      .replace(/<title[\s\S]*?<\/title>/, '')
      .replace(/[ \t]*<meta data-rh="true"[^>]*>\r?\n?/g, '')
      .replace('</head>', () => `${head}\n  </head>`)
      .replace(EMPTY_ROOT, () => `<div id="root">${body}</div>`);
    fs.writeFileSync(path.join(DIST, file), html);
    console.log(`prerendered dist/${file} (${Math.round(html.length / 1024)} kB)`);
  }
} finally {
  fs.rmSync(BUNDLE, { recursive: true, force: true });
}
