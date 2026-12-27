/**
 * Byggaren för alla banor utom gatan: en ritning in, en färdig bana ut. Ritningen är ren data, så en ny bana är en fil med tal. Steg för steg i docs/SPEL.md.
 *
 *   byggBana(ritning, 'dag', 'lopp', false)
 *
 * Allt på banan anges som sträcka från mållinjen och meter åt höger om mittlinjen (s, sida), aldrig i världens koordinater. Då följer det med om linjen
 * flyttas, och det vet från början vilken väg det hör till där banan korsar sig själv.
 *
 * Snitselbandet räknas ut: det går längs båda kanterna hela vägen, slutar mot hus, häckar och räcken, öppnar sig där banan går ihop med sig själv i samma
 * plan och får rätt höjd där den går över eller under. Går något inte att bygga kastas ett fel som säger var och varför.
 */
import { hojd as markhojd } from '../../../varld/gata/hojd'
import { avstVag } from '../../../varld/gata/mark/former'
import type { Hinder } from '../../../varld/gata/prylar/hinder'
import type { Lage } from '../../../varld/typer'
import { GREPP, HOG, KROPP, TJOCK, flyghojd, greppPa } from '../fysik'
import { bit, hoppVid, langs } from '../vaning'
import {
  TOPPFART, type Bana, type BanId, type Banpunkt, type Dack, type Genvag, type Hopp, type Losdel, type P2, type Paketplats, type Ramp, type Siggeplats, type Spellage, type Stolpe, type Turboplatta, type Underlag, type Vagg
} from '../typer'
import { avst, bastaSpar, glesa, gupp, inne, klamp, krockrutor, slinga, type Pt, type Rutnat } from './gemensamt'
import { BANOR } from './lista'
import { avPrylar, fastaSaker, malaTomter, till66 } from './varlden'

// --- Ritningen ---------------------------------------------------------------------------------------------------

/** Ett stycke av banan som skiljer sig från resten. `fran` större än `till` går över mållinjen. */
export interface Stracka {
  fran: number
  till: number
  /** Ytan på körbanan. Utlagda körplattor över en gräsmatta är 'sten'. */
  yta?: Underlag
  /** Hur långt utanför ytans kant bandet står, båda sidor eller [vänster, höger]. */
  kant?: number | readonly [number, number]
}
/** Där banan går genom ett rör under en annan väg. */
export interface Tunnel {
  /** Från där nedfarten börjar tills banan är uppe igen. Bara den här delen av banan går i röret. */
  fran: number
  till: number
  dack: Dack
  /** Från mittlinjen till väggen, båda sidor eller [vänster, höger]. Utelämna om väggarna finns i omgivningen. */
  vagg?: number | readonly [number, number]
}
/** Ett stort hopp över en väg. Banan måste vara rak från rampens fot till landningen, och nästan rak före och efter. Marken ska vara plan. */
export interface Hoppritning {
  /** Rampens kant, meter från mållinjen. Den ska stå strax utanför bandet längs vägen under. */
  kant: number
  /** Där marken tar vid på andra sidan. Räknas ut när det är banan själv som går under. */
  landning?: number
  /** Meter före kanten som den som missat ställs på: så långt att farten hinner upp, men efter den sista kurvan. */
  ansats?: number
  /** Rampen, meter. Den är rak som en planka. */
  langd?: number
  hojd?: number
  bredd?: number
  /** Så många gånger brantare än rampens lutning kastar kanten. */
  skjuts?: number
}
/**
 * Det som står runt banan, i världens koordinater. Kommer utöver det som världen har längs gatan. Samma form som TRAKTHINDER i varld/trakten/hinder.ts.
 * Höjder behövs inte: det som står över en tunnel eller under ett stort hopp får sin höjd av byggaren.
 */
export interface Omgivning {
  /** Slutna konturer. Där det redan står ett hus på kartan gäller det här i stället. */
  hus?: readonly (readonly P2[])[]
  hackar?: readonly { linje: readonly P2[]; bredd: number }[]
  staket?: readonly (readonly P2[])[]
  murar?: readonly (readonly P2[])[]
  racken?: readonly (readonly P2[])[]
  /** Stammarna. */
  trad?: readonly { x: number; z: number; r: number }[]
  /** Lyktor, skyltar, möbler och annat, som världen beskriver dem. */
  prylar?: readonly Hinder[]
  /** Allt annat, färdigt, även med egen höjd (`y0`, `y1`). */
  vaggar?: readonly Vagg[]
  stolpar?: readonly Stolpe[]
  /** Ytor som inte är banan, i den ordning de läggs på varandra. */
  ytor?: readonly { poly: readonly P2[]; yta: Underlag }[]
}
export interface Ritning {
  id: BanId
  /** Mittlinjen i körriktningen: x, z och halva körbanans bredd. En sluten slinga, ungefär 2 m mellan punkterna, utjämnad. Första punkten vid mållinjen. */
  linje: readonly (readonly [x: number, z: number, halvbredd: number])[]
  strackor?: readonly Stracka[]
  tunnlar?: readonly Tunnel[]
  hopp?: readonly Hoppritning[]
  paket?: readonly { s: number; sidor: readonly number[] }[]
  turbo?: readonly { s: number; sida: number }[]
  /** Rader av halmbalar: punkter (s, sida). */
  halm?: readonly (readonly (readonly [s: number, sida: number])[])[]
  /** Halm mitt på vägen med koner före. Bästa spåret går på `sida`. */
  delningar?: readonly { fran: number; till: number; sida: -1 | 1 }[]
  /** Halmbalar som smalnar av från ena sidan i taget. `fri` = meter väg som blir kvar bredvid, 3,2 om inget sägs. */
  slalom?: readonly { s: number; sida: -1 | 1; fri?: number }[]
  /** Små ramper på vägen. */
  ramper?: readonly { s: number; sida: number; bredd?: number; langd?: number; hojd?: number }[]
  /** Den som inte står fritt, eller står i ett stort hopp, hoppas över. */
  losa?: readonly { slag: Losdel['slag']; s: number; sida: number; bara?: Lage }[]
  /** Där Sigge sätter sig i loppet, och där han sitter när en fri körning börjar. */
  sigge?: readonly { s: number; hem: readonly [number, number]; varning: number; fran: number; skylt: readonly [s: number, sida: number] }[]
  siggefri?: number
  /** Skyltar som visar vägen till en genväg. */
  skyltar?: readonly { s: number; sida: number }[]
  genvag?: Genvag
  gomda?: readonly P2[]
  omgivning?: Omgivning
  /** Markens höjd, den översta ytan. Utelämna för världens egen. */
  mark?: (x: number, z: number) => number
  /** Utanför världen, som en påhittad provbana: läs inga hus, häckar eller vägar därifrån. */
  utanVarlden?: boolean
}

