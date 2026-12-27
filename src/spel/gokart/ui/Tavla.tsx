/** Tavlan: topplistan för det valda läget, genomskinlig över åkarna i startmenyn. Bara till för att titta på. Hela listan med alla uppgifter är Topplista.tsx. */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Lage } from '../../../varld/typer'
import { BANOR } from '../banor/lista'
import { useSpel } from '../lager'
import { arMin, listnamn, MEST, useTopp, visad, type Listslag, type Topprad } from '../topplista'
import { FORARE } from '../typer'
import { Portratt } from './Bilder'
import { HEMLIG, LISTA, tidtext } from './text'

/** Vågen genom tavlan, i ms: så långt efter varandra börjar raderna, och när den sista är framme. Tiderna i spel.css hör ihop med de här. */
const STEG = 16, KLAR = 360
const LEDIG = 'Här kan du stå', INGEN = 'Ingen tid än'

/** Byter innehåll som en avgångstavla: det gamla rullar ut uppåt och det nya följer efter. `nr` = platsen i vågen. Samma nyckel ändrar innehållet utan att rulla. */
function Rulle({ nyckel, nr, children }: { nyckel: string; nr: number; children: ReactNode }) {
  const [b, byt] = useState<{ nyckel: string; nar: number; forr: ReactNode }>({ nyckel, nar: 0, forr: null }), sist = useRef(children)
  if (b.nyckel !== nyckel) {
    const nar = performance.now()
    // Väljer man om innan vågen nått hit syns ännu det som stod före, och det är det som ska rulla ut
    byt({ nyckel, nar, forr: b.forr && nar < b.nar + nr * STEG ? b.forr : sist.current })
  }
  useEffect(() => { sist.current = children })
  useEffect(() => {
    if (!b.forr) return
    const klar = setTimeout(() => byt((o) => ({ ...o, forr: null })), KLAR)
    return () => clearTimeout(klar)
  }, [b])
  return (
    <div className="rr-rulle" data-rullar={!!b.forr || undefined} style={{ '--nr': nr } as CSSProperties}>
      {b.forr && <div key={`ut${b.nar}`} className="rr-rullut" aria-hidden="true">{b.forr}</div>}
      <div key={b.nyckel}>{children}</div>
    </div>
  )
}

const Rad = ({ r, min, arstid }: { r: Topprad; min: boolean; arstid: Lage }) => (
  <div className="rr-tavlrad" data-min={min || undefined}>
    <span className="rr-tavlnamn"><span className="rr-mini" style={{ background: FORARE[r.forare].farg }}><Portratt id={r.forare} arstid={arstid} /></span><b>{r.namn || HEMLIG}</b></span>
    <span className="rr-dold">{min && ' (du)'} </span><span className="rr-tavltid">{tidtext(r.tid)}</span>
  </div>
)

/** Alltid tio platser, de lediga också, så att tavlan är lika stor vad som än står på den. Hur många som syns avgör höjden (spel.css). */
export function Tavla({ slag, arstid }: { slag: Listslag; arstid: Lage }) {
  const s = useTopp(), bana = useSpel((v) => v.val.bana), lista = listnamn(bana, arstid, slag), { rader, gata, vantar } = visad(s, lista), { namn, tom } = LISTA[slag], vem = gata || vantar ? 'alla förare' : 'den här enheten', galler = `${BANOR[bana].namn}, ${vem}`, [laget, kor] = tom[arstid].split('. ')
  const plats = (i: number) => {
    const r = rader[i]
    if (r) return [r.id, <Rad r={r} min={arMin(s, lista, r)} arstid={arstid} />] as const
    if (!vantar && i === rader.length) {
      if (i) return ['nasta', <p className="rr-tavlledig" data-nasta><span>{LEDIG}</span></p>] as const
      return ['forst', <><p className="rr-tavltom"><span>{laget}.</span> <span>{kor}</span></p><p className="rr-tavlledig rr-tavlkort" data-nasta><span>{LEDIG}</span><span>{INGEN}</span></p></>] as const
    }
    // Beskedet om en tom lista går över två platser. Där det inte får plats står de korta orden i stället, och då är den andra platsen ledig som de andra (spel.css)
    const under = !vantar && !rader.length && i === 1
    return [under ? 'under' : 'ledig', <p className="rr-tavlledig" data-under={under || undefined} />] as const
  }
  return (
    <section className="rr-tavla" aria-label={`Topplista. ${namn}. ${galler}`}>
      <Rulle nyckel={lista} nr={0}><p className="rr-tavlrubrik"><b>{namn}</b> <span className="rr-tavlstor">{galler}</span><span className="rr-tavlliten">{vem[0].toUpperCase() + vem.slice(1)}</span></p></Rulle>
      <ol role="list">
        {Array.from({ length: MEST }, (_, i) => {
          const [id, rad] = plats(i)
          return (
            <li key={i} aria-hidden={(i > 0 || vantar) && !rader[i] || undefined}>
              <b className="rr-tavlplats">{i + 1}</b>
              <Rulle nr={i + 1} nyckel={id === 'ledig' || id === 'under' ? id : `${lista} ${id}`}>{rad}</Rulle>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
