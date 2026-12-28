import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PHP } from '@php-wasm/universal';
import { loadNodeRuntime } from '@php-wasm/node';

const FRONTEND = path.join(import.meta.dirname, '../frontend');
let php;

/** Opens a page as a crawler would, with a prepared API answer. */
const open = async (url, status, data = null) => {
  php.writeFile('/answer.json', JSON.stringify([status, data]));
  const response = await php.run({ scriptPath: '/site/profile-meta.php', relativeUri: url });
  return { status: response.httpStatusCode, text: response.text };
};
const profile = (extra = {}) => ({
  name: 'Ona', username: 'ona', tagline: null, bio: null, location: null, sessionTypes: [], ...extra,
});

before(async () => {
  php = new PHP(await loadNodeRuntime('8.3', { emscriptenOptions: { processId: 1 } }));
  php.mkdir('/site');
  const source = fs.readFileSync(path.join(FRONTEND, 'public/profile-meta.php'), 'utf8').replaceAll('\r', '');
  const stubbed = source.replace(
    /function fetchApi[\s\S]*?\n}/,
    "function fetchApi(string $path): array { return json_decode(file_get_contents('/answer.json'), true); }"
  );
  assert.notEqual(stubbed, source);
  php.writeFile('/site/profile-meta.php', stubbed);
  php.writeFile('/site/index.html', fs.readFileSync(path.join(FRONTEND, 'index.html'), 'utf8'));
});

test('a profile has its own title, description, photo and canonical address, once each', async () => {
  const { status, text } = await open('/ona', 200, {
    profile: profile({ tagline: 'Vestuvės $1 ir šeimos' }),
    cover: { imageUrl: 'https://r2.test/cover.jpg' },
    collections: [{ id: 'c1', title: 'Miškas', photos: [{ id: 'p1' }] }],
  });
  assert.equal(status, 200);
  assert.match(text, /<title>Ona – Photographer \| PixelForge<\/title>/);
  assert.match(text, /name="description" content="Vestuvės \$1 ir šeimos"/);
  assert.match(text, /property="og:image" content="https:\/\/r2\.test\/cover\.jpg"/);
  assert.match(text, /rel="canonical" href="https:\/\/pixelforge\.pro\/ona"/);
  assert.match(text, /<div id="root"><h1>Ona<\/h1>.*href="\/ona\/c1">Miškas</);
  for (const tag of ['<title', 'og:title', 'og:image"', 'name="description"', 'rel="canonical"']) {
    assert.equal(text.split(tag).length, 2, tag);
  }
});

test('text typed by a photographer cannot become HTML', async () => {
  const { text } = await open('/ona', 200, {
    profile: profile({ name: '"><script>alert(1)</script>', bio: '<img src=x onerror=alert(1)>' }), cover: null, collections: [],
  });
  assert.ok(!text.includes('<script>alert'));
  assert.ok(!text.includes('<img src=x'));
  assert.match(text, /og-image\.png/);
});

test('without a cover the newest collection gives the photo', async () => {
  const { text } = await open('/ona', 200, {
    profile: profile(), cover: null, collections: [{ id: 'c1', title: 'A', photos: [{ id: 'p1' }] }],
  });
  assert.match(text, /og:image" content="https:\/\/api\.pixelforge\.pro\/backend\/u\/ona\/c1\/p1"/);
});

test('a gallery has its own title and address', async () => {
  const { text } = await open('/ona/c1', 200, {
    photographer: { name: 'Ona', username: 'ona' }, collection: { id: 'c1', title: 'Miškas', photos: [{ id: 'p1' }] },
  });
  assert.match(text, /<title>Miškas – Ona \| PixelForge<\/title>/);
  assert.match(text, /rel="canonical" href="https:\/\/pixelforge\.pro\/ona\/c1"/);
});

test('an unknown address is 404 and a failed API gives the ordinary page', async () => {
  assert.equal((await open('/blog', 404)).status, 404);
  const failed = await open('/ona', 0);
  assert.equal(failed.status, 200);
  assert.match(failed.text, /<div id="root"><\/div>/);
});
