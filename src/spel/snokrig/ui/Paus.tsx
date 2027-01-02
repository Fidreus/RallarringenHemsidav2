import { useState } from 'react'
import { anmalEnhet, krig, useKrig, type Enhet } from '../lager'
import { Klossar, Ljudknapp } from './Delar'
import { useMenystyrning } from './fokus'
import { Hjalp } from './Hjalp'

const ENHETER = [['tangentbord', 'Tangenter'], ['handkontroll', 'Handkontroll'], ['pek', 'Pekskärm']] as const

export function Paus() {
  const [hjalp, sattHjalp] = useState(false)
  return hjalp ? <Saspelar stang={() => sattHjalp(false)} /> : <Lista hjalp={() => sattHjalp(true)} />
}

function Saspelar({ stang }: { stang(): void }) {
  const ref = useMenystyrning<HTMLElement>(stang, true), enhet = useKrig((s) => s.enhet), arstid = useKrig((s) => s.arstid)
  return (
    <section ref={ref} className="sk-ark sk-sida sk-saspelar" role="dialog" aria-modal="true" aria-labelledby="sk-saspelar">
      <h2 id="sk-saspelar" className="sk-rubrik">Så spelar du</h2>
      <Klossar namn="enhet" etikett="Styr med" val={ENHETER} nu={enhet} valj={(e: Enhet) => anmalEnhet(e)} />
      <Hjalp enhet={enhet} arstid={arstid} />
      <ul className="sk-regler">
        <li>Du bär högst sex {arstid === 'jul' ? 'snöbollar' : 'ballonger'}. Huka och {arstid === 'jul' ? 'krama' : 'fyll'} nya när de tar slut.</li>
        <li>Efter tre träffar måste du hem till fortet och {arstid === 'jul' ? 'värma' : 'torka'} dig.</li>
        <li>Ta deras flagga hem till ert fort för fem poäng.</li>
      </ul>
      <div className="sk-knapprad"><button type="button" className="sk-stor" data-forst onClick={stang}>Jag är med</button></div>
    </section>
  )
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
