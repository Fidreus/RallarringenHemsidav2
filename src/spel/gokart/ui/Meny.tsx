/** Startmenyn: en affisch för loppet, med valen tryckta på. */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { andraVal, LAGEN, lasSpoke, spel, useSpel, SVARIGHETER, type Arsrekord, type Val } from '../lager'
import { topplista } from '../topplista'
import { FORARE, type ForarId, type Spellage } from '../typer'
import { Falt, Ordmarke } from './Affisch'
import { Gomd, Portratt } from './Bilder'
import { Ljudknapp, Omkopplare, Segment } from './Delar'
import { useMenystyrning } from './fokus'
import { Knapphjalp } from './Knapphjalp'
import { Tavla } from './Tavla'
import { GOMDA, HJALPOM, LAGE, LAGLISTA, NATTLOPP, ORDNING, SVAR, SVAROM, tidtext } from './text'
import { Topplista } from './Topplista'

const LAGVAL = LAGEN.map((l) => [l, LAGE[l].namn] as const)
const FORAR_ID = Object.keys(FORARE) as ForarId[]
const SVARVAL = SVARIGHETER.map((s) => [s, SVAR[s]] as const)

/** Det bästa med en viss förare i det valda läget. */
function egetBasta(f: ForarId, { lage, svarighet }: Val, r: Arsrekord) {
  const m = r.med[f], l = m?.lopp?.[svarighet]
  if (lage === 'lopp') return l ? `${ORDNING[l.plats]} på ${tidtext(l.tid)}` : null
  return lage === 'tid' && m?.varv ? tidtext(m.varv) : null
}

/** Lika hög i alla tre lägena, så att inget hoppar när man byter: det som kan stå här ligger osynligt under det som gäller. */
const Lika = ({ kan, children }: { kan: ReactNode[]; children: ReactNode }) => <div className="rr-lika">{children}{kan.map((t, i) => <div key={i} className="rr-rad" aria-hidden="true">{t}</div>)}</div>

/** Det bästa man gjort i det valda läget. Står på affischen i stället för datum. */
function hittills({ lage, svarighet }: Val, r: Arsrekord) {
  if (lage === 'tid') return r.varv ? <>Bästa varvet<b>{tidtext(r.varv.tid)}</b></> : <>Ett varv är<b>drygt 300 m</b></>
  if (lage === 'fri') return r.bullartid ? <>Alla tio på<b>{tidtext(r.bullartid)}</b></> : <>Hittade<b>{r.bullar} av 10</b></>
  const b = r.lopp[svarighet], vunnit = FORAR_ID.filter((f) => r.med[f]?.lopp?.[svarighet]?.plats === 1).length
  if (vunnit) return <>Vunnit med<b>{vunnit === FORAR_ID.length ? 'alla sex' : `${vunnit} av ${FORAR_ID.length}`}</b></>
  return b ? <>Bäst hittills<b>{ORDNING[b.plats]}</b></> : <>Tre varv<b>Sex förare</b></>
}

export function Meny() {
  const { val, arstid, nyar, fel } = useSpel(), r = useSpel((s) => s.rekord[s.arstid])
  const [ruta, sattRuta] = useState<'hjalp' | 'topp' | 'fran-topp' | null>(null)
  if (ruta === 'hjalp') return <Hjalpark stang={() => sattRuta(null)} />
  if (ruta === 'topp') return <Topplista slag={LAGLISTA[val.lage]} stang={() => sattRuta('fran-topp')} />
  return <Valark {...{ val, arstid, nyar, fel, r }} hjalp={() => sattRuta('hjalp')} topp={() => sattRuta('topp')} franTopp={ruta === 'fran-topp'} />
}

function Hjalpark({ stang }: { stang(): void }) {
  const ref = useMenystyrning<HTMLElement>(stang)
  return <section ref={ref} className="rr-ark rr-hjalpark" aria-label="Så kör du"><div className="rr-remsa" /><Knapphjalp klar={stang} /></section>
}

