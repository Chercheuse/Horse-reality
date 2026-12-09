import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// /gimg/<size>/<id>.png is answered by worker.js on the live site. Locally the
// dev and preview servers pass it straight to Horse Reality's picture server.
const gimg = {
  '/gimg': {
    target: 'https://horse-img.horsereality.com',
    changeOrigin: true,
    rewrite: (p) => p.replace(/^\/gimg/, ''),
  },
}

export default defineConfig({
  plugins: [react()],
  server: { port: 5195, proxy: gimg },
  preview: { proxy: gimg },
})
