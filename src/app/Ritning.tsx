/**
 * Fasadritning av nr 66 som ritas i takt med att världen laddas.
 * Bara en teckning: måtten är avrundade ur varld/hus/matt.ts, som inte får importeras här (den drar med sig hela Three.js).
 */
import type { CSSProperties } from 'react'

const tan = 0.787 // takets lutning
const nock = 5.6, mitt = 3.16
const streck: { d: string; fin?: boolean }[] = []
const rita = (d: string, fin?: boolean) => streck.push({ d, fin })
const ruta = (x0: number, y0: number, x1: number, y1: number, fin?: boolean) => rita(`M${x0} ${y0}H${x1}V${y1}H${x0}Z`, fin)

rita('M-6.4 0H12.8')
rita('M-3.82 0V2.5'); rita('M0 0V2.5'); rita('M4.23 0V2.42'); rita('M9.97 0V2.5')
rita('M-3.45 0V2.07H-.95V0'); for (const y of [0.52, 1.03, 1.55]) rita(`M-3.45 ${y}H-.95`, true)
ruta(0.39, 0.69, 3.94, 2.27); ruta(0.51, 0.81, 3.82, 2.15, true); rita('M1.61 .81V2.15M2.72 .81V2.15', true)
ruta(4.27, 0.04, 5.99, 2.23); ruta(4.39, 0.04, 5.38, 2.11, true); ruta(5.51, 0.92, 5.87, 2.11, true); rita('M4.57 1.62A.315 .315 0 0 0 5.2 1.62Z', true)
ruta(6.25, 0, 6.39, 2.42)
ruta(7.18, 0.63, 8.62, 2.27); ruta(7.3, 0.75, 8.5, 2.15, true)
rita('M-4.12 2.5H-.6'); rita('M7.09 2.5H10.54'); rita('M-.35 2.42H6.67')
rita(`M-.77 2.5L${mitt} ${nock}L7.09 2.5`); rita(`M-.5 2.42L${mitt} 5.3L6.82 2.42`)
rita('M-4.12 2.5V4.71H-.57'); rita('M-.57 2.66V7.18H10.54V2.5')
for (let x = 0; x < 6.4; x += 0.42) rita(`M${x.toFixed(2)} 2.42V${(5.3 - Math.abs(x - mitt) * tan).toFixed(2)}`, true)
for (let y = 2.86; y < 7.1; y += 0.36) {
  const halv = Math.max(0, nock - y) / tan, h = y.toFixed(2)
  if (y < 4.6) rita(`M-4.12 ${h}H-.57`, true)
  if (!halv) rita(`M-.57 ${h}H10.54`, true)
  else rita(`${mitt - halv > -0.4 ? `M-.57 ${h}H${(mitt - halv).toFixed(2)}` : ''}M${(mitt + halv).toFixed(2)} ${h}H10.54`, true)
}
const rutor = ['M.51 .81H1.57V2.15H.51ZM1.65 .81H2.68V2.15H1.65ZM2.76 .81H3.82V2.15H2.76Z', 'M4.57 1.62A.315 .315 0 0 0 5.2 1.62Z', 'M5.51 .92H5.87V2.11H5.51Z', 'M7.3 .75H8.5V2.15H7.3Z']

export function Ritning({ andel }: { andel: number }) {
  return (
    <svg className="ritning" viewBox="-6.6 -7.4 19.6 7.6" style={{ '--p': andel } as CSSProperties} aria-hidden="true">
      <g transform="scale(1 -1)">
        {rutor.map((d) => <path key={d} className="ljus" d={d} />)}
        {streck.map(({ d, fin }, i) => (
          <path key={i} className={fin ? 'fin' : undefined} d={d} pathLength={1} style={{ '--f': (i / streck.length) * 0.93 } as CSSProperties} />
        ))}
      </g>
    </svg>
  )
}
