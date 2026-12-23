/** Alla små teckningar i spelet: sakerna, förarna innan porträtten finns, knappar och ratten. Platta tryckfärger och en tuschlinje. */
import { memo, useState, type ReactNode } from 'react'
import type { Lage } from '../../../varld/typer'
import { FORARE, type ForarId, type SakId } from '../typer'

const TUSCH = '#1b2632'
const linje = { stroke: TUSCH, strokeWidth: 2.4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const

// --- Sakerna, 64 x 64 -----------------------------------------------------------------------------------

const BULLE = (
  <>
    <path d="M32 7C47 6 58 17 57 32S46 58 31 57 6 46 7 31 18 8 32 7Z" fill="#d79a55" {...linje} />
    <path d="M33 33a3.5 3.5 0 0 1 0-6c7-3 13 2 13 8 0 8-7 12-14 12-10 0-16-7-16-15 0-10 8-17 17-17 6 0 11 2 15 6" fill="none" stroke="#7d431d" strokeWidth="4.6" strokeLinecap="round" />
    <g fill="#fffdf6">
      <path d="M21 17l4-1 1 4-4 1ZM38 21l4 1-1 4-4-1ZM12 30l4 0 0 4-4-1ZM23 38l4 1-1 4-4-1ZM41 41l4-1 1 4-4 1ZM33 50l4 0 0 3-4 1ZM49 27l3 1-1 4-3-1ZM29 11l3 0 0 3-3 0Z" />
    </g>
  </>
)
const KATT_VAG = 'M41.5 24c-3.5 2.5-8 .5-7.5-3.5.5-5 7-7 12-4 6.5 4 6 13-1 16-7 3-18 .5-25 3.5-8 3.5-8.5 13-2 16.5 5.5 3 11.5.5 12-4.5.3-4-4.5-5.5-7.5-3'
const KATT = (
  <>
    <path d={KATT_VAG} fill="none" stroke={TUSCH} strokeWidth="14.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d={KATT_VAG} fill="none" stroke="#efb431" strokeWidth="9.7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M41 14.5c5-1 10 3 10 8.5M41 34.5c-7 .5-15-.5-21 2.5M12.5 47c.5 3.5 3 6 6 6.5" fill="none" stroke="#fde08a" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="40.5" cy="22.5" r="3.4" fill="#3b2230" /><circle cx="24" cy="46.8" r="3.4" fill="#3b2230" />
  </>
)
const tre = (en: ReactNode) => (
  <>
    <g transform="translate(16.5 1.5) scale(.49)">{en}</g>
    <g transform="translate(.5 29) scale(.52)">{en}</g>
    <g transform="translate(30.5 29) scale(.52)">{en}</g>
  </>
)
const BALLONG = (
  <>
    <path d="M30 50C16 47 9 37 10 26S20 7 33 7s22 9 21 21S44 48 34 50Z" fill="#3a8fc7" {...linje} />
    <path d="M29 50h7l3 6.5H26Z" fill="#2b76a8" {...linje} />
    <path d="M17 27c0-7 5-12 11-13" fill="none" stroke="#d5effb" strokeWidth="4" strokeLinecap="round" />
    <path d="M14 33c8 5 15-3 23 1s11 1 16-1c-2 9-10 14-19 16-10-1-18-7-20-16Z" fill="#2b76a8" opacity=".55" />
  </>
)
const SNOBOLL = (
  <>
    <path d="M31 8c14-2 26 8 26 23S46 57 32 57 7 46 7 32 16 10 31 8Z" fill="#f7fbff" {...linje} />
    <path d="M54 25c2 17-9 29-24 29C20 54 13 49 10 42c9 6 20 6 29 1 8-4 13-10 15-18Z" fill="#b9d2e8" />
    <path d="M18 24l3-4M28 16h4M20 35l2 3M37 28l3-1M33 39l4 1" stroke="#8fb2cf" strokeWidth="2.6" strokeLinecap="round" />
  </>
)
const SLANGVAG = 'M34 27a5 5 0 0 0-10 0c0 6 5 9.5 10 8.5 6-1 9-5 9-10C43 18 37 13 29 13s-15 6-15 14c0 10 8 17 17 17 11 0 21-8 21-19C52 12 42 4 29 4'
const SLANG = (
  <>
    <path d="M29 4C15 4 5 14 5 27c0 15 11 25 27 25h12" fill="none" stroke={TUSCH} strokeWidth="9.6" strokeLinecap="round" />
    <path d={SLANGVAG} fill="none" stroke={TUSCH} strokeWidth="9.6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M29 4C15 4 5 14 5 27c0 15 11 25 27 25h12" fill="none" stroke="#46a761" strokeWidth="5.4" strokeLinecap="round" />
    <path d={SLANGVAG} fill="none" stroke="#46a761" strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M42 46.5h7l5-3v17l-5-3h-7Z" fill="#e9a21f" {...linje} />
    <path d="M58.5 48l4-2.5M59 52.5h5M58.5 57l4 2.5" stroke="#3a8fc7" strokeWidth="3" strokeLinecap="round" />
  </>
)
const ISFLACK = (
  <>
    <path d="M9 38c-4-6 3-9 9-10 4-6 14-9 22-6 7-2 15 1 14 7 7 3 6 10-1 12-3 7-14 9-22 6-9 3-20 0-22-9Z" fill="#bfe3f5" {...linje} />
    <path d="M18 36c4-6 12-9 20-7" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    <path d="M28 42l7-4M38 42l4-2" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    <path d="M45 6v14M39 9.5l12 7M51 9.5l-12 7" stroke={TUSCH} strokeWidth="5.5" strokeLinecap="round" /><path d="M45 6v14M39 9.5l12 7M51 9.5l-12 7" stroke="#e8f6fd" strokeWidth="2.2" strokeLinecap="round" />
  </>
)
const klippare = (jul: boolean) => (
  <>
    <path d="M3 54c1-5 2-7 3-9 1 3 2 5 2 9M55 54c0-5 1-7 3-10 1 4 2 6 2 10" fill="#4fb469" {...linje} strokeWidth="2" />
    <path d="M7 45c0-10 8-19 22-20 15-1 26 6 28 16l1 7H8Z" fill="#3c4a58" {...linje} />
    <path d="M18 33c5-4 12-5 20-4 5 1 9 3 11 6" fill="none" stroke="#e07b2c" strokeWidth="4.2" strokeLinecap="round" />
    <path d="M8 43h50v5H8Z" fill="#26313c" {...linje} />
    <circle cx="19" cy="48" r="8.5" fill="#1b2632" /><circle cx="19" cy="48" r="3.6" fill="#9aa7b3" />
    <circle cx="48" cy="50" r="6" fill="#1b2632" /><circle cx="48" cy="50" r="2.4" fill="#9aa7b3" />
    <circle cx="51" cy="38.5" r="2.5" fill="#8ff0a4" />
    {jul ? <><path d="M21 26C21 14 29 7 40 7c6 0 9 4 9 9-4-2-6-1-7 1-1 3-2 6-2 10Z" fill="#c3271e" {...linje} /><path d="M18 24.5c7-2.5 16-2.5 24 0v5c-8-2.5-17-2.5-24 0Z" fill="#fff" {...linje} /><circle cx="49" cy="17.5" r="4.2" fill="#fff" {...linje} /></>
      : <path d="M28 25l1.5-5h8L39 25" fill="#e07b2c" {...linje} />}
  </>
)
const VAST = (
  <>
    <path d="M22 7l-10 5c1 7 0 13-4 18v26h20l4-1 4 1h20V30c-4-5-5-11-4-18L42 7c-2 7-6 11-10 11S24 14 22 7Z" fill="#dbe830" {...linje} />
    <path d="M9.2 36h21.3v6.5H9.2ZM33.5 36h21.3v6.5H33.5ZM9.2 47h21.3v5H9.2ZM33.5 47h21.3v5H33.5Z" fill="#e9eef2" stroke="#8d99a5" strokeWidth="1.2" />
    <path d="M32 18v38" {...linje} strokeWidth="2.4" fill="none" />
    <path d="M17 13c0 7-1 11-3 15" fill="none" stroke="#f8ff9a" strokeWidth="3" strokeLinecap="round" />
  </>
)
const FIKA = (
  <>
    <path d="M22 20c-4-4 3-6 0-11M33 20c-4-4 3-6 0-11M44 20c-4-4 3-6 0-11" fill="none" stroke="#8ea0b0" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M51 30c10-2 11 13-2 14" fill="none" stroke={TUSCH} strokeWidth="8" strokeLinecap="round" /><path d="M51 30c10-2 11 13-2 14" fill="none" stroke="#c94f36" strokeWidth="3.6" strokeLinecap="round" />
    <path d="M12 25h40c1 14-3 24-11 29H23c-8-5-12-15-11-29Z" fill="#c94f36" {...linje} />
    <ellipse cx="32" cy="25.5" rx="20" ry="4.6" fill="#5a3018" {...linje} />
    <path d="M18 34c1 6 3 11 6 14" fill="none" stroke="#f0a68f" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M6 54h52c-2 4-6 5-10 5H16c-4 0-8-1-10-5Z" fill="#f4ead8" {...linje} />
  </>
)
export const PEPPARKAKA = (
  <>
    <path d="M32 56C20 47 7 38 8 24 9 13 24 9 32 20c8-11 23-7 24 4 1 14-12 23-24 32Z" fill="#a8622c" {...linje} />
    <path d="M32 49.5C22 42 13 35 13.5 25c1-8 12-10 18.5 1.5C38.5 15 49.5 17 50.5 25 51 35 42 42 32 49.5Z" fill="none" stroke="#fff6e4" strokeWidth="2.6" strokeLinejoin="round" strokeDasharray="4.2 3" strokeLinecap="round" />
    <circle cx="32" cy="35" r="2.6" fill="#fff6e4" />
  </>
)

const SAKBILD: Record<SakId, Record<Lage, ReactNode>> = {
  bulle: { dag: BULLE, jul: KATT }, bullar: { dag: tre(BULLE), jul: tre(KATT) }, boll: { dag: BALLONG, jul: SNOBOLL }, pol: { dag: SLANG, jul: ISFLACK },
  klippare: { dag: klippare(false), jul: klippare(true) }, vast: { dag: VAST, jul: VAST }, fika: { dag: FIKA, jul: FIKA }
}
export const Sakbild = memo(({ sak, arstid }: { sak: SakId; arstid: Lage }) => <svg viewBox="0 0 64 64" aria-hidden="true">{SAKBILD[sak][arstid]}</svg>)
export const Gomd = memo(({ arstid }: { arstid: Lage }) => <svg viewBox="0 0 64 64" aria-hidden="true">{arstid === 'jul' ? PEPPARKAKA : BULLE}</svg>)

// --- Förarna, 100 x 100. Visas tills porträtten laddats, eller om de saknas. -------------------------------

const oga = (x: number, y: number, r = 4.2) => <><circle cx={x} cy={y} r={r} fill={TUSCH} /><circle cx={x + r * 0.35} cy={y - r * 0.35} r={r * 0.32} fill="#fff" /></>
const TAR = { ...linje, strokeWidth: 2.6 }
const spegla = (del: ReactNode) => <>{del}<g transform="matrix(-1 0 0 1 100 0)">{del}</g></>
/** Det som sticker upp bakom hjälmen, och ansiktet framför. */
const DJUR: Record<ForarId, { bak?: ReactNode; ansikte: ReactNode }> = {
  rav: {
    bak: spegla(<path d="M25 33 20 5l25 14Z" fill="#e0702c" {...TAR} />),
    ansikte: <>
      <path d="M21 47c9-7 49-7 58 0 2 14-9 21-16 28-5 6-8 10-13 10s-8-4-13-10c-7-7-18-14-16-28Z" fill="#e0702c" {...TAR} />
      <path d="M22 55c8 3 14 3 19 9l9 12 9-12c5-6 11-6 19-9-2 9-9 14-15 20-5 6-8 9-13 9s-8-3-13-9c-6-6-13-11-15-20Z" fill="#fbf3e6" />
      <path d="M44 78h12c0 4-3 6-6 6s-6-2-6-6Z" fill={TUSCH} />{oga(37, 57)}{oga(63, 57)}
    </>
  },
  alg: {
    bak: spegla(<path d="M30 28C22 26 14 22 6 24c1-5 3-7 6-8-4-2-6-5-6-10 5 0 8 2 10 5 1-4 3-6 6-8 3 5 3 10 5 14 2 3 6 5 11 6Z" fill="#e3c48f" {...TAR} />),
    ansikte: <>
      {spegla(<path d="M24 52c-9-3-14 0-17 5 5 5 12 5 18 3Z" fill="#7a4a26" {...TAR} />)}
      <path d="M26 46c9-6 39-6 48 0 0 10-2 18-3 26 3 13-8 21-21 21s-24-8-21-21c-1-8-3-16-3-26Z" fill="#8a5630" {...TAR} />
      <path d="M31 70c6-5 32-5 38 0 3 12-6 20-19 20s-22-8-19-20Z" fill="#b98a5c" />
      <ellipse cx="41" cy="76" rx="3.6" ry="4.6" fill={TUSCH} /><ellipse cx="59" cy="76" rx="3.6" ry="4.6" fill={TUSCH} />{oga(37, 57)}{oga(63, 57)}
      <path d="M43 85c4 2 10 2 14 0" fill="none" {...TAR} />
    </>
  },
  igelkott: {
    bak: <path d="M10 66 3 58l9-3-7-9 10-1-5-10 11 1-2-12 11 4 1-12 9 7 6-11 6 11 9-7 1 12 11-4-2 12 11-1-5 10 10 1-7 9 9 3-7 8Z" fill="#6b4a2f" {...TAR} transform="translate(-4 -5) scale(1.12)" />,
    ansikte: <>
      <path d="M19 48c9-7 53-7 62 0 3 20-9 38-31 38S16 68 19 48Z" fill="#ecd3aa" {...TAR} />
      <path d="M36 68c4-6 24-6 28 0 0 8-7 13-14 13s-14-5-14-13Z" fill="#f8e8cb" />
      <path d="M42 66c0-5 16-5 16 0 0 4-4 7-8 7s-8-3-8-7Z" fill={TUSCH} /><path d="M44 78c4 2 8 2 12 0" fill="none" {...TAR} />
      {oga(35, 58)}{oga(65, 58)}<circle cx="27" cy="68" r="4" fill="#e59c7d" /><circle cx="73" cy="68" r="4" fill="#e59c7d" />
    </>
  },
  skata: {
    ansikte: <>
      <path d="M20 46c10-6 50-6 60 0 2 22-10 40-30 40S18 68 20 46Z" fill="#232c3d" {...TAR} />
      <path d="M24 78c8-6 44-6 52 0-4 10-14 16-26 16s-22-6-26-16Z" fill="#f5f7fa" {...TAR} />
      <circle cx="35" cy="57" r="8" fill="#f5f7fa" /><circle cx="65" cy="57" r="8" fill="#f5f7fa" />{oga(36, 57, 4.6)}{oga(64, 57, 4.6)}
      <path d="M39 65c5-4 17-4 22 0-2 9-6 17-11 22-5-5-9-13-11-22Z" fill="#4a5568" {...TAR} /><path d="M41 69c6 2 12 2 18 0" fill="none" {...TAR} strokeWidth="2" />
    </>
  },
  ekorre: {
    bak: spegla(<path d="M24 34C18 22 17 12 21 2c4 4 6 6 8 9 6 3 12 8 14 14Z" fill="#b6482a" {...TAR} />),
    ansikte: <>
      <path d="M19 48c9-7 53-7 62 0 4 20-10 39-31 39S15 68 19 48Z" fill="#c65a34" {...TAR} />
      <path d="M28 68c6-7 38-7 44 0 1 11-9 18-22 18s-23-7-22-18Z" fill="#fbe6cb" />
      <path d="M45 66h10c0 4-2 6-5 6s-5-2-5-6Z" fill={TUSCH} /><path d="M45 76h10v8c-3 2-7 2-10 0Z" fill="#fff" {...TAR} strokeWidth="2" /><path d="M50 76v8" {...TAR} strokeWidth="1.6" />
      {oga(35, 58, 5)}{oga(65, 58, 5)}
    </>
  },
  gravling: {
    bak: spegla(<circle cx="20" cy="33" r="8.5" fill="#2c333d" {...TAR} />),
    ansikte: <>
      <path d="M20 47c9-7 51-7 60 0 2 16-7 24-14 31-5 6-10 10-16 10s-11-4-16-10c-7-7-16-15-14-31Z" fill="#f7f6f2" {...TAR} />
      {spegla(<path d="M27 43.5c5-1.5 9-2 14-2.3 2 12 2 22-1 33-9-7-15-18-13-30.7Z" fill="#2c333d" />)}
      {spegla(<><circle cx="36" cy="57" r="4.4" fill="#fff" /><circle cx="36.5" cy="57" r="3.2" fill={TUSCH} /></>)}
      <path d="M43 74c2-4 12-4 14 0 0 5-3 8-7 8s-7-3-7-8Z" fill={TUSCH} />
    </>
  }
}

const Teckning = ({ id, jul }: { id: ForarId; jul: boolean }) => {
  const { farg, farg2 } = FORARE[id], d = DJUR[id]
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      {d.bak}
      <path d="M14 53C10 27 28 11 50 11s40 16 36 42c-10-8-62-8-72 0Z" fill={farg2} {...TAR} />
      <path d="M42 11.5c5-1 11-1 16 0 2 11 3 21 3 34-8-1-14-1-22 0 0-13 1-23 3-34Z" fill={farg} {...TAR} strokeWidth="2" />
      {d.ansikte}
      <path d="M14 53c10-9 62-9 72 0" fill="none" {...TAR} strokeWidth="4.6" />
      {jul && <g transform="translate(0 -2)"><path d="M25 21C32 4 53-4 70 3c8 4 14 11 15 21-5-4-9-4-13-2Z" fill="#c3271e" {...TAR} /><path d="M20 21c18-9 40-9 58 1 3 3 1 8-3 7-17-7-35-7-51-1-5 1-7-4-4-7Z" fill="#fff" {...TAR} /><circle cx="85" cy="26" r="6.5" fill="#fff" {...TAR} /></g>}
    </svg>
  )
}

