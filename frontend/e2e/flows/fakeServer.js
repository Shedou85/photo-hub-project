/* eslint-env node */
import { readFileSync } from 'node:fs';
import { test as base, expect } from '@playwright/test';

const API = 'https://api.pixelforge.pro/backend';
const SITE = 'http://localhost:4174';
const PHOTO = readFileSync('public/demo-gallery/01-small.webp');
// The same policy as on the real site, so that a test fails when it blocks something the app needs
const POLICY = readFileSync('public/.htaccess', 'utf8').match(/Content-Security-Policy "([^"]+)"/)[1];

export const USER = { id: 'u1', email: 'ann@example.test', name: 'Ann', role: 'USER', plan: 'PRO', subscriptionStatus: 'ACTIVE', locale: 'en' };
export const PASSWORD = 'correct-password';

/** The server's answers, with everything kept in memory. */
class FakeServer {
  isSignedIn = false;
  galleryPassword = null;
  collection = null;
  photos = [];
  edited = [];
  selections = new Map();
  unknown = [];
  lastId = 0;
  failingUploads = 0; // how many of the next photos are refused

  addCollection(details = {}) {
    this.collection = { id: 'c1', shareId: 'share1', deliveryToken: null, status: 'DRAFT', name: 'Wedding', emailNotifications: 0, isPortfolioOnly: 0, createdAt: '2027-01-01 10:00:00', ...details };
  }

  addPhoto(list = this.photos) {
    const id = `p${++this.lastId}`;
    const photo = { id, filename: `${id}.webp`, storagePath: `collections/c1/${id}.webp`, thumbnailPath: `collections/c1/thumbs/${id}.webp` };
    list.push(photo);
    return photo;
  }

  chosen() {
    return [...this.selections].map(([photoId, label]) => ({ photoId, label }));
  }

  /** @returns {[number, object] | Buffer} status and body, or a file */
  answer(method, path, body, headers) {
    const found = (data) => [200, { status: 'OK', ...data }];
    const request = `${method} ${path}`;
    const password = headers['x-collection-password'];
    const isLocked = this.galleryPassword && decodeURIComponent(password ?? '') !== this.galleryPassword && headers['x-share-token'] !== 'token';

    if (request === 'GET /csrf-token') return [200, { csrfToken: 'csrf' }];
    if (request === 'POST /login') {
      if (body.password !== PASSWORD) return [401, { error: 'Invalid email or password.' }];
      this.isSignedIn = true;
      return found({ user: USER });
    }

    // Pages for the client
    if (request === 'GET /share/share1') {
      if (isLocked) return [401, { passwordRequired: true }];
      return found({ collection: { ...this.collection, photos: this.photos, selections: this.chosen() }, shareToken: 'token' });
    }
    if (path.startsWith('/share/share1') && isLocked) return [401, { passwordRequired: true }];
    if (path.startsWith('/share/share1/preview/')) return PHOTO;
    if (request === 'POST /share/share1/selections') {
      this.selections.set(body.photoId, body.label);
      return found();
    }
    if (request === 'PATCH /share/share1') {
      this.collection.status = body.status;
      return found();
    }
    if (request === 'GET /deliver/delivery1') return found({ collection: { ...this.collection, photos: this.edited } });
    if (path.startsWith('/deliver/delivery1/')) return PHOTO;

    // Pages for the photographer
    if (!this.isSignedIn) return [401, { error: 'Unauthorized' }];
    if (method !== 'GET' && headers['x-csrf-token'] !== 'csrf') return [403, { error: 'Invalid or missing CSRF token' }];
    if (request === 'GET /auth/me') return found({ user: USER });
    if (request === 'GET /collections') {
      const collections = this.collection ? [this.collection] : [];
      return found({ collections, pagination: { page: 1, total: collections.length, totalPages: 1 } });
    }
    if (request === 'POST /collections') {
      this.addCollection(body);
      return found({ collection: this.collection });
    }
    if (request === 'GET /collections/c1') return found({ collection: this.collection });
    if (request === 'PATCH /collections/c1') {
      Object.assign(this.collection, body, body.status === 'DELIVERED' && { deliveryToken: 'delivery1' });
      return found({ collection: this.collection });
    }
    if (request === 'POST /collections/c1/client-email') {
      this.collection.lastClientEmail = { status: 'SENT', at: '2027-01-02T10:00:00Z', to: this.collection.clientEmail };
      return found({ lastClientEmail: this.collection.lastClientEmail });
    }
    if (request === 'GET /collections/c1/photos') return found({ photos: this.photos });
    if (request === 'POST /collections/c1/photos' && this.failingUploads > 0) {
      this.failingUploads--;
      return [500, { error: 'Failed to upload file to storage.' }];
    }
    if (request === 'POST /collections/c1/photos') return [201, { status: 'OK', photo: this.addPhoto() }];
    if (request === 'GET /collections/c1/edited') return found({ editedPhotos: this.edited });
    if (request === 'POST /collections/c1/edited') return [201, { status: 'OK', photo: this.addPhoto(this.edited) }];
    if (request === 'GET /collections/c1/selections') return found({ selections: this.chosen() });
    if (request === 'GET /collections/c1/stats') return [404, { error: 'No statistics yet.' }];

    this.unknown.push(request);
    return [404, { error: `The fake server does not know ${request}` }];
  }
}

/** `server` holds the data. A test also fails on a script error, a blocked resource or an unknown request. */
export const test = base.extend({
  server: [async ({ context }, use) => {
    const server = new FakeServer();
    const problems = [];

    await context.addInitScript(() => {
      try { localStorage.setItem('cookieConsent', 'declined'); } catch { /* a blocked frame has no storage */ }
      document.addEventListener('securitypolicyviolation', (e) => console.error(`BLOCKED ${e.violatedDirective} ${e.blockedURI}`));
    });
    context.on('weberror', (e) => problems.push(e.error().message));
    context.on('console', (m) => m.text().startsWith('BLOCKED') && problems.push(m.text()));

    // The last route added is asked first, so this one answers only what the others leave
    await context.route(/^https?:/, (route) => route.abort());
    await context.route((url) => url.host.endsWith('.r2.dev'), (route) => route.fulfill({ body: PHOTO, contentType: 'image/webp' }));
    await context.route(`${SITE}/**`, async (route) => {
      if (route.request().resourceType() !== 'document') return route.continue();
      const response = await route.fetch();
      return route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': POLICY } });
    });
    await context.route(`${API}/**`, (route) => {
      const request = route.request();
      const headers = { 'access-control-allow-origin': SITE, 'access-control-allow-credentials': 'true' };
      const path = new URL(request.url()).pathname.replace('/backend', '');
      const isJson = request.headers()['content-type']?.includes('json');
      const answer = server.answer(request.method(), path, isJson ? request.postDataJSON() : null, request.headers());
      if (Buffer.isBuffer(answer)) {
        const isDownload = path.startsWith('/deliver/');
        return route.fulfill({ body: answer, contentType: 'image/webp', headers: { ...headers, ...(isDownload && { 'content-disposition': `attachment; filename="${path.split('/').pop()}"` }) } });
      }
      return route.fulfill({ status: answer[0], json: answer[1], headers });
    });

    await use(server);
    expect(problems).toEqual([]);
    expect(server.unknown).toEqual([]);
  }, { auto: true }],
});

export { expect };
