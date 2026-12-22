import { useEffect, useRef } from 'react'

const lank = (href: string, text: string) => <a href={href} target="_blank" rel="noreferrer">{text}</a>

export function Om({ stang }: { stang(): void }) {
  const ruta = useRef<HTMLDialogElement>(null)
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
        <p>En modell av Rallarringen 66 i Växjö och gatan utanför, på dagen och i juletid. Huset och tomten är uppmätta i foton. Resten av området kommer från kartan. Husets baksida och det som inte syns på fotona är gissat.</p>

        <h3>Så rör du dig</h3>
        <dl>
          <div><dt>Mus</dt><dd>Dra för att vrida. Rulla för att komma närmare. Dra med höger knapp för att flytta i sidled.</dd></div>
          <div><dt>Pekskärm</dt><dd>Dra med ett finger för att vrida. Använd två fingrar för att zooma och flytta.</dd></div>
          <div><dt>Tangentbord</dt><dd>Piltangenterna vrider och höjer. Plus och minus ändrar avståndet.</dd></div>
        </dl>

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
