import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// Racine « / » par défaut (Cloudflare, Netlify). Pour GitHub Pages : VITE_BASE=/pharma-dz-finder/ (déjà défini dans le workflow).
const base = process.env.VITE_BASE ?? '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/*.png'],
      manifest: {
        name: 'PharmaDZ Finder',
        short_name: 'PharmaDZ',
        description: 'Référence pharmaceutique personnelle — Nomenclature Nationale algérienne',
        lang: 'fr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#0c1011',
        theme_color: '#0c1011',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Nomenclature (≈1,6 Mo) + application : disponibles hors-ligne dès la première visite.
        globPatterns: ['**/*.{js,css,html,svg,png,json,webmanifest}'],
        globIgnores: ['ocr/**', 'data/clinical/**'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Fiches enrichies : un fragment par ouverture de fiche, mis en cache à la demande (jamais tout le contenu clinique au démarrage).
            urlPattern: ({ url }) => url.pathname.startsWith(`${base}data/clinical/`),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'pharmadz-clinical', cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 140 } },
          },
          {
            // Photos produit (locales ou https) : chargées à la demande puis mises en cache.
            urlPattern: ({ request, url }) => request.destination === 'image' && !url.pathname.startsWith(`${base}icons/`),
            handler: 'CacheFirst',
            options: {
              cacheName: 'pharmadz-images',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 90 },
            },
          },
          {
            // Moteur OCR + langues (≈ 5–12 Mo) : mis en cache à la première utilisation du Scanner Capture.
            urlPattern: ({ url }) => url.pathname.startsWith(`${base}ocr/`),
            handler: 'CacheFirst',
            options: {
              cacheName: 'pharmadz-ocr',
              rangeRequests: true,
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 20 },
            },
          },
        ],
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { include: ['src/**/*.test.{ts,tsx}', 'worker/**/*.test.ts', 'enrichment/**/*.test.ts'], testTimeout: 60_000 },
});
