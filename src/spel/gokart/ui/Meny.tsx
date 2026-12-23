/** Startmenyn: en affisch för loppet, med valen tryckta på. */
import { useState } from 'react'
import { andraVal, spel, useSpel, SVARIGHETER, type Arsrekord, type Val } from '../lager'
import { FORARE, type ForarId } from '../typer'
import { Falt, Ordmarke } from './Affisch'
import { Gomd, Portratt } from './Bilder'
import { Ljudknapp, Omkopplare, Segment } from './Delar'
import { useMenystyrning } from './fokus'
import { Knapphjalp } from './Knapphjalp'
import { GOMDA, HJALPOM, LAGE, ORDNING, SVAR, SVAROM, tidtext } from './text'

const LAGVAL = (['lopp', 'tid', 'fri'] as const).map((l) => [l, LAGE[l].namn] as const)
const SVARVAL = SVARIGHETER.map((s) => [s, SVAR[s]] as const)

/** Det bästa man gjort i det valda läget. Står på affischen i stället för datum. */
function hittills({ lage, svarighet }: Val, r: Arsrekord) {
  if (lage === 'tid') return r.varv ? <>Bästa varvet<b>{tidtext(r.varv.tid)}</b></> : <>Ett varv är<b>drygt 300 m</b></>
  if (lage === 'fri') return r.bullartid ? <>Alla tio på<b>{tidtext(r.bullartid)}</b></> : <>Hittade<b>{r.bullar} av 10</b></>
  const b = r.lopp[svarighet]
  return b ? <>Bäst hittills<b>{ORDNING[b.plats]}</b></> : <>Tre varv<b>Sex förare</b></>
}

export function Meny() {
  const { val, arstid, fel } = useSpel(), r = useSpel((s) => s.rekord[s.arstid])
  const [hjalp, sattHjalp] = useState(false)
  return hjalp ? <Hjalpark stang={() => sattHjalp(false)} /> : <Valark {...{ val, arstid, fel, r }} hjalp={() => sattHjalp(true)} />
}

function Hjalpark({ stang }: { stang(): void }) {
  const ref = useMenystyrning<HTMLElement>(stang)
  return <section ref={ref} className="rr-ark rr-hjalpark" aria-label="Så kör du"><div className="rr-remsa" /><Knapphjalp klar={stang} /></section>
}

function Valark({ val, arstid, fel, r, hjalp }: { val: Val; arstid: 'dag' | 'jul'; fel: string | null; r: Arsrekord; hjalp(): void }) {
  const ref = useMenystyrning<HTMLFormElement>(spel.avsluta), f = FORARE[val.forare]
  return (
    <form ref={ref} className="rr-ark rr-meny" aria-label="Rallarrallyt" onSubmit={(e) => { e.preventDefault(); spel.starta() }}>
      <div className="rr-topp">
        <Falt forare={val.forare} arstid={arstid} vanster={<><span>Gokart på gatan</span><b>{arstid === 'jul' ? 'Snö och is' : 'Torr asfalt'}</b></>} hoger={hittills(val, r)} />
        <h1 className="rr-titel"><Ordmarke /></h1>
      </div>
      <div className="rr-val">
        <div>
          <Segment namn="lage" etikett="Läge" val={LAGVAL} nu={val.lage} valj={(lage) => andraVal({ lage })} />
          <p className="rr-rad" aria-live="polite">{LAGE[val.lage].om}{val.lage === 'fri' && ` ${GOMDA[arstid]}.`}</p>
        </div>
        <div>
          <fieldset className="rr-forarrad">
            <legend>Förare</legend>
            {(Object.keys(FORARE) as ForarId[]).map((id) => (
              <label key={id} style={{ background: FORARE[id].farg }}>
                <input type="radio" name="rr-forare" value={id} checked={val.forare === id} aria-label={`${FORARE[id].namn}. ${FORARE[id].om}`} onChange={() => andraVal({ forare: id })} />
                <Portratt id={id} arstid={arstid} />
              </label>
            ))}
          </fieldset>
          <p className="rr-rad" aria-hidden="true"><b>{f.namn}</b> {f.om}</p>
        </div>
        <div>
          <div className="rr-sista">
            {val.lage === 'lopp' && <Segment namn="svar" etikett="Svårighet" val={SVARVAL} nu={val.svarighet} valj={(svarighet) => andraVal({ svarighet })} />}
            {val.lage === 'tid' && <p className="rr-rad rr-iladan">{r.varv ? <>En spökförare kör ditt bästa varv, <b>{tidtext(r.varv.tid)}</b> med {FORARE[r.varv.forare].namn}.</> : <>Ditt bästa varv sparas och kör sedan bredvid dig som spökförare.</>}</p>}
            {val.lage === 'fri' && <p className="rr-bullrad" role="img" aria-label={`Du har hittat ${r.bullar} av 10 ${GOMDA[arstid]} som mest`}>{Array.from({ length: 10 }, (_, i) => <span key={i} data-ja={i < r.bullar || undefined}><Gomd arstid={arstid} /></span>)}</p>}
            <div className="rr-kopplingar">
              <Omkopplare pa={val.hjalpratt} byt={(hjalpratt) => andraVal({ hjalpratt })}>Hjälpratt</Omkopplare>
              <Ljudknapp />
            </div>
          </div>
          <p className="rr-rad rr-om-svar" aria-live="polite">{val.lage === 'lopp' && SVAROM[val.svarighet]}{val.hjalpratt && ` ${HJALPOM}`}</p>
        </div>
      </div>
      <div className="rr-knapprad">
        {fel && <p className="rr-fel" role="alert">{fel}</p>}
        <button type="submit" className="rr-stor" data-forst>Kör</button>
        <button type="button" className="rr-liten" onClick={hjalp}>Så kör du</button>
        <button type="button" className="rr-liten" onClick={spel.avsluta}>Tillbaka till gatan</button>
      </div>
    </form>
  )
}