/** Förarens porträtt. Teckningen ligger under tills bilden är hämtad. */
export const Portratt = memo(({ id, arstid }: { id: ForarId; arstid: Lage }) => <Bild key={id + arstid} id={id} jul={arstid === 'jul'} />)

/** De bilder som redan laddats visas direkt, så att den tecknade inte blinkar till när en rad byts. */
const LADDADE = new Set<string>()
/** Till jul provas bilden med luva först, sedan den vanliga. Tills någon av dem laddats syns den tecknade. */
function Bild({ id, jul }: { id: ForarId; jul: boolean }) {
  const namn = jul ? [`${id}_jul`, id] : [id], [nr, sattNr] = useState(0), [klar, sattKlar] = useState(() => LADDADE.has(namn[0]))
  return (
    <span className="rr-portratt" data-klar={klar ? 'ja' : nr < namn.length ? 'nej' : 'saknas'}>
      {!klar && <Teckning id={id} jul={jul} />}
      {nr < namn.length && <img key={nr} src={`${import.meta.env.BASE_URL}tillgangar/spel/${namn[nr]}.webp`} alt="" decoding="async" draggable={false} onLoad={() => { LADDADE.add(namn[nr]); sattKlar(true) }} onError={() => sattNr(nr + 1)} />}
    </span>
  )
}

