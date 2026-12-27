/** Affischens fasta delar: ordmärket vars fyra l blir startbågen, färgfältet med föraren, banans slinga och prispallen. */
import { memo, type CSSProperties, type ReactNode } from 'react'
import type { Lage } from '../../../varld/typer'
import { useSpel } from '../lager'
import { FORARE, type BanId, type ForarId } from '../typer'
import { BANFORM } from './banform'
import { Portratt } from './Bilder'

/** "Rallarrallyt" i Familjen Grotesk (OFL) som en form, 5628 bred. De fyra l:en fortsätter uppåt som stolpar. */
const ORD = 'M76 0V-780H407Q507 -780 570 -752Q632 -723 662 -674Q691 -624 691 -559Q691 -485 652 -431Q613 -377 537 -354L712 -6V0H534L375 -330H242V0ZM242 -452H383Q448 -452 484 -474Q521 -496 521 -553Q521 -611 484 -632Q447 -654 383 -654H242ZM986 12Q902 12 848 -28Q794 -69 768 -140Q742 -211 742 -301Q742 -394 768 -464Q795 -534 849 -573Q903 -612 985 -612Q1048 -612 1088 -588Q1129 -563 1150 -522H1174V-600H1324V0H1174V-78H1150Q1129 -40 1089 -14Q1049 12 986 12ZM1028 -102Q1089 -102 1126 -156Q1162 -209 1162 -300Q1162 -392 1126 -445Q1089 -498 1028 -498Q973 -498 942 -448Q910 -399 910 -300Q910 -201 942 -152Q973 -102 1028 -102ZM1499 0Q1471 -32 1460 -72Q1448 -113 1448 -179V-800H1610V-196Q1610 -120 1627 -78Q1644 -35 1672 -6V0ZM1791 0Q1763 -32 1752 -72Q1740 -113 1740 -179V-800H1902V-196Q1902 -120 1919 -78Q1936 -35 1964 -6V0ZM2238 12Q2154 12 2100 -28Q2046 -69 2020 -140Q1994 -211 1994 -301Q1994 -394 2020 -464Q2047 -534 2101 -573Q2155 -612 2237 -612Q2300 -612 2340 -588Q2381 -563 2402 -522H2426V-600H2576V0H2426V-78H2402Q2381 -40 2341 -14Q2301 12 2238 12ZM2280 -102Q2341 -102 2378 -156Q2414 -209 2414 -300Q2414 -392 2378 -445Q2341 -498 2280 -498Q2225 -498 2194 -448Q2162 -399 2162 -300Q2162 -201 2194 -152Q2225 -102 2280 -102ZM2700 0V-600H2848V-490H2872Q2878 -520 2894 -546Q2911 -573 2945 -590Q2979 -606 3036 -606H3068V-460H3024Q2939 -460 2900 -417Q2862 -374 2862 -288V0ZM3148 0V-600H3296V-490H3320Q3326 -520 3342 -546Q3359 -573 3393 -590Q3427 -606 3484 -606H3516V-460H3472Q3387 -460 3348 -417Q3310 -374 3310 -288V0ZM3782 12Q3698 12 3644 -28Q3590 -69 3564 -140Q3538 -211 3538 -301Q3538 -394 3564 -464Q3591 -534 3645 -573Q3699 -612 3781 -612Q3844 -612 3884 -588Q3925 -563 3946 -522H3970V-600H4120V0H3970V-78H3946Q3925 -40 3885 -14Q3845 12 3782 12ZM3824 -102Q3885 -102 3922 -156Q3958 -209 3958 -300Q3958 -392 3922 -445Q3885 -498 3824 -498Q3769 -498 3738 -448Q3706 -399 3706 -300Q3706 -201 3738 -152Q3769 -102 3824 -102ZM4295 0Q4267 -32 4256 -72Q4244 -113 4244 -179V-800H4406V-196Q4406 -120 4423 -78Q4440 -35 4468 -6V0ZM4587 0Q4559 -32 4548 -72Q4536 -113 4536 -179V-800H4698V-196Q4698 -120 4715 -78Q4732 -35 4760 -6V0ZM4867 200V198Q4892 157 4921 103Q4950 49 4972 0L4766 -594V-600H4926L4988 -420Q5003 -377 5018 -328Q5033 -279 5048 -204H5072Q5087 -279 5102 -328Q5117 -377 5132 -420L5194 -600H5346V-594L5162 -82Q5126 19 5092 90Q5059 162 5036 200ZM5496 0Q5473 -27 5460 -65Q5446 -103 5446 -179V-486H5364V-600H5448V-750H5607V-600H5704V-486H5607V-196Q5607 -117 5625 -75Q5643 -33 5668 -6V0Z'
const VAN = 76, BREDD = 5628, STOLPE = 162
const STOLPAR = [1448, 1740, 4244, 4536]

