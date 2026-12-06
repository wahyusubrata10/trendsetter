import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Situs GitHub Pages proyek: https://<user>.github.io/trendsetter/
const BASE = process.env.BASE_PATH ?? '/trendsetter/';

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Trendsetter — Radar Hype Indonesia',
        short_name: 'Trendsetter',
        description: 'Apa yang lagi rame di Indonesia, sampai tingkat kecamatan.',
        lang: 'id',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0f1115',
        theme_color: '#0f1115',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,ico,woff2}'],
        importScripts: ['push-sw.js'], // handler notifikasi push
        // Peta kab/kec dimuat sesuai kebutuhan, lalu disimpan untuk offline.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/data/geo/') || url.pathname.endsWith('/data/wilayah.json'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'wilayah', expiration: { maxEntries: 120 } },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/data/'),
            handler: 'NetworkFirst',
            options: { cacheName: 'data', networkTimeoutSeconds: 6, expiration: { maxEntries: 200 } },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'tiles.openfreemap.org',
            handler: 'CacheFirst',
            options: { cacheName: 'basemap', expiration: { maxEntries: 800, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
        ],
      },
    }),
  ],
  build: { chunkSizeWarningLimit: 1200 }, // MapLibre sendiri ~1 MB, dimuat lazy saat buka peta
  test: {
    include: ['tests/**/*.test.{ts,mjs}'],
  },
});
