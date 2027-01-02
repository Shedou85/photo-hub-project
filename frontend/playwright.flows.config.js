/* eslint-env node */
import { defineConfig, devices } from '@playwright/test';

// The main paths through the app, on a real build. No test reaches the real server: see e2e/flows/fakeServer.js.
// Uses the installed Chrome, so there is no browser to download.
export default defineConfig({
  testDir: './e2e/flows',
  outputDir: './test-results/flows',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4174',
    channel: 'chrome',
    locale: 'en-US',
    permissions: ['clipboard-read', 'clipboard-write'],
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'phone', use: { ...devices['Pixel 5'], channel: 'chrome' } },
  ],
  webServer: {
    command: 'npx vite build --outDir test-results/build && npx vite preview --outDir test-results/build --port 4174 --strictPort',
    url: 'http://localhost:4174',
    timeout: 90_000,
  },
});
