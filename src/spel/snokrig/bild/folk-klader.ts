/**
 * Lagens kläder i snöbollskriget. Kroppen, händerna och ansiktet är gatans (varld/liv/manniska), och varje figur väljer delar och färger ur ett delat snitt
 * precis som de som firar nyår (varld/liv/firare/garderob.ts). Här finns bara det som är krigets eget: stora tofsen, luvan uppe, flätan, den rutiga halsduken,
 * och på sommaren kort ärm, bara ben, strumpor och gympaskor. Påhittade figurer allihop.
 */
import { Vector3, type BufferGeometry } from 'three/webgpu'
import { HUVUD, natFor, type Grund, type Niva, type Snitt, type Utseende } from '../../../varld/liv/firare/garderob'
import { abs, Bygge, cos, fast, kurva, lin, max, mjuk, PI, sin, sqrt, TAU, TYP, varvbrus, type Farg, type P3, type Stil, type Vikt } from '../../../varld/liv/manniska/form'
import { ARMSTEG, B, BENSTEG, byggManniska, ca, HAKA, lad, LED, ny, OVERARM, sa, slat, stick, vav, type Garderob, type Tathet, type Verkstad } from '../../../varld/liv/manniska/kropp'
import type { Lage } from '../../../varld/typer'
import type { FigurId, LagId } from '../typer'

/** Plaggens nummer, samma som FACK i garderob.ts. Festhattens plats är ledig här och blir den rutiga halsdukens andra färg. */
const FACK = { jacka: 1, byxa: 2, mossa: 3, tofs: 4, halsduk: 5, handske: 6, kanga: 7, har: 8, hud: 9, ruta: 10 } as const
const g = 0.5, i = (s: Stil, f: keyof typeof FACK): Stil => ({ ...s, fack: FACK[f] }), mal = (s: Stil, k: number): Stil => ({ ...s, farg: [s.farg[0] * k, s.farg[1] * k, s.farg[2] * k] })
const HUD: Stil = i({ farg: [g, g, g], ra: 0.52, typ: TYP.hud, veck: 0 }, 'hud'), HAR: Stil = i({ farg: [g, g, g], ra: 0.7, typ: TYP.pals }, 'har'), LUDD: Stil = i({ farg: [g, g, g], ra: 0.95, typ: TYP.pals }, 'tofs')
const MORK: Farg = [0.014, 0.014, 0.017]
const pa = fast(B.huvud, 1)

const bas = (o: Partial<Garderob>): Garderob => ({
  langd: 1.78, tjock: 1, jacka: i(ny(g, g, g), 'jacka'), tack: true, huva: true, detalj: slat(0.03, 0.03, 0.034, 0.6), reflex: false, byxa: i(vav(g, g, g, 0.6), 'byxa'), benreflex: false,
  mossa: 'tofs', mossfarg: i(stick(g, g, g), 'mossa'), mossdetalj: i(stick(g, g, g), 'tofs'), halsduk: i(stick(g, g, g), 'halsduk'), upp: 0, handske: i(stick(g, g, g), 'handske'), kanga: i(lad(g, g, g), 'kanga'), har: [g, g, g], hud: HUD, mugg: true, ben: true, mer: tillbehor(false), ...o
})
type Plagg = 'krigjacka' | 'krigoverall' | 'krigsommar'
const SNITT: Record<Plagg, () => Garderob> = {
  krigjacka: () => bas({}),
  // Lite för stor och med reflexer, som man har när man är ute hela dagen
  krigoverall: () => bas({ jacka: i(ny(g, g, g, 0.7, 0.5), 'jacka'), tack: false, tjock: 1.06, byxa: i(ny(g, g, g, 0.8, 0.5), 'byxa'), benreflex: true, detalj: slat(0.2, 0.2, 0.21, 0.6) }),
  krigsommar: () => bas({ jacka: i(vav(g, g, g, 0.55), 'jacka'), tack: false, huva: false, skjorta: true, ledig: true, tjock: 0.9, mossa: 'keps', mossfarg: i(vav(g, g, g, 0.3), 'mossa'), mossdetalj: i(vav(g, g, g, 0.3), 'mossa'), halsduk: undefined, handske: HUD, kanga: i(lad(g, g, g, 0.7), 'kanga'), mer: tillbehor(true) })
}

