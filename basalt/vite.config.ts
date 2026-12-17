import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Пути Supabase: в проде nginx basalt.meridianai.ru проксирует их на сервер, в dev — vite на live.meridianai.ru.
// Эти пути нельзя кэшировать: финансовые данные и токены.
const SUPABASE_PATHS = ['/auth/v1', '/rest/v1', '/storage/v1']
const DEV_SUPABASE_TARGET = 'https://live.meridianai.ru'

export default defineConfig({
  // Ключ Supabase берётся из корневого .env (VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY)
  envDir: '..',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      // Регистрацию делает virtual:pwa-register/react из кода, без inline-скрипта (CSP script-src 'self')
      injectRegister: false,
      // Манифест — свой, public/manifest.json (подключён в index.html)
      manifest: false,
      workbox: {
        // Precache — только статика сборки
        globPatterns: ['**/*.{js,css,html,svg,png,json,webmanifest}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: SUPABASE_PATHS.map(path => new RegExp(`^${path}`)),
        cleanupOutdatedCaches: true,
        // runtimeCaching не задаём: всё вне precache (включая Supabase) идёт только в сеть
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
  server: {
    proxy: Object.fromEntries(
      SUPABASE_PATHS.map(path => [path, { target: DEV_SUPABASE_TARGET, changeOrigin: true, secure: true }]),
    ),
  },
})
