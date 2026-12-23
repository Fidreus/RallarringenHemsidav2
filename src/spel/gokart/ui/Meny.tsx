/** Startmenyn: en affisch för loppet, med valen tryckta på. */
import { useEffect, useState } from 'react'
import { andraVal, spel, useSpel, SVARIGHETER, type Arsrekord, type Val } from '../lager'
import { arMin, topplista, useTopp, visad } from '../topplista'
import { FORARE, type ForarId } from '../typer'
import { Falt, Ordmarke } from './Affisch'
import { Gomd, Portratt } from './Bilder'
import { Ljudknapp, Omkopplare, Segment } from './Delar'
import { useMenystyrning } from './fokus'
import { Knapphjalp } from './Knapphjalp'
import { GOMDA, HEMLIG, HJALPOM, LAGE, LAGLISTA, ORDNING, SVAR, SVAROM, tidtext } from './text'
import { Topplista } from './Topplista'

const LAGVAL = (['lopp', 'tid', 'fri'] as const).map((l) => [l, LAGE[l].namn] as const)
const FORAR_ID = Object.keys(FORARE) as ForarId[]
const SVARVAL = SVARIGHETER.map((s) => [s, SVAR[s]] as const)

/** Det bästa med en viss förare i det valda läget. */
function egetBasta(f: ForarId, { lage, svarighet }: Val, r: Arsrekord) {
  const m = r.med[f], l = m?.lopp?.[svarighet]
  if (lage === 'lopp') return l ? `${ORDNING[l.plats]} på ${tidtext(l.tid)}` : null
  return lage === 'tid' && m?.varv ? tidtext(m.varv) : null
}

/** Det bästa man gjort i det valda läget. Står på affischen i stället för datum. */
function hittills({ lage, svarighet }: Val, r: Arsrekord) {
  if (lage === 'tid') return r.varv ? <>Bästa varvet<b>{tidtext(r.varv.tid)}</b></> : <>Ett varv är<b>drygt 300 m</b></>
  if (lage === 'fri') return r.bullartid ? <>Alla tio på<b>{tidtext(r.bullartid)}</b></> : <>Hittade<b>{r.bullar} av 10</b></>
  const b = r.lopp[svarighet], vunnit = FORAR_ID.filter((f) => r.med[f]?.lopp?.[svarighet]?.plats === 1).length
  if (vunnit) return <>Vunnit med<b>{vunnit === FORAR_ID.length ? 'alla sex' : `${vunnit} av ${FORAR_ID.length}`}</b></>
  return b ? <>Bäst hittills<b>{ORDNING[b.plats]}</b></> : <>Tre varv<b>Sex förare</b></>
}

export function Meny() {
  const { val, arstid, fel } = useSpel(), r = useSpel((s) => s.rekord[s.arstid])
  const [ruta, sattRuta] = useState<'hjalp' | 'topp' | 'fran-topp' | null>(null)
  if (ruta === 'hjalp') return <Hjalpark stang={() => sattRuta(null)} />
  if (ruta === 'topp') return <Topplista slag={LAGLISTA[val.lage]} stang={() => sattRuta('fran-topp')} />
  return <Valark {...{ val, arstid, fel, r }} hjalp={() => sattRuta('hjalp')} topp={() => sattRuta('topp')} franTopp={ruta === 'fran-topp'} />
}

function Hjalpark({ stang }: { stang(): void }) {
  const ref = useMenystyrning<HTMLElement>(stang)
  return <section ref={ref} className="rr-ark rr-hjalpark" aria-label="Så kör du"><div className="rr-remsa" /><Knapphjalp klar={stang} /></section>
}

/** Den bästa tiden på topplistan för det valda läget. */
function AttSla({ val, arstid }: { val: Val; arstid: 'dag' | 'jul' }) {
  const s = useTopp(), lista = `${arstid}-${LAGLISTA[val.lage]}` as const, [b] = visad(s, lista).rader
  if (!b) return null
  return arMin(s, lista, b) ? <> Du leder med <b>{tidtext(b.tid)}</b>.</> : <> Att slå: <b>{tidtext(b.tid)}</b> av {b.namn || HEMLIG.toLowerCase()}.</>
}

function Valark({ val, arstid, fel, r, hjalp, topp, franTopp }: { val: Val; arstid: 'dag' | 'jul'; fel: string | null; r: Arsrekord; hjalp(): void; topp(): void; franTopp: boolean }) {
  const ref = useMenystyrning<HTMLFormElement>(spel.avsluta), f = FORARE[val.forare], mitt = egetBasta(val.forare, val, r)
  useEffect(() => void topplista.hamta(arstid), [arstid])
  // Den som stänger topplistan är kvar på knappen som öppnade den
  useEffect(() => { if (franTopp) ref.current?.querySelector<HTMLElement>('[data-topp]')?.focus({ preventScroll: true }) }, [franTopp, ref])
  return (
    <form ref={ref} className="rr-ark rr-meny" aria-label="Rallarrallyt" onSubmit={(e) => { e.preventDefault(); spel.starta() }}>
      <div className="rr-topp">
        <Falt forare={val.forare} arstid={arstid} vanster={<><span>Gokart på gatan</span><b>{arstid === 'jul' ? 'Snö och is' : 'Torr asfalt'}</b></>} hoger={hittills(val, r)} />
        <h1 className="rr-titel"><Ordmarke /></h1>
      </div>
      <div className="rr-val">
        <div>
          <Segment namn="lage" etikett="Läge" val={LAGVAL} nu={val.lage} valj={(lage) => andraVal({ lage })} />
          <p className="rr-rad" aria-live="polite">{LAGE[val.lage].om}{val.lage === 'fri' && ` ${GOMDA[arstid]}.`}<AttSla val={val} arstid={arstid} /></p>
        </div>
        <div>
          <fieldset className="rr-forarrad">
            <legend>Förare</legend>
            {FORAR_ID.map((id) => {
              const basta = egetBasta(id, val, r), plats = (val.lage === 'lopp' && r.med[id]?.lopp?.[val.svarighet]?.plats) || 9
              return (
                <label key={id} style={{ background: FORARE[id].farg }}>
                  <input type="radio" name="rr-forare" value={id} checked={val.forare === id} aria-label={`${FORARE[id].namn}. ${FORARE[id].om}.${basta ? ` Ditt bästa: ${basta}` : ''}`} onChange={() => andraVal({ forare: id })} />
                  <Portratt id={id} arstid={arstid} />
                  {plats <= 3 && <i className="rr-rosett" data-plats={plats} aria-hidden="true">{plats}</i>}
                </label>
              )
            })}
          </fieldset>
          <p className="rr-rad rr-om-forare" aria-hidden="true"><span><b>{f.namn}</b> {f.om}</span>{mitt && <span>{val.lage === 'tid' ? 'Bästa varv' : 'Ditt bästa'} <b>{mitt}</b></span>}</p>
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
        <button type="button" className="rr-liten" data-topp onClick={topp}>Topplista</button>
        <button type="button" className="rr-liten" onClick={hjalp}>Så kör du</button>
        <button type="button" className="rr-liten" onClick={spel.avsluta}>Tillbaka<span className="rr-langt"> till gatan</span></button>
      </div>
    </form>
  )
}
