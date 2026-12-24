/**
 * Festkläderna. Tre snitt (täckjacka, lång kappa och barnoverall) byggs en gång var med alla tillbehör: hår, festhattar, glitter, papperskrona, glas och
 * tomtebloss. Varje person väljer delar ur sitt snitt och får egna färger, men delar resten av nätet med de andra. Påhittade personer allihop.
 */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three/webgpu'
import { slump } from '../../slump'
import type { Kvalitet } from '../../typer'
import { abs, brus, brus2, Bygge, cos, exp, fast, klamp, kurva, lin, max, mjuk, PI, pow, sin, sqrt, TAU, TYP, type Farg, type P3, type Stil, type Vikt } from '../manniska/form'
import { B, BENSTEG, byggManniska, HAKA, lad, ny, REFLEX, skal, skalle, skallrund, SKYFFEL, slat, stick, vav, type Garderob, type Tathet, type Verkstad } from '../manniska/kropp'

export type Snitt = 'jacka' | 'kappa' | 'barn'
/** Vilket plagg en yta hör till. 0 behåller sin färg. */
const FACK = { fast: 0, jacka: 1, byxa: 2, mossa: 3, tofs: 4, halsduk: 5, handske: 6, kanga: 7, har: 8, hud: 9, hatt: 10 } as const
type Plagg = Exclude<keyof typeof FACK, 'fast'>
type Del = 'halsduk' | 'huva' | 'mossa' | 'tofs' | 'har' | 'langthar' | 'skagg' | 'glasogon' | 'hatt' | 'krona' | 'glitter' | 'glas' | 'mugg' | 'bloss' | 'lada'
export interface Utseende { snitt: Snitt; delar: readonly Del[]; farg: Record<Exclude<Plagg, 'hatt'>, Farg> & { hatt?: Farg }; /** Bredden mot snittets. */ bred: number }

const GRA = 0.5 // snitten byggs i mellangrått, sedan färgas varje plagg om
const i = (s: Stil, f: Plagg): Stil => ({ ...s, fack: FACK[f] }), g = GRA
const HUD: Stil = i({ farg: [g, g, g], ra: 0.52, typ: TYP.hud, veck: 0 }, 'hud'), HAR: Stil = i({ farg: [g, g, g], ra: 0.7, typ: TYP.pals }, 'har')
const bas = (o: Partial<Garderob>): Garderob => ({
  langd: 1.78, tjock: 1, jacka: i(ny(g, g, g), 'jacka'), tack: true, huva: true, detalj: slat(0.03, 0.03, 0.034, 0.6), reflex: false, byxa: i(vav(g, g, g, 0.6), 'byxa'), benreflex: false,
  mossa: 'tofs', mossfarg: i(stick(g, g, g), 'mossa'), mossdetalj: i(stick(g, g, g), 'tofs'), halsduk: i(stick(g, g, g), 'halsduk'), upp: 0, handske: i(stick(g, g, g), 'handske'), kanga: i(lad(g, g, g), 'kanga'), har: [g, g, g], hud: HUD, mugg: true, ben: true, ...o
})
const SNITT: Record<Snitt, Garderob> = {
  jacka: bas({ hud: { ...HUD, veck: 0.5 }, mer: tillbehor(false, true) }),
  kappa: bas({ jacka: i(vav(g, g, g, 0.35), 'jacka'), tack: false, huva: false, tjock: 0.9, handske: i(lad(g, g, g, 0.55), 'handske'), mer: tillbehor(true, false) }),
  // Overall: byxor och jacka i samma nylon, lite för stor, med reflexer
  barn: bas({ jacka: i(ny(g, g, g, 0.7, 0.5), 'jacka'), tack: false, huva: true, tjock: 1.1, byxa: i(ny(g, g, g, 0.8, 0.5), 'byxa'), benreflex: true, detalj: slat(0.2, 0.2, 0.21, 0.6), mer: tillbehor(false, false) })
}