// Vem som har vad -------------------------------------------------------------------------------------------

const ROD: Farg = [0.56, 0.035, 0.04], BLA: Farg = [0.03, 0.13, 0.5]
/** Lagens färger: jackan, mössan och flaggan. */
export const LAGFARG: readonly [Farg, Farg] = [ROD, BLA]
const svart: Farg = [0.03, 0.032, 0.038], brun: Farg = [0.1, 0.055, 0.03], vit: Farg = [0.62, 0.6, 0.56]
/** Mått mot gatans 1,78 meter, bredden och huvudets storlek. Alla är ungefär 1,75: den som är längre får ingen nytta av det i spelet. */
export const KROPP: Record<FigurId, { skala: number; bred: number; huvud: P3 }> = {
  tofsen: { skala: 0.98, bred: 1, huvud: HUVUD.jacka },
  luvan: { skala: 0.935, bred: 1.02, huvud: [1.07, 1.03, 1.05] },
  flatan: { skala: 0.955, bred: 0.94, huvud: [1.02, 1.01, 1.02] },
  rutan: { skala: 1, bred: 1.04, huvud: HUVUD.jacka }
}
/** Samma figur kan finnas i båda lagen: då är det inte samma person. Hud och hår, röda först. */
const PERSON: Record<FigurId, readonly [{ hud: Farg; har: Farg }, { hud: Farg; har: Farg }]> = {
  tofsen: [{ hud: [0.6, 0.37, 0.27], har: [0.1, 0.055, 0.03] }, { hud: [0.36, 0.2, 0.13], har: [0.03, 0.022, 0.018] }],
  luvan: [{ hud: [0.5, 0.29, 0.19], har: [0.05, 0.03, 0.02] }, { hud: [0.63, 0.4, 0.3], har: [0.4, 0.24, 0.1] }],
  flatan: [{ hud: [0.64, 0.41, 0.31], har: [0.44, 0.27, 0.11] }, { hud: [0.55, 0.33, 0.23], har: [0.07, 0.035, 0.02] }],
  rutan: [{ hud: [0.42, 0.24, 0.16], har: [0.03, 0.022, 0.018] }, { hud: [0.6, 0.38, 0.28], har: [0.28, 0.1, 0.035] }]
}
const VINTER: Record<FigurId, { snitt: Plagg; delar: string[] }> = {
  tofsen: { snitt: 'krigjacka', delar: ['mossa', 'stortofs', 'halsduk', 'huva'] },
  luvan: { snitt: 'krigoverall', delar: ['mossa', 'luva'] },
  flatan: { snitt: 'krigjacka', delar: ['mossa', 'tofs', 'halsduk', 'flata'] },
  rutan: { snitt: 'krigjacka', delar: ['mossa', 'tofs', 'rutring', 'ruttamp'] }
}
const SOMMAR: Record<FigurId, { delar: string[]; byxa: Farg }> = {
  tofsen: { delar: ['mossa', 'hartofs', 'kortben'], byxa: [0.05, 0.055, 0.07] },
  luvan: { delar: ['mossa', 'luva', 'kortben'], byxa: [0.3, 0.25, 0.17] },
  flatan: { delar: ['mossa', 'flata', 'kortben'], byxa: [0.07, 0.11, 0.2] },
  rutan: { delar: ['mossa', 'rutring', 'langben'], byxa: [0.045, 0.075, 0.16] }
}
function utseende(f: FigurId, lag: LagId, arstid: Lage): Utseende {
  const c = LAGFARG[lag], { hud, har } = PERSON[f][lag], { bred } = KROPP[f], jul = arstid === 'jul', s = jul ? VINTER[f].snitt : 'krigsommar', dov = (k: number): Farg => [c[0] * k + 0.02, c[1] * k + 0.02, c[2] * k + 0.02]
  const farg = jul
    ? { jacka: c, byxa: s === 'krigoverall' ? dov(0.42) : f === 'flatan' ? ([0.045, 0.055, 0.1] as Farg) : svart, mossa: c, tofs: vit, halsduk: vit, handske: svart, kanga: f === 'luvan' ? svart : brun, har, hud, hatt: dov(0.5) }
    : { jacka: c, byxa: SOMMAR[f].byxa, mossa: dov(0.8), tofs: [0.7, 0.69, 0.66] as Farg, halsduk: vit, handske: hud, kanga: f === 'luvan' ? svart : ([0.66, 0.65, 0.62] as Farg), har, hud, hatt: dov(0.5) }
  // Snitten och delarna har egna namn: näten ligger redan i `grunder` när natFor letar, se nedan
  return { snitt: s as unknown as Snitt, bred, delar: (jul ? [...VINTER[f].delar, 'mugg'] : [...SOMMAR[f].delar, 'armar', 'strumpor', 'mugg']) as unknown as Utseende['delar'], farg }
}

