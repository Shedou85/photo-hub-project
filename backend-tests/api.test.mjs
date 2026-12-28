import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startBackend } from './stand.mjs';

const PASSWORD = 'Test-only-1!';
const NEW_PASSWORD = 'Test-only-2!';
let app;
let hash;

const addUser = (id, extra = {}) => {
  const row = {
    id, email: `${id}@example.test`, name: id, password: hash, role: 'USER', status: 'ACTIVE', plan: 'FREE_TRIAL',
    emailVerified: 1, createdAt: '2026-01-01', updatedAt: '2026-01-01', ...extra,
  };
  return insert('User', row);
};
const insert = (table, row) => app.sql(
  `INSERT INTO \`${table}\` (${Object.keys(row).join(',')}) VALUES (${Object.values(row)
    .map((v) => (v === null ? 'NULL' : `'${String(v).replaceAll("'", "''")}'`)).join(',')})`
);
const addCollection = (id, userId, status, extra = {}) => insert('Collection', {
  id, name: id, userId, status, shareId: `share${id}`, createdAt: '2026-01-01', updatedAt: '2026-01-01', ...extra,
});
const addPhoto = async (table, id, collectionId, filename = `${id}.jpg`) => {
  const folder = `collections/${collectionId}${table === 'EditedPhoto' ? '/edited' : ''}`;
  const storagePath = `${folder}/${id}.jpg`;
  const thumbnailPath = `${folder}/thumbs/${id}_thumb.jpg`;
  await insert(table, { id, filename, storagePath, thumbnailPath, collectionId, createdAt: '2026-01-01' });
  await app.putJpeg(storagePath);
  await app.putJpeg(thumbnailPath);
  return [storagePath, thumbnailPath];
};
const signIn = async (id, password = PASSWORD) => {
  await app.clearRateLimits(); // All tests come from one IP address
  const call = app.browser();
  const response = await call('POST', '/login', { email: `${id}@example.test`, password });
  assert.equal(response.status, 200, response.text);
  return call;
};

before(async () => {
  app = await startBackend();
  hash = await app.passwordHash(PASSWORD);
});

test('sign-in and /auth/me return the branding settings', async () => {
  await addUser('brand', { brandingSettings: '{"logoHeight":40}' });
  const call = await signIn('brand');
  assert.equal((await call('GET', '/auth/me')).json.user.brandingSettings.logoHeight, 40);
});

test('a new password signs out the other devices only', async () => {
  await addUser('devices');
  const phone = await signIn('devices');
  const laptop = await signIn('devices');
  const changed = await laptop('PATCH', '/profile/me', { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, password: NEW_PASSWORD });
  assert.equal(changed.status, 200, changed.text);
  assert.equal((await laptop('GET', '/auth/me')).status, 200);
  assert.equal((await phone('GET', '/auth/me')).status, 401);
});

test('suspended users and former admins lose access at once', async () => {
  await addUser('boss', { role: 'ADMIN' });
  const call = await signIn('boss');
  assert.equal((await call('GET', '/admin/download-stats')).status, 200);
  await app.sql("UPDATE User SET role = 'USER' WHERE id = 'boss'");
  assert.equal((await call('GET', '/admin/download-stats')).status, 403);
  await app.sql("UPDATE User SET status = 'SUSPENDED' WHERE id = 'boss'");
  assert.equal((await call('GET', '/auth/me')).status, 401);
});

