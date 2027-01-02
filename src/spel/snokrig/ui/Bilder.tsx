/**
 * Teckningarna: de fyra figurerna, fortet bakom menyn och de små tecknen. Platta färger och en mörk linje. Figurerna är påhittade och liknar ingen.
 * Lagfärgen följer med som parameter, så samma teckning används för röda och blå.
 */
import { memo, useId, type ReactNode } from 'react'
import type { Lage } from '../../../varld/typer'
import type { FigurId, LagId } from '../typer'

const TUSCH = '#131f31', GRADDE = '#f8efdc'
const LAG: readonly [string, string][] = [['#c02a2f', '#8e141b'], ['#2a66cc', '#17448f']]
const linje = { stroke: TUSCH, strokeWidth: 2.6, strokeLinejoin: 'round', strokeLinecap: 'round' } as const

const HY: Record<FigurId, string> = { tofsen: '#f1c3a0', luvan: '#fbd7b8', flatan: '#a96f4c', rutan: '#d9a079' }
const HAR: Record<FigurId, string> = { tofsen: '#6b3f22', luvan: '#e2b14f', flatan: '#2a1a12', rutan: '#a4461f' }

/** Ansiktet: två ögon, röda kinder och ett leende. */
const Ansikte = ({ hy, mun }: { hy: string; mun: string }) => (
  <>
    <circle cx="50" cy="52" r="23" fill={hy} {...linje} />
    <circle cx="42" cy="52" r="2.7" fill={TUSCH} />
    <circle cx="58" cy="52" r="2.7" fill={TUSCH} />
    <ellipse cx="36.5" cy="60" rx="4.6" ry="3.2" fill="#e0605c" opacity=".45" />
    <ellipse cx="63.5" cy="60" rx="4.6" ry="3.2" fill="#e0605c" opacity=".45" />
    <path d={mun} fill="none" {...linje} />
  </>
)

/** Axlarna: täckjacka på vintern, tröja på sommaren. */
const Kropp = ({ lag, sno }: { lag: LagId; sno: boolean }) => (
  <>
    <path d="M13 112c0-26 12-37 37-37s37 11 37 37Z" fill={LAG[lag][0]} {...linje} />
    {sno ? <path d="M50 78v34M22 96c8 3 17 3 28 0 11 3 20 3 28 0" fill="none" stroke={LAG[lag][1]} strokeWidth="3" /> : <path d="M38 76c3 9 21 9 24 0" fill="none" stroke={GRADDE} strokeWidth="5" />}
  </>
)

const PALS = 'M50 23c19 0 28 13 28 30 0 13-7 22-15 26M50 23c-19 0-28 13-28 30 0 13 7 22 15 26'

/** På sommaren har de keps, med skärmen lite på sned. */
const Keps = ({ farg, mork }: { farg: string; mork: string }) => (
  <>
    <path d="M26 42c0-17 10-25 24-25s24 8 24 25c-15-5-33-5-48 0Z" fill={farg} {...linje} />
    <path d="M50 17v20M38 20c-4 5-5 11-5 18M62 20c4 5 5 11 5 18" fill="none" stroke={mork} strokeWidth="2.4" />
    <path d="M24 42c12-8 46-9 60 2 2 2 1 5-2 5-18-5-38-5-56-1-3 0-4-4-2-6Z" fill={mork} {...linje} />
    <circle cx="50" cy="16" r="2.6" fill={mork} {...linje} strokeWidth="2" />
  </>
)

