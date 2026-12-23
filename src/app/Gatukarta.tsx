/** "Hitta ditt hus": gatan ritad uppifrån. Tryck på ett hus, så flyger kameran dit. På pekskärm finns också alla nummer som knappar, för där är husen små att träffa. */
import { useEffect, useRef, type MouseEvent } from 'react'
import karta from '../../data/gatukarta.json'
import { useSpel } from '../spel/gokart/lager'
import { las } from './lager'
import { valjHus } from './styr'

const LUFT = 7
const NUMMER = karta.hus.map((h) => h.nr).sort((a, b) => a - b)
const punkter = karta.hus.flatMap((h) => h.form)
const x0 = Math.min(...punkter.map((p) => p[0])) - LUFT, x1 = Math.max(...punkter.map((p) => p[0])) + LUFT
const y0 = Math.min(...punkter.map((p) => p[1])) - LUFT, y1 = Math.max(...punkter.map((p) => p[1])) + LUFT
const bana = (l: number[][]) => 'M' + l.map((p) => p.join(' ')).join('L')
/** Siffror ska gå att läsa på både svarta och vita hus. */
const morkt = (hex: string) => [1, 3, 5].reduce((s, i, n) => s + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][n], 0) < 120

/** På en stor skärm ligger kartan kvar över bildens vänstra kant. Huset ska synas helt bredvid den, och stå mitt i bilden igen när kartan stängs (titta/hus.ts). */
function rikta() {
  const { hus } = las()
  if (hus && !useSpel.getState().oppet && matchMedia('(min-width: 721px)').matches) valjHus(hus)
}

export function Gatukarta({ valt, valj, stang }: { valt: number | null; valj(nr: number): void; stang(): void }) {
  const ruta = useRef<HTMLElement>(null)
  useEffect(() => {
    const fore = document.activeElement as HTMLElement | null
    const hus = (val: string) => ruta.current?.querySelector<SVGElement>(`.hus${val}`)
    ;(hus('[aria-pressed=true]') ?? hus(''))?.focus({ preventScroll: true })
    const av = (e: KeyboardEvent) => { if (e.key === 'Escape') stang() }
    addEventListener('keydown', av)
    rikta()
    return () => { removeEventListener('keydown', av); fore?.focus?.(); rikta() }
  }, [])
  /** Ett tryck bredvid husen gäller det närmaste. */
  const nara = (e: MouseEvent<SVGSVGElement>) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
    const [bast] = karta.hus.map((h) => ({ nr: h.nr, d: Math.hypot(h.text[0] - p.x, h.text[1] - p.y) })).sort((a, b) => a.d - b.d)
    if (bast.d < 16) valj(bast.nr)
  }
  return (
    <section ref={ruta} className="karta" aria-label="Hitta ditt hus">
      <div className="karta-topp">
        <h2>Hitta ditt hus</h2>
        <button type="button" className="knapp" onClick={stang}>Stäng</button>
      </div>
      <div className="nummer">
        {NUMMER.map((nr) => <button key={nr} type="button" aria-label={`Nummer ${nr}`} aria-pressed={valt === nr} onClick={() => valj(nr)}>{nr}</button>)}
      </div>
      <svg viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`} onClick={nara}>
        <g className="karta-vag">
          {karta.vagar.map((v, i) => <path key={i} d={bana(v)} />)}
        </g>
        {karta.hus.map((h) => (
          <g key={h.nr} className="hus" role="button" tabIndex={0} aria-label={`Nummer ${h.nr}`} aria-pressed={valt === h.nr} onClick={(e) => { e.stopPropagation(); valj(h.nr) }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); valj(h.nr) } }}>
            <path d={`${bana(h.form)}Z`} fill={h.farg} />
            <text x={h.text[0]} y={h.text[1]} fill={morkt(h.farg) ? '#fff' : '#1b2632'}>{h.nr}</text>
          </g>
        ))}
      </svg>
    </section>
  )
}
