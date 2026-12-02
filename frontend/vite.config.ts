import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Override with COURTVISION_API=http://127.0.0.1:8010 if port 8000 is taken.
const apiTarget = process.env.COURTVISION_API ?? 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/matches': apiTarget,
      '/health': apiTarget,
    },
  },
})