// --- Talen --------------------------------------------------------------------------------------------------------

const RUTA = 0.5, MARGINAL = 9 // rutnätet: rutans sida, och hur långt utanför banan det går
const KANT = 1.3 //        så långt utanför asfalten står bandet, om inget annat sägs
const LAGT = 0.4 //        så högt räknas bandet, häckar och staket längs en väg som någon flyger över: karten på vägen skuttar två decimeter
const SKILDA = 1.2 //      meter i höjd mellan två vägar som inte har med varandra att göra
const ANSATS = 38 //       räcker för att komma upp i fart från stillastående, även på snö
const RAMP = { langd: 6.5, hojd: 3, bredd: 4.4, skjuts: 2.4 }
/** Så tvärt får banan svänga (1/radien) på väg mot ett stort hopp, från rampens fot till landningen, och där man sedan bromsar in. */
const SVANG = { fore: 0.04, over: 0.016, efter: 0.03 }
const LANDAR = 16 //       så långt efter hoppet räknas det som landningsbana
const DELBAR = 2.1 //      meter från mitten till kanten för att en kart ska få plats på var sida om balarna
const PROV = 0.5 //        meter mellan proven längs kanten
const FICKA = 4 //         så korta luckor i det som står längs vägen följer bandet inte in i
const SLAG: Underlag[] = ['gras', 'asfalt', 'sten', 'grus', 'rabatt']

const par = (v: number | readonly [number, number]): readonly [number, number] => (typeof v === 'number' ? [v, v] : v)