/** Varje figur för sig: det som ligger bakom ansiktet och det som ligger framför. */
function delar(figur: FigurId, lag: LagId, sno: boolean): [bakom: ReactNode, mun: string, framfor: ReactNode] {
  const [farg, mork] = LAG[lag], har = HAR[figur]
  const halsduk = sno && <path d="M30 70c8 11 32 11 40 0l4 9c-10 13-38 13-48 0Z" fill={GRADDE} {...linje} />
  if (figur === 'tofsen') return [
    <path d={sno ? 'M27 50c-2 10 0 18 5 22l4-16ZM73 50c2 10 0 18-5 22l-4-16Z' : 'M29 62c-9 0-11-9-6-12-5-6 0-13 6-12h42c6-1 11 6 6 12 5 3 3 12-6 12Z'} fill={har} {...linje} />,
    'M42 63c4 6 12 6 16 0',
    !sno ? <Keps farg={farg} mork={mork} /> : <>
      {halsduk}
      <path d="M26 44c0-18 10-26 24-26s24 8 24 26Z" fill={farg} {...linje} />
      <path d="M24 38c16-5 36-5 52 0v9c-16-5-36-5-52 0Z" fill={GRADDE} {...linje} />
      <path d="M33 39v6M41 37.5v6M50 37v6M59 37.5v6M67 39v6" stroke="#c9bd9f" strokeWidth="2.2" />
      <path d="M50 2c9 0 14 6 14 11s-5 11-14 11-14-6-14-11S41 2 50 2Z" fill={GRADDE} {...linje} />
      <path d="M43 9l4 3M55 7l-2 4M58 16l-5-1M44 18l4-2" stroke="#c9bd9f" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ]
  if (figur === 'luvan') return [
    <path d="M50 14c24 0 35 17 35 38 0 16-8 26-14 30H29c-6-4-14-14-14-30 0-21 11-38 35-38Z" fill={farg} {...linje} />,
    'M43 63c3 4 11 4 14 0',
    <>
      <path d="M29 47c3-14 13-19 24-18 9 1 16 7 18 17-8-2-14-6-17-11-5 8-14 12-25 12Z" fill={har} {...linje} />
      {/* Pälskanten runt luvan */}
      <path d={PALS} fill="none" stroke={TUSCH} strokeWidth="11.5" strokeLinecap="round" />
      <path d={PALS} fill="none" stroke={GRADDE} strokeWidth="7" strokeLinecap="round" />
      <path d={PALS} fill="none" stroke="#cdbf9b" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="0.1 6.4" />
      <path d="M42 81v14M58 81v14" stroke={GRADDE} strokeWidth="3.4" strokeLinecap="round" />
    </>
  ]
  if (figur === 'flatan') return [
    <path d="M26 46c-2 12 1 24 7 30h34c6-6 9-18 7-30Z" fill={har} {...linje} />,
    'M42 63c5 5 11 5 16-1',
    <>
      {halsduk}
      <path d="M28 46c2-11 10-16 22-16s20 5 22 16c-9-6-16-7-22-7s-13 1-22 7Z" fill={har} {...linje} />
      {sno ? (
        <>
          <path d="M26 42c1-18 11-27 24-27s23 9 24 27c-15-7-33-7-48 0Z" fill={farg} {...linje} />
          <path d="M50 15v-6" {...linje} strokeWidth="5" />
          <path d="M29 38c13-5 29-5 42 0" fill="none" stroke={mork} strokeWidth="3.4" />
        </>
      ) : <Keps farg={farg} mork={mork} />}
      {/* Flätan över axeln */}
      <g fill={har} {...linje}>
        <ellipse cx="73" cy="61" rx="7" ry="8" transform="rotate(-18 73 61)" />
        <ellipse cx="76" cy="74" rx="6.6" ry="8" transform="rotate(16 76 74)" />
        <ellipse cx="74" cy="86" rx="6" ry="7.4" transform="rotate(-16 74 86)" />
        <ellipse cx="76" cy="97" rx="5" ry="6.4" transform="rotate(14 76 97)" />
      </g>
      <path d="M71 103h10l-1 5h-8Z" fill={farg} {...linje} />
      <path d="M73 108l-2 4M76 108v4M79 108l2 4" stroke={har} strokeWidth="2.6" strokeLinecap="round" />
    </>
  ]
  return [
    sno ? <path d="M25 40c-6 16-4 28 1 34l10-6-2-26ZM75 40c6 16 4 28-1 34l-10-6 2-26Z" fill={farg} {...linje} /> : <path d="M27 44c-2 9-1 15 3 19l5-14ZM73 44c2 9 1 15-3 19l-5-14Z" fill={har} {...linje} />,
    'M43 64h13c-2 4-9 5-13 0Z',
    <>
      {sno ? (
        <>
          <path d="M33 43c6-6 11-4 17-4s11-2 17 4c-7 1-12-1-17 0s-11 2-17 0Z" fill={har} {...linje} />
          <path d="M26 42c0-16 10-25 24-25s24 9 24 25c-14-4-34-4-48 0Z" fill={farg} {...linje} />
          <path d="M31 33c12-3 26-3 38 0M50 18v21" fill="none" stroke={mork} strokeWidth="3" />
        </>
      ) : <Keps farg={farg} mork={mork} />}
      <path d="M27 72c10 9 36 9 46 0l4 11c-12 12-42 12-54 0ZM57 86l14-2 3 26-15 2Z" fill={GRADDE} {...linje} />
      {/* Rutorna */}
      <path d="M36 77l2 12M47 80v12M58 80l-1 12M68 76l3 12M26 79c13 9 35 9 48 0M59 96l14-2M60 104l14-2M65 85l3 26" fill="none" stroke={farg} strokeWidth="3.6" />
    </>
  ]
}

