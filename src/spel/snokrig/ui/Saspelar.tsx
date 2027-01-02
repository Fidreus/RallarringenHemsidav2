/** Så spelar du: knapparna för det man styr med, och reglerna. Öppnas från menyn och pausen. */
import { anmalEnhet, useKrig, type Enhet } from '../lager'
import { ORD } from '../ord'
import { Klossar } from './Delar'
import { useMenystyrning } from './fokus'
import { gorknapp, Hjalp } from './Hjalp'

const ENHETER = [['tangentbord', 'Tangenter'], ['handkontroll', 'Handkontroll'], ['pek', 'Pekskärm']] as const

export function Saspelar({ stang }: { stang(): void }) {
  const ref = useMenystyrning<HTMLElement>(stang, true), enhet = useKrig((s) => s.enhet), arstid = useKrig((s) => s.arstid)
  return (
    <section ref={ref} className="sk-ark sk-sida sk-saspelar" role="dialog" aria-modal="true" aria-labelledby="sk-saspelar">
      <h2 id="sk-saspelar" className="sk-rubrik">Så spelar du</h2>
      <Klossar namn="enhet" etikett="Styr med" val={ENHETER} nu={enhet} valj={(e: Enhet) => anmalEnhet(e)} />
      <Hjalp enhet={enhet} arstid={arstid} />
      <ul className="sk-regler">
        <li>En träff ger en poäng. Deras flagga hem till ert fort ger fem.</li>
        <li>Du bär högst sex {ORD[arstid].bollar}. Håll in {gorknapp(enhet, arstid)} för nya. Har du alla sex lagar samma knapp den trasiga muren framför dig.</li>
        <li>Efter tre träffar måste du hem till fortet och {arstid === 'jul' ? 'värma' : 'torka'} dig.</li>
      </ul>
      <div className="sk-knapprad"><button type="button" className="sk-stor" data-forst onClick={stang}>Jag är med</button></div>
    </section>
  )
}
