import { createRoot } from 'react-dom/client'
import '@fontsource-variable/familjen-grotesk/wght.css'
import { adress } from './adress'
import { App } from './App'
import './stil.css'

// verktyg/foto.mjs väntar på det här.
if (adress.foto) (window as never as { __foto: object }).__foto = { klar: false }

createRoot(document.getElementById('app')!).render(<App />)
