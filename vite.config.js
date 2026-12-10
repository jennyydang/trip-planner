import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
// `npm run build:artifact` builds with mode "artifact" (see .env.artifact): a
// self-contained copy with a bundled offline basemap, for hosting as a Claude artifact.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: './',
  ...(mode === 'artifact' && { publicDir: 'public-offline', build: { outDir: 'dist-artifact' } }),
}))