/** Vilka de är: färger och tillbehör. Samma ordning som FOLK i festen.ts. */
const svart: Farg = [0.03, 0.032, 0.038], brunt: Farg = [0.1, 0.055, 0.03]
export const UTSEENDE: readonly Utseende[] = [
  { snitt: 'jacka', bred: 1, delar: ['mossa', 'halsduk', 'huva', 'glas', 'lada', 'bloss'], farg: { jacka: [0.035, 0.13, 0.16], byxa: svart, mossa: [0.5, 0.24, 0.04], tofs: svart, halsduk: [0.36, 0.34, 0.3], handske: [0.06, 0.045, 0.035], kanga: brunt, har: [0.08, 0.05, 0.03], hud: [0.6, 0.37, 0.27] } },
  { snitt: 'kappa', bred: 0.97, delar: ['har', 'langthar', 'hatt', 'halsduk', 'glas', 'bloss'], farg: { jacka: [0.56, 0.45, 0.31], byxa: svart, mossa: svart, tofs: svart, halsduk: [0.42, 0.03, 0.05], handske: [0.42, 0.03, 0.05], kanga: [0.05, 0.03, 0.022], har: [0.05, 0.027, 0.016], hud: [0.63, 0.4, 0.3], hatt: [0.75, 0.52, 0.1] } },
  { snitt: 'barn', bred: 1.06, delar: ['mossa', 'tofs', 'halsduk', 'huva', 'bloss'], farg: { jacka: [0.52, 0.045, 0.06], byxa: [0.52, 0.045, 0.06], mossa: [0.62, 0.58, 0.5], tofs: [0.62, 0.2, 0.26], halsduk: [0.62, 0.2, 0.26], handske: [0.05, 0.07, 0.2], kanga: [0.1, 0.05, 0.12], har: [0.36, 0.22, 0.09], hud: [0.68, 0.43, 0.33] } },
  { snitt: 'kappa', bred: 1.12, delar: ['mossa', 'skagg', 'glasogon', 'glitter', 'mugg', 'bloss'], farg: { jacka: [0.05, 0.055, 0.075], byxa: [0.06, 0.06, 0.065], mossa: [0.16, 0.17, 0.2], tofs: svart, halsduk: [0.3, 0.3, 0.32], handske: svart, kanga: svart, har: [0.42, 0.4, 0.37], hud: [0.62, 0.36, 0.27] } },
  { snitt: 'jacka', bred: 0.9, delar: ['mossa', 'tofs', 'langthar', 'halsduk', 'huva', 'glas', 'lada', 'bloss'], farg: { jacka: [0.55, 0.3, 0.035], byxa: [0.045, 0.06, 0.13], mossa: [0.05, 0.16, 0.17], tofs: [0.62, 0.6, 0.55], halsduk: [0.05, 0.16, 0.17], handske: [0.62, 0.6, 0.55], kanga: brunt, har: [0.4, 0.22, 0.08], hud: [0.65, 0.42, 0.32] } },
  { snitt: 'barn', bred: 0.98, delar: ['mossa', 'krona', 'halsduk', 'huva', 'bloss'], farg: { jacka: [0.05, 0.17, 0.42], byxa: [0.035, 0.05, 0.12], mossa: [0.5, 0.36, 0.05], tofs: svart, halsduk: [0.5, 0.36, 0.05], handske: [0.42, 0.05, 0.04], kanga: svart, har: [0.09, 0.055, 0.03], hud: [0.5, 0.29, 0.19] } },
  { snitt: 'kappa', bred: 1.08, delar: ['har', 'hatt', 'halsduk', 'glas', 'bloss'], farg: { jacka: [0.1, 0.1, 0.105], byxa: [0.03, 0.035, 0.06], mossa: svart, tofs: svart, halsduk: [0.3, 0.36, 0.42], handske: [0.045, 0.03, 0.022], kanga: [0.09, 0.045, 0.022], har: [0.03, 0.022, 0.018], hud: [0.36, 0.2, 0.13], hatt: [0.1, 0.2, 0.62] } },
  { snitt: 'kappa', bred: 0.94, delar: ['mossa', 'tofs', 'langthar', 'glitter', 'glas', 'bloss'], farg: { jacka: [0.3, 0.025, 0.07], byxa: svart, mossa: [0.66, 0.62, 0.56], tofs: [0.66, 0.62, 0.56], halsduk: [0.66, 0.62, 0.56], handske: [0.66, 0.62, 0.56], kanga: brunt, har: [0.52, 0.36, 0.17], hud: [0.67, 0.44, 0.34] } },
  { snitt: 'jacka', bred: 1.06, delar: ['mossa', 'halsduk', 'huva', 'glas', 'bloss'], farg: { jacka: [0.13, 0.15, 0.07], byxa: [0.05, 0.05, 0.055], mossa: [0.36, 0.05, 0.04], tofs: svart, halsduk: [0.4, 0.37, 0.3], handske: [0.09, 0.055, 0.03], kanga: brunt, har: [0.18, 0.1, 0.05], hud: [0.58, 0.36, 0.26] } }
]
/** Barn har större huvud mot kroppen, och runda kinder. */
export const HUVUD: Record<Snitt, P3> = { jacka: [1, 1, 1], kappa: [1, 1, 1], barn: [1.33, 1.18, 1.27] }

