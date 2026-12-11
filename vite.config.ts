import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    proxy: { '/api': 'http://localhost:3000' },
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: ['punna-rise-of-empires.ethiodeploy.app'],
  },
})
