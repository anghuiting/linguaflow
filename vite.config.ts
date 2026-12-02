import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/linguaflow/', // GitHub Pages 地址是 /<仓库名>/
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'favicon.svg'],
      manifest: {
        name: 'LinguaFlow',
        short_name: 'LinguaFlow',
        lang: 'en',
        display: 'standalone',
        background_color: '#E4DFF7',
        theme_color: '#E4DFF7',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        // 词典和词书很大，不预先下载；查过的字母档、打开过的词书才存起来，之后没网也能用
        globIgnores: ['dict/**', 'books/**'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/linguaflow/dict/') || url.pathname.startsWith('/linguaflow/books/'),
            handler: 'CacheFirst',
            options: { cacheName: 'lf-data', expiration: { maxEntries: 60 } },
          },
        ],
      },
    }),
  ],
})
