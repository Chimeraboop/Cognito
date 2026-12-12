import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // enregistré dans main.tsx, sauf dans l'app de bureau
      manifest: {
        name: 'Cognito',
        short_name: 'Cognito',
        description: 'Se cultiver sur n’importe quel thème grâce à Wikipédia.',
        lang: 'fr',
        theme_color: '#111111',
        background_color: '#f5f5f2',
        display: 'standalone',
        icons: [
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' },
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        runtimeCaching: [
          {
            // Articles déjà ouverts : lisibles hors ligne.
            urlPattern: /^https:\/\/(fr|en)\.wikipedia\.org\/api\/rest_v1\/page\//,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'wiki-pages', expiration: { maxEntries: 200 } },
          },
        ],
      },
    }),
  ],
  test: { environment: 'node' },
})