/** Snitten som redan är byggda. Töms när alla har sitt nät. */
export type Garderoben = Map<string, Grund>
export const nyGarderob = (): Garderoben => new Map()
/** Figurens nät i lagets färger. Det första i varje snitt tar längst tid, resten färgas bara om. */
export function kladd(f: FigurId, lag: LagId, arstid: Lage, niva: Niva, grunder: Garderoben): BufferGeometry {
  const u = utseende(f, lag, arstid), s = u.snitt as unknown as Plagg
  if (!grunder.has(s + niva)) {
    const b = byggManniska(SNITT[s](), niva)
    if (s === 'krigsommar') klipp(b); else kanten(b)
    grunder.set(s + niva, { geo: b.geometri(), fack: Uint8Array.from(b.k), delar: b.delar.map((d, j) => ({ namn: d.namn, fran: d.fran, till: b.delar[j + 1]?.fran ?? b.i.length })) })
  }
  return natFor(u, niva, grunder)
}

// Krigets egna delar ------------------------------------------------------------------------------------------

/** Ett klot med lugg: tofsen på mössan och håret i en tofs bak på huvudet. */
function klot(b: Bygge, T: Tathet, c: P3, r0: number, stil: Stil, lugg = 0.14) {
  b.rut({ yta: (a, v, ut) => { const q = a * TAU, l = v * PI, r = r0 * (1 + (T.smatt ? lugg * varvbrus(q, 5, 0, v * 9, 3) + (T.fin ? 0.06 * varvbrus(q, 11, 0, v * 21, 7) : 0) : 0)); ut.set(c[0] + sin(q) * sin(l) * r, c[1] - cos(l) * r * 0.94, c[2] + cos(q) * sin(l) * r) }, a: T.fin ? 18 : T.smatt ? 14 : 6, v: T.fin ? 12 : T.smatt ? 9 : 4, stil: (_, a, v) => mal(stil, 0.9 + 0.2 * varvbrus(a * TAU, 7, 0, v * 13, 5)), vikt: pa, matt: [0.35, 0.18], ao: (_, v) => lin(0.6, 1, mjuk(0, 0.4, v)) })
}
/** En yta i rutor med skarpa kanter: varje ruta är en egen lapp. */
function rutig(b: Bygge, yta: (a: number, v: number, ut: Vector3) => void, na: number, nv: number, tat: number, vikt: Vikt, matt: [number, number], vand = false, ao?: (a: number, v: number) => number) {
  const ljus = i(stick(g, g, g), 'halsduk'), mork = i(stick(g, g, g), 'ruta')
  for (let j = 0; j < nv; j++) for (let k = 0; k < na; k++) b.rut({ yta: (a, v, ut) => yta((k + a) / na, (j + v) / nv, ut), a: tat, v: tat, stil: (j + k) % 2 ? ljus : mork, vikt, matt: [matt[0] / na, matt[1] / nv], oppen: true, vand, ao: ao && ((a, v) => ao((k + a) / na, (j + v) / nv)) })
}

