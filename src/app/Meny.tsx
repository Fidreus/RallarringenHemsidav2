/** Raden under bilden är alltid en enda. Det som inte får plats i den ligger i menyn, och spelen bakom knappen Spel. Här är de två rutorna, menyknappen, och hur mycket raden rymmer. */
import { useLayoutEffect, useRef, useSyncExternalStore, type MouseEvent, type ReactNode, type RefObject } from 'react'
import type { Lage } from '../varld/typer'
import { SPELIDN } from './adress'
import { SPEL } from './spelen'
import { hamtaSpel, oppnaSpel } from './styr'

/** Telefon på höjden eller tvären (samma gräns som i stil.css), och bredderna där raden rymmer mer än namnet, årstiden, Spel och Meny. */
const TELEFON = matchMedia('(max-width: 720px), (max-height: 480px)'), BREDDER = [960, 1160, 1660, 1900].map((b) => matchMedia(`(min-width: ${b}px)`))
const plats = () => (TELEFON.matches ? 0 : 1 + BREDDER.filter((f) => f.matches).length)
const lyssna = (andrat: () => void) => { for (const f of [TELEFON, ...BREDDER]) f.addEventListener('change', andrat); return () => { for (const f of [TELEFON, ...BREDDER]) f.removeEventListener('change', andrat) } }
/** Vad som står i raden. Resten ligger i menyn. */
export function useRaden(nyar: boolean) {
  const p = useSyncExternalStore(lyssna, plats)
  return { arstiden: p > 0, gatan: p > 1, festen: p > 2, vyerna: p > (nyar ? 4 : 3) }
}

/** Det som har fokus i `ur` göms. Den som använder tangentbordet hamnar på knappen. Med mus eller finger släpps fokus, annars lyser knappen när man sedan går med W, och mellanslag öppnar menyn. */
export function flyttaFokus(ur: HTMLElement, knapp: HTMLElement | null, tangent: boolean) {
  const e = document.activeElement as HTMLElement | null
  if (!e || !ur.contains(e)) return
  if (tangent || e.matches(':focus-visible')) knapp?.focus()
  else e.blur()
}

interface Ruta { oppen: boolean; knapp: RefObject<HTMLButtonElement | null> }

/** Rutan som kommer upp ur raden. Den är alltid i sidan, men går inte att se eller nå när den är stängd. Ett tryck på bilden bakom stänger den, utan att kameran flyttar sig. */
export function Ark({ id, namn, oppen, knapp, tangent, stang, children }: Ruta & { id: string; namn: string; /** Öppnades den med tangentbordet? */ tangent: RefObject<boolean>; stang(): void; children: ReactNode }) {
  const ruta = useRef<HTMLDivElement>(null)
  // Den som öppnar med tangentbordet hamnar på det valda eller det första, och på knappen igen när rutan stängs (flyttaFokus). Före kartan och Om sidan, som minns var fokus var
  useLayoutEffect(() => {
    const e = ruta.current!
    if (!oppen) return flyttaFokus(e, knapp.current, tangent.current)
    e.firstElementChild!.scrollTop = 0
    if (tangent.current) ['.vyer [aria-pressed=true]', 'input:checked', ':enabled'].map((q) => e.querySelector<HTMLElement>(q)).find(Boolean)?.focus()
    // Pilarna och bokstäverna styr annars kameran, också när fokus är kvar på menyknappen efter ett klick. Och den som går på gatan går kvar efter Esc
    const av = (k: KeyboardEvent) => { k.stopPropagation(); if (k.key === 'Escape') stang() }
    addEventListener('keydown', av, true)
    return () => removeEventListener('keydown', av, true)
  }, [oppen])
  return (
    <>
      {oppen && <div className="bakom" onClick={stang} />}
      <div ref={ruta} id={id} className={id} role="dialog" aria-label={namn} inert={!oppen}>
        <div className="ark"><div className="inne">{children}</div></div>
      </div>
    </>
  )
}

export const Avdelning = ({ del, namn, children }: { del: string; namn: string; children: ReactNode }) => <section className="avd" data-del={del}><h2>{namn}</h2>{children}</section>

export const Menyknapp = ({ oppen, knapp, vaxla }: Ruta & { vaxla(e: MouseEvent): void }) => (
  <button ref={knapp} type="button" className="knapp menyknapp" aria-label={oppen ? 'Stäng menyn' : 'Meny'} aria-expanded={oppen} aria-controls="meny" onClick={vaxla}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16" /><path d="M4 12h16" /><path d="M4 18h16" /></svg>
    <span>{oppen ? 'Stäng' : 'Meny'}</span>
  </button>
)

/** En knapp för varje spel i SPEL: under Spel i menyn, och med en rad om vad det är (`kort`) i rutan bakom knappen Spel. */
export const Spelen = ({ lage, redo, kort }: { lage: Lage; redo: boolean; kort?: boolean }) => SPELIDN.map((id) => (
  <button key={id} type="button" className="knapp kor" data-id={id} aria-label={SPEL[id].knapp(lage)} aria-describedby={kort ? `om-${id}` : undefined} disabled={!redo} onPointerEnter={() => hamtaSpel(id)} onFocus={() => hamtaSpel(id)} onClick={() => oppnaSpel(id)}>
    {kort ? <><b>{SPEL[id].knapp(lage)}</b><span id={`om-${id}`}>{SPEL[id].om(lage)}</span></> : SPEL[id].knapp(lage)}
  </button>
))
