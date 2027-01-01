import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  const allowedHosts = env.VITE_ALLOWED_HOSTS
    ? env.VITE_ALLOWED_HOSTS.split(',').map(h => h.trim()).filter(Boolean)
    : []

  return {
    plugins: [react()],
    server: {
      ...(allowedHosts.length ? { allowedHosts } : {}),
      proxy: {
        '/api': 'http://localhost:5000',
        '/socket.io': {
          target: 'http://localhost:5000',
          ws: true
        },
        '/auth': 'http://localhost:5000',
        '/parking': 'http://localhost:5000',
        '/slots': 'http://localhost:5000',
        '/bookings': 'http://localhost:5000',
        '/qr': 'http://localhost:5000',
        '/payments': 'http://localhost:5000',
        '/p2p': 'http://localhost:5000'
      }
    }
  }
})
