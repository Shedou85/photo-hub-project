import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { api } from './openapi.mjs';
import { startBackend } from './stand.mjs';

// stand.mjs compares every answer in these tests with the document
const METHODS = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'];
const ROUTER = fs.readFileSync(path.join(import.meta.dirname, '../backend/index.php'), 'utf8');
let app;
let admin;

const insert = (table, row) => app.sql(
  `INSERT INTO \`${table}\` (${Object.keys(row).map((key) => `\`${key}\``).join(',')})
   VALUES (${Object.values(row).map((v) => (v === null ? 'NULL' : `'${v}'`)).join(',')})`
);
const times = { createdAt: '2026-01-01 10:00:00', updatedAt: '2026-01-01 10:00:00' };
const addCollection = (id, status) => insert('Collection', {
  id, name: id, userId: 'boss', status, shareId: `share${id}`, deliveryToken: `token${id}`, ...times,
});
const signIn = async (id) => {
  await app.clearRateLimits();
  const call = app.browser();
  assert.equal((await call('POST', '/login', { email: `${id}@example.test`, password: 'Test-only-1!' })).status, 200);
  return call;
};
const ok = async (...request) => {
  const answer = await admin(...request);
  assert.equal(answer.status, 200, `${request[0]} ${request[1]}: ${answer.text}`);
  return answer.json;
};

before(async () => {
  app = await startBackend();
  const password = await app.passwordHash('Test-only-1!');
  for (const [id, role] of [['boss', 'ADMIN'], ['member', 'USER'], ['leaver', 'USER']]) {
    await insert('User', { id, email: `${id}@example.test`, name: id, username: id, isProfilePublic: 1, password, role, emailVerified: 1, ...times });
  }
  await addCollection('docs', 'DELIVERED');
  await app.sql("UPDATE Collection SET allowPromotionalUse = 1, isPublicPortfolio = 1, portfolioTitle = 'Docs' WHERE id = 'docs'");
  for (const [table, id, folder] of [['Photo', 'first', ''], ['Photo', 'second', ''], ['EditedPhoto', 'final', '/edited']]) {
    const storagePath = `collections/docs${folder}/${id}.jpg`;
    await insert(table, { id, filename: `${id}.jpg`, storagePath, thumbnailPath: storagePath, collectionId: 'docs', createdAt: times.createdAt });
    await app.putJpeg(storagePath);
  }
  admin = await signIn('boss');
});

test('every route of the router is described', () => {
  const described = Object.keys(api.paths);
  const between = (from, to) => ROUTER.slice(ROUTER.indexOf(from), ROUTER.indexOf(to));
  const cases = (code, pattern) => [...code.matchAll(pattern)].map((match) => match[1]);
  const names = /case '([\w-]+)':/g;
  const routes = [
    ...cases(ROUTER, /case '(\/[^']*)':/g),
    ...cases(between('// Handle /admin/ routes', '// Handle /u/{username}/inquiry'), names).map((name) => `/admin/${name}`),
    ...cases(between('// Handle /deliver/ routes', '// Handle /admin/ routes'), names).map((name) => `/deliver/{deliveryToken}/${name}`),
    ...cases(ROUTER.slice(ROUTER.indexOf('// Handle /collections/{id}')), names).map((name) => `/collections/{id}/${name}`),
  ];
  assert.ok(routes.length > 40, 'the router is read');
  const missing = routes.filter((route) => !described.some((name) => name === route || name.startsWith(`${route}/`)));
  assert.deepEqual(missing, []);
});

test('no text in the document is cut off at a comma', () => {
  // In {a: b, c} YAML reads "c" as a name without a value
  const cut = [];
  const walk = (node, place) => {
    for (const [key, value] of Object.entries(node)) {
      if (value === null && !Array.isArray(node)) cut.push(`${place}/${key}`);
      else if (typeof value === 'object' && value !== null) walk(value, `${place}/${key}`);
    }
  };
  walk(api, '');
  assert.deepEqual(cut, []);
});

test('the document says which requests need the CSRF token', () => {
  const exempt = ROUTER.match(/\$csrfExemptPaths = \[(.*?)\]/)[1].match(/[^', ]+/g);
  for (const [route, item] of Object.entries(api.paths)) {
    for (const method of ['post', 'patch', 'put', 'delete'].filter((name) => item[name])) {
      const isExempt = exempt.includes(route) || route.startsWith('/share/') || route.startsWith('/deliver/');
      const isDescribed = item[method].security.some((scheme) => 'csrf' in scheme);
      // Visitors of a public profile get the token without an account
      if (route !== '/u/{username}/inquiry') assert.equal(isDescribed, !isExempt, `${method} ${route}`);
    }
  }
});

test('the document has the methods that the backend accepts, and no others', async () => {
  await addCollection('probe', 'DRAFT');
  const values = {
    id: 'probe', collectionId: 'probe', photoId: 'nothing', userId: 'nothing', reportId: 'nothing',
    shareId: 'shareprobe', deliveryToken: 'tokenprobe', username: 'boss',
  };
  // A list and its items share one file, so an unexpected method may be described on either of them
  const family = (route) => route.replace(/(\/(\{\w+\}|delete|bulk|status))+$/, '');
  const visitorRoutes = ['/', '/sitemap-profiles.xml']; // These answer every method alike
  const removesTheProbe = (method, route) => method === 'DELETE' && /^(\/admin)?\/collections\/\{id\}$/.test(route);

  for (const [route, item] of Object.entries(api.paths)) {
    if (visitorRoutes.includes(route) || route === '/logout') continue;
    const url = route.replace(/\{(\w+)\}/g, (_, name) => values[name]);
    for (const method of METHODS) {
      await app.clearRateLimits();
      const isDescribed = Boolean(item[method.toLowerCase()]);
      const { status, json } = await admin(method, url, method === 'GET' ? undefined : {});
      const isHandled = status !== 405 && !['Endpoint Not Found', 'Not found'].includes(json?.error);
      if (isDescribed) assert.ok(isHandled || status === 404, `${method} ${route} is described, but the answer is ${status} ${json?.error}`);
      else if (isHandled && status !== 404) {
        const isNearby = Object.entries(api.paths).some(([name, other]) => family(name) === family(route) && other[method.toLowerCase()]);
        assert.ok(isNearby, `${method} ${route} works (${status}), but is not described`);
      }
      if (removesTheProbe(method, route)) await addCollection('probe', 'DRAFT');
    }
  }
});

test('the photographer routes answer as described', async () => {
  await ok('GET', '/csrf-token');
  await ok('GET', '/profile/stats');
  await ok('GET', '/collections/docs/photos');
  await ok('GET', '/collections/docs/edited');
  await ok('GET', '/collections/docs/delivery');
  await ok('GET', '/collections/docs/portfolio');
  await ok('PATCH', '/collections/docs/portfolio', { isPublic: true, title: 'Docs' });
  await ok('PATCH', '/collections/docs/cover', { photoId: 'first' });
  await ok('PATCH', '/collections/docs/reorder', { photos: [{ id: 'second', order: 0 }, { id: 'first', order: 1 }] });
  await ok('POST', '/collections/docs/selections', { photoId: 'first', label: 'FAVORITE' });
  assert.equal((await ok('GET', '/collections/docs/stats')).labelBreakdown.favorite, 1);
  await ok('DELETE', '/collections/docs/selections/first');
  await ok('DELETE', '/collections/docs/photos/second');
  await ok('DELETE', '/profile/branding/logo');
  await ok('DELETE', '/profile/portrait');
  await insert('Payment', { id: 'paid', userId: 'boss', amount: 900, currency: 'eur', status: 'succeeded', plan: 'PRO', createdAt: times.createdAt });
  assert.equal((await ok('GET', '/payments/history')).payments[0].amount, 900);
});

test('the public routes answer as described', async () => {
  await ok('POST', '/collections/docs/promotional', { photoId: 'final' });
  assert.equal((await ok('GET', '/collections/docs/promotional')).photos.length, 1);
  await ok('PATCH', '/collections/docs/promotional', { order: [{ photoId: 'final', order: 2 }] });
  assert.equal((await ok('GET', '/promotional')).photos[0].order, 2);
  await ok('DELETE', '/collections/docs/promotional/final');

  await ok('PATCH', '/profile/public', {
    username: 'boss', isProfilePublic: true, coverPhotoId: 'final', coverFocus: { x: 10, y: 20 },
    languages: ['lt'], sessionTypes: [{ title: 'Wedding' }],
  });
  const page = await ok('GET', '/u/boss');
  assert.equal(page.cover.photo.id, 'final');
  assert.equal(page.collections[0].photos.length, 1);
  assert.equal((await ok('GET', '/u/boss/docs')).collection.photos.length, 1);
  assert.equal((await admin('GET', '/u/boss/docs/final')).status, 302);
  await app.sql("UPDATE User SET coverPath = 'users/boss/cover/a.jpg' WHERE id = 'boss'");
  assert.match((await ok('GET', '/u/boss')).cover.smallUrl, /_small/);
  await ok('GET', '/profile/public');
});

test('the admin routes answer as described', async () => {
  await ok('GET', '/admin/stats');
  await ok('PATCH', '/admin/users/member', { plan: 'PRO' });
  await ok('POST', '/admin/users/bulk', { ids: ['member'], action: 'suspend' });
  await ok('POST', '/admin/users/bulk', { ids: ['member'], action: 'activate' });
  assert.equal((await ok('GET', '/admin/users?search=member')).users.length, 1);
  assert.ok((await ok('GET', '/admin/collections')).collections.length);
  assert.ok((await ok('GET', '/admin/audit-log')).logs.length);
  await insert('Download', { id: 'd1', collectionId: 'docs', downloadType: 'ZIP', downloadedAt: times.createdAt });
  assert.equal((await ok('GET', '/admin/download-stats')).totals.totalZip, 1);
  await ok('POST', '/feedback', { type: 'BUG', subject: 'Subject', description: 'Text' });
  const [report] = (await ok('GET', '/admin/feedback')).reports;
  await ok('PATCH', `/admin/feedback/${report.id}`, { status: 'RESOLVED' });
  assert.equal((await admin('POST', '/admin/cleanup-originals')).status, 409);
  await ok('DELETE', '/admin/users/leaver');
  assert.equal((await (await signIn('member'))('GET', '/admin/stats')).status, 403);
});