function tillbehor(sommar: boolean) {
  return (b: Bygge, V: Verkstad) => {
    const { T, G, jyta } = V, p = new Vector3(), fin = T.fin
    b.del('stortofs')
    if (!sommar) klot(b, T, [HAKA[0], HAKA[1] + 0.235 + 0.072, HAKA[2] - 0.008], 0.066, LUDD)
    b.del('hartofs') // på sommaren är det håret som är den stora tofsen, samlat bak på huvudet
    if (sommar) { klot(b, T, [HAKA[0], HAKA[1] + 0.165, HAKA[2] - 0.168], 0.082, HAR, 0.24); if (T.smatt) b.snore((v) => [sin(v * TAU) * 0.034, HAKA[1] + 0.158 + cos(v * TAU) * 0.034, HAKA[2] - 0.108], () => 0.009, 5, 9, i(vav(g, g, g), 'tofs'), pa, { upp: [0, 0, 1], langd: 0.2 }) }

    // Luvan uppe: en säck runt huvudet med öppningen framåt, lite luft bak och en ludden kant. På sommaren är det tröjans: tunn, tätt runt kepsen och kinderna
    b.del('luva')
    {
      const C: P3 = [HAKA[0], HAKA[1] + 0.11, HAKA[2] - 0.004], e0 = sommar ? 1.08 : 0.9, [B0, H0, N0, D0] = sommar ? [0.1, 0.142, 0.176, 0.138] : [0.126, 0.164, 0.17, 0.166], hv: Vikt = (q, bi, w) => { const t = mjuk(HAKA[1] + 0.07, HAKA[1] - 0.05, q.y); bi[0] = B.huvud; w[0] = 1 - 0.85 * t; bi[1] = B.hals; w[1] = 0.45 * t; bi[2] = B.brost; w[2] = 0.4 * t; bi[3] = 0; w[3] = 0 }
      const sack = (a: number, v: number, ut: Vector3, ex = 0) => {
        const q = a * TAU, e = lin(e0, PI, v), se = sin(e), ce = cos(e), upp = cos(q), sid = sommar && upp < 0 ? Math.sign(sin(q)) * abs(sin(q)) ** lin(1, 0.5, -upp) : sin(q), vk = fin ? 0.006 * varvbrus(q, 4, 0, v * 7, 9) * mjuk(0, 0.2, v) : 0, R = 1 + ex + vk * 8
        // Spetsen bak hänger lite, och nertill går den ihop med kragen: tröjans är bred där och vilar mot den
        return ut.set(C[0] + sid * se * B0 * R, C[1] + upp * se * (upp > 0 ? H0 : N0) * R - 0.02 * mjuk(0.45, 0.9, v), C[2] + ce * (ce > 0 ? 0.125 : D0) * R)
      }
      b.rut({ yta: (a, v, ut) => { sack(a, v, ut) }, a: T.runt + 2, v: fin ? 12 : T.smatt ? 7 : 4, stil: G.jacka, vikt: hv, matt: [0.8, 0.36] })
      if (T.smatt) b.rut({ yta: (a, v, ut) => { sack(a, v * (sommar ? 0.8 : 0.4), ut, -0.05) }, a: T.runt, v: sommar ? 5 : 3, stil: sommar ? mal(G.jacka, 0.7) : { ...G.jacka, farg: MORK, fack: 0 }, vikt: hv, matt: [0.8, 0.2], vand: true, ao: sommar ? 0.8 : 0.5 })
      if (fin) b.snore((v) => { sack(0, lin(0.02, 0.97, v), p, 0.006); return [p.x, p.y, p.z] }, () => 0.0035, 4, 14, mal(G.jacka, 0.6), hv, { langd: 0.3, upp: [1, 0, 0] }) // sömmen över hjässan
      const kant = sommar ? i(vav(g, g, g, 0.2), 'jacka') : LUDD
      b.snore((v) => { sack(v, 0, p); return [p.x, p.y, p.z] }, (v) => (sommar ? 0.008 : 0.0175 * (1 + (fin ? 0.16 * varvbrus(v * TAU, 13, 0, 0, 4) : 0))), T.liten + 2, fin ? 34 : T.smatt ? 18 : 10, kant, hv, { upp: [0, 0, 1], langd: 0.7 })
    }

    // Flätan: tre slingor som går om varandra, från nacken över halsduken och ner på ryggen
    b.del('flata')
    {
      const z = kurva(1.16, -0.172, 1.3, -0.186, 1.42, -0.184, 1.5, sommar ? -0.15 : -0.182, 1.555, sommar ? -0.135 : -0.152, 1.6, -0.108), y0 = 1.6, y1 = sommar ? 1.2 : 1.17
      const hv: Vikt = (q, bi, w) => { const t = mjuk(1.57, 1.44, q.y), s = 0.55 * mjuk(1.42, 1.2, q.y); bi[0] = B.huvud; w[0] = 1 - t; bi[1] = B.hals; w[1] = 0.3 * t * (1 - s); bi[2] = B.brost; w[2] = 0.7 * t * (1 - s); bi[3] = B.huva; w[3] = t * s }
      const tjock = (v: number) => lin(0.0235, 0.0145, v) * mjuk(-0.12, 0.08, v), n = T.smatt ? 3 : 1, varv = 3.1
      for (let k = 0; k < n; k++) b.snore((v) => { const y = lin(y0, y1 + 0.05, v), t = v * varv * TAU + (k * TAU) / 3, bredd = n > 1 ? lin(1, 0.66, v) : 0; return [0.021 * sin(t) * bredd, y, z(y) + 0.012 * sin(t * 2) * bredd - 0.004] }, (v) => tjock(v) * (n > 1 ? 1 : 1.75), T.liten, fin ? 30 : T.smatt ? 14 : 5, (_, a) => mal(HAR, 0.84 + 0.22 * sin(a * TAU * 3) ** 2), hv, { langd: 0.46, upp: [0, 0, 1] })
      const s0 = z(y1 + 0.05) - 0.004
      b.snore((v) => [0, lin(y1 + 0.064, y1 + 0.036, v), s0], () => 0.0215, T.liten + 1, 2, i(vav(g, g, g), 'tofs'), hv, { lock: true, upp: [0, 0, 1], langd: 0.03 })
      b.snore((v) => [0, lin(y1 + 0.045, y1 - 0.045, v), s0 - 0.01 * v], (v) => lin(0.016, 0.024, sin(v * 2.4)) * sqrt(max(0.02, 1 - v * v)), T.liten + 1, T.smatt ? 5 : 2, HAR, hv, { upp: [0, 0, 1], langd: 0.09 })
    }

    // Den rutiga halsduken: två varv, en ände fram och en lång bak, så att den syns åt alla håll
    b.del('rutring')
    for (const [y, r, tj, lut] of sommar ? [[1.487, 0.088, 0.02, 0.012]] : T.smatt ? [[1.494, 0.097, 0.034, 0.02], [1.535, 0.086, 0.029, -0.022]] : [[1.515, 0.094, 0.04, 0]]) {
      const hv: Vikt = (q, bi, w) => { const t = mjuk(1.47, 1.55, q.y); fast(B.brost, 0.62 * (1 - t), B.hals, 0.38 + 0.42 * t, B.huvud, 0.2 * t)(q, bi, w) }
      rutig(b, (a, v, ut) => { const q = v * TAU, al = -a * TAU, R = tj * (1 + (fin ? 0.1 * varvbrus(q, 4, 0, a * 3, 6) : 0)), u = r + cos(al) * R; ut.set(sin(q) * u, y + lut * sin(q) - 0.014 * cos(q) + sin(al) * R * 1.35, cos(q) * u * 1.08 - 0.012) }, T.smatt ? 5 : 3, T.smatt ? 14 : 8, fin ? 2 : 1, hv, [TAU * tj, TAU * r], false, (a) => lin(0.66, 1, mjuk(-0.6, 0.4, cos(a * TAU))))
    }
    b.del('ruttamp')
    if (!sommar) for (const bak of [false, true]) {
      const mitt = bak ? PI + 0.24 : 0.42, bredd = bak ? 0.86 : 0.66, w0 = 0.7, w1 = bak ? 0.27 : 0.35
      const hv: Vikt = (q, bi, w) => { const t = 0.7 * mjuk(1.42, 1.14, q.y); fast(B.brost, 1 - t, bak ? B.huva : B.halsduk, t)(q, bi, w) }
      rutig(b, (a, v, ut) => { jyta(mitt + (a - 0.5) * bredd * lin(0.8, 1, v) + 0.04 * sin(v * 5), lin(w0, w1, v), ut, 0.017 + 0.01 * cos((a - 0.5) * PI) + 0.022 * mjuk(0.22, 0, v) + 0.006 * sin(v * 9 + a * 2)) }, 3, bak ? 9 : 7, fin ? 2 : 1, hv, [bredd * 0.15, w0 - w1], true)
    }
    if (sommar) { armarna(b, V); benen(b, V) }
  }
}

