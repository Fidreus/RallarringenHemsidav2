import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './', // går att lägga i vilken mapp som helst
  plugins: [react()],
  // Ingen automatisk omladning: flera personer/verktyg fotograferar sidan samtidigt som filer ändras.
  server: { port: 5173, strictPort: true, hmr: false },
  // Annars hittar servern dem först under sidladdningen och kan ge dubbla kopior av React och Three.js.
  optimizeDeps: { include: ['react', 'react-dom/client', 'zustand', 'three/webgpu', 'three/tsl'], entries: ['index.html', 'studio.html'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 2500 }
})