function Valark({ val, arstid, nyar, fel, r, hjalp, topp, franTopp }: { val: Val; arstid: 'dag' | 'jul'; nyar: boolean; fel: string | null; r: Arsrekord; hjalp(): void; topp(): void; franTopp: boolean }) {
  const vantar = useSpel((s) => s.vantar), spoke = useMemo(() => lasSpoke(arstid), [arstid]), ref = useMenystyrning<HTMLFormElement>(spel.avsluta), f = FORARE[val.forare], mitt = egetBasta(val.forare, val, r), mest = egetBasta(val.forare, { ...val, lage: 'lopp' }, r) ?? egetBasta(val.forare, { ...val, lage: 'tid' }, r), ratt = val.hjalpratt && ` ${HJALPOM}`, omLaget = (l: Spellage) => (nyar && l === 'lopp' ? NATTLOPP : LAGE[l].om + (l === 'fri' ? ` ${GOMDA[arstid]}.` : '')), tavla = <Tavla slag={LAGLISTA[val.lage]} arstid={arstid} />
  // En gång i minuten så länge menyn är uppe: då dyker grannens nya tid upp av sig själv
  useEffect(() => {
    void topplista.hamta(arstid)
    const igen = setInterval(() => { if (!document.hidden) void topplista.hamta(arstid) }, 6e4)
    return () => clearInterval(igen)
  }, [arstid])
  // Den som stänger topplistan är kvar på knappen som öppnade den
  useEffect(() => { if (franTopp) ref.current?.querySelector<HTMLElement>('[data-topp]')?.focus({ preventScroll: true }) }, [franTopp, ref])
  // Tavlan finns på två ställen, bredvid arket och i affischens färgfält. Bara den som har plats syns (spel.css)
  return <>
    <form ref={ref} className="rr-ark rr-meny" aria-label="Rallarrallyt" onSubmit={(e) => { e.preventDefault(); spel.starta() }}>
      <div className="rr-topp">
        <Falt forare={val.forare} arstid={arstid} vanster={<><span>{nyar ? 'Nyår på gatan' : 'Gokart på gatan'}</span><b>{nyar ? 'Nattlopp' : arstid === 'jul' ? 'Snö och is' : 'Torr asfalt'}</b></>} hoger={hittills(val, r)}>{tavla}</Falt>
        <h1 className="rr-titel"><Ordmarke /></h1>
      </div>
      <div className="rr-val">
        <div>
          <Segment namn="lage" etikett="Läge" val={LAGVAL} nu={val.lage} valj={(lage) => andraVal({ lage })} />
          <Lika kan={LAGEN.map(omLaget)}><p className="rr-rad" aria-live="polite">{omLaget(val.lage)}</p></Lika>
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
          <Lika kan={[<><span><b>{f.namn}</b> {f.om}</span>{mest && <span>Ditt bästa <b>{mest}</b></span>}</>]}>
            <p className="rr-rad" aria-hidden="true"><span><b>{f.namn}</b> {f.om}</span>{mitt && <span>{val.lage === 'tid' ? 'Bästa varv' : 'Ditt bästa'} <b>{mitt}</b></span>}</p>
          </Lika>
        </div>
        <div>
          <div className="rr-sista">
            {val.lage === 'lopp' && <Segment namn="svar" etikett="Svårighet" val={SVARVAL} nu={val.svarighet} valj={(svarighet) => andraVal({ svarighet })} />}
            {val.lage === 'tid' && <p className="rr-rad rr-iladan">{spoke ? <>En spökförare kör ditt varv på <b>{tidtext(spoke.tid)}</b> med {FORARE[spoke.forare].namn}.</> : <>Ditt bästa varv sparas och kör sedan bredvid dig som spökförare.</>}</p>}
            {val.lage === 'fri' && <p className="rr-bullrad" role="img" aria-label={`Du har hittat ${r.bullar} av 10 ${GOMDA[arstid]} som mest`}>{Array.from({ length: 10 }, (_, i) => <span key={i} data-ja={i < r.bullar || undefined}><Gomd arstid={arstid} /></span>)}</p>}
            <div className="rr-kopplingar">
              <Omkopplare pa={val.hjalpratt} byt={(hjalpratt) => andraVal({ hjalpratt })}>Hjälpratt</Omkopplare>
              <Ljudknapp />
            </div>
          </div>
          <Lika kan={[<>{SVAROM[val.svarighet]}{ratt}</>]}><p className="rr-rad rr-om-svar" aria-live="polite">{val.lage === 'lopp' && SVAROM[val.svarighet]}{ratt}</p></Lika>
        </div>
      </div>
      <div className="rr-knapprad">
        {fel && <p className="rr-fel" role="alert">{fel}</p>}
        <button type="submit" className="rr-stor" data-forst aria-disabled={vantar || undefined}>{vantar ? 'Strax klart' : 'Kör'}</button>
        <button type="button" className="rr-liten" data-topp onClick={topp}>Topplista</button>
        <button type="button" className="rr-liten" onClick={hjalp}>Så kör du</button>
        <button type="button" className="rr-liten" onClick={spel.avsluta}>Tillbaka<span className="rr-langt"> till gatan</span></button>
      </div>
    </form>
    {tavla}
  </>
}