/** Jackans nederkant mitt fram följer bägge låren i stället för bäckenet, annars hänger den som en spets mellan knäna på den som hukar. */
function kanten(b: Bygge) {
  const { p, k, b: ben, w, f } = b
  for (let n = 0; n < k.length; n++) {
    if (k[n] === FACK.jacka && f[n * 4] < 0.15 && p[n * 3 + 1] < 1) f[n * 4] = f[n * 4 + 1] = f[n * 4 + 2] = 0.46 // fodret syns mellan knäna: mörkt i jackans färg, inte svart
    const x = p[n * 3], y = p[n * 3 + 1], h = k[n] > FACK.jacka || y < 0.66 ? 0 : 0.9 * mjuk(0.98, 0.8, y) * mjuk(0.15, 0.05, abs(x))
    if (h < 0.01) continue
    const t = mjuk(0.97, 0.78, y), v = 0.25 + 0.5 * mjuk(-0.1, 0.1, x), o = n * 4, B0 = [B.back, B.lar, B.lar + BENSTEG, x >= 0 ? B.larH : B.larH + BENSTEG]
    let kvar = 0
    for (let j = 0; j < 4; j++) if (ben[o + j] === B0[3]) kvar += w[o + j]
    const back = (1 - kvar) * (1 - h), halv = kvar * (1 - h) + h * (1 - t), helt = h * t, sum = back + halv + helt
    const W = [back / sum, (helt / sum) * v, (helt / sum) * (1 - v), halv / sum]
    for (let j = 0; j < 4; j++) { ben[o + j] = B0[j]; w[o + j] = W[j] }
  }
}

