import { useState } from 'react'
import { krig, useKrig } from '../lager'
import { Ljudknapp } from './Delar'
import { useMenystyrning } from './fokus'
import { Saspelar } from './Saspelar'

export function Paus() {
  const [hjalp, sattHjalp] = useState(false)
  return hjalp ? <Saspelar stang={() => sattHjalp(false)} /> : <Lista hjalp={() => sattHjalp(true)} />
}

function Lista({ hjalp }: { hjalp(): void }) {
  const ref = useMenystyrning<HTMLElement>(krig.fortsatt, true, 500), orsak = useKrig((s) => s.pausorsak)
  return (
    <section ref={ref} className="sk-ark sk-sida sk-paus" role="dialog" aria-modal="true" aria-labelledby="sk-paus">
      <h2 id="sk-paus" className="sk-rubrik">Paus</h2>
      {orsak && <p className="sk-orsak" role="status">{orsak}</p>}
      <div className="sk-lista">
        <button type="button" className="sk-stor" data-forst onClick={krig.fortsatt}>Fortsätt</button>
        <button type="button" className="sk-kloss" onClick={krig.korIgen}>Börja om</button>
        <button type="button" className="sk-kloss" onClick={krig.tillMenyn}>Till menyn</button>
        <button type="button" className="sk-kloss" onClick={hjalp}>Så spelar du</button>
        <button type="button" className="sk-kloss" onClick={krig.avsluta}>Tillbaka till gatan</button>
        <Ljudknapp />
      </div>
    </section>
  )
}
