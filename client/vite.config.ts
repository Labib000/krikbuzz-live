import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In dev, the API and WebSocket hub run on :4000; proxy them so the client uses same-origin URLs.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Lets us write '@/lib/utils' instead of '../../lib/utils'.
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    proxy: {
      '/api': 'http://localhost:4000',
      '/ws': { target: 'ws://localhost:4000', ws: true },
    },
  },
})
