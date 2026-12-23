/** Så kör du: rätt knappar för det man har i handen. Byts av sig själv när man tar i något annat. */
import { anmalEnhet, useSpel, type Enhet } from '../lager'
import { Tecken } from './Bilder'
import { Segment } from './Delar'
import { KNAPPAR } from './text'

const ENHET: [Enhet, string][] = [['tangentbord', 'Tangentbord'], ['handkontroll', 'Handkontroll'], ['pek', 'Pekskärm']]

export function Knapphjalp({ klar }: { klar(): void }) {
  const enhet = useSpel((s) => s.enhet)
  return (
    <div className="rr-hjalp">
      <h2 className="rr-rubrik">Så kör du</h2>
      <Segment namn="enhet" etikett="Styr med" val={ENHET} nu={enhet} valj={anmalEnhet} />
      <dl className="rr-knappar" data-enhet={enhet}>
        {KNAPPAR[enhet].map((k) => (
          <div key={k.vad}>
            <dt>{k.vad}</dt>
            <dd className="rr-tecken">
              {k.tecken.map((t) => <Tecken key={t} t={t} enhet={enhet} />)}
              {k.eller && <><span className="rr-eller">eller</span>{k.eller.map((t) => <Tecken key={t} t={t} enhet={enhet} />)}</>}
            </dd>
            {k.om && <dd className="rr-om">{k.om}</dd>}
          </div>
        ))}
      </dl>
      <p className="rr-tips"><b>Rivstart.</b> {enhet === 'pek' ? 'Gasen går av sig själv efter start. Håll in Gasa' : 'Gasa'} när ettan visas. På vild får den som är för tidig hjulspinn.</p>
      <p className="rr-tips"><b>Vindsug.</b> Ligg tätt bakom någon en stund så går det fortare.</p>
      <div className="rr-knapprad"><button type="button" className="rr-stor" data-forst onClick={klar}>Jag är med</button></div>
    </div>
  )
}