// Tillbehören ---------------------------------------------------------------------------------------------------------------------------------
const pa = fast(B.huvud, 1), BLANK: Stil = { ...REFLEX, veck: 0 }
const mal = (s: Stil, k: number): Stil => ({ ...s, farg: [s.farg[0] * k, s.farg[1] * k, s.farg[2] * k] })
/** Ett varv runt halsen som hänger ner på bröstet: bak ligger det mot kragen, fram följer det jackan. */
const hangsnore = (jyta: Verkstad['jyta'], ut: number) => { const p = new Vector3(); return (v: number): P3 => { const q = v * TAU - PI, c = cos(q), f = mjuk(-0.15, 0.3, c); jyta(klamp(q, -1.6, 1.6) * 0.74, 0.69 - 0.27 * pow(max(0, c), 1.5), p, ut); return [lin(sin(q) * 0.108, p.x, f), lin(1.478, p.y, f), lin(c * 0.1 - 0.012, p.z, f)] } }

function tillbehor(kjol: boolean, tarta: boolean) {
  return (b: Bygge, { G, T, jyta, jackvikt, langd }: Verkstad) => {
    const varv = T.runt
    if (kjol) { // Kappan: från höften ner till knäna, öppen en bit fram. Benen tar den med sig när man går
      b.del('kropp')
      const y0 = 0.475, h = 0.83 - y0, r = (a: number, v: number) => 0.006 + 0.036 * v + 0.018 * mjuk(0, 0.3, v) + (T.fin ? 0.011 * pow(v, 1.3) * sin(a * 5 + 1) + 0.006 * v * brus2(a * 2.2, v * 3, 5) : 0) - 0.02 * exp(-pow(a / 0.1, 2)) * v
      // Överst sitter den fast som jackan gör, så att skarven håller ihop när kroppen vrids
      const vikt: Vikt = (p, bi, w) => { const v = klamp((0.83 - p.y) / h), s = p.x >= 0 ? 0 : 1, lar = lin(0.69, 0.86, v) * lin(mjuk(0, 0.08, abs(p.x)), 1, mjuk(0, 0.3, v)), smal = 0.3 * mjuk(0.7, 1, v), m = 0.5 * mjuk(0.07, 0, abs(p.x)); bi[0] = B.back; w[0] = 1 - lar; bi[1] = B.lar + BENSTEG * s; w[1] = lar * (1 - m) * (1 - smal); bi[2] = B.lar + BENSTEG * (1 - s); w[2] = lar * m; bi[3] = B.smal + BENSTEG * s; w[3] = lar * (1 - m) * smal }
      const rad = (a: number, v: number, ut: Vector3, extra = 0) => { const q = a * TAU; jyta(q, 0.035, ut, r(a < 0.5 ? q : q - TAU, v) + extra); ut.y = v > 0 ? lin(0.83, y0, v) : 0.85; return ut }
      b.rut({ yta: (a, v, ut) => { rad(a, v, ut) }, a: varv + 2, v: T.fin ? 9 : T.smatt ? 5 : 3, stil: (_, a, v) => mal(G.jacka, abs(a < 0.5 ? a : a - 1) < 0.012 && v > 0.02 ? 0.45 : 1), vikt, matt: [1.15, h], vand: true, ao: (_, v) => 1 - 0.15 * v })
      b.rut({ yta: (a, v, ut) => { rad(a, 1, ut, -0.05 * v); ut.y += 0.05 * v }, a: varv + 2, v: 1, stil: slat(0.012, 0.012, 0.014, 0.9), vikt, matt: [1, 0.05], ao: 0.4 })
      if (T.smatt) { // slag och knappar
        for (const s of [1, -1]) b.rut({ yta: (a, v, ut) => { jyta(s * lin(0.012, 0.05 + 0.055 * sin(pow(v, 0.8) * PI), a) * TAU, lin(langd - 0.075, 0.4, v), ut, 0.007 + 0.006 * sin(a * PI)) }, a: 4, v: T.fin ? 8 : 4, stil: mal(G.jacka, 0.88), vikt: jackvikt, matt: [0.08, 0.3], oppen: true, vand: s < 0 })
        if (T.fin) for (const v of [0.34, 0.24, 0.14]) for (const s of [0.028, -0.028]) b.rut({ yta: (a, w, ut) => { const q = a * TAU; jyta((s + 0.0085 * cos(q) * w * 1.3) * TAU, v + 0.012 * sin(q) * w, ut, 0.012 - 0.004 * w * w) }, a: 7, v: 1, stil: slat(0.05, 0.035, 0.025, 0.25), vikt: jackvikt, matt: [0.03, 0.01], vand: true })
      }
    }
    // Hår: en kalott med volym, och en lång del ner över ryggen
    const kant = (a: number) => lin(0.045, 0.168, mjuk(-0.35, 0.72, cos(a))) - 0.012 * mjuk(0.2, 0.75, cos(a)) * mjuk(1, 0.8, cos(a)) + 0.004 * brus(a * 6, 3)
    const kalott = skal(kant, 0.011, 0.006, (a, t) => 0.008 * sin(t * PI) + (T.fin ? 0.0028 * sin(a * 21 + t * 6 + 2 * sin(a * 5)) : 0))
    b.del('har')
    b.rut({ yta: kalott, a: T.fin ? varv + 8 : varv, v: T.fin ? 10 : 5, stil: (_, a, v) => mal(HAR, 0.86 + 0.3 * brus2(a * 46, v * 3, 9)), vikt: pa, matt: [0.56, 0.2] })
    b.del('langthar')
    {
      const hv: Vikt = (p, bi, w) => { const t = mjuk(1.55, 1.4, p.y); bi[0] = B.huvud; w[0] = lin(1, 0.12, t); bi[1] = B.hals; w[1] = 0.38 * t; bi[2] = B.brost; w[2] = 0.5 * t; bi[3] = 0; w[3] = 0 }
      const p = new Vector3()
      b.rut({
        yta: (a, v, ut) => {
          const q = lin(0.2, 0.8, a) * TAU, y = lin(0.165, -0.19 + 0.045 * pow(abs(a * 2 - 1), 2), v), inne = sqrt(max(0, sin(a * PI))), uppe = mjuk(0.02, -0.055, y)
          if (y > -0.01) { skalle(q, max(0.03, y), p, 0.006 + 0.017 * inne); p.y = HAKA[1] + y } else p.set(0, 0, 0)
          const r = lin(0.122, 0.158, mjuk(-0.03, -0.19, y)) * lin(0.86, 1, inne) + (T.fin ? 0.004 * sin(q * 17 + v * 5) : 0), x = sin(q) * r * 0.92, z = cos(q) * r - 0.012
          ut.set(lin(p.x, x, uppe), HAKA[1] + y, lin(p.z, z, uppe)) // under hakan ligger håret utanpå halsduken
          if (y <= -0.01 && uppe < 1) ut.set(lin(sin(q) * 0.082, x, uppe), HAKA[1] + y, lin(cos(q) * 0.09, z, uppe))
        },
        a: T.fin ? 22 : T.smatt ? 10 : 6, v: T.fin ? 12 : 5, stil: (_, a, v) => mal(HAR, 0.8 + 0.34 * brus2(a * 34, v * 2.4, 4)), vikt: hv, matt: [0.42, 0.36], oppen: true, vand: true, ao: (_, v) => 0.75 + 0.25 * v
      })
    }
    b.del('skagg')
    if (T.smatt) {
      b.rut({ yta: (a, v, ut) => { const u = a * 2 - 1, q = u * 1.42, topp = lin(0.034, 0.098, pow(abs(u), 1.7)), y = lin(topp, -0.024 + 0.045 * u * u, v), s = pow(max(0, sin(v * PI)), 0.5) * pow(max(0, 1 - pow(abs(u), 6)), 0.5); skalle(q, max(0, y), ut, 0.001 + 0.016 * s * (1 + 0.2 * brus2(a * 26, v * 6, 2))); if (y < 0) ut.y = HAKA[1] + y }, a: T.fin ? 22 : 10, v: T.fin ? 7 : 4, stil: (_, a, v) => mal(HAR, 0.85 + 0.35 * brus2(a * 40, v * 4, 6)), vikt: pa, matt: [0.3, 0.09], oppen: true, vand: true })
      const m = new Vector3()
      b.snore((v) => { const u = v * 2 - 1; skalle(u * 0.36, 0.061 - 0.014 * u * u, m, 0.003); return [m.x, m.y, m.z] }, (v) => 0.0065 * sqrt(max(0.02, sin(v * PI))), 5, T.fin ? 10 : 6, HAR, pa, { platt: 0.8, langd: 0.07 })
    }
    b.del('glasogon')
    if (T.fin) {
      const m = new Vector3(), RAM = slat(0.02, 0.018, 0.018, 0.25)
      for (const s of [1, -1]) {
        b.snore((v) => { const q = v * TAU; return [s * 0.0325 + cos(q) * 0.0215, HAKA[1] + 0.109 + sin(q) * 0.0165, HAKA[2] + 0.094 - 0.35 * abs(s * 0.0325 + cos(q) * 0.0215) * 0.5] }, () => 0.0014, 4, 16, RAM, pa, { langd: 0.12, upp: [0, 0, 1] })
        b.snore((v) => { skalle(s * lin(0.62, 1.72, v), 0.114, m, 0.004); return [m.x, m.y, m.z] }, () => 0.0014, 4, 5, RAM, pa, { langd: 0.1 })
      }
      b.snore((v) => [lin(-0.012, 0.012, v), HAKA[1] + 0.112 + 0.002 * sin(v * PI), HAKA[2] + 0.094], () => 0.0014, 4, 2, RAM, pa, { langd: 0.02 })
    }
    // Festhatten: en kon av blankt papper på sned, med ränder och en tofs, och ett resårband under hakan
    b.del('hatt')
    {
      const H = 0.185, R = 0.071, lut = 0.2, c = cos(lut), s = sin(lut), P0: P3 = [HAKA[0] + 0.012, HAKA[1] + 0.2, HAKA[2] + 0.002], pk = (x: number, y: number, z: number, ut: Vector3) => ut.set(P0[0] + x * c + y * s, P0[1] + y * c - x * s, P0[2] + z), HATT = i({ ...BLANK, farg: [g, g, g] }, 'hatt'), GULD: Stil = { ...BLANK, farg: [0.8, 0.52, 0.12] }
      b.rut({ yta: (a, v, ut) => { const q = a * TAU, r = R * (1 - v * 0.985); pk(sin(q) * r, v * H, cos(q) * r, ut) }, a: T.fin ? 20 : 9, v: T.fin ? 12 : 3, stil: (_, a, v) => (((a * 2 + v * 2.2) % 1) < 0.34 ? GULD : HATT), vikt: pa, matt: [0.44, H] })
      if (T.smatt) {
        b.rut({ yta: (a, v, ut) => { const q = a * TAU, l = v * PI, r = 0.019 * (1 + 0.3 * brus2(a * 11, v * 7, 3)); pk(sin(q) * sin(l) * r, H + 0.004 - cos(l) * r, cos(q) * sin(l) * r, ut) }, a: T.liten + 4, v: 5, stil: { ...GULD, typ: TYP.pals }, vikt: pa, matt: [0.1, 0.05] })
        for (const k of [1, -1]) { const u = new Vector3(), topp = pk(k * R * 0.98, 0.004, 0, new Vector3()).clone(); b.snore((v) => { skalle(k * lin(1.5, 0.25, v), lin(0.19, 0.0, v), u, 0.013); const m = mjuk(0, 0.25, v); return [lin(topp.x, u.x, m), lin(topp.y, u.y - 0.01 * v, m), lin(topp.z, u.z, m)] }, () => 0.0016, 3, 8, slat(0.6, 0.6, 0.62, 0.6), pa, { langd: 0.2 }) }
      }
    }
    // Papperskronan sitter utanpå mössans uppvik
    b.del('krona')
    {
      const GULD: Stil = { ...BLANK, farg: [0.75, 0.5, 0.1] }, n = 9, rad = (a: number, v: number, ut: Vector3, in_: number) => { const q = a * TAU, tand = 1 - abs(((a * n) % 1) * 2 - 1), y = 0.158 + v * (0.034 + 0.034 * tand), r = max(0.106, skallrund(q, 0.165) + 0.021) + 0.006 * v - in_; ut.set(HAKA[0] + sin(q) * r * 0.86, HAKA[1] + y + 0.012 * cos(q), HAKA[2] + cos(q) * r) }
      for (const inne of [0, 1]) b.rut({ yta: (a, v, ut) => rad(a, v, ut, inne * 0.0015), a: T.fin ? n * 4 : n * 2, v: 1, stil: inne ? mal(GULD, 0.5) : (_, a, v) => mal(GULD, v < 0.5 && ((a * n) % 1) > 0.4 && ((a * n) % 1) < 0.6 ? 0.55 : 1), vikt: pa, matt: [0.6, 0.06], vand: !!inne })
    }
    // Glitter runt halsen: hundratals smala remsor åt alla håll runt en tråd
    b.del('glitter')
    {
      const r = slump(17), v0 = hangsnore(jyta, T.fin ? 0.016 : 0.02), hv: Vikt = (p, bi, w) => { const t = mjuk(1.46, 1.3, p.y); fast(B.brost, 0.75 + 0.05 * t, B.hals, 0.25 * (1 - t), B.halsduk, 0.2 * t)(p, bi, w) }
      const glans = (): Stil => { const l = r() < 0.35 ? 1 : 0.4 + 0.4 * r(); return r() < 0.55 ? { ...BLANK, farg: [0.95 * l, 0.62 * l, 0.17 * l] } : { ...BLANK, farg: [0.82 * l, 0.87 * l, 0.95 * l] } }
      b.snore(v0, (v) => (T.fin ? 0.0035 : T.smatt ? 0.0055 : 0.011 + 0.006 * sin(v * 150)), T.smatt ? 3 : 5, T.fin ? 32 : T.smatt ? 18 : 28, T.smatt ? mal(glans(), 0.4) : () => mal(glans(), 0.25 + 0.75 * r()), hv, { langd: 0.7 })
      const d = new Vector3(), w = new Vector3()
      // I lag är remsorna färre och bredare: en slät slang med ränder ser ut som ett rep
      const stora = T.fin ? 1 : 2.1
      if (T.smatt) for (let k = 0, n = T.runt > 24 ? 1100 : T.fin ? 760 : 170; k < n; k++) {
        const m = v0((k + r()) / n), L = (0.013 + 0.013 * r()) * (T.fin ? 1 : 1.35)
        d.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); w.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(d).normalize().multiplyScalar(0.0019 * stora); d.multiplyScalar(L)
        b.rut({ yta: (x, v, ut) => { const q = x * 2 - 1; ut.set(m[0] + d.x * v + w.x * q, m[1] + d.y * v + w.y * q, m[2] + d.z * v + w.z * q) }, a: 1, v: 1, stil: glans(), vikt: hv, matt: [0.01, 0.03], oppen: true })
      }
    }
    b.del('glas')
    glas(b, T)
    b.del('bloss')
    {
      const v1 = fast(B.skyffel, 1), l = BLOSS
      b.snore((v) => [0, 0, lin(-0.045, l, v)], (v) => (v < 0.3 ? 0.0013 : 0.0021), T.liten > 3 ? 4 : 3, 8, (slat(0.055, 0.05, 0.05, 0.85)), v1, { langd: 0.36, upp: [0, 1, 0] })
    }
    b.del('lada')
    if (tarta) tartlada(b, SKYFFEL.blad, fast(B.last, 1))
  }
}
/** Tråden är så här lång från handen ut till spetsen, meter. */
export const BLOSS = 0.3
/** Glaset står på sin fot 0,115 under greppet. */
export const GLASFOT = 0.115
/** Ett smalt glas: foten, benet och skålen med bubbel i. Glaset ovanför bubblet är bara kanten, resten syns ändå inte på håll. */
export function glas(b: Bygge, T: { fin: boolean; smatt: boolean; liten: number }, o: P3 = [0, 0, 0], vikt: Vikt = fast(B.mugg, 1), skala = 1) {
  const n = T.liten + 4, GLAS: Stil = { farg: [0.62, 0.66, 0.7], ra: 0.08, typ: TYP.slat }, BUBBEL: Stil = { farg: [0.86, 0.52, 0.12], ra: 0.1, typ: TYP.slat }
  const varv = (rad: (v: number) => number, y: (v: number) => number, vs: number[], stil: Stil) => b.rut({ yta: (a, w, ut) => { const q = a * TAU; ut.set(o[0] + sin(q) * rad(w) * skala, o[1] + y(w) * skala, o[2] + cos(q) * rad(w) * skala) }, a: n, v: vs, stil, vikt, matt: [0.1, 0.1] })
  if (T.smatt) varv(kurva(0, 0.031, 0.25, 0.012, 0.45, 0.0035, 1, 0.0038), kurva(0, -GLASFOT, 0.25, -GLASFOT + 0.004, 0.45, -GLASFOT + 0.02, 1, -0.012), [0, 0.25, 0.45, 1], GLAS)
  varv(kurva(0, 0.004, 0.3, 0.017, 1, 0.0235), kurva(0, -0.012, 0.3, 0.012, 1, 0.078), T.fin ? [0, 0.15, 0.3, 0.65, 1] : [0, 0.3, 1], BUBBEL)
  varv((w) => 0.0235 * (1 - w), () => 0.078, [0, 1], mal(BUBBEL, 1.15))
  if (T.fin) varv((w) => 0.0236 + 0.0008 * w, (w) => 0.078 + 0.03 * w, [0, 1], GLAS)
}
/** En tårta: en låda i papp med randig sida och rören under ett tunt papper. Lika stor i famnen som i snön. */
export const LADA = { b: 0.27, h: 0.17, d: 0.22 }
export function tartlada(b: Bygge, o: P3, vikt: Vikt, fontan = false) {
  const { b: bx, h, d } = LADA, KART: Stil = slat(0.5, 0.05, 0.05, 0.6), TOPP = slat(0.62, 0.55, 0.42, 0.85), RAND = slat(0.72, 0.5, 0.1, 0.4)
  if (fontan) { // en låg kon
    b.rut({ yta: (a, v, ut) => { const q = a * TAU, r = lin(0.085, 0.022, v); ut.set(o[0] + sin(q) * r, o[1] - h / 2 + v * 0.23, o[2] + cos(q) * r) }, a: 12, v: 8, stil: (_, a, v) => (((v * 4 + a) % 1) < 0.5 ? RAND : slat(0.05, 0.12, 0.42, 0.5)), vikt, matt: [0.5, 0.23] })
    b.rut({ yta: (a, v, ut) => { const q = a * TAU; ut.set(o[0] + sin(q) * 0.022 * (1 - v), o[1] - h / 2 + 0.23, o[2] + cos(q) * 0.022 * (1 - v)) }, a: 12, v: 1, stil: slat(0.03, 0.03, 0.03, 0.9), vikt, matt: [0.1, 0.1] })
    return
  }
  const H: [number, number][] = [[-1, 1], [1, 1], [1, -1], [-1, -1]]
  for (let k = 0; k < 4; k++) { const [x0, z0] = H[k], [x1, z1] = H[(k + 1) % 4]; for (const [fran, till, rand] of [[0, 0.18, 0], [0.18, 0.8, 1], [0.8, 1, 0]] as const) b.rut({ yta: (a, v, ut) => { ut.set(o[0] + lin(x0, x1, a) * bx / 2, o[1] + (lin(fran, till, v) - 0.5) * h, o[2] + lin(z0, z1, a) * d / 2) }, a: rand ? 8 : 1, v: rand ? 2 : 1, stil: rand ? (_, a, v) => (((a * 4 + v * 0.9) % 1) < 0.42 ? RAND : KART) : slat(0.06, 0.05, 0.12, 0.6), vikt, matt: [bx, h * (till - fran)], oppen: true }) }
  b.rut({ yta: (a, v, ut) => { ut.set(o[0] + (a - 0.5) * bx, o[1] + h / 2 + 0.002 * sin(a * PI * 5) * sin(v * PI * 4), o[2] + (0.5 - v) * d) }, a: 5, v: 4, stil: (_, a, v) => mal(TOPP, abs(((a * 5) % 1) - 0.5) < 0.4 && abs(((v * 4) % 1) - 0.5) < 0.4 ? 1 : 0.6), vikt, matt: [bx, d], oppen: true })
}

