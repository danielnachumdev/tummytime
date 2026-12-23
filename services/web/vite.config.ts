import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const SAFE_BUILD_ID = /^[0-9A-Za-z._-]{1,64}$/

/**
 * One id per production build: baked into the bundle and written to
 * ``build.json``. Prefer CD ``TUMMYTIME_BUILD_ID`` (same SHA stamped into the
 * API image → ``X-Tummytime-Build``); otherwise a local build-time id.
 * Dev builds define nothing so refresh stays inert.
 *
 * Pattern adapted from raft ``src/spa/vite.config.ts`` (``raftBuildId``).
 */
function tummytimeBuildId(): Plugin {
  const fromEnv = (process.env.TUMMYTIME_BUILD_ID || '').trim()
  const buildId = SAFE_BUILD_ID.test(fromEnv) ? fromEnv : Date.now().toString(36)
  return {
    name: 'tummytime-build-id',
    config(_config, { command }) {
      if (command !== 'build') return
      return { define: { __TUMMYTIME_BUILD_ID__: JSON.stringify(buildId) } }
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'build.json',
        source: `${JSON.stringify({ buildId })}\n`,
      })
    },
  }
}

export default defineConfig({
  plugins: [
    tummytimeBuildId(),
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'pwa-512-maskable.png'],
      manifest: {
        id: '/',
        name: 'Tummytime',
        short_name: 'Tummytime',
        description: 'Family baby tracking, tips, and gentle reminders.',
        theme_color: '#2f6f5e',
        background_color: '#f3f6f4',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        lang: 'en',
        categories: ['lifestyle', 'health'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'pwa-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        // Android Chrome long-press on the installed icon. iOS ignores shortcuts.
        // English only: vite-plugin-pwa embeds a single static manifest (no per-locale
        // shortcut names). Deep links: /?quick=<careKind> → home auto-logs for the
        // selected baby (undo toast), then strips the query param.
        shortcuts: [
          {
            name: 'Log bottle',
            short_name: 'Bottle',
            description: 'Log a bottle feed for the selected baby',
            url: '/?quick=feed_bottle',
            icons: [{ src: 'pwa-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Log left breast',
            short_name: 'Left',
            description: 'Log a left-breast feed for the selected baby',
            url: '/?quick=feed_left',
            icons: [{ src: 'pwa-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Log right breast',
            short_name: 'Right',
            description: 'Log a right-breast feed for the selected baby',
            url: '/?quick=feed_right',
            icons: [{ src: 'pwa-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Log poop',
            short_name: 'Poop',
            description: 'Log a poop diaper for the selected baby',
            url: '/?quick=poop',
            icons: [{ src: 'pwa-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Log pee',
            short_name: 'Pee',
            description: 'Log a pee diaper for the selected baby',
            url: '/?quick=pee',
            icons: [{ src: 'pwa-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Log sleep',
            short_name: 'Sleep',
            description: 'Log a sleep for the selected baby',
            url: '/?quick=sleep',
            icons: [{ src: 'pwa-192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
      injectManifest: {
        // Do not precache build.json — clients must see the live deploy id.
        globPatterns: ['**/*.{js,css,html,ico,svg,png,webp,webmanifest}'],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
