import { useEffect, useRef, useState } from 'react'
import { adress } from './adress'
import { Kvalitet } from './Kvalitet'
import { useLager } from './lager'
import { klocka, narmasteTolvslag } from '../varld/nyar/klocka'
import { matvarden } from './styr'

const lank = (href: string, text: string) => <a href={href} target="_blank" rel="noreferrer">{text}</a>

const NIVA = { lag: 'låg', mellan: 'mellan', hog: 'hög' }

function Flyt() {
  const [m, satt] = useState(matvarden)
  useEffect(() => {
    const t = setInterval(() => satt(matvarden()), 1000)
    return () => clearInterval(t)
  }, [])
  if (!m || m.byter) return <p className="flyt">{m ? 'Bilden byggs om till en annan kvalitet just nu.' : 'Bilden laddas.'}</p>
  const omdome = m.takt >= 28 ? 'Bilden flyter bra' : m.kvalitet === 'lag' ? 'Bilden hackar lite' : 'Bilden hackar lite, prova lägre kvalitet'
  return <p className="flyt">{omdome} ({m.takt} {m.takt === 1 ? 'bild' : 'bilder'} per sekund, {NIVA[m.kvalitet]} kvalitet, {m.bredd} × {m.hojd} bildpunkter).</p>
}

export function Om({ stang, nyar }: { stang(): void; /** Visar nyår, också när det är långt dit. */ nyar(): void }) {
  const sedan = klocka.nu() - narmasteTolvslag(klocka.nu()), nyss = sedan > 0 && sedan < 30 * 864e5 // i januari är det inget att smygtitta på
  const ruta = useRef<HTMLDialogElement>(null), visas = useLager((s) => s.nyar)
  useEffect(() => {
    const d = ruta.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog ref={ruta} className="om" aria-labelledby="om-rubrik" onClose={stang} onClick={(e) => e.target === ruta.current && ruta.current.close()}>
      <div className="om-inne">
        <div className="om-topp">
          <h2 id="om-rubrik">Om sidan</h2>
          <button type="button" className="knapp" onClick={() => ruta.current?.close()}>Stäng</button>
        </div>
        <p>Rallarringen i Växjö på sommaren, på vintern, i juletid och på nyår. Husen, tomterna och gatan är uppmätta i flygfoton, drönarfoton och en film uppifrån. Det som inte syns där är gissat, till exempel en del dörrar, fönster och trädgårdar. Stämmer något inte med ditt hus? Säg till, så rättas det.</p>
        <p>Gokartarna kör på gatan eller ett längre varv genom området. Förarna är påhittade.</p>
        <p>Snöbollskriget står mellan två lag på gräset vid den stora granen. På sommaren är det vattenkrig. Alla som spelar är påhittade.</p>

        <h3>Nyår på gatan</h3>
        <p>Från den 29 december till och med nyårsdagen är natten djupare och himlen full av raketer. Grannarna är ute med tomtebloss, och nissarna är kvar och busar. På nyårsafton räknas det ner till tolvslaget, som kommer samtidigt för alla som tittar.</p>
        {visas
          ? <p>Med knappen Tolvslaget ser du det när du vill. Smällarna är tysta tills du slår på ljudet.</p>
          : <button type="button" className="knapp smyg" onClick={() => { ruta.current?.close(); nyar() }}>{adress.nyarIgang || nyss ? 'Visa nyår' : 'Smygtitta på nyår'}</button>}

        <h3>Så rör du dig</h3>
        <dl>
          <div><dt>Mus</dt><dd>Dra för att titta runt. Rulla för att komma närmare. Klicka på gatan för att gå dit. Dra med höger knapp för att flytta bilden i sidled.</dd></div>
          <div><dt>Pekskärm</dt><dd>Dra med ett finger för att titta runt. Dra isär två fingrar för att komma närmare, och för ihop dem för att komma längre bort. Tryck på gatan för att gå dit, och håll ner pilarna i bilden för att gå vidare.</dd></div>
          <div><dt>Tangentbord</dt><dd>W och S eller pil upp och ner går framåt och bakåt. Pil åt sidan vrider, A och D går i sidled, Skift springer. Plus och minus zoomar när du inte går. Esc tar dig upp till hela gatan igen.</dd></div>
          <div><dt>Åkturerna</dt><dd>Knapparna Hela gatan, Längs gatan och Över taken åker av sig själva tills du drar i bilden. Tryck igen för att åka vidare.</dd></div>
          <div><dt>Livet på gatan</dt><dd>Kameran letar själv upp det som händer. Med Följ någon väljer du vem den ska gå efter, till exempel en katt, en hare eller hjullastaren.</dd></div>
        </dl>

        <h3>Så flyter bilden</h3>
        <Flyt />
        <Kvalitet />

        <h3>Källor</h3>
        <dl>
          <div><dt>Karta</dt><dd>© {lank('https://www.openstreetmap.org/copyright', 'OpenStreetMaps bidragsgivare')}, licens {lank('https://opendatacommons.org/licenses/odbl/1-0/', 'ODbL')}</dd></div>
          <div><dt>Material, träd och himlar</dt><dd>{lank('https://polyhaven.com', 'Poly Haven')}, CC0</dd></div>
          <div><dt>3D i webbläsaren</dt><dd>{lank('https://threejs.org', 'Three.js')}, MIT</dd></div>
          <div><dt>Typsnitt</dt><dd>{lank('https://github.com/Familjen-Sthlm/Familjen-Grotesk', 'Familjen Grotesk')}, OFL</dd></div>
        </dl>
      </div>
    </dialog>
  )
}
