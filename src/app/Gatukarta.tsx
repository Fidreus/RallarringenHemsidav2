/** "Hitta ditt hus": gatan ritad uppifrån. Tryck på ett hus, så flyger kameran dit. */
import { useEffect, useRef } from 'react'
import karta from '../../data/gatukarta.json'

const LUFT = 7
const punkter = karta.hus.flatMap((h) => h.form)
const x0 = Math.min(...punkter.map((p) => p[0])) - LUFT, x1 = Math.max(...punkter.map((p) => p[0])) + LUFT
const y0 = Math.min(...punkter.map((p) => p[1])) - LUFT, y1 = Math.max(...punkter.map((p) => p[1])) + LUFT
const bana = (l: number[][]) => 'M' + l.map((p) => p.join(' ')).join('L')
/** Siffror ska gå att läsa på både svarta och vita hus. */
const morkt = (hex: string) => [1, 3, 5].reduce((s, i, n) => s + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][n], 0) < 120

export function Gatukarta({ valt, valj, stang }: { valt: number | null; valj(nr: number): void; stang(): void }) {
  const ruta = useRef<HTMLElement>(null)
  useEffect(() => {
    const fore = document.activeElement as HTMLElement | null
    ruta.current?.querySelector<SVGElement | HTMLElement>('[aria-pressed=true], .hus')?.focus()
    const av = (e: KeyboardEvent) => { if (e.key === 'Escape') stang() }
    addEventListener('keydown', av)
    return () => { removeEventListener('keydown', av); fore?.focus?.() }
  }, [])
  return (
    <section ref={ruta} className="karta" aria-label="Hitta ditt hus">
      <div className="karta-topp">
        <h2>Hitta ditt hus</h2>
        <button type="button" className="knapp" onClick={stang}>Stäng</button>
      </div>
      <svg viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`}>
        <g className="karta-vag">
          {karta.vagar.map((v, i) => <path key={i} d={bana(v)} />)}
        </g>
        {karta.hus.map((h) => (
          <g key={h.nr} className="hus" role="button" tabIndex={0} aria-label={`Nummer ${h.nr}`} aria-pressed={valt === h.nr} onClick={() => valj(h.nr)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); valj(h.nr) } }}>
            <path d={`${bana(h.form)}Z`} fill={h.farg} />
            <text x={h.text[0]} y={h.text[1]} fill={morkt(h.farg) ? '#fff' : '#1b2632'}>{h.nr}</text>
          </g>
        ))}
      </svg>
    </section>
  )
}
