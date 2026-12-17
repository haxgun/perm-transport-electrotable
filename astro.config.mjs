import { fileURLToPath } from 'node:url'
import { defineConfig } from 'astro/config'
import vue from '@astrojs/vue'
import { generateSW } from 'workbox-build'

export default defineConfig({
  integrations: [
    vue({ appEntrypoint: '/src/main.ts' }),
    {
      name: 'board-offline',
      hooks: {
        'astro:build:done': async ({ dir }) => {
          await generateSW({
            globDirectory: fileURLToPath(dir),
            swDest: fileURLToPath(new URL('sw.js', dir)),
            globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,webmanifest}'],
            clientsClaim: true,
            skipWaiting: true,
          })
        },
      },
    },
  ],
  devToolbar: { enabled: false },
  vite: {
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      proxy: {
        '/transperm-api': {
          target: 'https://map.gortransperm.ru',
          changeOrigin: true,
          rewrite: path => path.replace(/^\/transperm-api/, ''),
        },
      },
    },
  },
})
