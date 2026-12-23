import { useState } from 'react'
import { spel, useSpel } from '../lager'
import { Ljudknapp } from './Delar'
import { useMenystyrning } from './fokus'
import { Knapphjalp } from './Knapphjalp'

export function Paus() {
  const [hjalp, sattHjalp] = useState(false)
  return hjalp ? <Hjalp stang={() => sattHjalp(false)} /> : <Lista hjalp={() => sattHjalp(true)} />
}

function Hjalp({ stang }: { stang(): void }) {
  const ref = useMenystyrning<HTMLElement>(stang, true)
  return <section ref={ref} className="rr-ark rr-hjalpark" role="dialog" aria-modal="true" aria-label="Så kör du"><div className="rr-remsa" /><Knapphjalp klar={stang} /></section>
}

function Lista({ hjalp }: { hjalp(): void }) {
  const ref = useMenystyrning<HTMLElement>(spel.fortsatt, true, 500), lage = useSpel((s) => s.val.lage), orsak = useSpel((s) => s.pausorsak)
  return (
    <section ref={ref} className="rr-ark rr-paus" role="dialog" aria-modal="true" aria-labelledby="rr-paus">
      <div className="rr-remsa" />
      <h2 id="rr-paus" className="rr-rubrik">Paus</h2>
      {orsak && <p className="rr-orsak" role="status">{orsak}</p>}
      <div className="rr-lista">
        <button type="button" className="rr-stor" data-forst onClick={spel.fortsatt}>Fortsätt</button>
        <button type="button" onClick={spel.korIgen}>{lage === 'fri' ? 'Börja om' : 'Börja om från start'}</button>
        <button type="button" onClick={spel.tillMenyn}>Byt förare eller läge</button>
        <button type="button" onClick={hjalp}>Så kör du</button>
        <button type="button" onClick={spel.avsluta}>Tillbaka till gatan</button>
        <Ljudknapp />
      </div>
    </section>
  )
}