// --- Knappar och ratt ------------------------------------------------------------------------------------

export const Ratt = () => (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M50 7c26 0 43 18 43 41 0 17-9 30-20 37-4 3-9 3-14 3H41c-5 0-10 0-14-3C16 78 7 65 7 48 7 25 24 7 50 7Z" fill="none" stroke="var(--rr-kant)" strokeWidth="17" />
    <path d="M50 7c26 0 43 18 43 41 0 17-9 30-20 37-4 3-9 3-14 3H41c-5 0-10 0-14-3C16 78 7 65 7 48 7 25 24 7 50 7Z" fill="none" stroke="var(--rr-tusch)" strokeWidth="11" />
    <path d="M12 47c12-3 20-2 26 1M88 47c-12-3-20-2-26 1M50 62v21" stroke="var(--rr-kant)" strokeWidth="13" strokeLinecap="round" /><path d="M12 47c12-3 20-2 26 1M88 47c-12-3-20-2-26 1M50 62v21" stroke="var(--rr-tusch)" strokeWidth="8" strokeLinecap="round" />
    <circle cx="50" cy="50" r="14" fill="var(--rr-marke)" stroke="var(--rr-kant)" strokeWidth="3" />
    <path d="M43 9.5h14" stroke="var(--rr-marke)" strokeWidth="8" />
  </svg>
)

