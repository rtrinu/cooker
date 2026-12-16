import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// A public tunnel (cloudflared) reaches the dev server under this domain.
const TUNNEL = '.trycloudflare.com'

const proxy = {
  '/api': { target: 'http://127.0.0.1:8000', changeOrigin: true },
  '/admin': {
    target: 'http://127.0.0.1:8000',
    changeOrigin: true,
    // The Django admin stays on this machine: through a tunnel it 404s.
    bypass: (req: { headers: { host?: string } }): false | void => {
      if (req.headers.host?.endsWith(TUNNEL)) return false
    },
  },
  '/static': { target: 'http://127.0.0.1:8000', changeOrigin: true },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy, allowedHosts: [TUNNEL] },
  preview: { proxy },
})
