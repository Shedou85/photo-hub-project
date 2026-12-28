import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { visualizer } from 'rollup-plugin-visualizer'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    // Bundle report for `npm run build:analyze`. Outside dist, because dist is published.
    mode === 'analyze' && visualizer({
      filename: 'bundle-stats.html',
      gzipSize: true,
      brotliSize: true,
      open: false,
    }),
  ],
  server: {
    proxy: {
      '/api': {
        target: 'https://api.pixelforge.pro',
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace(/^\/api/, '/backend'),
        configure: (proxy) => {
          proxy.on('proxyRes', (proxyRes) => {
            const setCookie = proxyRes.headers['set-cookie'];
            if (setCookie) {
              proxyRes.headers['set-cookie'] = setCookie.map(cookie =>
                cookie
                  .replace(/Domain=[^;]+/i, 'Domain=localhost')
                  .replace(/; Secure/i, '')
                  .replace(/SameSite=None/i, 'SameSite=Lax')
              );
            }
          });
        },
      },
    },
  },
}))