/** Huvud och axlar, i en ruta 100 x 112. */
export const Figur = memo(function Figur({ id, lag = 0, sno = true }: { id: FigurId; lag?: LagId; sno?: boolean }) {
  const [bakom, mun, framfor] = delar(id, lag, sno)
  return (
    <svg className="sk-figur" viewBox="6 0 88 112" aria-hidden="true">
      {bakom}
      <Kropp lag={lag} sno={sno} />
      <Ansikte hy={HY[id]} mun={mun} />
      {framfor}
    </svg>
  )
})

// --- Fortet bakom menyn ----------------------------------------------------------------------------------

/** En rad snöblock eller halmbalar. `x0` förskjuter raden så att fogarna inte hamnar rakt över varandra. */
function rad(y: number, x0: number, sno: boolean, om: (x: number) => boolean = () => true) {
  const ut: ReactNode[] = []
  for (let x = -330 + x0, i = 0; x < 920; x += 62, i++) {
    if (!om(x + 29)) continue
    const dy = ((i * 7) % 5) * 0.5 - 1
    ut.push(sno ? (
      <g key={`${y} ${i}`}>
        <rect x={x} y={y + dy} width="59" height="27" rx="7" fill="#fdfeff" />
        <path d={`M${x + 2} ${y + dy + 19}h55v1c0 4-3 7-7 7h-41c-4 0-7-3-7-7Z`} fill="#cbdaee" />
        <rect x={x} y={y + dy} width="59" height="27" rx="7" fill="none" stroke="#7f95b8" strokeWidth="1.6" />
      </g>
    ) : (
      <g key={`${y} ${i}`} stroke="#7a551c" strokeWidth="1.6">
        <rect x={x} y={y + dy} width="59" height="27" rx="4" fill="#e3b552" />
        <path d={`M${x + 2} ${y + dy + 19}h55v3c0 3-2 5-4 5h-47c-2 0-4-2-4-5Z`} fill="#c2912f" stroke="none" />
        <path d={`M${x + 16} ${y + dy}v27M${x + 43} ${y + dy}v27`} stroke="#9a3b26" strokeWidth="2.2" />
        <path d={`M${x + 4} ${y + dy + 8}l9-3M${x + 22} ${y + dy + 13}l14-2M${x + 27} ${y + dy + 6}l8 1M${x + 47} ${y + dy + 12}l8-4`} stroke="#fbe09a" />
      </g>
    ))
  }
  return ut
}

