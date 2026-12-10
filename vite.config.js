import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
// `npm run build:artifact` builds with mode "artifact" (see .env.artifact): a
// self-contained copy with a bundled offline basemap, for hosting as a Claude artifact.
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const artifact = mode === 'artifact'

  // Shared trips: the Vercel ↔ Supabase integration sets these. Only the public
  // (publishable / anon) key is ever put in the app, never the secret one.
  const supabaseUrl = env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL || ''
  const supabaseKey =
    env.VITE_SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    env.SUPABASE_PUBLISHABLE_KEY ||
    env.SUPABASE_ANON_KEY ||
    ''

  return {
    plugins: [
      react(),
      // Offline mode: cache the app itself and every map tile we've seen, and
      // let people add it to their home screen.
      !artifact &&
        VitePWA({
          registerType: 'autoUpdate',
          includeAssets: ['apple-touch-icon.png'],
          manifest: {
            name: 'Trip Planner',
            short_name: 'Trips',
            description: 'Plan trips together and pin every place you want to visit.',
            theme_color: '#0ea5e9',
            background_color: '#ffffff',
            display: 'standalone',
            start_url: './',
            icons: [
              { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          },
          workbox: {
            globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
            navigateFallback: 'index.html',
            runtimeCaching: [
              {
                urlPattern: /^https:\/\/[a-d]\.basemaps\.cartocdn\.com\//,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'map-tiles',
                  expiration: { maxEntries: 6000, maxAgeSeconds: 60 * 60 * 24 * 90 },
                  cacheableResponse: { statuses: [200] },
                },
              },
            ],
          },
        }),
    ].filter(Boolean),
    base: './',
    define: {
      __SUPABASE_URL__: JSON.stringify(artifact ? '' : supabaseUrl),
      __SUPABASE_KEY__: JSON.stringify(artifact ? '' : supabaseKey),
    },
    ...(artifact && { publicDir: 'public-offline', build: { outDir: 'dist-artifact' } }),
  }
})