export const Ordmarke = memo(() => (
  <svg className="rr-ord" viewBox={`${VAN} -900 ${BREDD} 1110`} role="img" aria-label="Rallarrallyt">
    <path d={ORD} />
    {STOLPAR.map((x) => <path key={x} d={`M${x}-910h${STOLPE}v200h-${STOLPE}Z`} />)}
  </svg>
))

/**
 * Banans slinga, med en vagn i spetsen av strecket. `andel` = hur mycket som är ritat. `ligger` = vriden ett kvarts varv, så att en lång bana
 * fyller ett brett fält. Gatan har sin gamla ruta.
 */
export const Slinga = ({ bana, andel = 1, ligger }: { bana: BanId; andel?: number; ligger?: boolean }) => {
  const f = BANFORM[bana], luft = 0.04 * Math.max(f.b, f.h), vrid = ligger && bana !== 'gatan'
  const ruta = bana === 'gatan' ? [-64, -90, 100, 144] : vrid ? [f.z0 - luft, -f.x0 - f.b - luft, f.h + 2 * luft, f.b + 2 * luft] : [f.x0 - luft, f.z0 - luft, f.b + 2 * luft, f.h + 2 * luft]
  return (
    <svg className="rr-slinga" data-bana={bana} viewBox={ruta.map(Math.round).join(' ')} aria-hidden="true">
      <g transform={vrid ? 'rotate(-90)' : undefined}>
        <path className="rr-slinga-vag" d={f.vag} pathLength={1} />
        <path className="rr-slinga-kord" d={f.vag} pathLength={1} style={{ strokeDashoffset: 1 - andel }} />
        <path className="rr-slinga-mal" d={f.mal} />
      </g>
    </svg>
  )
}

/** Den schackrutiga skylten överst i bågen, i ordmärkets mått. */
const RUTA = 155, SKYLT = 3410
const Skylt = ({ sno }: { sno: boolean }) => (
  <svg className="rr-skylt" viewBox={`0 0 ${SKYLT} ${RUTA * 2}`} aria-hidden="true">
    <path d={`M0 0H${SKYLT}V${RUTA * 2}H0Z`} fill="var(--rr-ljus)" />
    <path d={Array.from({ length: 22 }, (_, i) => `M${i * RUTA} ${(i % 2) * RUTA}h${RUTA}v${RUTA}h-${RUTA}Z`).join('')} fill="var(--rr-mork)" />
    {sno && <path d="M-60 62C-90-20-10-70 90-78 260-150 420-96 560-112 760-170 960-120 1110-128 1330-190 1540-128 1740-120 1960-176 2150-104 2330-118 2560-168 2740-110 2900-116 3080-150 3270-120 3400-60 3500-20 3500 70 3430 78 3340 84 3330 30 3240 34 3120 40 3110 96 3010 92 2900 84 2890 26 2760 30 2600 36 2570 120 2450 112 2340 104 2330 30 2190 32 1990 36 1990 82 1880 80 1760 74 1740 28 1600 30 1440 34 1430 108 1310 104 1190 98 1180 34 1040 34 880 36 870 88 750 86 630 82 620 30 470 32 300 36 280 122 170 114 70 106 80 60 10 66-20 70-50 84-60 62Z" fill="#fff" />}
  </svg>
)

/** Skatans mörkblå behöver ljusas upp mot nattens papper, de andra mörknas lite så att texten på dem syns. */
const farg = (f: ForarId) => ({ '--rr-forare': FORARE[f].farg, '--rr-ljusning': f === 'skata' ? '#dfe8ff' : undefined }) as CSSProperties

/**
 * Nattloppets himmel: stjärnor och tre raketer i samma platta tryck som resten av affischen. Guld, papper och förarens egen färg.
 * Strålarna är jämnt delade men olika långa, och prickarna ytterst är stjärnorna som just håller på att falna.
 */
