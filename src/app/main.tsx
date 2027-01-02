import { createRoot } from 'react-dom/client'
import '@fontsource-variable/familjen-grotesk/wght.css'
import { adress } from './adress'
import { App } from './App'
import { useLager } from './lager'
import './stil.css'

// verktyg/foto.mjs väntar på det här.
if (adress.foto) (window as never as { __foto: object }).__foto = { klar: false }

createRoot(document.getElementById('app')!).render(<App />)

// Statistiken (statistik.ts) hämtas först när bilden visas eller inte gick att visa, så att den aldrig gör starten långsammare
if (import.meta.env.VITE_STATISTIK) { const av = useLager.subscribe(({ fas }) => { if (fas === 'laddar') return; av(); const laddat = fas === 'klar' ? performance.now() / 1000 : null; void import('./statistik').then((m) => m.raknaBesok(laddat)).catch(() => {}) }) }
