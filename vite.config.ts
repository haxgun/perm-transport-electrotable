import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

const pwaIcons = ['icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png']

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', ...pwaIcons, 'fonts/MatrixSansPrint-Regular.woff2'],
      manifest: {
        name: 'Электронное табло для Пермского транспорта',
        short_name: 'Табло Перми',
        description: 'Поиск маршрутов и остановок, ближайшие прибытия автобусов и трамваев в Перми.',
        lang: 'ru',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#f5f4f0',
        background_color: '#f4f3ef',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,webmanifest}'],
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0',
    proxy: {
      '/transperm-api': {
        target: 'https://map.gortransperm.ru',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/transperm-api/, ''),
      },
    },
  },
})