// Sommaren ------------------------------------------------------------------------------------------------------

const KORT = 0.235, KNA = LED.kna[1], FALL = 0.575 //  ärmen slutar så långt från axeln, och byxbenen så högt över marken
/** Hur långt ut längs armen punkten ligger, och hur långt från armens mitt. */
const langsArm = (x: number, y: number, z: number): [number, number] => { const a = abs(x) - LED.axel[0], c = y - LED.axel[1], d = z - LED.axel[2], q = a * sa - c * ca; return [q, sqrt(max(0, a * a + c * c + d * d - q * q))] }
/** Som armens och benens vikter i kropp.ts, för det som ligger närmast huden. */
const armvikt = (s: number): Vikt => (p, b, w) => {
  const o = s > 0 ? 0 : ARMSTEG, q = (p.x * s - LED.axel[0]) * sa - (p.y - LED.axel[1]) * ca, e = q - OVERARM
  if (q < 0.17) { const t = mjuk(0.02, 0.17, q); b[0] = B.axel + o; w[0] = 1 - t; b[1] = B.over + o; w[1] = t; b[2] = b[3] = 0; w[2] = w[3] = 0; return }
  const u = max(0, mjuk(0.075, 0.005, -e) - mjuk(0.005, 0.075, e)), f = mjuk(-0.005, 0.075, e), h = mjuk(0.5, 0.56, q)
  b[0] = B.over + o; w[0] = max(0, 1 - u - f) * +(e < 0.02); b[1] = B.armbage + o; w[1] = u; b[2] = B.under + o; w[2] = f * (1 - h); b[3] = B.hand + o; w[3] = f * h
}
const benvikt = (s: number): Vikt => (p, b, w) => {
  const o = s > 0 ? 0 : BENSTEG, e = KNA - p.y, u = max(0, mjuk(0.095, 0.005, -e) - mjuk(0.005, 0.095, e)), f = mjuk(-0.005, 0.095, e), t = mjuk(0.15, 0.1, p.y)
  b[0] = B.lar + o; w[0] = max(0, 1 - u - f) * +(e < 0.02); b[1] = B.knaH + o; w[1] = u; b[2] = B.smal + o; w[2] = f * (1 - t); b[3] = B.fot + o; w[3] = f * t
}

