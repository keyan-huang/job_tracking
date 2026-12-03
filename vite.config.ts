import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    cloudflare({
      viteEnvironment: { name: 'worker' },
      // The local preview (npm run dev:preview) keeps its own database, separate from npm run dev.
      ...(process.env.JOBPOT_STATE_DIR ? { persistState: { path: process.env.JOBPOT_STATE_DIR } } : {}),
    }),
  ],
  environments: {
    worker: { build: { sourcemap: true } },
  },
})
