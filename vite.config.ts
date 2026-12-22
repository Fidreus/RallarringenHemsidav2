import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Ingen automatisk omladning: flera personer/verktyg fotograferar sidan samtidigt som filer ändras.
  server: { port: 5173, strictPort: true, hmr: false },
  build: { target: 'es2022', chunkSizeWarningLimit: 2500 }
})