const Flagga = ({ x, lag, spegel }: { x: number; lag: LagId; spegel?: boolean }) => (
  <g transform={`translate(${x} 0)${spegel ? ' scale(-1 1)' : ''}`}>
    <path d="M0 196V58" stroke="#6b4a2c" strokeWidth="5" strokeLinecap="round" />
    <path className="sk-flaggduk" d="M3 62c14-7 24 7 44 0v32c-20 7-30-7-44 0Z" fill={LAG[lag][0]} stroke={TUSCH} strokeWidth="2.4" strokeLinejoin="round" />
    <circle cx="0" cy="56" r="4.5" fill="#f0b429" stroke={TUSCH} strokeWidth="1.8" />
  </g>
)

/** Fast strö av flingor och stjärnor: samma varje gång, ingen slump. */
const PRICKAR = Array.from({ length: 70 }, (_, i) => [((i * 137.5) % 1180) - 290, (i * 61.8) % 170 + 4, 1 + ((i * 7) % 3) * 0.6] as const)
const HUS = [[-250, 96, '#8a3a34'], [-110, 120, '#3c5878'], [40, 104, '#7c8f74'], [455, 112, '#b08a58'], [610, 98, '#5a6b7c'], [760, 116, '#8a3a34']] as const

/** Gatan, stora granen, flaggorna och fortet med den valda figuren bakom. */
export function Scen({ figur, arstid, nyar }: { figur: FigurId; arstid: Lage; nyar: boolean }) {
  const sno = arstid === 'jul', id = useId(), himmel = nyar ? ['#070d1c', '#1d2a4d'] : sno ? ['#16264a', '#4a6590'] : ['#7ec0ec', '#d6eefa']
  const [bakom, mun, framfor] = delar(figur, 0, sno)
  return (
    <svg viewBox="-300 0 1200 240" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={himmel[0]} /><stop offset="1" stopColor={himmel[1]} /></linearGradient>
      <rect x="-300" width="1200" height="240" fill={`url(#${id})`} />
      {sno ? <g fill="#f4f8ff" opacity=".75">{PRICKAR.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>
        : <g fill="#fff"><circle cx="105" cy="74" r="24" fill="#ffe27a" /><path d="M420 88a17 17 0 0 1 29-11 21 21 0 0 1 36 6 13 13 0 0 1 1 25h-60a10 10 0 0 1-6-20ZM-150 66a14 14 0 0 1 24-9 17 17 0 0 1 30 5 11 11 0 0 1 1 20h-49a8 8 0 0 1-6-16Z" opacity=".9" /></g>}
      {nyar && [[120, 78, '#f0b429'], [486, 62, '#ff7a6b'], [-90, 96, '#8fc4ff'], [660, 88, '#f0b429']].map(([x, y, f]) => (
        <path key={String(x)} d="M0-26V-12M0 26V12M-26 0H-12M26 0H12M-18-18l10 10M18 18L8 8M-18 18L-8 8M18-18L8-8" transform={`translate(${x} ${y})`} stroke={String(f)} strokeWidth="3.4" strokeLinecap="round" fill="none" />
      ))}
      {/* Husen på andra sidan gatan */}
      {HUS.map(([x, b, f]) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <path d={`M0 190V134L${b / 2} 100 ${b} 134V190Z`} fill={nyar || sno ? `color-mix(in srgb, ${f}, #131f31 45%)` : f} stroke={TUSCH} strokeWidth="1.6" />
          <path d={`M-9 138L${b / 2} 98 ${b + 9} 138`} fill="none" stroke={sno ? '#eef4fd' : '#3b3f46'} strokeWidth="8" strokeLinejoin="round" strokeLinecap="round" />
          <path d={`M14 146h18v16h-18ZM${b - 32} 146h18v16h-18Z`} fill={sno ? '#ffd07a' : '#d8ecf6'} stroke={GRADDE} strokeWidth="2.4" />
        </g>
      ))}
      {/* Stora granen */}
      <g>
        <path d="M382 20l30 46h-15l28 44h-16l30 52H325l30-52h-16l28-44h-15Z" fill={sno ? '#1e4a40' : '#2f6f45'} stroke={TUSCH} strokeWidth="2" strokeLinejoin="round" />
        {sno ? (
          <>
            <path d="M355 66q27 8 54 0M345 112q37 12 74 0M332 158q50 12 100 0" fill="none" stroke="#eef4fd" strokeWidth="5" strokeLinecap="round" />
            <g fill="#ffd56b">{[[382, 40], [370, 58], [393, 62], [363, 86], [385, 94], [405, 88], [354, 106], [376, 128], [398, 118], [415, 134], [346, 148], [367, 152], [392, 146], [418, 156]].map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="3.4" />)}</g>
            <path d="M382 8l3.6 7.6 8.4 1-6.2 5.8 1.7 8.3-7.5-4.2-7.5 4.2 1.7-8.3-6.2-5.8 8.4-1Z" fill="#ffd56b" />
          </>
        ) : <path d="M366 70q8 6 20 5M352 120q14 8 30 5M344 150q14 8 34 6" fill="none" stroke="#6ba86a" strokeWidth="4" strokeLinecap="round" />}
      </g>
      <path d="M-300 186q150-12 300-2t300-4 300 6 300-4v58h-1200Z" fill={sno ? '#dfe9f7' : '#7fae52'} />
      <Flagga x={196} lag={0} />
      <Flagga x={440} lag={1} spegel />
      {/* Figuren, med en snöboll eller ballong i handen */}
      <g transform="translate(227 62) scale(1.38)">
        <path d="M76 98C90 92 94 76 93 58" fill="none" stroke={TUSCH} strokeWidth="18" strokeLinecap="round" />
        {bakom}
        <Kropp lag={0} sno={sno} />
        <Ansikte hy={HY[figur]} mun={mun} />
        {framfor}
        <path d="M76 98C90 92 94 76 93 58" fill="none" stroke={LAG[0][0]} strokeWidth="13" strokeLinecap="round" />
        <circle cx="93" cy="52" r="8" fill={TUSCH} />
        {sno ? <><circle cx="94" cy="38" r="11.5" fill="#fdfeff" {...linje} /><path d="M103 41c-2 6-8 9-14 7 6 0 11-3 14-7Z" fill="#b9d2e8" /></>
          : <><path d="M94 24c8 0 13 6 13 13s-7 13-13 14c-6-1-12-7-12-14s4-13 12-13Z" fill="#3a8fc7" {...linje} /><path d="M87 34c0-3 3-6 6-6" fill="none" stroke="#d5effb" strokeWidth="3" strokeLinecap="round" /></>}
      </g>
      {/* Muren framför: tinnar i kanterna, öppet mitt för figuren */}
      {rad(156, 0, sno, (x) => Math.abs(x - 300) > 92 && Math.round((x + 330) / 62) % 3 !== 0)}
      {rad(184, 31, sno, (x) => Math.abs(x - 300) > 66)}
      {rad(212, 0, sno)}
    </svg>
  )
}

/** Murens block som fylls på medan spelet laddar. */
export function Bygge({ andel, sno }: { andel: number; sno: boolean }) {
  const RADER = [[0, 5], [1, 4], [2, 5], [3, 2]] as const
  const plats: [number, number][] = []
  for (const [r, n] of RADER) for (let i = 0; i < n; i++) plats.push([r === 3 ? i * 4 * 44 + 10 : i * 44 + (r === 1 ? 32 : 10), 100 - r * 24])
  const klara = Math.round(andel * plats.length)
  return (
    <svg className="sk-bygge" viewBox="0 0 240 130" aria-hidden="true">
      {plats.map(([x, y], i) => <rect key={i} data-klar={i < klara || undefined} data-sno={sno || undefined} x={x} y={y} width="41" height="21" rx={sno ? 6 : 3} />)}
    </svg>
  )
}

/** Pilen hem och till flaggan. Pekar uppåt när det man söker ligger rakt fram. */
export const Pil = () => <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4L58 34H43v26H21V34H6Z" /></svg>
export const Flaggtecken = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 22V3" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /><path d="M6 4c4-2 7 2 13 0v9c-6 2-9-2-13 0Z" fill="currentColor" /></svg>