/** Gokart i sladd sedd uppifrån, med spår efter sig. */
export const Sladdbild = () => (
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <path d="M7 58C10 42 17 32 28 25M19 61c2-12 8-21 17-27" fill="none" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" strokeDasharray="7 5" />
    <g transform="translate(42 22) rotate(62)" fill="currentColor"><path d="M-4.5-18h9l2 7 3 6v11l3 3v7l-4 3h-17l-4-3v-7l3-3v-11l3-6Z" /><path d="M-15-15h6v9h-6ZM9-15h6v9H9ZM-17 4h7v11h-7ZM10 4h7v11h-7Z" /><circle cy="1" r="4.5" fill="var(--rr-knapp, #fbfaf6)" /></g>
  </svg>
)

const pil = <path d="M12 19V6M6 11.5 12 5l6 6.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
const VRID: Record<string, number> = { '↑': 0, '→': 90, '↓': 180, '←': 270 }
/** En tangent, en knapp på handkontrollen eller en gest. */
export function Tecken({ t, enhet }: { t: string; enhet: 'tangentbord' | 'handkontroll' | 'pek' }) {
  if (t in VRID) return <kbd className="rr-tangent" aria-label={{ '↑': 'Pil upp', '→': 'Pil höger', '↓': 'Pil ned', '←': 'Pil vänster' }[t]}><svg viewBox="0 0 24 24" aria-hidden="true"><g transform={`rotate(${VRID[t]} 12 12)`}>{pil}</g></svg></kbd>
  if (t === 'spak' || t === 'spak ner') return <kbd className="rr-spak" aria-label={t === 'spak' ? 'Vänster spak' : 'Höger spak nedåt'}><svg viewBox="0 0 48 32" aria-hidden="true"><circle cx="24" cy="16" r="8" fill="currentColor" />{t === 'spak' ? <path d="M9 10 3 16l6 6M39 10l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /> : <path d="M18 27l6 5 6-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />}</svg></kbd>
  if (t === 'ratt') return <span className="rr-gest"><Ratt /></span>
  if (t === 'sladd') return <span className="rr-gest rr-rund"><Sladdbild /></span>
  if (t === 'sak') return <span className="rr-gest rr-rund"><Sakbild sak="bulle" arstid="dag" /></span>
  if (t === 'auto') return <span className="rr-gest"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M22 8h20l3 40c0 5-3 8-8 8H27c-5 0-8-3-8-8Z" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" /><path d="M26 20h12M25 30h14M24 40h16" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg></span>
  return <kbd className={enhet === 'handkontroll' ? (/^[ABXY]$/.test(t) ? 'rr-klapp' : 'rr-axel') : 'rr-tangent'}>{t}</kbd>
}
