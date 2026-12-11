/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

// BASE_PATH lets you host under a sub-folder (e.g. GitHub Pages: /gym-app/). Default: root.
const base = process.env.BASE_PATH ?? '/';
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: { chunkSizeWarningLimit: 900 }, // one cached bundle is fine for an offline app
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt', // a new version waits for you (an update card on Home) instead of reloading mid-workout
      includeAssets: ['favicon.svg', 'icons/*.png'],
      manifest: {
        name: 'Gym App',
        short_name: 'Gym',
        description: 'Fast gym logging and progress tracking. Everything stays on your phone.',
        theme_color: '#0E1114',
        background_color: '#0E1114',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        navigateFallback: `${base}index.html`,
        // The Coach function is never answered by the service worker (it lives at the site root, whatever BASE_PATH is).
        navigateFallbackDenylist: [/^\/\.netlify\//],
      },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