// Nät per person ---------------------------------------------------------------------------------------------------------------------------------
export type Niva = Kvalitet | 'fjarran'
export interface Grund { geo: BufferGeometry; fack: Uint8Array; delar: { namn: string; fran: number; till: number }[] }
export const TATT: Record<Niva, Tathet> = { hog: { runt: 28, per: 4, liten: 8, fin: true, smatt: true }, mellan: { runt: 18, per: 3, liten: 6, fin: true, smatt: true }, lag: { runt: 12, per: 1.5, liten: 4, fin: false, smatt: true }, fjarran: { runt: 8, per: 0.8, liten: 3, fin: false, smatt: false } }
function grund(snitt: Snitt, k: Niva, grunder: Map<string, Grund>): Grund {
  let q = grunder.get(snitt + k)
  if (!q) {
    const b = byggManniska(SNITT[snitt], k), geo = b.geometri(), n = b.i.length, y = geo.attributes.position as BufferAttribute, ix = geo.index!.array as Uint16Array
    // Under kappan syns inte byxorna över halva låren, och där skulle de sticka ut genom tyget när benen rör sig
    if (snitt === 'kappa') for (let j = 0; j < n; j += 3) if ([0, 1, 2].every((c) => b.k[ix[j + c]] === FACK.byxa && y.getY(ix[j + c]) > 0.6)) ix[j + 1] = ix[j + 2] = ix[j]
    grunder.set(snitt + k, (q = { geo, fack: Uint8Array.from(b.k), delar: b.delar.map((d, j) => ({ namn: d.namn, fran: d.fran, till: b.delar[j + 1]?.fran ?? n })) }))
  }
  return q
}
/** Personens eget nät: egna färger och eget urval av trianglar, resten delat med alla i samma snitt. grunder = snitten som redan är byggda. */
export function natFor(u: Utseende, k: Niva, grunder: Map<string, Grund>): BufferGeometry {
  const { geo, fack, delar } = grund(u.snitt, k, grunder), ut = new BufferGeometry(), farg = Uint8Array.from((geo.attributes.farg as BufferAttribute).array as Uint8Array), kula = Object.entries(FACK).map(([namn]) => (namn === 'fast' ? null : ((u.farg as Record<string, Farg>)[namn] ?? null)))
  for (let n = 0; n < fack.length; n++) { const f = kula[fack[n]]; if (f) for (let c = 0; c < 3; c++) farg[n * 4 + c] = Math.min(255, farg[n * 4 + c] * sqrt(f[c] / GRA)) }
  for (const [namn, a] of Object.entries(geo.attributes)) ut.setAttribute(namn, namn === 'farg' ? new BufferAttribute(farg, 4, true) : a)
  const alla = geo.index!.array as Uint16Array, med = delar.filter((d) => d.namn === 'kropp' || (u.delar as string[]).includes(d.namn)), index = new Uint16Array(med.reduce((s, d) => s + d.till - d.fran, 0))
  let n = 0
  for (const d of med) for (let j = d.fran; j < d.till; j += 3) if (alla[j] !== alla[j + 1]) { index[n++] = alla[j]; index[n++] = alla[j + 1]; index[n++] = alla[j + 2] }
  ut.setIndex(new BufferAttribute(index.slice(0, n), 1))
  ut.boundingSphere = geo.boundingSphere
  return ut
}
