import { configDefaults, defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default defineConfig((env) => mergeConfig(
  viteConfig(env),
  defineConfig({
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: './src/__tests__/setup.js',
      css: true,
      exclude: [...configDefaults.exclude, 'e2e/**'], // Playwright runs those
    },
  })
));
