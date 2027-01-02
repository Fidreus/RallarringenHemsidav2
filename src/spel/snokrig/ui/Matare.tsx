/** Mätarna. React ställer upp dem en gång, matverk.ts ändrar i dem medan man spelar. */
import { useEffect, useRef } from 'react'
import { kopplaMatare, krig, useKrig } from '../lager'
import { ORD } from '../ord'
import { MEST_BOLLAR, MEST_SNO } from '../typer'
import { Flaggtecken, Pil } from './Bilder'
import { Knappar, rader } from './Hjalp'
import { Matverk } from './matverk'

const flera = (n: number) => Array.from({ length: n }, (_, i) => <i key={i} />)

/** Ett tips i taget under ställningen. matverk.ts väljer vilket som syns. */
function Tips() {
  const enhet = useKrig((s) => s.enhet), arstid = useKrig((s) => s.arstid), [ga, sikta, kasta] = rader(enhet, arstid)
  const alla = { ga, sikta, kasta, mus: ['Klicka för att sikta med musen, eller ta', ['Pilarna']] } satisfies Record<string, typeof ga>
  return Object.entries(alla).map(([id, [vad, knappar]]) => <p key={id} className="sk-tips" data-m={`tips-${id}`} hidden>{vad} <Knappar knappar={knappar} /></p>)
}

export function Matare() {
  const rot = useRef<HTMLDivElement>(null)
  const enhet = useKrig((s) => s.enhet), arstid = useKrig((s) => s.arstid), korNu = useKrig((s) => s.skede === 'kor'), ord = ORD[arstid]
  useEffect(() => {
    const m = new Matverk(rot.current!), av = kopplaMatare(m.rita)
    return () => { av(); m.kasta() }
  }, [arstid])
  return (
    <div ref={rot} className="sk-matare" data-enhet={enhet} data-stilla={!korNu || undefined}>
      <div className="sk-frost" aria-hidden="true" />
      <div className="sk-slag" data-m="slag" aria-hidden="true" />

      <div className="sk-topprad" aria-hidden="true">
        <div className="sk-stand" data-m="stand">
          <p className="sk-lag" data-lag="0"><i>Röda</i><b data-m="p0">0</b><span className="sk-borta" data-m="f0"><Flaggtecken /></span></p>
          <p className="sk-tid"><b data-m="tid">3:00</b><small data-m="tidord" /></p>
          <p className="sk-lag" data-lag="1"><b data-m="p1">0</b><i>Blå</i><span className="sk-borta" data-m="f1"><Flaggtecken /></span></p>
        </div>
        <Tips />
        {/* Det stora beskedet först, så att raderna under aldrig hamnar ovanpå det */}
        <div className="sk-rop" data-m="rop"><b data-m="ropstort" /><span data-m="roplitet" /></div>
        <div className="sk-besked" data-m="besked"><p /><p /></div>
      </div>
      <button type="button" className="sk-pausknapp" aria-label="Paus" tabIndex={-1} onClick={() => krig.paus()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" strokeWidth="4.5" /></svg></button>

      <p className="sk-plus" data-m="plus" aria-hidden="true">+1</p>

      <div className="sk-nedre" aria-hidden="true">
        <div className="sk-hem" data-m="hem" hidden><span data-m="pil"><Pil /></span><b data-m="hemord" /></div>
        <div className="sk-varm" data-m="varm" hidden><b>{ord.varmer}</b><span><i data-m="varmfyll" /></span></div>
      </div>

      <div className="sk-bollar" data-m="bollar" aria-hidden="true">
        <p className="sk-matord" data-m="bollord">{ord.Bollar}</p>
        <div data-m="rad">{flera(MEST_BOLLAR)}</div>
        <p className="sk-laga" data-m="laga" hidden><b>{ord.lagar}</b><span><i data-m="lagafyll" /></span></p>
      </div>
      <div className="sk-sno" data-m="sno" aria-hidden="true">
        <p className="sk-matord">{ord.matare}</p>
        <div data-m="rutor">{flera(MEST_SNO)}</div>
      </div>

      <div className="sk-spak" data-m="spak" aria-hidden="true"><i data-m="knopp" /></div>
      <button type="button" className="sk-tum sk-tumhuk" data-pek="huk" tabIndex={-1}>Ducka</button>
      <button type="button" className="sk-tum sk-tumgor" data-pek="gor" data-m="gor" tabIndex={-1}><span data-m="gorord">{arstid === 'jul' ? 'Krama' : 'Fyll'}</span></button>
      <button type="button" className="sk-tum sk-tumkasta" data-pek="kasta" data-m="kasta" tabIndex={-1}><span>Kasta</span></button>
      <p className="sk-dold" role="status" data-m="hor" />
    </div>
  )
}