const stralar = (n: number, r0: number, r1: number, vrid = 0, falla = 0) => Array.from({ length: n }, (_, i) => {
  const v = ((i + vrid) / n) * Math.PI * 2, l = r1 * (i % 2 ? 0.8 : 1) * (0.94 + 0.12 * ((i * 7) % 5) / 4), c = Math.cos(v), s = Math.sin(v)
  return { d: `M${Math.round(c * r0)} ${Math.round(s * r0)}Q${Math.round(c * l * 0.7)} ${Math.round(s * l * 0.7 - falla * 0.3)} ${Math.round(c * l)} ${Math.round(s * l + falla)}`, x: Math.round(c * (l + 13)), y: Math.round(s * (l + 13) + falla * 1.25) }
})
const SMALLAR = [{ x: 122, y: 62, slag: 'guld', s: stralar(18, 14, 55, 0.2, 7), i: stralar(9, 8, 27, 0.5) }, { x: 902, y: 56, slag: 'forare', s: stralar(16, 13, 50, 0.4, 6), i: stralar(8, 7, 24) }, { x: 26, y: 24, slag: 'papper', s: stralar(12, 6, 21, 0.1, 2), i: [] },
  // Bara på smala skärmar, där de andra hamnar utanför: i hörnen, ovanför topplistan och pallen
  { x: 270, y: 46, slag: 'guld', smal: true, s: stralar(14, 8, 28, 0.2, 3), i: [] }, { x: 736, y: 38, slag: 'forare', smal: true, s: stralar(12, 7, 24, 0.4, 3), i: [] }]
const STJARNOR = Array.from({ length: 46 }, (_, i) => { const x = (i * 379.7 + 61) % 1000, y = ((i * 167.3 + 23) % 236) + 4, r = 0.9 + ((i * 5) % 4) * 0.45; return `M${x.toFixed(0)} ${y.toFixed(0)}m${-r} 0a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z` })
const Natthimmel = memo(() => (
  <svg className="rr-natt" viewBox="0 0 1000 300" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
    <path className="rr-stjarnor" d={STJARNOR.filter((_, i) => i % 3).join('')} />
    <path className="rr-stjarnor" data-blinkar d={STJARNOR.filter((_, i) => !(i % 3)).join('')} />
    <path className="rr-raketspar" d="M160 300Q152 170 126 76M862 300Q882 170 900 70M44 300Q42 130 28 32" />
    {SMALLAR.map(({ x, y, slag, smal, s, i }) => (
      <g key={x} data-smal={smal} transform={`translate(${x} ${y})`} data-slag={slag}>
        <path d={[...s, ...i].map((q) => q.d).join('')} />
        {s.map((q) => <circle key={q.d} cx={q.x} cy={q.y} r={slag === 'papper' || smal ? 1.8 : 2.9} />)}
      </g>
    ))}
  </svg>
))

const Himmel = () => useSpel((s) => s.nyar) && <Natthimmel />

/** Färgfältet överst. Stolparna står i linje med l:en i ordmärket under. `children` ligger över föraren. */
export const Falt = ({ bana, forare, arstid, vanster, hoger, children }: { bana: BanId; forare: ForarId; arstid: Lage; vanster: ReactNode; hoger: ReactNode; children?: ReactNode }) => (
  <div className="rr-falt" style={farg(forare)}>
    <Himmel />
    <Slinga bana={bana} ligger />
    <div className="rr-bage" data-arstid={arstid}>
      {STOLPAR.map((x) => <i key={x} className="rr-stolpe" style={{ left: `${((x - VAN) / BREDD) * 100}%`, width: `${(STOLPE / BREDD) * 100}%` }} />)}
      <div className="rr-forare" key={forare}><Portratt id={forare} arstid={arstid} /></div>
      <Skylt sno={arstid === 'jul'} />
    </div>
    <p className="rr-horn rr-vansterhorn">{vanster}</p>
    <p className="rr-horn rr-hogerhorn">{hoger}</p>
    {children}
  </div>
)

/** Pallen är av samma papper som arket och reser sig ur det. Utan `tre` står bara en där. */
export const Pall = ({ bana, etta, tva, tre, arstid }: { bana: BanId; etta: ForarId; tva?: ForarId; tre?: ForarId; arstid: Lage }) => (
  <div className="rr-falt rr-pallfalt" style={farg(etta)} data-ensam={!tva || undefined}>
    <Himmel />
    <Slinga bana={bana} ligger />
    <div className="rr-pall">
      {([[tva, 2], [etta, 1], [tre, 3]] as const).map(([f, n]) => f && <div key={n} className="rr-steg" data-n={n}><Portratt id={f} arstid={arstid} /><b>{tva && n}</b></div>)}
    </div>
  </div>
)
