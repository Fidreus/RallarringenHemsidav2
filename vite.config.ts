import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Anteckningarna i data/ är till för den som bygger världen. De följer inte med till besökaren. */
const ANTECKNING = ['_om', 'typer', 'detaljer', 'sakerhet', 'bilar', 'foto']
const utanAnteckningar: Plugin = {
  name: 'utan-anteckningar', enforce: 'pre',
  transform: (kod, id) => (/\/data\/\w+\.json$/.test(id) ? { code: JSON.stringify(JSON.parse(kod, (nyckel, varde) => (ANTECKNING.includes(nyckel) ? undefined : varde))), map: null } : null)
}

export default defineConfig({
  base: './', // går att lägga i vilken mapp som helst
  plugins: [utanAnteckningar, react()],
  // Ingen automatisk omladning: flera personer/verktyg fotograferar sidan samtidigt som filer ändras.
  server: { port: 5173, strictPort: true, hmr: false },
  // Annars hittar servern dem först under sidladdningen och kan ge dubbla kopior av React och Three.js.
  optimizeDeps: { include: ['react', 'react-dom/client', 'zustand', 'three/webgpu', 'three/tsl'], entries: ['index.html', 'studio.html'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 2500 }
})