test('the share page never gives the address of an original', async () => {
  await addUser('share');
  await addCollection('sel', 'share', 'SELECTING');
  await addPhoto('Photo', 'orig1', 'sel');
  const visitor = app.browser();
  for (const status of ['SELECTING', 'REVIEWING']) {
    await app.sql(`UPDATE Collection SET status = '${status}' WHERE id = 'sel'`);
    const page = await visitor('GET', '/share/sharesel');
    assert.equal(page.status, 200, page.text);
    assert.equal(page.json.collection.watermarked, true);
    assert.doesNotMatch(page.text, /storagePath|"thumbnailPath/);
    const preview = await visitor('GET', '/share/sharesel/preview/orig1');
    assert.equal(preview.headers['content-type'][0], 'image/jpeg', preview.text);
  }
});

test('an expired link closes the selections too', async () => {
  await addUser('expired');
  await addCollection('old', 'expired', 'SELECTING', { expiresAt: '2026-01-02 00:00:00' });
  const visitor = app.browser();
  assert.equal((await visitor('GET', '/share/shareold')).status, 410);
  assert.equal((await visitor('GET', '/share/shareold/selections')).status, 410);
  assert.equal((await visitor('DELETE', '/share/shareold/selections/x')).status, 410);
});

test('the client email has to be an email', async () => {
  await addUser('mail');
  const call = await signIn('mail');
  assert.equal((await call('POST', '/collections', { name: 'X', clientEmail: 'nope' })).json.error, 'CLIENT_EMAIL_INVALID');
  const created = await call('POST', '/collections', { name: 'X', clientEmail: 'client@example.test' });
  const url = `/collections/${created.json.collection.id}`;
  assert.equal((await call('PATCH', url, { clientEmail: 'a@b' })).json.error, 'CLIENT_EMAIL_INVALID');
  assert.equal((await call('PATCH', url, { clientEmail: '' })).json.collection.clientEmail, null);
});

test('free mode never schedules a deletion, and the ZIP lists missing photos', async () => {
  await addUser('deliver');
  await addCollection('done', 'deliver', 'REVIEWING', { name: 'Jūra' });
  await addPhoto('EditedPhoto', 'e1', 'done', 'A.jpg');
  await addPhoto('EditedPhoto', 'e2', 'done', 'a.jpg');
  await insert('EditedPhoto', { id: 'e3', filename: 'B.jpg', storagePath: 'gone.jpg', collectionId: 'done', createdAt: '2026-01-01' });
  const call = await signIn('deliver');
  assert.equal((await call('PATCH', '/collections/done', { status: 'DELIVERED' })).status, 200);
  const [{ deliveryToken }] = await app.sql("SELECT deliveryToken FROM Collection WHERE id = 'done'");

  const zip = await app.browser()('GET', `/deliver/${deliveryToken}/zip`);
  assert.match(zip.text, /^\[A\.jpg\]\[a \(2\)\.jpg\]\[MISSING-PHOTOS\.txt: [\s\S]*B\.jpg/);
  assert.match(zip.headers['content-disposition'][0], /filename\*=UTF-8''J%C5%ABra\.zip/);

  const [dates] = await app.sql(
    "SELECT status, originalsCleanupAt, autoArchiveAt, deleteAt FROM Collection WHERE id = 'done'"
  );
  assert.deepEqual(dates, { status: 'DOWNLOADED', originalsCleanupAt: null, autoArchiveAt: null, deleteAt: null });
});

test('maintenance scripts do not run from the web', async () => {
  for (const script of ['auto-archive', 'cleanup-archived', 'cleanup-originals', 'daily-digest'].map((n) => `cron/${n}`)
    .concat(['generate-lqip', 'generate-thumbnails', 'migrate-to-r2', 'randomize-storage-keys'].map((n) => `migrations/${n}`))) {
    assert.deepEqual(await app.runFile(`${script}.php`), { status: 404, text: '' }, script);
  }
});

test('deleting an account needs the password and removes its files', async () => {
  await addUser('leaver', { portraitPath: 'users/leaver/p.jpg' });
  await app.putJpeg('users/leaver/p.jpg');
  await addCollection('mine', 'leaver', 'DELIVERED');
  const files = [...await addPhoto('Photo', 'm1', 'mine'), ...await addPhoto('EditedPhoto', 'm2', 'mine'), 'users/leaver/p.jpg'];
  const call = await signIn('leaver');

  assert.equal((await call('DELETE', '/profile/me', { password: 'wrong' })).json.error, 'PASSWORD_INCORRECT');
  assert.ok(files.every(app.hasFile));

  assert.equal((await call('DELETE', '/profile/me', { password: PASSWORD })).status, 200);
  assert.deepEqual(await app.sql("SELECT id FROM User WHERE id = 'leaver'"), []);
  assert.ok(!files.some(app.hasFile));
  assert.equal((await call('GET', '/auth/me')).status, 401);
});

test('an account with an active subscription cannot be deleted', async () => {
  await addUser('payer');
  const call = await signIn('payer');
  await app.sql("UPDATE User SET stripeSubscriptionId = 'sub_x', subscriptionStatus = 'ACTIVE' WHERE id = 'payer'");
  assert.equal((await call('DELETE', '/profile/me', { password: PASSWORD })).json.error, 'ACTIVE_SUBSCRIPTION');
});

test('Google sign-in removes a password that somebody else set on an unconfirmed address', async () => {
  await addUser('victim', { emailVerified: 0 });
  await addUser('owner');
  for (const id of ['victim', 'owner']) {
    const call = app.browser();
    const response = await call('POST', '/auth/google', { credential: `g-${id}|${id}@example.test` });
    assert.equal(response.status, 200, response.text);
    assert.equal(response.json.user.hasPassword, id === 'owner');
    assert.equal((await call('GET', '/auth/me')).status, 200);
  }
  await app.clearRateLimits();
  const attacker = await app.browser()('POST', '/login', { email: 'victim@example.test', password: PASSWORD });
  assert.equal(attacker.status, 401);
  await signIn('owner');
});

test('an account without a password is deleted by typing its email', async () => {
  await addUser('typed', { password: null });
  const call = app.browser();
  await call('POST', '/auth/google', { credential: 'g-typed|typed@example.test' });
  assert.equal((await call('DELETE', '/profile/me', { email: 'other@example.test' })).json.error, 'EMAIL_MISMATCH');
  assert.equal((await call('DELETE', '/profile/me', { email: 'Typed@example.test' })).status, 200);
});

test('the profile sitemap lists public profiles only', async () => {
  await addUser('public', { username: 'visible', isProfilePublic: 1 });
  await addUser('private', { username: 'hidden', isProfilePublic: 0 });
  const { text } = await app.browser()('GET', '/sitemap-profiles.xml');
  assert.match(text, /<loc>https:\/\/pixelforge\.pro\/visible<\/loc>/);
  assert.doesNotMatch(text, /hidden|@/);
});

test('account emails come in the language of the page, then of the account', async () => {
  await app.clearRateLimits();
  app.takeMails();
  const call = app.browser();
  const email = 'fresh@example.test';
  assert.equal((await call('POST', '/register', { email, password: PASSWORD, locale: 'lt' })).json.emailSent, true);
  await call('POST', '/forgot-password', { email });
  await call('POST', '/forgot-password', { email, locale: 'ru' });
  await call('POST', '/resend-verification', { email, locale: 'xx' });
  assert.deepEqual(app.takeMails().map((mail) => mail.subject), [
    'Patvirtinkite „PixelForge“ paskyrą', 'Pakeiskite „PixelForge“ slaptažodį', 'Смена пароля PixelForge', 'Patvirtinkite „PixelForge“ paskyrą',
  ]);
});

test('collection emails use the language of the client and of the photographer', async () => {
  await addUser('polyglot', { name: 'Ann' });
  const call = await signIn('polyglot');
  assert.equal((await call('PATCH', '/profile/me', { locale: 'de' })).status, 400);
  assert.equal((await call('PATCH', '/profile/me', { locale: 'ru' })).json.user.locale, 'ru');
  assert.equal((await call('GET', '/auth/me')).json.user.locale, 'ru');

  const created = await call('POST', '/collections', {
    name: 'A & <b>', clientName: 'Jonas {collection}', clientEmail: 'client@example.test', clientLocale: 'lt',
  });
  const { id, shareId } = created.json.collection;
  const url = `/collections/${id}`;
  await app.sql(`UPDATE Collection SET emailNotifications = 1 WHERE id = '${id}'`);
  await addPhoto('Photo', 'poly1', id);
  await addPhoto('EditedPhoto', 'poly2', id);
  app.takeMails();

  await call('PATCH', url, { status: 'SELECTING' });
  await app.browser()('PATCH', `/share/${shareId}`, { status: 'REVIEWING' });
  assert.equal((await call('PATCH', url, { clientLocale: 'xx' })).json.collection.clientLocale, null);
  await call('PATCH', url, { status: 'DELIVERED' });
  const [{ deliveryToken }] = await app.sql(`SELECT deliveryToken FROM Collection WHERE id = '${id}'`);
  await app.browser()('GET', `/deliver/${deliveryToken}/zip`);

  const mails = app.takeMails();
  assert.deepEqual(mails.map((mail) => [mail.to, mail.subject]), [
    ['client@example.test', 'Jūsų galerija paruošta: A & <b>'],
    ['polyglot@example.test', 'Клиент выбрал фотографии: A & <b>'],
    ['client@example.test', 'Ваши фотографии готовы: A & <b>'],
    ['polyglot@example.test', 'Клиент скачал фотографии: A & <b>'],
  ]);
  assert.match(mails[0].html, /lang="lt"[\s\S]*A &amp; &lt;b&gt;<\/strong>/);
  assert.match(mails[0].text, new RegExp(`https://pixelforge\\.pro/share/${shareId}`));
  assert.match(mails[2].text, /Здравствуйте, Jonas \{collection\}!/);
  for (const mail of mails) assert.doesNotMatch(mail.html, /<b>/);
});

test('every email exists in every language', async () => {
  const missing = await app.runCode(`<?php
    require '/app/helpers/locale.php';
    require '/app/helpers/mail-texts.php';
    foreach (MAIL_TEXTS + ['common' => MAIL_COMMON_TEXTS] as $type => $texts)
      foreach (SUPPORTED_LOCALES as $locale)
        if (array_diff_key($texts['en'], array_filter($texts[$locale] ?? []))) echo "$type/$locale ";`);
  assert.equal(missing, '');
});