/** Bara armar ur en kort, lite vid ärm. */
function armarna(b: Bygge, { T, G }: Verkstad) {
  b.del('armar')
  const ar = kurva(0.1, 0.05, 0.2, 0.047, 0.27, 0.041, 0.31, 0.0405, 0.36, 0.0425, 0.44, 0.036, 0.52, 0.0275, 0.56, 0.026)
  for (const s of [1, -1]) {
    const ror = (a: number, q: number, r: number, ut: Vector3) => { const k = a * TAU, c = cos(k) * r, e = sin(k) * r; return ut.set(LED.axel[0] * s + sa * s * q - ca * e, LED.axel[1] - ca * q - sa * s * e, LED.axel[2] + c) }, na = max(7, T.runt - 7), vikt = armvikt(s)
    b.rut({ yta: (a, v, ut) => { const q = lin(0.13, 0.56, v); ror(a, q, ar(q) * (1 + 0.06 * cos(a * TAU * 2) * mjuk(0.4, 0.52, q)), ut) }, a: na, v: T.fin ? 12 : T.smatt ? 7 : 3, stil: HUD, vikt, matt: [0.27, 0.43], ao: (_, v) => lin(0.62, 1, mjuk(0.2, 0.34, v)) })
    b.rut({ yta: (a, v, ut) => { const q = lin(0.12, KORT, v), k = a * TAU; ror(a, q, lin(0.056, 0.068, mjuk(0, 1, v)) + (T.fin ? 0.004 * varvbrus(k, 2.4, 0, v * 4, 3 + s) * v : 0), ut) }, a: na, v: T.fin ? 5 : 3, stil: G.jacka, vikt, matt: [0.4, 0.12] })
    b.rut({ yta: (a, v, ut) => { ror(a, KORT - 0.03 * v, lin(0.068, 0.052, v), ut) }, a: na, v: 1, stil: { ...G.jacka, farg: [0.3, 0.3, 0.3] }, vikt, matt: [0.4, 0.03], ao: 0.7 })
  }
}
/** Strumpor till alla, och bara ben till den som har shorts. Gympaskorna är kängorna utan skaft, se klipp. */
function benen(b: Bygge, { T, G }: Verkstad) {
  const H = LED.hoft, A = LED.ankel, r = kurva(0.1, 0.036, 0.15, 0.0345, 0.24, 0.043, 0.32, 0.0555, 0.39, 0.0545, 0.45, 0.047, 0.5, 0.0505, 0.54, 0.051, 0.62, 0.06, 0.7, 0.067), zm = kurva(0.1, 0, 0.3, -0.012, 0.4, -0.01, 0.5, 0.012, 0.58, 0.012, 0.7, 0.008), na = max(8, T.runt - 6)
  for (const del of ['strumpor', 'kortben']) { b.del(del); for (const s of [1, -1]) {
    const ring = (a: number, y: number, R: number, ut: Vector3) => { const q = a * TAU, k = (H[1] - y) / (H[1] - A[1]), c = cos(q); return ut.set(s * lin(H[0], A[0], k) - sin(q) * R, y, lin(H[2], A[2], k) + zm(y) + c * R * (1 + 0.05 * Math.exp(-(((y - 0.512) / 0.03) ** 2)) * mjuk(0.3, 1, c))) }, vikt = benvikt(s)
    if (del === 'strumpor') { b.rut({ yta: (a, v, ut) => { const y = lin(0.245, 0.09, v); ring(a, y, r(y) + 0.0045 + 0.002 * mjuk(0.12, 0, v), ut) }, a: na, v: T.fin ? 5 : 2, stil: i(stick(g, g, g), 'tofs'), vikt, matt: [0.27, 0.15] }); continue }
    b.rut({ yta: (a, v, ut) => { const y = lin(0.68, 0.1, v); ring(a, y, r(y), ut) }, a: na, v: T.fin ? 18 : T.smatt ? 10 : 5, stil: HUD, vikt, matt: [0.33, 0.58], ao: (_, v) => lin(0.5, 1, mjuk(0.1, 0.3, v)) })
    // Byxbenets nederdel, vidare än låret
    b.rut({ yta: (a, v, ut) => { const y = lin(0.68, FALL, v); ring(a, y, lin(0.074, 0.083, v) + (T.fin ? 0.004 * varvbrus(a * TAU, 2.6, 0, v * 3, 5 + s) * v : 0), ut) }, a: na, v: T.fin ? 4 : 2, stil: G.byxa, vikt, matt: [0.5, 0.1] })
    b.rut({ yta: (a, v, ut) => { ring(a, FALL + 0.04 * v, lin(0.083, 0.066, v), ut) }, a: na, v: 1, stil: { ...G.byxa, farg: [0.28, 0.28, 0.28] }, vikt, matt: [0.5, 0.03], ao: 0.7 })
  } }
}
/**
 * Klipper till skjortan och byxorna ur snittet: ärmarna under axeln, knäpningen nedanför bröstet och kängornas skaft tas bort, och byxbenen från knäna och ner blir en egen del ('langben'),
 * så att den som har shorts slipper dem.
 */
