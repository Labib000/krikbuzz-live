import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const pathTo = (file: string) => fileURLToPath(new URL(file, import.meta.url))

/** The files in client/public that the match page shows. Avatars and stickers belong to the chat, which needs the internet. */
function offlineImages() {
  const inFolder = (folder: string) => readdirSync(pathTo(`./public${folder}`)).map((file) => `${folder}/${file}`)
  return [
    '/theme.js',
    '/favicon.svg',
    '/images/stadium-phone.webp',
    '/images/stadium-wide.webp',
    ...inFolder('/images/teams'),
    ...inFolder('/images/players'),
  ]
}

/**
 * Writes dist/sw.js: our sw.js with the list of files to store in front of it.
 * It has to happen in the build, because Vite puts a new hash in the file names whenever they change.
 */
function serviceWorker(): Plugin {
  return {
    name: 'krikbuzz-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      // All our code and styles, but only the Latin fonts: the page has no text in other alphabets.
      // The admin area is left out too: it needs the internet, and fans never open it.
      const built = Object.keys(bundle).filter((file) => !file.includes('/AdminApp-') && /\.(js|css)$|-latin-(wght|\d+)-\w+-[\w-]+\.woff2$/.test(file))
      const files = ['/', ...built.map((file) => `/${file}`), ...offlineImages()]
      const lists = `const CACHE = 'krikbuzz-${Date.now()}'\nconst FILES = ${JSON.stringify(files, null, 2)}\n\n`
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: lists + readFileSync(pathTo('./sw.js'), 'utf8') })
    },
  }
}

// In dev, the API and WebSocket hub run on :4000; proxy them so the client uses same-origin URLs.
export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  // Lets us write '@/lib/utils' instead of '../../lib/utils'.
  resolve: { alias: { '@': pathTo('./src') } },
  server: {
    proxy: {
      '/api': 'http://localhost:4000',
      '/ws': { target: 'ws://localhost:4000', ws: true },
    },
  },
})
