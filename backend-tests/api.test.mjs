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
  for (const script of ['auto-archive', 'cleanup-archived', 'cleanup-originals', 'daily-digest', 'expiry-reminders', 'error-watch'].map((n) => `cron/${n}`)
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

test('the photographer sees what became of the client email, and can send it again', async () => {
  await app.clearRateLimits();
  app.takeMails();
  await addUser('sender');
  await addUser('nosy');
  await addCollection('mailed', 'sender', 'DRAFT', { clientEmail: 'kid@example.test', clientLocale: 'en', emailNotifications: 1, isPortfolioOnly: 0 });
  const call = await signIn('sender');
  const url = '/collections/mailed';
  const last = async () => (await call('GET', url)).json.collection.lastClientEmail;
  const send = async () => (await call('POST', `${url}/client-email`)).json;

  assert.equal(await last(), null);
  assert.equal((await send()).error, 'CLIENT_EMAIL_NOT_POSSIBLE'); // A draft has nothing to show
  const changed = (await call('PATCH', url, { status: 'SELECTING' })).json.collection.lastClientEmail;
  assert.deepEqual([changed.status, changed.to], ['SENDING', 'kid@example.test']);
  assert.equal((await last()).status, 'SENT');
  assert.ok(Math.abs(new Date((await last()).at) - Date.now()) < 60_000);

  app.setMailDown(true);
  assert.equal((await send()).lastClientEmail.status, 'FAILED');
  app.setMailDown(false);

  // A corrected address, with the automatic emails off
  await call('PATCH', url, { clientEmail: 'kit@example.test', emailNotifications: false });
  assert.deepEqual([(await last()).status, (await last()).to], ['FAILED', 'kid@example.test']);
  app.takeMails();
  const sent = (await send()).lastClientEmail;
  assert.deepEqual([sent.status, sent.to], ['SENT', 'kit@example.test']);
  assert.deepEqual(app.takeMails().map((mail) => mail.to), ['kit@example.test']);

  for (let i = 0; i < 9; i++) assert.equal((await send()).lastClientEmail.status, 'SENT');
  assert.equal((await send()).lastClientEmail.status, 'LIMIT');

  // Two requests at once send one email; a script that died does not block for ever
  const seconds = (ago) => new Date(Date.now() - ago * 1000).toISOString().slice(0, 23).replace('T', ' ');
  await app.sql(`UPDATE Collection SET clientEmailStatus = 'SENDING', clientEmailAt = '${seconds(10)}' WHERE id = 'mailed'`);
  assert.equal((await send()).error, 'CLIENT_EMAIL_SENDING');
  await app.sql(`UPDATE Collection SET clientEmailAt = '${seconds(130)}' WHERE id = 'mailed'`);
  assert.equal((await last()).status, 'FAILED');
  assert.equal((await send()).lastClientEmail.status, 'LIMIT');

  await app.sql("UPDATE Collection SET expiresAt = '2026-01-01 00:00:00' WHERE id = 'mailed'");
  assert.equal((await send()).error, 'LINK_EXPIRED');
  assert.equal((await (await signIn('nosy'))('POST', `${url}/client-email`)).status, 404);
  assert.equal((await app.browser()('POST', `${url}/client-email`)).status, 401);

  // The next stage has its own email; here the automatic one is off
  await call('PATCH', url, { status: 'REVIEWING' });
  assert.equal((await call('PATCH', url, { status: 'DELIVERED' })).json.collection.lastClientEmail, null);
  await app.clearRateLimits();
  await send();
  assert.match(app.takeMails().at(-1).text, /\/deliver\//);

  // Restored from the archive: quietly, or with a new email
  await call('PATCH', url, { emailNotifications: true });
  await call('PATCH', url, { status: 'ARCHIVED' });
  await call('PATCH', url, { status: 'DOWNLOADED' });
  assert.equal((await last()).status, 'SENT');
  assert.equal(app.takeMails().length, 0);
  await call('PATCH', url, { status: 'ARCHIVED' });
  await call('PATCH', url, { status: 'DELIVERED' });
  assert.equal((await last()).status, 'SENT');
  assert.deepEqual(app.takeMails().map((mail) => mail.to), ['kit@example.test']);

  // The result of an older email does not replace that of a newer one
  await app.sql(`UPDATE Collection SET clientEmailStatus = 'SENDING', clientEmailAt = '${seconds(1)}' WHERE id = 'mailed'`);
  await app.runCode("<?php require '/app/db.php'; require '/app/helpers/client-email.php'; sendClientEmail(getDbConnection(), 'mailed', '2027-01-01 00:00:00.000');");
  assert.equal(app.takeMails().length, 1);
  assert.equal((await last()).status, 'SENDING');

  // An admin starts a stage without an email
  await addUser('mailadmin', { role: 'ADMIN' });
  await (await signIn('mailadmin'))('PATCH', '/admin/collections/mailed/status', { status: 'SELECTING' });
  assert.equal(await last(), null);
});

test('every email exists in every language', async () => {
  const missing = await app.runCode(`<?php
    require '/app/helpers/locale.php';
    require '/app/helpers/mail-texts.php';
    foreach (MAIL_TEXTS + ['common' => MAIL_COMMON_TEXTS, 'inquiry' => MAIL_INQUIRY_TEXTS, 'labels' => array_map(fn($texts) => $texts['labels'], MAIL_INQUIRY_TEXTS)] as $type => $texts)
      foreach (SUPPORTED_LOCALES as $locale)
        if (array_diff_key($texts['en'], array_filter($texts[$locale] ?? []))) echo "$type/$locale ";`);
  assert.equal(missing, '');
});

const dayFromNow = (days) => new Date(Date.now() + days * 86400_000).toLocaleDateString('sv', { timeZone: 'Europe/Vilnius' });

test('the last day of a link is a date from today on and ends with the stage', async () => {
  await addUser('expiry');
  await addCollection('exp', 'expiry', 'SELECTING');
  const call = await signIn('expiry');
  for (const expiresOn of ['2099-02-30', dayFromNow(-1), 'x', '', 5]) {
    assert.equal((await call('PATCH', '/collections/exp', { expiresOn })).json.error, 'EXPIRY_DATE_INVALID', String(expiresOn));
  }
  assert.equal((await call('PATCH', '/collections/exp', { expiresOn: '2099-07-10' })).json.collection.expiresOn, '2099-07-10');
  assert.equal((await call('PATCH', '/collections/exp', { expiresOn: dayFromNow(0) })).status, 200);
  const page = await app.browser()('GET', '/share/shareexp');
  assert.equal(page.json.collection.expiresOn, dayFromNow(0));

  await call('PATCH', '/collections/exp', { status: 'REVIEWING' });
  const delivered = await call('PATCH', '/collections/exp', { status: 'DELIVERED' });
  assert.equal(delivered.json.collection.expiresOn, null);
  await call('PATCH', '/collections/exp', { expiresOn: dayFromNow(9) });
  const view = await app.browser()('GET', `/deliver/${delivered.json.collection.deliveryToken}`);
  assert.equal(view.json.collection.expiresOn, dayFromNow(9));
  assert.equal((await call('PATCH', '/collections/exp', { expiresOn: null })).json.collection.expiresOn, null);
});

test('clients who have not finished and their photographers are reminded once, three days before', async () => {
  await addUser('remind');
  const call = await signIn('remind');
  const add = async (id, status, days, extra = {}) => {
    await addCollection(id, 'remind', status, {
      clientEmail: `${id}@example.test`, clientLocale: 'en', deliveryToken: `tok${id}`, emailNotifications: 1, isPortfolioOnly: 0, ...extra,
    });
    if (days !== null) assert.equal((await call('PATCH', `/collections/${id}`, { expiresOn: dayFromNow(days) })).status, 200);
  };
  await add('r1', 'SELECTING', 3);
  await add('r2', 'DELIVERED', 0);
  await add('r3', 'SELECTING', 4);
  await add('r4', 'DOWNLOADED', 1);
  await add('r5', 'REVIEWING', 1);
  await add('r6', 'SELECTING', 1, { emailNotifications: 0 });
  await add('r7', 'SELECTING', 1, { clientEmail: null });
  await add('r8', 'SELECTING', null);
  await add('r9', 'SELECTING', null, { expiresAt: '2026-01-02 00:00:00' });
  const run = async () => {
    app.takeMails();
    const result = await app.runCode("<?php require '/app/db.php'; require '/app/helpers/link-expiry.php'; echo json_encode(sendExpiryReminders(getDbConnection()));");
    return [JSON.parse(result), app.takeMails()];
  };

  const [result, mails] = await run();
  assert.deepEqual(result, { sent: 5, failed: 0 });
  // r7 has no client email, so only the photographer hears about it
  assert.deepEqual(mails.map((mail) => [mail.to, mail.subject]), [
    ['r2@example.test', 'Remember to download your photos: r2'],
    ['remind@example.test', 'The client has not downloaded the photos: r2'],
    ['remind@example.test', 'The client has not chosen photos yet: r7'],
    ['r1@example.test', 'Remember to select your photos: r1'],
    ['remind@example.test', 'The client has not chosen photos yet: r1'],
  ]);
  const written = new Date(`${dayFromNow(3)}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
  assert.ok(mails[3].text.includes(`${written}.`) && mails[3].text.includes('/share/sharer1'));
  assert.ok(mails[4].text.includes(`${written}.`) && mails[4].text.includes('https://pixelforge.pro/collection/r1'));
  assert.ok(mails[0].text.includes('/deliver/tokr2'));
  assert.equal((await run())[0].sent, 0);

  // A new date means a new reminder
  await call('PATCH', '/collections/r1', { expiresOn: dayFromNow(2) });
  assert.equal((await run())[0].sent, 2);

  // Each of the two is remembered separately
  await app.sql("UPDATE Collection SET photographerReminderSentAt = NULL WHERE id = 'r1'");
  assert.deepEqual((await run())[1].map((mail) => mail.to), ['remind@example.test']);
});

test('an inquiry from a public profile is emailed to the photographer', async () => {
  await app.clearRateLimits();
  app.takeMails();
  await addUser('booked', { username: 'booked', isProfilePublic: 1, locale: 'en', contactEmail: 'other@example.test' });
  const visitor = app.browser();
  const inquiry = {
    name: 'Eve\r\nBcc: x@example.test', email: 'eve@example.test', phone: '+370 600 00000', sessionType: 'Family',
    date: '2027-05-01', message: 'Hello <b>\nSecond line', locale: 'lt',
  };
  const send = (changes) => visitor('POST', '/u/booked/inquiry', { ...inquiry, ...changes });

  for (const [changes, error] of [
    [{ message: ' ' }, 'FIELDS_REQUIRED'], [{ email: 'eve' }, 'EMAIL_INVALID'], [{ phone: 'call me' }, 'PHONE_INVALID'],
    [{ date: '2027-02-31' }, 'DATE_INVALID'], [{ date: 'soon' }, 'DATE_INVALID'], [{ message: 'x'.repeat(3001) }, 'FIELD_TOO_LONG'],
  ]) {
    const response = await send(changes);
    assert.deepEqual([response.status, response.json.error], [400, error]);
  }
  assert.equal((await send({ extra: 'robot' })).status, 200);
  assert.equal(app.takeMails().length, 0);

  const sent = await send({});
  assert.deepEqual([sent.status, sent.json], [200, { status: 'OK' }]);
  const [mail] = app.takeMails();
  assert.deepEqual([mail.to, mail.replyTo], ['booked@example.test', 'eve@example.test']);
  assert.equal(mail.subject, 'New inquiry: Eve Bcc: x@example.test');
  assert.match(mail.html, /Hello &lt;b&gt;<br \/>\nSecond line/);
  assert.match(mail.text, /Preferred date:\nMay 1, 2027/);

  assert.equal((await send({ phone: '', sessionType: '', date: '' })).status, 200);
  assert.doesNotMatch(app.takeMails()[0].text, /Phone|session|date/);

  for (let i = 0; i < 3; i++) await send({});
  assert.equal((await send({})).status, 429);
});

test('the inquiry form can be turned off', async () => {
  await addUser('busy', { username: 'busy', isProfilePublic: 1 });
  const call = await signIn('busy');
  const isShown = async () => (await app.browser()('GET', '/u/busy')).json.profile.inquiriesEnabled;
  assert.equal(await isShown(), true);
  const profile = { username: 'busy', isProfilePublic: true };
  assert.equal((await call('PATCH', '/profile/public', { ...profile, inquiriesEnabled: false })).json.profile.inquiriesEnabled, false);
  await call('PATCH', '/profile/public', profile);
  assert.equal(await isShown(), false);
  const closed = await app.browser()('POST', '/u/busy/inquiry', { name: 'Eve', email: 'eve@example.test', message: 'Hi' });
  assert.equal(closed.status, 404);
});

test('new errors are emailed to the owner once a day', async () => {
  app.takeMails();
  const run = async (added, { sites = {}, seconds = 0 } = {}) => {
    const output = await app.runCode(`<?php
      require '/app/helpers/error-watch.php';
      file_put_contents('/errors.log', base64_decode('${Buffer.from(added).toString('base64')}'), FILE_APPEND);
      if (${seconds}) {
        $state = json_decode(file_get_contents('/watch.json'), true);
        $state['reported'] = array_map(fn($time) => $time - ${seconds}, $state['reported']);
        file_put_contents('/watch.json', json_encode($state));
      }
      echo json_encode(watchErrors(['/errors.log', '/missing.log'], '/watch.json', json_decode('${JSON.stringify(sites)}', true)));`);
    return [JSON.parse(output), app.takeMails().map((mail) => mail.subject)];
  };
  const line = (text) => `[28-Dec-2026 16:57:02 UTC] ${text}\n`;
  const failed = (id) => line(`Photo ${id} failed for bob@example.test\nsecond line`);

  assert.deepEqual(await run(line('Old error')), [[], []]);
  assert.deepEqual(await run(failed('cl19c966cd685f89e3dbcf75') + failed('cl29c966cd685f89e3dbcf76')
    + line('ZIP download complete for collection cl1: 3 files added') + line('[browser] TypeError: x | /a | s1')
    + line('[browser] TypeError: x | /b | s2') + '[28-Dec-2026 16:58:00 UTC] Half a li'), [{
    'Serverio klaidos': [['Photo cl19c966cd685f89e3dbcf75 failed for ***@***\nsecond line', 'Kartų: 2, paskutinį kartą 18:57']],
    'Klaidos lankytojų naršyklėse': [['[browser] TypeError: x | /a | s1', 'Kartų: 2, paskutinį kartą 18:57']],
  }, ['PixelForge: naujos klaidos']]);
  const [half] = await run('ne\n' + failed('cl39c966cd685f89e3dbcf77'));
  assert.deepEqual(half, { 'Serverio klaidos': [['Half a line', 'Kartų: 1, paskutinį kartą 18:58']] });
  assert.deepEqual(Object.keys((await run(failed('cl4'), { seconds: 90000 }))[0]), ['Serverio klaidos']);

  const site = 'https://pixelforge.test/';
  assert.deepEqual((await run('', { sites: { [site]: 'HTTP 500' } }))[1], ['PixelForge neatsidaro']);
  assert.deepEqual((await run('', { sites: { [site]: 'HTTP 500' } }))[1], []);
  assert.deepEqual((await run('', { sites: { [site]: null } }))[1], ['PixelForge vėl veikia']);
  assert.deepEqual((await run('', { sites: { [site]: null } }))[1], []);
});

test('browser errors reach the log as one line without secret addresses', async () => {
  await app.clearRateLimits();
  const call = app.browser();
  const read = () => app.runCode("<?php echo @file_get_contents('/browser.log'); @unlink('/browser.log');");
  await read();
  const answer = await call('POST', '/client-errors', {
    message: "TypeError: a\n[28-Dec-2026 10:00:00 UTC] fake | b",
    page: '/deliver/secret1/x',
    stack: 'at f (https://pixelforge.pro/assets/a.js:1:2)\nat https://pixelforge.pro/share/secret2?token=secret3',
  });
  assert.deepEqual([answer.status, answer.text], [204, '']);
  const log = await read();
  assert.equal(log.trim().split('\n').length, 1);
  assert.match(log, /\[browser\] TypeError: a \[28-Dec-2026 10:00:00 UTC\] fake \/ b \| \/deliver\/:id\/x \| at f \(https:\/\/pixelforge\.pro\/assets\/a\.js:1:2\) at \S+\/share\/:id \| test/);
  assert.doesNotMatch(log, /secret/);
  for (const body of [{}, { message: ['x'] }, 'text']) assert.equal((await call('POST', '/client-errors', body)).status, 204);
  assert.equal(await read(), '');
  for (let i = 0; i < 12; i++) await call('POST', '/client-errors', { message: 'again' });
  assert.equal((await read()).trim().split('\n').length, 9);
});

test('emails are on in a new collection, except for the public profile or a copy of one where they are off', async () => {
  await addUser('mailer');
  await addCollection('quiet', 'mailer', 'DRAFT', { emailNotifications: 0 });
  const call = await signIn('mailer');
  const emailsOf = async (body) => {
    const { json } = await call('POST', '/collections', { name: 'New', ...body });
    const [row] = await app.sql(`SELECT emailNotifications FROM Collection WHERE id = '${json.collection.id}'`);
    return Number(row.emailNotifications);
  };
  assert.equal(await emailsOf({}), 1);
  assert.equal(await emailsOf({ isPortfolioOnly: true }), 0);
  assert.equal(await emailsOf({ copySettingsFrom: 'quiet' }), 0);
});

test('a copied collection gets the settings but nothing about the client', async () => {
  await addUser('copier');
  await addUser('stranger');
  await addCollection('orig', 'copier', 'DELIVERED', {
    clientName: 'Ann', clientEmail: 'ann@example.test', password: 'secret', selectionLimit: 30, emailNotifications: 1,
    expiresAt: '2027-01-01', sourceFolder: 'C:/ann', deliveryToken: 'tokorig',
  });
  const call = await signIn('copier');
  const [listed] = (await call('GET', '/collections')).json.collections;
  assert.deepEqual([listed.id, Number(listed.selectionLimit), Number(listed.emailNotifications)], ['orig', 30, 1]);

  const copy = async (body) => {
    const { json } = await call('POST', '/collections', { name: 'Copy', copySettingsFrom: 'orig', ...body });
    const [row] = await app.sql(`SELECT * FROM Collection WHERE id = '${json.collection.id}'`);
    return row;
  };
  const row = await copy({ clientLocale: 'ru' });
  assert.deepEqual([row.status, Number(row.selectionLimit), Number(row.emailNotifications), row.clientLocale], ['DRAFT', 30, 1, 'ru']);
  for (const field of ['clientName', 'clientEmail', 'password', 'expiresAt', 'sourceFolder', 'deliveryToken', 'coverPhotoId']) {
    assert.equal(row[field], null, field);
  }
  const ready = await copy({ isPortfolioOnly: true });
  assert.deepEqual([ready.selectionLimit, Number(ready.emailNotifications)], [null, 0]);

  const other = await signIn('stranger');
  assert.equal((await other('POST', '/collections', { name: 'Copy', copySettingsFrom: 'orig' })).status, 404);
  assert.equal((await other('GET', '/collections')).json.collections.length, 0);
});

test('several photos are deleted at once, with their files', async () => {
  await addUser('bulk');
  await addUser('bulkother');
  await addCollection('bulkc', 'bulk', 'SELECTING', { coverPhotoId: 'bulk1' });
  await addCollection('bulkotherc', 'bulkother', 'SELECTING');
  const files = [];
  for (const [index, id] of ['bulk1', 'bulk2', 'bulk3', 'bulk4'].entries()) {
    files.push(await addPhoto('Photo', id, 'bulkc'));
    // bulk4 comes first among the photos that stay
    await app.sql(`UPDATE Photo SET \`order\` = ${[0, 1, 3, 2][index]} WHERE id = '${id}'`);
  }
  const watermarked = 'collections/bulkc/watermarked/bulk1_wm.jpg';
  await app.putJpeg(watermarked);
  const foreign = await addPhoto('Photo', 'bulkforeign', 'bulkotherc');
  const call = await signIn('bulk');

  const response = await call('POST', '/collections/bulkc/photos/delete', { photoIds: ['bulk1', 'bulk2', 'bulkforeign'] });
  assert.equal(response.status, 200, response.text);
  assert.deepEqual(response.json.deletedIds.sort(), ['bulk1', 'bulk2']);
  assert.equal(response.json.coverPhotoId, 'bulk4');

  const left = await app.sql("SELECT id FROM Photo WHERE id LIKE 'bulk%' ORDER BY id");
  assert.deepEqual(left.map((row) => row.id), ['bulk3', 'bulk4', 'bulkforeign']);
  assert.equal((await app.sql("SELECT coverPhotoId FROM Collection WHERE id = 'bulkc'"))[0].coverPhotoId, 'bulk4');
  for (const key of [...files[0], ...files[1], watermarked]) assert.equal(app.hasFile(key), false, key);
  for (const key of [...files[2], ...files[3], ...foreign]) assert.equal(app.hasFile(key), true, key);

  // The cover stays when it is not among the deleted photos, and is empty without photos
  const second = await call('POST', '/collections/bulkc/photos/delete', { photoIds: ['bulk3'] });
  assert.equal(second.json.coverPhotoId, 'bulk4');
  const last = await call('POST', '/collections/bulkc/photos/delete', { photoIds: ['bulk4'] });
  assert.equal(last.json.coverPhotoId, null);
});

test('deleting several photos checks the list and the owner', async () => {
  await addUser('bulkcheck');
  await addUser('bulkstranger');
  await addCollection('bulkcheckc', 'bulkcheck', 'DRAFT');
  await addPhoto('Photo', 'bulkcheck1', 'bulkcheckc');
  const url = '/collections/bulkcheckc/photos/delete';

  assert.equal((await app.browser()('POST', url, { photoIds: ['bulkcheck1'] })).status, 401);
  assert.equal((await (await signIn('bulkstranger'))('POST', url, { photoIds: ['bulkcheck1'] })).status, 404);

  const call = await signIn('bulkcheck');
  const tooMany = Array.from({ length: 501 }, (_, i) => `p${i}`);
  for (const photoIds of [undefined, [], 'bulkcheck1', ['../x'], [['bulkcheck1']], tooMany]) {
    assert.equal((await call('POST', url, { photoIds })).status, 400, JSON.stringify(photoIds)?.slice(0, 40));
  }
  assert.equal((await app.sql("SELECT id FROM Photo WHERE id = 'bulkcheck1'")).length, 1);
});

test('an admin sees what the client chose before deleting photos, others do not', async () => {
  await addUser('pickowner');
  await addUser('pickstranger');
  await addUser('pickadmin', { role: 'ADMIN' });
  await addCollection('pickc', 'pickowner', 'SELECTING');
  await addPhoto('Photo', 'pick1', 'pickc');
  await insert('Selection', { id: 'picksel', collectionId: 'pickc', photoId: 'pick1', label: 'FAVORITE', createdAt: '2026-01-01' });

  const url = '/collections/pickc/selections';
  for (const id of ['pickowner', 'pickadmin']) {
    const response = await (await signIn(id))('GET', url);
    assert.deepEqual(response.json?.selections?.map((row) => row.photoId), ['pick1'], id);
  }
  assert.equal((await (await signIn('pickstranger'))('GET', url)).status, 404);
  assert.equal((await (await signIn('pickadmin'))('DELETE', `${url}/pick1`)).status, 404);
});

test('a stage changed by an admin starts without the link date of the previous stage', async () => {
  await addUser('stageowner');
  await addUser('stageadmin', { role: 'ADMIN' });
  const old = { expiresAt: '2099-01-01 21:59:59', expiryReminderSentAt: '2026-01-01', photographerReminderSentAt: '2026-01-01' };
  await addCollection('stagec', 'stageowner', 'SELECTING', old);
  const call = await signIn('stageadmin');
  const change = async (status) => {
    assert.equal((await call('PATCH', '/admin/collections/stagec/status', { status })).status, 200);
    const [row] = await app.sql("SELECT status, expiresAt, expiryReminderSentAt, photographerReminderSentAt FROM Collection WHERE id = 'stagec'");
    return row;
  };

  // Nothing changes when the same stage is chosen again, or for a stage without a client link
  assert.deepEqual(await change('SELECTING'), { status: 'SELECTING', ...old });
  assert.deepEqual(await change('REVIEWING'), { status: 'REVIEWING', ...old });
  assert.deepEqual(await change('DELIVERED'), {
    status: 'DELIVERED', expiresAt: null, expiryReminderSentAt: null, photographerReminderSentAt: null,
  });
});

test('a collection delivered by an admin has a working client link', async () => {
  await addUser('tokenowner');
  await addUser('tokenadmin', { role: 'ADMIN' });
  await addCollection('tokennew', 'tokenowner', 'REVIEWING');
  await addCollection('tokenold', 'tokenowner', 'REVIEWING', { deliveryToken: 'keepthistoken' });
  const call = await signIn('tokenadmin');
  for (const id of ['tokennew', 'tokenold']) {
    await addPhoto('EditedPhoto', `${id}p`, id);
    assert.equal((await call('PATCH', `/admin/collections/${id}/status`, { status: 'DELIVERED' })).status, 200);
  }
  const rows = await app.sql("SELECT deliveryToken FROM Collection WHERE id IN ('tokennew', 'tokenold') ORDER BY id");
  assert.match(rows[0].deliveryToken ?? '', /^[0-9a-f]{64}$/);
  assert.equal(rows[1].deliveryToken, 'keepthistoken');
  assert.equal((await app.browser()('GET', `/deliver/${rows[0].deliveryToken}`)).status, 200);
});

test('the ZIP can have photos in web size, and full size stays the default', async () => {
  await addUser('websize');
  await addCollection('webc', 'websize', 'DELIVERED', { name: 'Jūra', deliveryToken: 'webtoken' });
  const put = async (id, filename, ...image) => {
    const [key] = await addPhoto('EditedPhoto', id, 'webc', filename);
    await app.putImage(key, ...image);
    return key;
  };
  await put('web1', 'a-wide.jpg', 3000, 1500);
  await put('web2', 'b-tall.jpg', 1500, 3000);
  await put('web3', 'c-small.png', 800, 600, 'png');
  await put('web4', 'd.jpg', 2500, 2500);
  await put('web5', 'd.png', 2500, 2500, 'png');
  app.putText(await put('web6', 'e-broken.jpg', 10, 10), 'not an image');
  app.takeZipSizes();
  const open = app.browser();

  const full = await open('GET', '/deliver/webtoken/zip');
  assert.equal(full.status, 200);
  assert.deepEqual(app.takeZipSizes(), [
    'a-wide.jpg 3000x1500 image/jpeg', 'b-tall.jpg 1500x3000 image/jpeg', 'c-small.png 800x600 image/png',
    'd.jpg 2500x2500 image/jpeg', 'd.png 2500x2500 image/png', 'e-broken.jpg no image',
  ]);

  // The long side is limited, a small photo stays as it is, and one that cannot be resized is sent in full
  const web = await open('GET', '/deliver/webtoken/zip?size=web');
  assert.match(web.headers['content-disposition'][0], /filename\*=UTF-8''J%C5%ABra%20%28web%29\.zip/);
  assert.deepEqual(app.takeZipSizes(), [
    'a-wide.jpg 2048x1024 image/jpeg', 'b-tall.jpg 1024x2048 image/jpeg', 'c-small.png 800x600 image/png',
    'd.jpg 2048x2048 image/jpeg', 'd (2).jpg 2048x2048 image/jpeg', 'e-broken.jpg no image',
  ]);
  assert.equal(await app.runCode("<?php echo count(glob(sys_get_temp_dir() . '/web_*')) + count(glob(sys_get_temp_dir() . '/thumb_*'));"), '0');
});

test('a web size photo keeps its RGB colour profile and its orientation', async () => {
  const make = (space, orientation) => app.runCode(`<?php
    require '/app/helpers/web-size.php';
    imagejpeg(imagecreatetruecolor(3000, 1500), '/tmp/src.jpg');
    $icc = "ICC_PROFILE\\0\\1\\1" . str_repeat('x', 16) . '${space}' . str_repeat('y', 40);
    $exif = "Exif\\0\\0MM\\0*" . pack('NnnnNnnN', 8, 1, 0x0112, 3, 1, ${orientation}, 0, 0);
    $parts = "\\xFF\\xE1" . pack('n', strlen($exif) + 2) . $exif . "\\xFF\\xE2" . pack('n', strlen($icc) + 2) . $icc;
    file_put_contents('/tmp/src.jpg', substr_replace(file_get_contents('/tmp/src.jpg'), $parts, 2, 0));
    $small = makeWebSizePhoto('/tmp/src.jpg');
    getimagesize($small, $info);
    $size = getimagesize($small);
    echo json_encode([$size[0], $size[1], ($info['APP2'] ?? '') === $icc, imagecreatefromjpeg($small) !== false, function_exists('exif_read_data')]);
    unlink($small);`);
  const [width, height, hasProfile, opens, hasExif] = JSON.parse(await make('RGB ', 6));
  assert.deepEqual([width, height], hasExif ? [1024, 2048] : [2048, 1024]);
  assert.ok(hasProfile && opens);
  assert.deepEqual(JSON.parse(await make('CMYK', 1)).slice(0, 4), [2048, 1024, false, true]);
});

test('web size ZIPs have a lower limit than full size ones', async () => {
  await addUser('ziplimit');
  await addCollection('limitc', 'ziplimit', 'DELIVERED', { deliveryToken: 'limittoken' });
  await addPhoto('EditedPhoto', 'limit1', 'limitc');
  await app.clearRateLimits();
  const open = app.browser();
  const statuses = [];
  for (let i = 0; i < 5; i++) statuses.push((await open('GET', '/deliver/limittoken/zip?size=web')).status);
  assert.deepEqual(statuses, [200, 200, 200, 200, 429]);
  assert.equal((await open('GET', '/deliver/limittoken/zip')).status, 200);
  await app.clearRateLimits();
});

test('the collections list can show only archived or only active ones, page by page', async () => {
  await addUser('lister');
  for (const [i, status] of ['DRAFT', 'ARCHIVED', 'DOWNLOADED', 'ARCHIVED', 'DELIVERED'].entries()) {
    await addCollection(`list${i}`, 'lister', status, { createdAt: `2026-01-0${i + 1}` });
  }
  const call = await signIn('lister');
  const list = async (query) => {
    const { collections, pagination } = (await call('GET', `/collections?limit=2&${query}`)).json;
    return [collections.map((c) => c.id), pagination.total, pagination.totalPages];
  };
  assert.deepEqual(await list('archived=0'), [['list4', 'list2'], 3, 2]);
  assert.deepEqual(await list('archived=0&page=2'), [['list0'], 3, 2]);
  assert.deepEqual(await list('archived=1'), [['list3', 'list1'], 2, 1]);
  assert.deepEqual(await list(''), [['list4', 'list3'], 5, 3]);

  // The list offers to deliver only collections with finished photos
  await addPhoto('EditedPhoto', 'listp', 'list4');
  const { collections } = (await call('GET', '/collections?limit=2')).json;
  assert.deepEqual(collections.map((c) => c.editedCount), [1, 0]);
});

test('archiving closes the client link, and restoring opens it without an email', async () => {
  await addUser('archiver');
  await addCollection('arch1', 'archiver', 'DELIVERED', { deliveryToken: 'archtoken', emailNotifications: 1, clientEmail: 'c@example.test' });
  await addPhoto('EditedPhoto', 'arch1p', 'arch1');
  const call = await signIn('archiver');
  app.takeMails();
  assert.equal((await call('PATCH', '/collections/arch1', { status: 'ARCHIVED' })).status, 200);
  assert.equal((await app.browser()('GET', '/deliver/archtoken')).status, 403);
  assert.equal((await call('PATCH', '/collections/arch1', { status: 'DOWNLOADED' })).status, 200);
  assert.equal((await app.browser()('GET', '/deliver/archtoken')).status, 200);
  assert.deepEqual(app.takeMails(), []);

  // Not downloaded yet, so the first download still counts and tells the photographer
  const status = async () => (await app.sql("SELECT status FROM Collection WHERE id = 'arch1'"))[0].status;
  assert.equal(await status(), 'DELIVERED');
  assert.equal((await call('PATCH', '/collections/arch1', { status: 'DOWNLOADED' })).status, 400);
  await app.clearRateLimits();
  await app.browser()('GET', '/deliver/archtoken/zip');
  assert.deepEqual(app.takeMails().map((mail) => mail.to), ['archiver@example.test']);

  await call('PATCH', '/collections/arch1', { status: 'ARCHIVED' });
  const restored = await call('PATCH', '/collections/arch1', { status: 'DOWNLOADED' });
  assert.equal(restored.json.collection.status, 'DOWNLOADED');
});

test('a new account works after its email is confirmed, until it signs out', async () => {
  await app.clearRateLimits();
  app.takeMails();
  const visitor = app.browser();
  const account = { email: 'newcomer@example.test', password: PASSWORD, locale: 'lt' };
  assert.equal((await visitor('POST', '/register', { ...account, password: 'short' })).status, 400);
  assert.equal((await visitor('POST', '/register', { ...account, email: 'newcomer' })).status, 400);
  assert.equal((await visitor('POST', '/register', account)).json.emailSent, true);
  assert.equal((await visitor('POST', '/register', account)).status, 409);

  const [mail] = app.takeMails();
  assert.equal(mail.to, account.email);
  const [, token] = mail.text.match(/verify-email\?token=([0-9a-f]{64})/);
  const [{ emailVerificationToken }] = await app.sql(`SELECT emailVerificationToken FROM User WHERE email = '${account.email}'`);
  assert.notEqual(emailVerificationToken, token, 'only a hash is stored');

  assert.equal((await visitor('POST', '/login', account)).json.error, 'email_not_verified');
  assert.equal((await visitor('GET', `/verify-email?token=${'0'.repeat(64)}`)).status, 400);
  assert.equal((await visitor('GET', `/verify-email?token=${token}`)).status, 200);
  assert.equal((await visitor('GET', `/verify-email?token=${token}`)).status, 400, 'works once');

  assert.equal((await visitor('POST', '/login', account)).status, 200);
  assert.equal((await visitor('GET', '/auth/me')).status, 200);
  assert.equal((await visitor('POST', '/logout')).status, 200);
  assert.equal((await visitor('GET', '/auth/me')).status, 401);
});

test('guessing passwords and mass registration are stopped', async () => {
  await addUser('guessed');
  await app.clearRateLimits();
  const visitor = app.browser();
  const login = async (password) => (await visitor('POST', '/login', { email: 'guessed@example.test', password })).status;
  for (let i = 0; i < 5; i++) assert.equal(await login('wrong'), 401);
  assert.equal(await login(PASSWORD), 429);

  const register = async () => (await visitor('POST', '/register', { email: 'x', password: PASSWORD })).status;
  for (let i = 0; i < 5; i++) assert.equal(await register(), 400);
  assert.equal(await register(), 429);
  await app.clearRateLimits();
});

test('a photographer can move a collection only to the next stages', async () => {
  const allowed = {
    DRAFT: ['SELECTING'],
    SELECTING: ['DRAFT', 'REVIEWING'],
    REVIEWING: ['SELECTING', 'DELIVERED'],
    DELIVERED: ['ARCHIVED'],
    DOWNLOADED: ['ARCHIVED'],
    ARCHIVED: ['DELIVERED', 'DOWNLOADED'],
  };
  await addUser('mover');
  await addUser('movestranger');
  await addCollection('move', 'mover', 'DRAFT');
  await insert('Download', { id: 'movedl', collectionId: 'move', downloadType: 'ZIP', sessionId: 's', downloadedAt: '2026-01-01' });
  const call = await signIn('mover');
  const stranger = await signIn('movestranger');
  const status = async () => (await app.sql("SELECT status FROM Collection WHERE id = 'move'"))[0].status;

  for (const from of Object.keys(allowed)) {
    for (const to of [...Object.keys(allowed), 'NONSENSE']) {
      await app.sql(`UPDATE Collection SET status = '${from}' WHERE id = 'move'`);
      const isAllowed = allowed[from].includes(to);
      assert.equal((await call('PATCH', '/collections/move', { status: to })).status, isAllowed ? 200 : 400, `${from} to ${to}`);
      assert.equal(await status(), isAllowed ? to : from, `${from} to ${to}`);
    }
  }
  await app.sql("UPDATE Collection SET status = 'DRAFT' WHERE id = 'move'");
  assert.equal((await stranger('PATCH', '/collections/move', { status: 'SELECTING' })).status, 404);
  assert.equal((await app.browser()('PATCH', '/collections/move', { status: 'SELECTING' })).status, 401);
  assert.equal(await status(), 'DRAFT');
});

test('a deleted collection is gone with its files, and only its owner can delete it', async () => {
  await addUser('remover');
  await addUser('removestranger');
  await addCollection('gone', 'remover', 'DELIVERED');
  await addCollection('stays', 'remover', 'DELIVERED');
  const files = [...await addPhoto('Photo', 'gone1', 'gone'), ...await addPhoto('EditedPhoto', 'gone2', 'gone')];
  const made = ['collections/gone/watermarked/gone1_wm.jpg', 'collections/gone/edited/previews/gone2.jpg'];
  for (const key of made) await app.putJpeg(key);
  const kept = await addPhoto('Photo', 'stays1', 'stays');

  assert.equal((await (await signIn('removestranger'))('DELETE', '/collections/gone')).status, 404);
  assert.ok([...files, ...made].every(app.hasFile));

  const call = await signIn('remover');
  assert.equal((await call('DELETE', '/collections/gone')).status, 200);
  assert.ok(![...files, ...made].some(app.hasFile));
  assert.ok(kept.every(app.hasFile));
  assert.equal((await call('GET', '/collections/gone')).status, 404);
  assert.equal((await call('GET', '/collections/stays')).status, 200);
});

test('a gallery with a password opens only with it, and closes to guessing', async () => {
  await addUser('locker');
  await addCollection('lock', 'locker', 'SELECTING');
  await addPhoto('Photo', 'lock1', 'lock');
  const owner = await signIn('locker');
  await owner('PATCH', '/collections/lock', { password: 'Secret 1' });
  for (const wrong of ['', '  ', 5, ['x']]) {
    const refused = await owner('PATCH', '/collections/lock', { password: wrong });
    assert.deepEqual([refused.status, refused.json.error], [400, 'COLLECTION_PASSWORD_INVALID']);
  }
  const password = { 'x-collection-password': 'Secret 1' };
  const client = app.browser();

  const closed = await client('GET', '/share/sharelock');
  assert.deepEqual([closed.status, closed.json.passwordRequired, closed.json.collection], [401, true, undefined]);
  assert.equal((await client('GET', '/share/sharelock/selections')).status, 401);
  assert.equal((await client('POST', '/share/sharelock/selections', { photoId: 'lock1' })).status, 401);
  assert.equal((await client('PATCH', '/share/sharelock', { status: 'REVIEWING' })).status, 401);
  assert.equal((await client('GET', '/share/sharelock', null, { 'x-collection-password': 'secret 1' })).status, 401);

  const open = await client('GET', '/share/sharelock', null, password);
  assert.equal(open.status, 200, open.text);
  assert.ok(!('password' in open.json.collection));
  const token = { 'x-share-token': open.json.shareToken };
  assert.equal((await client('GET', '/share/sharelock', null, token)).status, 200);
  assert.equal((await app.browser()('GET', '/share/sharelock', null, token)).status, 401, 'the token is for one browser');

  const guesser = app.browser();
  await app.clearRateLimits();
  const guess = async (headers) => (await guesser('GET', '/share/sharelock', null, headers)).status;
  for (let i = 0; i < 10; i++) assert.equal(await guess({ 'x-collection-password': `guess${i}` }), 401);
  assert.equal(await guess(password), 429);
  await app.clearRateLimits();
});

test('the client chooses photos within the limit and sends them once', async () => {
  await addUser('chooser');
  await addCollection('choose', 'chooser', 'SELECTING', { selectionLimit: 2, emailNotifications: 1 });
  await addCollection('otherchoose', 'chooser', 'SELECTING');
  for (const id of ['ch1', 'ch2', 'ch3']) await addPhoto('Photo', id, 'choose');
  await addPhoto('Photo', 'chother', 'otherchoose');
  const client = app.browser();
  const url = '/share/sharechoose/selections';
  const pick = async (photoId, label) => {
    const { status, json } = await client('POST', url, { photoId, label });
    return status === 200 ? json.selection.label : json.error;
  };
  app.takeMails();

  assert.equal(await pick('ch1'), 'SELECTED');
  assert.equal(await pick('ch1', 'FAVORITE'), 'FAVORITE');
  assert.equal(await pick('ch2'), 'SELECTED');
  assert.equal(await pick('ch3'), 'SELECTION_LIMIT_REACHED');
  assert.equal(await pick('ch3', 'REJECTED'), 'REJECTED', 'rejected photos do not count');
  assert.equal(await pick('ch3'), 'SELECTION_LIMIT_REACHED');
  assert.match(await pick('ch1', 'BEST'), /Invalid label/);
  assert.match(await pick('chother'), /not found/);
  assert.equal((await client('DELETE', `${url}/ch2`)).status, 200);
  assert.equal((await client('DELETE', `${url}/ch2`)).status, 404);
  assert.equal(await pick('ch3'), 'SELECTED');

  assert.equal((await client('PATCH', '/share/sharechoose', { status: 'DELIVERED' })).status, 400);
  assert.equal((await client('PATCH', '/share/sharechoose', { status: 'REVIEWING' })).status, 200);
  assert.deepEqual(app.takeMails().map((mail) => mail.to), ['chooser@example.test']);

  // Sent choices are final
  assert.equal((await client('PATCH', '/share/sharechoose', { status: 'REVIEWING' })).status, 400);
  assert.equal((await client('POST', url, { photoId: 'ch2' })).status, 403);
  assert.equal((await client('DELETE', `${url}/ch1`)).status, 403);
  const { selections } = (await client('GET', url)).json;
  assert.deepEqual(selections.map((s) => [s.photoId, s.label]).sort(), [['ch1', 'FAVORITE'], ['ch3', 'SELECTED']]);
  assert.deepEqual(app.takeMails(), []);
});

test('finished photos need the password, a live link and the right collection', async () => {
  await addUser('deliverer');
  await addCollection('dlv', 'deliverer', 'DELIVERED', { deliveryToken: 'dlvtoken' });
  await addCollection('dlvother', 'deliverer', 'DELIVERED', { deliveryToken: 'dlvothertoken' });
  await addPhoto('EditedPhoto', 'dlv1', 'dlv');
  await addPhoto('EditedPhoto', 'dlvo1', 'dlvother');
  await (await signIn('deliverer'))('PATCH', '/collections/dlv', { password: 'Secret 2' });
  const pages = ['/deliver/dlvtoken', '/deliver/dlvtoken/zip', '/deliver/dlvtoken/photo/dlv1'];
  const statuses = async (browser) => {
    const result = [];
    for (const page of pages) result.push((await browser('GET', page)).status);
    return result;
  };
  const client = app.browser();
  assert.deepEqual(await statuses(client), [401, 401, 401]);
  assert.equal((await client('GET', pages[0], null, { 'x-collection-password': 'wrong' })).status, 401);
  assert.deepEqual(await statuses(client), [401, 401, 401]);
  assert.equal((await app.sql("SELECT status FROM Collection WHERE id = 'dlv'"))[0].status, 'DELIVERED');

  const open = await client('GET', pages[0], null, { 'x-collection-password': 'Secret 2' });
  assert.deepEqual(open.json.collection.photos.map((photo) => photo.id), ['dlv1']);
  assert.equal((await client('GET', pages[0], null, { 'x-delivery-session-token': open.json.deliverySessionToken })).status, 200);
  assert.equal((await client('GET', pages[1])).status, 200);
  assert.equal((await client('GET', pages[2])).status, 200);
  assert.equal((await client('GET', '/deliver/dlvtoken/photo/dlvo1')).status, 404);
  assert.deepEqual(await statuses(app.browser()), [401, 401, 401]);

  await app.sql("UPDATE Collection SET password = NULL, expiresAt = '2026-01-01' WHERE id = 'dlv'");
  assert.deepEqual(await statuses(client), [410, 410, 410]);
  await app.sql("UPDATE Collection SET expiresAt = NULL, status = 'REVIEWING' WHERE id = 'dlv'");
  assert.deepEqual(await statuses(client), [403, 403, 403]);
  assert.equal((await client('GET', '/deliver/unknown')).status, 404);
});

test('a ZIP downloaded again in the same hour counts once, and the photographer hears of the first only', async () => {
  await addUser('counter');
  await addCollection('count', 'counter', 'DELIVERED', { deliveryToken: 'counttoken', emailNotifications: 1 });
  await addPhoto('EditedPhoto', 'count1', 'count');
  await app.clearRateLimits();
  app.takeMails();
  const client = app.browser();
  await client('GET', '/deliver/counttoken'); // Gets the session cookie
  for (let i = 0; i < 2; i++) assert.equal((await client('GET', '/deliver/counttoken/zip')).status, 200);
  assert.equal((await app.browser()('GET', '/deliver/counttoken/zip')).status, 200);

  const rows = await app.sql("SELECT downloadType, photoId FROM Download WHERE collectionId = 'count'");
  const hours = new Set((await app.sql("SELECT downloadedAt FROM Download WHERE collectionId = 'count'")).map((row) => row.downloadedAt));
  assert.ok(rows.length === 2 || hours.size > 1, 'one for each visitor');
  assert.ok(rows.every((row) => row.downloadType === 'ZIP' && row.photoId === null));
  assert.deepEqual(app.takeMails().map((mail) => mail.to), ['counter@example.test']);
});

test('the storage helper talks to R2 as agreed and reports failures', async () => {
  const result = JSON.parse(await app.runCode(String.raw`<?php
namespace Psr\Http\Message { interface StreamInterface {} }
namespace Aws\Exception { class AwsException extends \Exception {} }
namespace Aws\S3 {
    class S3Client {
        static array $calls = [];
        static bool $down = false;
        static array $config;
        function __construct(array $config) { self::$config = $config; }
        function __call($method, $arguments) {
            if (self::$down) throw new \Aws\Exception\AwsException('down');
            self::$calls[] = [$method, $arguments[0]];
            if ($method === 'headObject') return ['ContentLength' => '12'];
            if ($method === 'deleteObjects' && count(self::$calls) === 1) return ['Errors' => [['Key' => 'k0', 'Message' => 'no']]];
            return [];
        }
    }
}
namespace {
    ini_set('error_log', '/r2-test.log');
    file_put_contents('/r2-config/config.php', '<?php return ["r2" => ["bucket" => "b", "public_url" => "https://media.test/", "endpoint" => "e", "key" => "k", "secret" => "s"]];');
    require '/r2-config/helpers/r2.php';
    $deleted = r2DeleteBatch(array_map(fn($i) => "k$i", range(0, 1000)));
    $batches = array_map(fn($call) => count($call[1]['Delete']['Objects']), Aws\S3\S3Client::$calls);
    Aws\S3\S3Client::$calls = [];
    r2Copy('a b/ž.jpg', 'to.jpg');
    $copy = Aws\S3\S3Client::$calls[0][1]['CopySource'];
    $size = r2GetSize('x');
    Aws\S3\S3Client::$down = true;
    $fails = function (callable $run) { try { $run(); return false; } catch (RuntimeException $e) { return true; } };
    echo json_encode([
        'deleted' => $deleted, 'batches' => $batches, 'none' => r2DeleteBatch([]), 'copy' => $copy, 'size' => $size, 'url' => r2GetUrl('/a/b.jpg'),
        'fails' => [$fails(fn() => r2Upload('f', 'k', 't')), $fails(fn() => r2GetStream('k')), $fails(fn() => r2GetSize('k')), $fails(fn() => r2Copy('a', 'b'))],
        'deleteWhenDown' => [r2Delete('k'), r2DeleteBatch(['k'])],
    ]);
}`));
  assert.deepEqual(result, {
    deleted: 1000, batches: [1000, 1], none: 0, copy: 'b/a%20b/%C5%BE.jpg', size: 12, url: 'https://media.test/a/b.jpg',
    fails: [true, true, true, true], deleteWhenDown: [false, 0],
  });
});

test('a gallery password can have any letters and signs', async () => {
  await addUser('letters');
  await addCollection('letsel', 'letters', 'SELECTING');
  await addCollection('letdel', 'letters', 'DELIVERED', { deliveryToken: 'lettertoken' });
  const call = await signIn('letters');
  for (const password of ['šeima Ūla', 'свадьба', 'plain1', '100%41 a+b', ' spaces ']) {
    await app.clearRateLimits();
    for (const [id, url] of [['letsel', '/share/shareletsel'], ['letdel', '/deliver/lettertoken']]) {
      await call('PATCH', `/collections/${id}`, { password });
      const open = async (value) => (await app.browser()('GET', url, null, { 'x-collection-password': value })).status;
      assert.equal(await open(encodeURIComponent(password)), 200, `${url} ${password}`);
      assert.equal(await open(encodeURIComponent(`${password}x`)), 401, `${url} ${password}`);
      // A page opened before the update sends the password as it is
      if (password === 'plain1' || password === '100%41 a+b') assert.equal(await open(password), 200, `${url} ${password}, raw`);
    }
  }
});

test('each photo downloaded by itself counts, and the same one again in the same hour does not', async () => {
  await addUser('singles');
  await addCollection('single', 'singles', 'DELIVERED', { deliveryToken: 'singletoken' });
  for (const id of ['single1', 'single2', 'single3']) await addPhoto('EditedPhoto', id, 'single');
  await app.clearRateLimits();
  const client = app.browser();
  await client('GET', '/deliver/singletoken'); // Gets the session cookie
  const hour = () => new Date().getUTCHours();
  const startedAt = hour();
  for (const id of ['single1', 'single2', 'single3', 'single1']) {
    assert.equal((await client('GET', `/deliver/singletoken/photo/${id}`)).status, 200);
  }
  assert.equal((await client('GET', '/deliver/singletoken/zip')).status, 200);

  const rows = await app.sql("SELECT downloadType, photoId FROM Download WHERE collectionId = 'single'");
  if (hour() !== startedAt) return; // The hour changed meanwhile, so the repeated photo may count
  assert.deepEqual(rows.map((row) => row.photoId ?? row.downloadType).sort(), ['ZIP', 'single1', 'single2', 'single3']);
  const stats = await (await signIn('singles'))('GET', '/collections/single/stats');
  assert.equal(stats.json.totalDownloads, 4, stats.text);
});

test('thumbnails, web size photos and previews are turned the way the camera says', async () => {
  // Colours of the corners of the stored photo, and where they belong for each EXIF orientation:
  // top left, top right, bottom left, bottom right
  const upright = {
    1: 'RGBW', 2: 'GRWB', 3: 'WBGR', 4: 'BWRG', 5: 'RBGW', 6: 'BRWG', 7: 'WGBR', 8: 'GWRB',
  };
  await addUser('turner');
  await addCollection('turn', 'turner', 'SELECTING');
  for (const [orientation, corners] of Object.entries(upright)) {
    const id = `turn${orientation}`;
    const [key] = await addPhoto('Photo', id, 'turn');
    const made = JSON.parse(await app.runCode(`<?php
      require '/app/helpers/web-size.php';
      $image = imagecreatetruecolor(2400, 1200);
      foreach ([[0, 0, 0xFF0000], [1200, 0, 0x00FF00], [0, 600, 0x0000FF], [1200, 600, 0xFFFFFF]] as [$x, $y, $colour]) {
        imagefilledrectangle($image, $x, $y, $x + 1199, $y + 599, $colour);
      }
      $file = '/r2/' . str_replace('/', '~', '${key}');
      imagejpeg($image, $file, 95);
      $exif = "Exif\\0\\0MM\\0*" . pack('NnnnNnnN', 8, 1, 0x0112, 3, 1, ${orientation}, 0, 0);
      file_put_contents($file, substr_replace(file_get_contents($file), "\\xFF\\xE1" . pack('n', strlen($exif) + 2) . $exif, 2, 0));
      echo json_encode([generateThumbnail($file, 'image/jpeg'), makeWebSizePhoto($file)]);`));
    assert.equal((await app.browser()('GET', `/share/shareturn/preview/${id}`)).status, 200);
    made.push(`/r2/collections~turn~watermarked~${id}_wm_full.jpg`);

    const seen = JSON.parse(await app.runCode(`<?php
      echo json_encode(array_map(function ($file) {
        $image = imagecreatefromjpeg($file);
        [$w, $h] = [imagesx($image), imagesy($image)];
        $corners = '';
        foreach ([[10, 10], [$w - 10, 10], [10, $h - 10], [$w - 10, $h - 10]] as [$x, $y]) {
          $colour = imagecolorat($image, $x, $y);
          $bright = [$colour >> 16 > 128, ($colour >> 8 & 255) > 128, ($colour & 255) > 128];
          $corners .= ['100' => 'R', '010' => 'G', '001' => 'B', '111' => 'W'][implode('', array_map('intval', $bright))] ?? '?';
        }
        return $corners . ($w > $h ? ' wide' : ' tall');
      }, ${JSON.stringify(made)}));`));
    const expected = `${corners} ${orientation >= 5 ? 'tall' : 'wide'}`;
    assert.deepEqual(seen, [expected, expected, expected], `orientation ${orientation}`);
  }
});

test('a photo with a damaged orientation tag still gets a thumbnail', async () => {
  // Two values in the tag instead of one, which PHP reads as an array
  const size = await app.runCode(`<?php
    require '/app/utils.php';
    imagejpeg(imagecreatetruecolor(800, 400), '/tmp/damaged.jpg');
    $exif = "Exif\\0\\0MM\\0*" . pack('NnnnNnnN', 8, 1, 0x0112, 3, 2, 6, 6, 0);
    file_put_contents('/tmp/damaged.jpg', substr_replace(file_get_contents('/tmp/damaged.jpg'), "\\xFF\\xE1" . pack('n', strlen($exif) + 2) . $exif, 2, 0));
    echo is_array(exif_read_data('/tmp/damaged.jpg')['Orientation']) ? 'array ' : 'number ';
    $thumb = generateThumbnail('/tmp/damaged.jpg', 'image/jpeg');
    echo implode('x', array_slice(getimagesize($thumb), 0, 2));
    unlink($thumb);`);
  assert.equal(size, 'array 400x200');
});