function klipp(b: Bygge) {
  const { p, k, i: alla } = b, delar = b.delar.map((d, j) => ({ namn: d.namn, fran: d.fran, till: b.delar[j + 1]?.fran ?? alla.length })), ut: number[] = [], lang: number[] = []
  /** 1 = bort, 2 = byxben, 0 = kvar. En triangel försvinner när alla tre hörnen säger samma sak. */
  const dom = (n: number) => {
    const x = p[n * 3], y = p[n * 3 + 1], z = p[n * 3 + 2], f = k[n]
    if (f === FACK.byxa) return y < 0.62 ? 2 : 0
    if (f === FACK.kanga) return y > 0.12 ? 1 : 0
    if (y > 0.98 && y < 1.3 && abs(x) < 0.021 && z > 0.05 && f <= FACK.jacka) return 1
    const [q, r] = langsArm(x, y, z)
    return y > 0.7 && ((q > 0.165 && r < 0.078 && f <= FACK.jacka) || (f === FACK.hud && q > 0.4 && q < 0.507 && r > 0.03 && r < 0.078)) ? 1 : 0
  }
  const nya: typeof b.delar = []
  for (const d of delar) {
    nya.push({ namn: d.namn, fran: ut.length })
    for (let j = d.fran; j < d.till; j += 3) {
      const t = [alla[j], alla[j + 1], alla[j + 2]], u = d.namn === 'kropp' ? t.map(dom) : [0], samma = u.every((v) => v === u[0]) ? u[0] : 0
      if (samma === 2) lang.push(...t); else if (!samma) ut.push(...t)
    }
  }
  nya.push({ namn: 'langben', fran: ut.length })
  for (const v of lang) ut.push(v)
  b.i = ut; b.delar.splice(0, b.delar.length, ...nya)
}
