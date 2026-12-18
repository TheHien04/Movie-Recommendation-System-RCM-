import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const base = process.env.VITE_BASE_PATH || '/'

export default defineConfig({
  base,
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:5001',
      '/recommend': process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:5001',
      '/movie/': process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:5001',
      '/random_movies': process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:5001',
    },
  },
})