/** `_nyar` finns för att alla banor byggs med samma fråga. Ingen av festerna på nyår ligger nära en bana som byggs här. */
export function byggBana(r: Ritning, arstid: Lage, lage: Spellage, _nyar = false): Bana {
  const oppen = lage === 'fri', fel = (text: string) => new Error(`Banan ${r.id}: ${text}`), omg = r.omgivning ?? {}
  const grund = r.mark ?? markhojd

  // --- Mittlinjen ---------------------------------------------------------------------------------------------------
  const l = r.linje, N = l.length, upp = new Float64Array(N + 1), trasig = l.findIndex((p) => !(Number.isFinite(p[0] + p[1]) && p[2] > 0.7 && p[2] < 20))
  if (N < 20 || trasig >= 0) throw fel(trasig < 0 ? `linjen har bara ${N} punkter` : `punkt ${trasig} i linjen är inte [x, z, halva bredden]: ${JSON.stringify(l[trasig])}`)
  for (let i = 1; i <= N; i++) upp[i] = upp[i - 1] + Math.hypot(l[i % N][0] - l[i - 1][0], l[i % N][1] - l[i - 1][1])
  for (let i = 1; i <= N; i++) if (upp[i] - upp[i - 1] > 5) throw fel(`punkterna i linjen är ${(upp[i] - upp[i - 1]).toFixed(1)} m isär vid ${Math.round(upp[i - 1])}, det ska vara ungefär två`)
  const L = upp[N], n = Math.round(L / 2), ds = L / n, halv = new Float64Array(n)
  let k = 0
  const punkter: Banpunkt[] = Array.from({ length: n }, (_, i) => {
    const s = i * ds
    while (upp[k + 1] < s) k++
    const t = (s - upp[k]) / (upp[k + 1] - upp[k]), a = l[k], b = l[(k + 1) % N]
    halv[i] = a[2] + (b[2] - a[2]) * t
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, s, tx: 0, tz: 0, vanster: halv[i], hoger: halv[i], krok: 0, spar: 0, fart: TOPPFART }
  })
  const runt = (i: number) => punkter[((i % n) + n) % n]
  punkter.forEach((p, i) => { const a = runt(i - 1), b = runt(i + 1), d = Math.hypot(b.x - a.x, b.z - a.z); p.tx = (b.x - a.x) / d; p.tz = (b.z - a.z) / d })
  punkter.forEach((p, i) => { const a = runt(i - 1), b = runt(i + 1); p.krok = -(a.tx * b.tz - a.tz * b.tx) / (2 * ds) })
  punkter.forEach((p, i) => {
    const a = runt(i - 1), b = runt(i + 1), radie = (2 * ds) / Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz))
    if (radie < halv[i] + 0.5) throw fel(`kurvan vid ${Math.round(p.s)} är för tvär: radien är ${radie.toFixed(1)} m, och halva vägen ${halv[i].toFixed(1)}`)
  })
  const { punkt } = slinga(punkter, L), pt = (s: number, sida: number): Pt => { const p = punkt(s, sida); return [p.x, p.z] }
  const varv = (s: number) => (s >= 0 && s < L ? s : ((s % L) + L) % L)
  /** Banan så långt den är klar: räcker för att räkna sträckor. */
  const linjen = { punkter, langd: L } as unknown as Bana, mot = (a: number, b: number) => langs(linjen, a, b)
  /** Ligger `s` mellan `fran` och `till`, även över mållinjen? */
  const mellan = (s: number, fran: number, till: number) => varv(s - fran) <= varv(till - fran)
  /** Halva körbanans bredd vid `s`. */
  const bredd = (s: number) => { const u = varv(s) / ds, i = Math.floor(u) % n; return halv[i] + (halv[(i + 1) % n] - halv[i]) * (u - Math.floor(u)) }

  // --- Tunnlarna och höjden -------------------------------------------------------------------------------------------
  const tunnlar = r.tunnlar ?? [], dack = tunnlar.map((t) => t.dack)
  const under = (x: number, z: number, y: number) => { for (const d of dack) if (y < d.tak && inne(x, z, d.yta)) return d; return null }
  const tunnelVid = (s: number, x: number, z: number) => { for (const t of tunnlar) if (mellan(s, t.fran, t.till) && inne(x, z, t.dack.yta)) return t.dack; return null }

  // --- De stora hoppen -------------------------------------------------------------------------------------------------
  const ramper: Ramp[] = (r.ramper ?? []).map((q) => ({ ...punkt(q.s, q.sida), bredd: q.bredd ?? 2.6, langd: q.langd ?? 2.4, hojd: q.hojd ?? 0.5 }))
  for (const q of ramper) if (dack.some((d) => [-1, 0, 1].some((u) => [-1, 0, 1].some((v) => inne(q.x + (Math.cos(q.rikt) * u * q.bredd) / 2 - (Math.sin(q.rikt) * v * q.langd) / 2, q.z - (Math.sin(q.rikt) * u * q.bredd) / 2 - (Math.cos(q.rikt) * v * q.langd) / 2, d.yta))))) throw fel(`rampen vid (${q.x.toFixed(1)}, ${q.z.toFixed(1)}) ligger i eller ovanpå en tunnel. En ramp har bara en våning`)
  const kantvid = (s: number, sida: 0 | 1) => { let k = KANT; for (const q of r.strackor ?? []) if (q.kant !== undefined && mellan(s, q.fran, q.till)) k = par(q.kant)[sida]; return bredd(s) + k }
  const hopp: Hopp[] = (r.hopp ?? []).map((q) => {
    const langd = q.langd ?? RAMP.langd, hojd = q.hojd ?? RAMP.hojd, b = q.bredd ?? RAMP.bredd, sats = q.kant - Math.max(q.ansats ?? ANSATS, langd + 12)
    // Vägen under är banan själv: marken tar vid där bandet på andra sidan står, tvärs över hela landningsbanan
    let landning = q.landning ?? 0, fore = Infinity
    if (q.landning === undefined) for (let d = -4; d < 34; d += 0.25) for (const sida of [-b / 2, 0, b / 2]) {
      const p = punkt(q.kant + d, sida)
      for (const o of punkter) if (Math.abs(mot(o.s, q.kant)) > 45 && Math.hypot(o.x - p.x, o.z - p.z) < Math.max(kantvid(o.s, 0), kantvid(o.s, 1)) + 0.15) { landning = Math.max(landning, q.kant + d + 0.25); fore = Math.min(fore, d) }
    }
    if (!landning) throw fel(`hoppet vid ${q.kant} går inte över banan själv. Ange var landningen börjar`)
    if (fore < 0.3) throw fel(`rampens kant vid ${q.kant} står ${(0.3 - fore).toFixed(1)} m för långt fram, inne på vägen under`)
    for (let s = sats; s < landning + LANDAR; s += ds) {
      const krok = Math.abs(punkter[bit(linjen, s)].krok), max = s < q.kant - langd ? SVANG.fore : s < landning + 3 ? SVANG.over : SVANG.efter
      if (krok > max) throw fel(`banan svänger för tvärt vid ${Math.round(varv(s))} för hoppet vid ${q.kant}: radien är ${Math.round(1 / krok)} m och måste vara minst ${Math.round(1 / max)}`)
    }
    const ramp: Ramp = { ...punkt(q.kant - langd / 2), bredd: b, langd, hojd, slag: 'stor', skjuts: q.skjuts ?? RAMP.skjuts }
    // Hela karten ska över bandet på andra sidan
    let fart = 5
    while (fart < 30 && flyghojd(ramp, fart, landning + 1 - q.kant) < LAGT + 0.05) fart += 0.05
    if (fart > TOPPFART * 0.93) throw fel(`hoppet vid ${q.kant} är ${(landning - q.kant).toFixed(1)} m och kräver ${fart.toFixed(1)} m/s. Det går inte i vanlig fart: gör rampen högre eller vägen under smalare`)
    ramper.push(ramp)
    return { sats: varv(sats), fot: varv(q.kant - langd), kant: varv(q.kant), landning: varv(landning), fart, bredd: b / 2 + 1.5, ramp: ramper.length - 1 }
  })
  /** Meter från `a` framåt till `s`. */
  const fram = (a: number, s: number) => varv(s - a)
  /** Hoppet vars ramp, luft eller landning `s` ligger i. */
  const iHopp = (s: number, extra = 0) => hopp.find((h) => fram(h.fot, s) < fram(h.fot, h.landning) + extra)
  const iLuften = (s: number) => hopp.some((h) => fram(h.kant, s) > 0 && fram(h.kant, s) < fram(h.kant, h.landning))
  const profil: Bana['profil'] = (s) => {
    const p = punkt(s), d = tunnlar.length ? tunnelVid(s, p.x, p.z) : null
    if (d) return d.golv(p.x, p.z)
    const g = grund(p.x, p.z)
    for (const h of hopp) {
      const q = ramper[h.ramp], pa = fram(h.fot, s)
      if (pa <= q.langd) return g + (pa / q.langd) * q.hojd
      if (pa < q.langd + 30) return Math.max(g, grund(ramper[h.ramp].x, ramper[h.ramp].z) + flyghojd(q, TOPPFART, pa - q.langd))
    }
    return g
  }
  const hojder = punkter.map((p) => profil(p.s))
  punkter.forEach((p, i) => { if (Math.abs(hojder[i] - grund(p.x, p.z)) > 0.02) p.y = hojder[i] })

  // --- Vägar som går nära varandra -------------------------------------------------------------------------------------
  const kanter = [0, 1].map((sida) => punkter.map((p) => kantvid(p.s, sida as 0 | 1)))
  /** Före rampen smalnar bandet av till rampens bredd, och efter hoppet öppnar det sig från landningsbanans. */
  const trattar = (s: number, k: number) => {
    for (const h of hopp) {
      const smal = ramper[h.ramp].bredd / 2 + 0.45, till = mot(s, h.fot), efter = mot(h.landning, s)
      if (mellan(s, h.fot, h.kant + 2)) return smal
      if (mellan(s, h.kant, h.landning)) return h.bredd
      if (till > 0 && till < 10) return smal + (k - smal) * klamp((till - 1) / 9, 0, 1)
      if (efter >= 0 && efter < LANDAR) return Math.max(k, h.bredd + (k - h.bredd) * klamp((efter - 6) / 10, 0, 1))
    }
    return k
  }
  punkter.forEach((p, i) => { for (const m of kanter) m[i] = trattar(p.s, m[i]) })
  let korsar = dack.length > 0 || hopp.length > 0
  // Går två stycken av banan bredvid varandra i samma plan delar de på marken emellan, så att bandet går i mitten
  const nya = kanter.map((m) => [...m])
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const p = punkter[i], q = punkter[j], dx = q.x - p.x, dz = q.z - p.z, d2 = dx * dx + dz * dz
    if (d2 > 900 || Math.abs(mot(p.s, q.s)) < 40) continue
    const d = Math.sqrt(d2), sida = -dx * p.tz + dz * p.tx, sid = sida > 0 ? 1 : 0, dess = -dx * -q.tz + -dz * q.tx > 0 ? 1 : 0, bada = kanter[sid][i] + kanter[dess][j]
    if (d < bada + 6) korsar = true
    if (d >= bada || Math.abs(sida) < 0.9 * d || Math.abs(p.tx * q.tx + p.tz * q.tz) < 0.7 || Math.abs(hojder[i] - hojder[j]) > SKILDA) continue
    nya[sid][i] = Math.min(nya[sid][i], (d * kanter[sid][i]) / bada)
  }
  const kanten = (s: number, sida: 0 | 1) => { const u = varv(s) / ds, i = Math.floor(u) % n, m = nya[sida]; return m[i] + (m[(i + 1) % n] - m[i]) * (u - Math.floor(u)) }
  const { narmast } = slinga(punkter, L, korsar ? hojder : null)

  // --- Det fasta runt om, bara det som går att nå -------------------------------------------------------------------------
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (const p of punkter) { x0 = Math.min(x0, p.x); z0 = Math.min(z0, p.z); x1 = Math.max(x1, p.x); z1 = Math.max(z1, p.z) }
  const NAT: Rutnat = { x0: Math.floor(x0 - MARGINAL), z0: Math.floor(z0 - MARGINAL), ruta: RUTA, nx: 0, nz: 0 }, { x0: X0, z0: Z0 } = NAT
  const NX = (NAT.nx = Math.ceil((x1 + MARGINAL - X0) / RUTA)), NZ = (NAT.nz = Math.ceil((z1 + MARGINAL - Z0) / RUTA)), storst = Math.max(...nya[0], ...nya[1])
  const varlden = r.utanVarlden ? { vaggar: [], stolpar: [] } : fastaSaker(arstid, (x, z, k) => {
    if (x < X0 || z < Z0 || x > x1 + MARGINAL || z > z1 + MARGINAL) return false
    const mx = k.reduce((a, p) => a + p[0], 0) / k.length, mz = k.reduce((a, p) => a + p[1], 0) / k.length
    return !omg.hus?.some((h) => inne(mx, mz, h) || inne(h.reduce((a, p) => a + p[0], 0) / h.length, h.reduce((a, p) => a + p[1], 0) / h.length, k))
  })
  const alla: Vagg[] = [...varlden.vaggar], pelare: Stolpe[] = [...varlden.stolpar]
  const rad = (ut: Vagg[], p: readonly P2[], slag: Vagg['slag'], extra: Partial<Vagg> = {}) => { for (let i = 1; i < p.length; i++) ut.push({ a: [p[i - 1][0], p[i - 1][1]], b: [p[i][0], p[i][1]], slag, ...extra }) }
  for (const p of omg.hus ?? []) rad(alla, [...p, p[0]], 'hus')
  for (const h of omg.hackar ?? []) rad(alla, h.linje, 'hack', { tjock: h.bredd / 2 })
  for (const p of omg.staket ?? []) rad(alla, p, 'staket')
  for (const p of omg.murar ?? []) rad(alla, p, 'mur')
  for (const p of omg.racken ?? []) rad(alla, p, 'racke')
  alla.push(...(omg.vaggar ?? []))
  for (const t of omg.trad ?? []) pelare.push({ x: t.x, z: t.z, r: t.r, slag: 'trad' })
  avPrylar(omg.prylar ?? [], (a, b, slag, tjock) => rad(alla, [a, b], slag, { tjock }), (x, z, r, slag) => pelare.push({ x, z, r, slag }))
  pelare.push(...(omg.stolpar ?? []))
  const ror: Vagg[] = [] // tunnlarnas egna väggar
  for (const t of tunnlar) if (t.vagg !== undefined) [-1, 1].forEach((at, j) => {
    // Inne i röret slutar väggen vid taket, så att den som kör ovanpå går fri. I nedfarterna stoppar den även den som kommer uppifrån kanten
    const m = Math.ceil(fram(t.fran, t.till)), d = par(t.vagg!)[j], p = Array.from({ length: m + 1 }, (_, i) => pt(t.fran + (fram(t.fran, t.till) * i) / m, at * d)), inuti = p.map(([x, z]) => inne(x, z, t.dack.yta))
    let i0 = 0
    for (let i = 1; i <= m; i++) if (i === m || inuti[i] !== inuti[i0]) { rad(ror, glesa(p.slice(i0, i + 1), 0.05), 'racke', { tjock: 0.1, ...(inuti[i0] ? { y1: t.dack.tak } : {}) }); i0 = i }
  })
  /** Rutor på 8 m med de punkter som är nära, så att frågan "hur långt är det till banan" går fort. */
  const G = 8, gx = Math.ceil((NX * RUTA) / G), nara8 = new Map<number, number[]>()
  punkter.forEach((p, i) => { const a = Math.floor((p.x - X0) / G), b = Math.floor((p.z - Z0) / G); for (let u = a - 2; u <= a + 2; u++) for (let v = b - 2; v <= b + 2; v++) { const c = v * gx + u, m = nara8.get(c); if (m) m.push(i); else nara8.set(c, [i]) } })
  const TOMT: number[] = [], runtom = (x: number, z: number) => nara8.get(Math.floor((z - Z0) / G) * gx + Math.floor((x - X0) / G)) ?? TOMT
  const rack = Math.min(storst + 1.8, 2 * G), nas = (x: number, z: number, d: number) => runtom(x, z).some((i) => (x - punkter[i].x) ** 2 + (z - punkter[i].z) ** 2 < (rack + d) ** 2)
  const nasVagg = (w: Vagg) => { const m = Math.ceil(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) / 2) || 1; for (let i = 0; i <= m; i++) if (nas(w.a[0] + ((w.b[0] - w.a[0]) * i) / m, w.a[1] + ((w.b[1] - w.a[1]) * i) / m, w.tjock ?? TJOCK[w.slag])) return true; return false }
  /** Det som står på marken ovanpå en tunnel når inte ner i röret, och det låga som hör till vägen under ett stort hopp stoppar inte den som flyger över. */
  const medHojd = <U extends Vagg | Stolpe>(o: U, ...p: Pt[]): U => {
    if (o.y0 !== undefined || o.y1 !== undefined) return o
    for (const d of dack) if (p.some(([x, z]) => inne(x, z, d.yta))) return { ...o, y0: d.tak }
    for (const [x, z] of hopp.length ? p : []) for (const i of runtom(x, z)) { const p = punkter[i]; if (iLuften(p.s) && Math.hypot(p.x - x, p.z - z) < ramper[iHopp(p.s)!.ramp].bredd / 2 + 1.5) return { ...o, y1: grund(x, z) + LAGT } }
    return o
  }
  const langsMed = (w: Vagg) => { const m = Math.ceil(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) / 0.5) || 1; return Array.from({ length: m + 1 }, (_, i): Pt => [w.a[0] + ((w.b[0] - w.a[0]) * i) / m, w.a[1] + ((w.b[1] - w.a[1]) * i) / m]) }
  let vaggar = [...alla.filter(nasVagg).map((w) => medHojd(w, ...langsMed(w))), ...ror]
  const stolpar = pelare.filter((s) => nas(s.x, s.z, s.r)).map((s) => medHojd(s, [s.x, s.z]))

  // --- Snitselbandet -------------------------------------------------------------------------------------------------------
  const fasta = krockrutor(vaggar, [], NAT)
  /** Meter från mitten ut till det som stänger, eller Infinity. */
  const stangt = (x: number, z: number, ux: number, uz: number, langst: number, y: number) => {
    let bast = Infinity
    for (const w of fasta(x + (ux * langst) / 2, z + (uz * langst) / 2, langst / 2 + 0.5).vaggar) {
      if ((w.y1 !== undefined && y >= w.y1) || (w.y0 !== undefined && y + HOG <= w.y0)) continue
      const fx = w.b[0] - w.a[0], fz = w.b[1] - w.a[1], m = ux * fz - uz * fx, dx = w.a[0] - x, dz = w.a[1] - z
      if (Math.abs(m) < 1e-9) continue
      const t = (dx * fz - dz * fx) / m, u = (dx * uz - dz * ux) / m
      if (t > 0 && t < langst && u >= 0 && u <= 1) bast = Math.min(bast, t)
    }
    return bast
  }
  const M = Math.ceil(L / PROV), band: Vagg[] = []
  /** Ett prov av kanten: `band` = här står det, `vagg` = något annat stänger, `oppet` = här går banan ihop med sig själv, `vikt` = kanten har vikt sig i en tvär kurva. */
  interface Prov { x: number; z: number; hur: 'band' | 'vagg' | 'oppet' | 'vikt'; y0?: number; y1?: number }
  for (const sida of [0, 1] as const) {
    const at = sida ? 1 : -1, P = { x: 0, z: 0, rikt: 0 }
    const prov = Array.from({ length: M }, (_, m): Prov => {
      const s = (m * L) / M, k = kanten(s, sida)
      punkt(s, 0, P)
      const ux = Math.cos(P.rikt) * at, uz = -Math.sin(P.rikt) * at, y = iHopp(s, LANDAR) ? grund(P.x, P.z) : profil(s), x = P.x + ux * k, z = P.z + uz * k, ut: Prov = { x, z, hur: 'band' }
      // Under ett stort hopp står bara bandet längs vägen där. Går den snett blir det en kil kvar mellan den och rampen eller landningen: den stängs med lågt band
      if (iLuften(s)) return runtom(x, z).some((i) => { const q = punkter[i]; return Math.abs(mot(s, q.s)) > 40 && Math.hypot(q.x - x, q.z - z) < nya[-(x - q.x) * q.tz + (z - q.z) * q.tx > 0 ? 1 : 0][i] }) ? { ...ut, hur: 'oppet' } : { ...ut, y1: grund(x, z) + LAGT }
      const egen = iHopp(s, LANDAR), pa = egen && mellan(s, egen.fot, egen.kant)
      for (const i of runtom(x, z)) {
        const q = punkter[i], d = Math.hypot(q.x - x, q.z - z), kq = nya[-(x - q.x) * q.tz + (z - q.z) * q.tx > 0 ? 1 : 0][i], borta = Math.abs(mot(s, q.s)) > 40, h = iHopp(q.s, LANDAR)
        if (borta && h && h !== egen) {
          // Någon flyger över eller landar strax intill: bandet står kvar men är lågt
          if (d < Math.max(kq, h.bredd) + 1.5 && fram(h.fot, q.s) > ramper[h.ramp].langd - 2) ut.y1 = Math.min(ut.y1 ?? Infinity, grund(x, z) + LAGT)
        } else if (iLuften(q.s)) continue
        else if (!borta || pa || Math.abs(y - hojder[i]) < SKILDA) { if (d < kq - 0.3 && ut.hur !== 'oppet') ut.hur = borta ? 'oppet' : 'vikt' } else if (d < kq + 1.6) {
          if (y > hojder[i]) ut.y0 = Math.min(ut.y0 ?? Infinity, y - 0.4)
          else ut.y1 = Math.min(ut.y1 ?? Infinity, y + 1.2, hojder[i] - 0.3)
        }
      }
      const vagg = stangt(P.x, P.z, ux, uz, k, y)
      // Det som redan stänger får stå för sig självt. Bandet fästs i det där det tar slut
      return vagg < k - 0.01 ? { ...ut, x: P.x + ux * vagg, z: P.z + uz * vagg, hur: ut.hur === 'oppet' ? 'oppet' : 'vagg' } : ut
    })
    // Från första provet som står, varvet runt. Inåt i en tvär kurva viker sig kanten: de proven hoppas över och bandet går rakt förbi
    let stycke: Prov[] = []
    const klar = () => {
      if (stycke.length > 1) {
        const y0 = Math.min(...stycke.map((b) => b.y0 ?? Infinity)), y1 = Math.min(...stycke.map((b) => b.y1 ?? Infinity))
        rad(band, glesa(stycke.map((b): Pt => [b.x, b.z]), 0.15), 'grans', { ...(y0 < Infinity ? { y0 } : {}), ...(y1 < Infinity ? { y1 } : {}) })
      }
      stycke = []
    }
    const forst = prov.findIndex((p) => p.hur === 'band'), hojdbyte = (a: Prov, b: Prov) => (a.y0 === undefined) !== (b.y0 === undefined) || (a.y1 === undefined) !== (b.y1 === undefined)
    let vikta = 0, vagg = false // vägg: det som stod senast var något annat än bandet
    for (let m = 0; m <= M && forst >= 0; m++) {
      const p = prov[(forst + m) % M], f = stycke[stycke.length - 1]
      if (p.hur === 'band') {
        // Byter bandet höjd blir det ett nytt stycke, som börjar där det gamla slutar
        if (f && hojdbyte(f, p)) { stycke.push({ ...p, y0: f.y0, y1: f.y1 }); klar(); stycke.push({ ...f, y0: p.y0, y1: p.y1 }) }
        stycke.push(p)
        vikta = 0
        vagg = false
      } else if (p.hur === 'oppet') { if (vagg) stycke = []; klar(); vagg = false } else if (p.hur === 'vagg') {
        if (!vagg && f) {
          // En lucka mellan två häckar eller murar, som vid en uppfart: rakt över, annars blir den en ficka där nosen fastnar
          const a = stycke[0]
          if (a.hur === 'vagg' && Math.hypot(p.x - a.x, p.z - a.z) < FICKA && !stycke.some((q) => q.y0 !== undefined || q.y1 !== undefined)) stycke = [a]
          stycke.push(p)
          klar()
        }
        stycke = [p]
        vagg = true
      } else if (++vikta * PROV > 24) klar()
    }
    klar()
  }

  // --- Spelets egna hinder ------------------------------------------------------------------------------------------------------
  const halm: Vagg[] = [], los: { slag: Losdel['slag']; s: number; sida: number; bara?: Lage }[] = [...(r.losa ?? [])]
  for (const h of r.halm ?? []) rad(halm, h.map(([s, sida]) => pt(s, sida)), 'halm')
  const delningar = (r.delningar ?? []).map((d) => ({ s0: d.fran, s1: d.till, sida: d.sida }))
  for (const d of delningar) {
    if (!(d.s0 >= 0 && d.s0 < d.s1 && d.s1 <= L)) throw fel(`delningen från ${d.s0} till ${d.s1} ska ligga mellan 0 och ${Math.round(L)}, med den minsta sträckan först`)
    for (let s = d.s0; s <= d.s1; s++) if (bredd(s) < DELBAR) throw fel(`vägen är för smal för en delning vid ${Math.round(s)}: ${bredd(s).toFixed(1)} m från mitten till kanten, och ${DELBAR} behövs`)
    const m = Math.max(1, Math.round((d.s1 - d.s0) / 3))
    rad(halm, Array.from({ length: m + 1 }, (_, i) => pt(d.s0 + ((d.s1 - d.s0) * i) / m, 0)), 'halm')
    for (const f of [-4.5, -2.8, -1.3]) los.push({ slag: 'kon', s: d.s0 + f, sida: 0 })
  }
  for (const d of r.slalom ?? []) {
    const b = bredd(d.s)
    rad(halm, [pt(d.s - 1.4, d.sida * (b + 0.35)), pt(d.s, d.sida * ((d.fri ?? 3.2) - b))], 'halm')
    los.push({ slag: 'kon', s: d.s - 4.5, sida: d.sida * (b - 0.55) }, { slag: 'kon', s: d.s - 2.6, sida: d.sida * 0.5 * (b - 0.4) })
  }
  vaggar = [...vaggar, ...band, ...halm]
  const skylt = (s: number, sida: number) => { const [x, z] = pt(s, sida), i = bit(linjen, s); stolpar.push({ x, z, r: 0.2, slag: 'skylt', ...(punkter[i].y === undefined ? {} : { y0: hojder[i] - 0.5, y1: hojder[i] + 1.6 }) }); return { x, z } }
  for (const q of r.skyltar ?? []) skylt(q.s, q.sida)
  const sigge: Siggeplats[] = oppen ? [] : (r.sigge ?? []).map((o) => ({ ...o, s: varv(o.s) })).sort((a, b) => a.s - b.s).map(({ skylt: [s, sida], ...o }) => {
    if (iHopp(o.s, LANDAR) || hopp.some((h) => mellan(o.s, h.sats, h.fot))) throw fel(`Sigge kan inte sitta vid ${o.s}, där tar man sats eller landar`)
    return { ...o, hem: [o.hem[0], o.hem[1]] as const, skylt: skylt(s, sida) }
  })
  const bage = [-1, 1].map((at) => pt(0, at * (bredd(0) + 0.55))) as [Pt, Pt]
  for (const [x, z] of bage) stolpar.push({ x, z, r: 0.2, slag: 'annat' })

  // --- Körbanans kanter: det bredaste fria stycket tvärs över -----------------------------------------------------------------------
  const nara = krockrutor(vaggar, stolpar, NAT), delad = (s: number) => delningar.find((d) => mellan(s, d.s0 - 6, d.s1 + 3))
  const fritt = (x: number, z: number, y: number, r: number, mitt: boolean) => {
    const q = nara(x, z, r)
    for (const w of q.vaggar) if (!(mitt && w.slag === 'halm') && !(w.y1 !== undefined && y >= w.y1) && !(w.y0 !== undefined && y + HOG <= w.y0) && avst(x, z, w.a[0], w.a[1], w.b[0], w.b[1]) < r + (w.tjock ?? TJOCK[w.slag])) return false
    for (const o of q.stolpar) if (!(o.y1 !== undefined && y >= o.y1) && !(o.y0 !== undefined && y + HOG <= o.y0) && Math.hypot(o.x - x, o.z - z) < r + o.r) return false
    return true
  }
  {
    const P = { x: 0, z: 0, rikt: 0 }, W = Math.ceil(Math.max(...halv) / 0.2), T = 2 * W + 1, sparrat = new Uint8Array(4 * n * T)
    for (let i = 0; i < 4 * n; i++) {
      const s = (i * ds) / 4, c = Math.cos(punkt(s, 0, P).rikt), z = Math.sin(P.rikt), b = bredd(s), y = profil(s), d0 = delad(s)
      const h = iHopp(s), smal = h ? ramper[h.ramp].bredd / 2 - 0.3 : 99
      for (let j = 0; j < T; j++) { const d = (j - W) * 0.2; sparrat[i * T + j] = Math.abs(d) <= Math.min(b, smal) + 0.01 && (h && iLuften(s) ? true : fritt(P.x + c * d, P.z - z * d, y, 0.5, !!d0 && Math.abs(d) < 1.6)) ? 0 : 1 }
    }
    punkter.forEach((p, i) => {
      let bast = [W, W], fran = -1
      for (let j = 0; j <= T; j++) {
        let fri = j < T
        for (let q = -3; fri && q <= 3; q++) if (sparrat[((i * 4 + q + 4 * n) % (4 * n)) * T + j]) fri = false
        if (fri) { if (fran < 0) fran = j } else if (fran >= 0) { if (j - 1 - fran > bast[1] - bast[0]) bast = [fran, j - 1]; fran = -1 }
      }
      p.vanster = (W - bast[0]) * 0.2
      p.hoger = (bast[1] - W) * 0.2
      if (p.vanster + p.hoger < 1) throw fel(`vägen är stängd vid ${Math.round(p.s)} (${p.x.toFixed(1)}, ${p.z.toFixed(1)}): bara ${(p.vanster + p.hoger).toFixed(1)} m fritt`)
    })
  }
  bastaSpar(punkter, GREPP * greppPa('dag'), (s) => (delad(s)?.sida === -1 ? -1.35 : 9), (s) => (delad(s)?.sida === 1 ? 1.35 : -9))

  // --- Underlaget -----------------------------------------------------------------------------------------------------------------------
  const mark = new Uint8Array(NX * NZ), nadd = new Uint8Array(NX * NZ), iX = (x: number) => klamp(Math.floor((x - X0) / RUTA), 0, NX - 1), iZ = (z: number) => klamp(Math.floor((z - Z0) / RUTA), 0, NZ - 1)
  const lada = (a0: number, a1: number, b0: number, b1: number, f: (c: number, x: number, z: number) => void) => {
    for (let j = iZ(b0), b = iZ(b1); j <= b; j++) for (let i = iX(a0), e = iX(a1); i <= e; i++) f(j * NX + i, X0 + (i + 0.5) * RUTA, Z0 + (j + 0.5) * RUTA)
  }
  const mala = (p: readonly (readonly number[])[], slag: number) => { const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); lada(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), (c, x, z) => { if (inne(x, z, p)) mark[c] = slag }) }
  if (!r.utanVarlden) {
    for (const p of punkter) lada(p.x - storst - 2, p.x + storst + 2, p.z - storst - 2, p.z + storst + 2, (c, x, z) => { if (!nadd[c]) { nadd[c] = 1; if (avstVag(...till66(x, z)) <= 0) mark[c] = 1 } })
    malaTomter(mala)
  }
  for (const y of omg.ytor ?? []) mala(y.poly, SLAG.indexOf(y.yta))
  // Banan själv sist, och där två stycken möts gäller det hårdaste
  const ytan = (s: number) => { let u: Underlag = 'asfalt'; for (const q of r.strackor ?? []) if (q.yta && mellan(s, q.fran, q.till)) u = q.yta; return SLAG.indexOf(u) }
  nadd.fill(0)
  for (let i = 0; i < n; i++) {
    const a = punkter[i], b = punkter[(i + 1) % n], w = Math.max(halv[i], halv[(i + 1) % n]), slag = ytan(a.s + ds / 2), luft = iLuften(a.s + ds / 2)
    if (!luft) lada(Math.min(a.x, b.x) - w, Math.max(a.x, b.x) + w, Math.min(a.z, b.z) - w, Math.max(a.z, b.z) + w, (c, x, z) => { if (nadd[c] !== 1 && avst(x, z, a.x, a.z, b.x, b.z) <= w) { mark[c] = slag; nadd[c] = slag } })
  }
  /** 0 på hårt underlag, 1 ute på gräset, mjukt däremellan. */
  const ojamn = new Uint8Array(NX * NZ)
  for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const c = j * NX + i; if (!mark[c] && !mark[c - 1] && !mark[c + 1] && !mark[c - NX] && !mark[c + NX] && !mark[c - NX - 1] && !mark[c - NX + 1] && !mark[c + NX - 1] && !mark[c + NX + 1]) ojamn[c] = 1 }
  const hojd: Bana['hojd'] = (x, z, y) => {
    if (y !== undefined && dack.length) { const d = under(x, z, y); if (d) return d.golv(x, z) }
    const g = grund(x, z), u = (x - X0) / RUTA - 0.5, v = (z - Z0) / RUTA - 0.5, i = Math.floor(u), j = Math.floor(v)
    if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) return g
    const a = u - i, b = v - j, c = j * NX + i, o = (ojamn[c] * (1 - a) + ojamn[c + 1] * a) * (1 - b) + (ojamn[c + NX] * (1 - a) + ojamn[c + NX + 1] * a) * b
    return o === 0 ? g : g + o * gupp(x, z)
  }

  // --- Saker på banan ------------------------------------------------------------------------------------------------------------------------
  const start = Array.from({ length: 6 }, (_, i) => { const s = varv(-2.4 - i * 1.9), d = Math.min(1.35, bredd(s) - 1.2); return { ...punkt(s, i % 2 ? d : -d), s, sida: i % 2 ? d : -d } })
  const paket: Paketplats[] = (r.paket ?? []).flatMap((q) => q.sidor.map((sida) => ({ s: varv(q.s), sida }))).map(({ s, sida }, id) => { const [x, z] = pt(s, sida); return { id, x, z, s, sida } })
  const turbo: Turboplatta[] = (r.turbo ?? []).map((t) => ({ ...punkt(t.s, t.sida), bredd: 1.7, langd: 2.4, s: varv(t.s), sida: t.sida }))
  const losa: Losdel[] = []
  for (const q of los) {
    const [x, z] = pt(q.s, q.sida), i = bit(linjen, q.s), y = punkter[i].y
    if ((q.bara && q.bara !== arstid) || hoppVid({ ...linjen, hopp }, q.s) || !fritt(x, z, y ?? grund(x, z), 0.1, false)) continue
    losa.push({ id: losa.length, x, z, rikt: ((losa.length * 2.4) % 6.28) - 3.14, slag: q.slag, ...(q.bara ? { bara: q.bara } : {}), ...(y === undefined ? {} : { y }) })
  }
  const vid = (p: { s?: number; sida?: number }) => `vid ${Math.round(p.s! * 10) / 10}, ${Math.round(p.sida! * 10) / 10}`
  for (const [vad, lista] of [['startrutan', start], ['paketet', paket], ['turboplattan', turbo]] as const) for (const p of lista) {
    if (iHopp(p.s!)) throw fel(`${vad} ${vid(p)} ligger i ett stort hopp`)
    if (!fritt(p.x, p.z, profil(p.s!), KROPP - 0.1, false)) throw fel(`${vad} ${vid(p)} sitter i något som står där`)
  }

  if (r.genvag && !ramper[r.genvag.ramp]) throw fel(`genvägen går över ramp ${r.genvag.ramp}, men det finns bara ${ramper.length}`)

  return {
    id: r.id, regler: BANOR[r.id].regler(L), korsar, bredast: Math.max(...halv), dack, hopp, delningar, genvag: r.genvag ?? null, siggefri: r.siggefri === undefined ? null : varv(r.siggefri), bage,
    langd: L, punkter, start, vaggar, stolpar, losa, ramper, turbo, paket, gomda: oppen ? r.gomda ?? [] : [], sigge, narmast, punkt, hojd, profil, nara,
    tak: (x, z, y) => (dack.length ? under(x, z, y)?.tak ?? Infinity : Infinity),
    underlag: (x, z, y) => {
      if (y !== undefined && dack.length && under(x, z, y)) return 'asfalt'
      const i = Math.floor((x - X0) / RUTA), j = Math.floor((z - Z0) / RUTA)
      return i < 0 || j < 0 || i >= NX || j >= NZ ? 'gras' : SLAG[mark[j * NX + i]]
    }
  }
}
