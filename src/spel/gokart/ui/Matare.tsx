/** Mätarna. React ställer upp dem en gång, matverk.ts ändrar i dem medan man kör. */
import { useEffect, useRef } from 'react'
import { BANOR } from '../banor/lista'
import { kopplaMatare, spel, useSpel } from '../lager'
import type { SakId } from '../typer'
import { KATT } from '../bild/katt'
import { Gomd, Ratt, Sakbild, Sladdbild, Tecken } from './Bilder'
import { Matverk } from './matverk'
import { KNAPPAR } from './text'

const SAKER: SakId[] = ['bulle', 'bullar', 'boll', 'pol', 'klippare', 'vast', 'fika']
/** Vimplar på ett snöre som hänger lite. De fylls i takt med farten. */
const VIMPLAR = Array.from({ length: 13 }, (_, i) => { const x = 6 + i * 19, y = (u: number) => 5 + 9 * (1 - ((u - 127) / 127) ** 2); return `M${x} ${y(x).toFixed(1)}L${x + 16} ${y(x + 16).toFixed(1)} ${x + 8} ${(y(x + 8) + 19).toFixed(1)}Z` }).join('')
const Vimpelrad = ({ fylld }: { fylld?: boolean }) => <svg viewBox="0 0 254 38" className={fylld ? 'rr-fylld' : undefined} data-m={fylld ? 'vimplar' : undefined}><path d="M0 5Q127 23 254 5" className="rr-snore" /><path d={VIMPLAR} /></svg>

/** De fyra viktigaste knapparna, i början av de första loppen. */
function Snabb() {
  const enhet = useSpel((s) => s.enhet), antal = useSpel((s) => s.sett)
  return (
    <div className="rr-snabb" data-m="snabb" hidden>
      {antal < 4 && (enhet === 'pek' ? <p>Styr med vänster tumme. Gasen går av sig själv.</p>
        : <dl>{KNAPPAR[enhet].filter((k) => /Styr|Gasa|Sladda|saken/.test(k.vad)).map((k) => <div key={k.vad} data-gas={k.vad === 'Gasa' || undefined}><dd>{k.tecken.map((t) => <Tecken key={t} t={t} enhet={enhet} />)}</dd><dt>{k.vad}</dt></div>)}</dl>)}
      <button type="button" data-m="hoppa" onClick={spel.hoppaOver}>Hoppa över</button>
    </div>
  )
}

export function Matare() {
  const rot = useRef<HTMLDivElement>(null)
  const { enhet, arstid } = useSpel(), lage = useSpel((s) => s.val.lage), bana = useSpel((s) => s.val.bana), korNu = useSpel((s) => s.skede === 'kor')
  // Vid ett enda varv står det hur långt det är kvar i stället för vilket varv. I fri körning utan gömda bullar står det ingenting
  const { gomda, regler } = BANOR[bana], ett = regler(1).varv[lage === 'tid' ? 'tid' : 'lopp'] === 1
  useEffect(() => {
    const m = new Matverk(rot.current!), av = kopplaMatare(m.rita)
    return () => { av(); m.kasta() }
  }, [arstid, lage, bana])
  return (
    <div ref={rot} className="rr-matare" data-enhet={enhet} data-spellage={lage} data-stilla={!korNu || undefined}>
      <div className="rr-info" aria-hidden="true">
        <p className="rr-plats" data-m="plats">
          {lage === 'lopp' && <><b data-m="siffra">1</b><i data-m="andelse">:a</i></>}
          {lage === 'tid' && <b className="rr-klocka" data-m="klocka" />}
          {lage === 'fri' && gomda > 0 && <><b data-m="antal">0</b><i>av {gomda}</i></>}
        </p>
        {lage === 'fri' ? gomda > 0 && (
          <div className="rr-kort rr-letar">
            <p className="rr-bullrad" data-m="bullar">{Array.from({ length: gomda }, (_, i) => <span key={i}><Gomd arstid={arstid} /></span>)}</p>
            <p data-m="doft" />
          </div>
        ) : (
          <dl className="rr-kort">
            <div><dt>{ett ? 'Kvar' : 'Varv'}</dt><dd data-m={ett ? 'kvar' : 'varv'} /></div>
            {lage === 'lopp' && <div><dt>Tid</dt><dd data-m="klocka" /></div>}
            {(lage === 'tid' || !ett) && <div><dt>Bästa varv</dt><dd data-m="basta">–</dd></div>}
          </dl>
        )}
      </div>
      <canvas className="rr-karta" data-m="karta" aria-hidden="true" />
      <button type="button" className="rr-pausknapp" aria-label="Paus" tabIndex={-1} onClick={() => spel.paus()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" strokeWidth="4.5" /></svg></button>

      <div className="rr-fart" aria-hidden="true">
        <div className="rr-vimplar"><Vimpelrad /><Vimpelrad fylld /></div>
        <p><b data-m="fart">0</b><i>km/h</i></p>
      </div>

      <div className="rr-mitt" aria-hidden="true">
        <div className="rr-rop" data-m="rop"><b data-m="ropstort" /><span data-m="roplitet" /></div>
        <div className="rr-katt" data-m="sigge"><svg viewBox="0 0 100 100"><path d={KATT} /></svg><p>Sigge!</p></div>
        <div className="rr-felhall" data-m="felhall"><svg viewBox="0 0 48 48"><path d="M14 42V20a10 10 0 0 1 20 0v14M25 27l9 9 9-9" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="miter" /></svg><p>Fel håll<span>{enhet === 'tangentbord' ? 'Vänd, eller tryck R' : enhet === 'handkontroll' ? 'Vänd, eller tryck Select' : 'Vänd om'}</span></p></div>
      </div>
      <div className="rr-rader" data-m="rader" aria-hidden="true"><p /><p /><p /></div>
      <Snabb />

      <div className="rr-sak" data-m="sak" aria-hidden="true">
        <div className="rr-skiva">{SAKER.map((s) => <span key={s} data-sak={s}><Sakbild sak={s} arstid={arstid} /></span>)}</div>
        <b className="rr-antal" data-m="sakantal" />
        <p><b data-m="saknamn" /><span data-m="sakom" /></p>
        {enhet !== 'pek' && <Tecken t={enhet === 'handkontroll' ? 'LB' : 'X'} enhet={enhet} />}
      </div>
      <div className="rr-tumratt" data-m="ratt" aria-hidden="true"><Ratt /></div>
      <button type="button" className="rr-tumsak" data-pek="sak" tabIndex={-1} aria-label="Använd saken" />
      <button type="button" className="rr-tumsladd" data-pek="sladd" tabIndex={-1} aria-label="Sladda"><Sladdbild /><span data-m="sladdord">Sladda</span></button>
      <p className="rr-dold" role="status" data-m="hor" />
    </div>
  )
}
