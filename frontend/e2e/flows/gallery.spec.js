import { test, expect, PASSWORD, USER } from './fakeServer';

const FILE = 'public/demo-gallery/01-small.webp';
const button = (page, name) => page.getByRole('button', { name }).first();

const signIn = async (page, password = PASSWORD) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(USER.email);
  await page.getByLabel('Password').fill(password);
  await button(page, 'Login').click();
};
const copied = (page) => page.evaluate(() => navigator.clipboard.readText());

test('a collection goes from the first photo to the download', async ({ page, server }) => {
  await signIn(page);
  await expect(page).toHaveURL('/collections');

  await button(page, 'New Collection').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Collection Name').fill('Ann and Tom');
  await dialog.locator('button[type=submit]').click();
  await expect(page).toHaveURL('/collection/c1');

  await button(page, 'Add Photos').click();
  await page.locator('input[type=file]').first().setInputFiles([FILE, FILE, FILE]);
  await button(page, 'Start client selection').click();
  await expect(page.getByText('Waiting for client', { exact: true })).toBeVisible();
  await button(page, 'Copy share link').click();
  await expect.poll(() => copied(page)).toContain('/share/share1');

  // The client chooses two of the three photos
  await page.goto(await copied(page));
  await expect(page.getByText('Ann and Tom').first()).toBeVisible();
  await page.getByRole('button', { name: 'Selected', exact: true }).nth(0).click();
  await page.getByRole('button', { name: 'Selected', exact: true }).nth(2).click();
  await button(page, 'Submit My Selections (2)').click();
  await button(page, 'Confirm Selection').click();
  await expect(page.getByRole('heading', { name: 'Selections submitted' })).toBeVisible();
  expect(server.selections.size).toBe(2);

  // The photographer delivers the finished photo
  await page.goto('/collection/c1');
  await button(page, 'Upload Edited Finals').click();
  await page.locator('input[type=file]').last().setInputFiles(FILE);
  await button(page, 'Mark as Delivered').click();
  await button(page, 'Skip').click();
  await expect(page.getByText('Ready to deliver', { exact: true })).toBeVisible();
  await button(page, 'Copy delivery link').click();
  await expect.poll(() => copied(page)).toContain('/deliver/delivery1');

  // The client downloads it
  await page.goto(await copied(page));
  const zip = page.waitForEvent('download');
  await button(page, 'Download All as ZIP').click();
  expect((await zip).url()).toMatch(/\/deliver\/delivery1\/zip$/);
  const photo = page.waitForEvent('download');
  await button(page, 'Download Photo').click();
  expect((await photo).url()).toContain(`/deliver/delivery1/photo/${server.edited[0].id}`);
});

test('a photo that was not uploaded is named and can be sent again', async ({ page, server }) => {
  server.addCollection();
  server.failingUploads = 1;
  await signIn(page);
  await expect(page).toHaveURL('/collections');
  await page.goto('/collection/c1');
  await button(page, 'Add Photos').click();
  await page.locator('input[type=file]').first().setInputFiles([FILE, FILE]);

  const failures = page.getByRole('region', { name: 'Photos not uploaded: 1' });
  await expect(failures).toContainText('01-small.webp');
  expect(server.photos).toHaveLength(1);
  await failures.getByRole('button', { name: 'Try again' }).click();
  await expect(failures).toBeHidden();
  expect(server.photos).toHaveLength(2);
});

test('an email that did not reach the client can be sent again', async ({ page, server }) => {
  server.addCollection({
    status: 'SELECTING', clientEmail: 'client@example.test',
    lastClientEmail: { status: 'FAILED', at: '2027-01-02T09:00:00Z', to: 'client@example.test' },
  });
  await signIn(page);
  await expect(page).toHaveURL('/collections');
  await page.goto('/collection/c1');
  await expect(page.getByText('The email to client@example.test could not be sent.')).toBeVisible();
  await button(page, 'Send again').click();
  await expect(page.getByText('Email sent to client@example.test')).toBeVisible();
});

test('the home page shows the current year', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(`© ${new Date().getFullYear()} PixelForge. All rights reserved.`)).toBeVisible();
});

test('a wrong password does not sign in', async ({ page }) => {
  await signIn(page, 'wrong');
  await expect(page.getByText('Invalid email or password.')).toBeVisible();
  await expect(page).toHaveURL('/login');
});

test('a gallery with a password opens only with the right one', async ({ page, server }) => {
  server.addCollection({ status: 'SELECTING' });
  server.addPhoto();
  server.galleryPassword = 'šeima ш';
  await page.goto('/share/share1');

  await page.getByLabel('Password').fill('wrong');
  await button(page, 'View Gallery').click();
  await expect(page.getByText('Incorrect password. Please try again.')).toBeVisible();

  await page.getByLabel('Password').fill('šeima ш');
  await button(page, 'View Gallery').click();
  await page.getByRole('button', { name: 'Selected', exact: true }).click();
  await expect(button(page, 'Submit My Selections (1)')).toBeVisible();
  await expect.poll(() => server.selections.size).toBe(1);
});

test('a visitor who is not signed in is sent to the sign-in page', async ({ page }) => {
  await page.goto('/collections');
  await expect(page).toHaveURL('/login');
});

test('an ended session asks to sign in again', async ({ page, server }) => {
  server.isSignedIn = true;
  server.addCollection();
  await page.goto('/collections');
  await expect(page.getByText('Wedding').first()).toBeVisible();

  server.isSignedIn = false;
  await page.getByText('Wedding').first().click();
  await expect(page.getByRole('dialog', { name: 'Session expired' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/login');
});
