/**
 * Byggklossar som upprepas längs hela gatan: en meter häck, en häckgavel, buskar, klot, gräs och träd.
 * Varje kloss är ett nät av bladkort som sträcks till rätt mått i shadern: `fäste` följer måtten, medan bladen behåller sin storlek.
 * Korten ligger i slumpordning, så att en glesare nivå bara är de första i listan.
 */
import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute } from 'three/webgpu'
import { slump } from '../../slump'
import { kors, norm, type V3 } from '../../vaxter/kort'
import ARTER from './arter.json'
import META from './gatutrad.json'

export type Art = 'hack' | 'brun' | 'kal' | 'tuja' | 'sma' | 'barr' | 'tall' | 'buske' | 'silver' | 'rod' | 'bjork' | 'bjorkkal' | 'lov' | 'lovkal' | 'stra' | 'halm'
export const artnr = (a: Art) => ARTER.findIndex((q) => q.namn === a)
export { ARTER }
export type Tradslag = keyof typeof META
export type Klossnamn = 'hack' | 'gavel' | 'buske' | 'sly' | 'klot' | 'kon' | 'gras' | 'ort' | Tradslag

type R = () => number
export const spann = (r: R, a: number, b: number) => a + (b - a) * r()
export const sfar = (r: R, min = -1): V3 => { const y = spann(r, min, 1), a = r() * 6.2832, s = Math.sqrt(1 - y * y); return [Math.cos(a) * s, y, Math.sin(a) * s] }
export const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const UPP: V3 = [0, 1, 0]

/** Häckens bukiga yta, -1..1. Samma räkning som `bukNod` i material.ts, så att korten sitter på kärnan. */
export const buk = (x: number, y: number, z: number) => Math.sin(x * 1.7 + y * 0.9 + z * 0.4) * 0.4 + Math.sin(z * 2.1 - y * 1.3 + x * 0.6) * 0.35 + Math.sin(x * 4.7 + z * 3.9 + y * 3.1) * 0.25

interface K {
  /** Fästet i klossens egna mått, 0..1 eller -1..1. */
  a: V3
  /** Kvistens riktning, bladsidans riktning och ytans normal. */
  y: V3; z: V3; n: V3
  /** Höjd i meter. */
  s: number; ao: number
  /** Var på kvisten fästet sitter, 0 = nederst. */
  bas?: number
  /** Storlek på vintern när arten är kal, 0 = borta. Negativ = finns bara på vintern (grenverk från roten, sträcks med måtten). */
  v?: number
  vind?: number; buk?: number; ton?: number; bredd?: number
}

class Kortnat {
  private l: K[] = []
  /** `forst` = kommer alltid med, även i den glesaste nivån. */
  private forst: K[] = []
  constructor(private r: R) {}
  lagg(k: K, forst = false) { (forst ? this.forst : this.l).push(k) }
  bygg(blanda = true): Kloss {
    const { r, l } = this
    if (blanda) for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]] }
    const alla = [...this.forst, ...l], n = alla.length, F = new Float32Array(n * 32), I = new Int8Array(n * 48), U = new Uint16Array(n * 16), ix = new Uint16Array(n * 6)
    alla.forEach((k, i) => {
      const y = norm(k.y), x = norm(kors(y, k.z)), nn = norm(k.n), bas = k.bas ?? 0.5, b = k.s * (k.bredd ?? 1), v = k.v ?? 1, rad = this.forst.length > i ? 0 : (i + 0.5) / n, stel = v < 0, halva = r() < 0.5 ? 0 : 0.5, sp = r() < 0.5, ton = k.ton ?? spann(r, 0.3, 0.7), i8 = (q: number) => Math.round(Math.max(-1, Math.min(1, q)) * 127)
      for (let h = 0; h < 4; h++) {
        const u = h === 1 || h === 2 ? 1 : 0, w = h > 1 ? 1 : 0, o = plus([x[0] * (u - 0.5) * b, x[1] * (u - 0.5) * b, x[2] * (u - 0.5) * b], y, (w - bas) * k.s), q = (i * 4 + h) * 8
        F.set(stel ? plus(k.a, o) : k.a, q); F[q + 3] = rad; F.set(stel ? [0, 0, 0] : o, q + 4); F[q + 7] = v
        I.set([...nn.map(i8), i8(k.ao), ...x.map(i8), i8(k.vind ?? 0.2), ...y.map(i8), i8(k.buk ?? 0)], (i * 4 + h) * 12)
        U.set([Math.round((halva + (sp ? 1 - u : u) * 0.5) * 65535), w * 65535, Math.round(ton * 65535), 0], (i * 4 + h) * 4)
      }
      ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6)
    })
    const g = new BufferGeometry(), f = new InterleavedBuffer(F, 8), c = new InterleavedBuffer(I, 12)
    g.setAttribute('position', new InterleavedBufferAttribute(f, 4, 0)); g.setAttribute('kO', new InterleavedBufferAttribute(f, 4, 4))
    g.setAttribute('kN', new InterleavedBufferAttribute(c, 4, 0, true)); g.setAttribute('kT', new InterleavedBufferAttribute(c, 4, 4, true)); g.setAttribute('kB', new InterleavedBufferAttribute(c, 4, 8, true))
    g.setAttribute('kU', new BufferAttribute(U, 4, true)); g.setIndex(new BufferAttribute(ix, 1))
    return { kort: g, antal: n }
  }
}
export interface Kloss { kort: BufferGeometry; antal: number; ved?: { g: BufferGeometry; niva: number[] } }

/** Klippt yta: korten står åt alla håll men mest utåt, och sticker bara upp några centimeter. I en kal häck finns bara de upprätta kvistarna kvar, så att snön ligger fri ovanpå. */
function klippt(k: Kortnat, r: R, a: V3, n: V3, s: number, ner: number, djup: number, upp = 0.45) {
  const y = norm(plus(plus(sfar(r), n, 0.55), UPP, upp)), st = spann(r, 0.8, 1.2) * s
  k.lagg({ a, y, z: norm(plus(plus(n, sfar(r), 0.6), UPP, 0.15)), n: norm(plus(n, UPP, 0.22)), s: st, bas: 0.55 + djup / st, ao: Math.max(0.1, (1 - djup * 4) * ner), v: y[1] > 0.62 ? 2.2 : 0, vind: 0.12, buk: 1 })
}
/** En meter häck: x 0..1 längs häcken, y 0..1 uppåt, z -0,5..0,5 tvärs. */
function hack(antal: number): Kloss {
  const r = slump(6400), k = new Kortnat(r)
  for (let i = 0; i < antal; i++) {
    const o = r(), x = r(), djup = i % 4 === 0 ? spann(r, 0.04, 0.1) : spann(r, -0.015, 0.03)
    if (o < 0.6) { const e = r() < 0.5 ? -1 : 1, y = 0.02 + 0.97 * r() ** 0.9; klippt(k, r, [x, y, e * 0.5], [0, 0, e], 0.15, 0.45 + 0.55 * Math.min(1, y * 2.4), djup) }
    else if (o < 0.8) klippt(k, r, [x, 1, spann(r, -0.5, 0.5)], UPP, 0.14, 1, djup + 0.01, 0.1)
    else if (o < 0.945) { const e = r() < 0.5 ? -1 : 1; klippt(k, r, [x, 0.985, e * 0.468], norm([0, 1, e]), 0.13, 1, djup + 0.02, 0.2) } // kanten, det som syns i konturen
    else { const y = norm(plus(UPP, sfar(r), 0.45)); k.lagg({ a: [x, 1, spann(r, -0.45, 0.45)], y, z: norm([spann(r, -1, 1), 0.2, spann(r, -1, 1)]), n: norm(plus(UPP, sfar(r), 0.4)), s: spann(r, 0.1, 0.17), bas: 0.35, ao: 1, v: 2, vind: 0.5, buk: 1 }) } // årsskott som saxen missat
  }
  return k.bygg()
}
/** Häckens kortsida: vetter mot +x. */
function gavel(antal: number): Kloss {
  const r = slump(6401), k = new Kortnat(r)
  for (let i = 0; i < antal; i++) {
    const o = r(), y = 0.02 + 0.97 * r() ** 0.9, djup = i % 4 === 0 ? spann(r, 0.04, 0.1) : spann(r, -0.015, 0.03), z = spann(r, -0.5, 0.5), e = z < 0 ? -1 : 1
    if (o < 0.72) klippt(k, r, [0, y, z * 0.94], [1, 0, 0], 0.15, 0.45 + 0.55 * Math.min(1, y * 2.4), djup); else if (o < 0.82) klippt(k, r, [-0.02, 0.985, z * 0.94], norm([1, 1, 0]), 0.13, 1, djup + 0.02, 0.2); else klippt(k, r, [-0.03, y, e * 0.46], norm([1, 0, e]), 0.14, 0.45 + 0.5 * Math.min(1, y * 2.4), djup + 0.02, 0.2)
  }
  return k.bygg()
}
/** Fritt växande buske: x, z -1..1 och y 0..1. Några klotformiga skotthopar, och ett grenverk från roten som syns när löven fallit. */
function buske(antal: number): Kloss {
  const r = slump(680), k = new Kortnat(r), klot = [[0, 0.56, 0, 0.6, 0.42], [0.42, 0.42, 0.2, 0.5, 0.36], [-0.34, 0.45, 0.36, 0.5, 0.4], [-0.12, 0.38, -0.46, 0.5, 0.35], [0.3, 0.3, -0.42, 0.42, 0.28], [-0.5, 0.28, -0.12, 0.42, 0.27]]
  for (let i = 0; i < 9; i++) { const v = i * 2.4, d: V3 = [Math.cos(v), 0, Math.sin(v)], lut = 0.16 + 0.4 * (i % 3) * 0.5; k.lagg({ a: [d[0] * 0.05, 0, d[2] * 0.05], y: norm([d[0] * lut, 0.95, d[2] * lut]), z: norm([-d[2], 0.1, d[0]]), n: norm(plus(d, UPP, 0.7)), s: 1.62 - lut * 0.7, bredd: 1.15, bas: 0, ao: 0.8, v: -1, vind: 0.15 }, true) }
  for (let i = 0; i < antal; i++) {
    const q = klot[i % klot.length], d = sfar(r, -0.8), inne = i % 3 === 0, f = inne ? spann(r, 0.45, 0.8) : spann(r, 0.84, 1.08), l = 1 + buk(d[0] * 3 + q[0] * 5, d[1] * 3, d[2] * 3 + q[2] * 5) * 0.16, a: V3 = [q[0] + d[0] * q[3] * f * l, q[1] + d[1] * q[4] * f * l, q[2] + d[2] * q[3] * f * l]
    if (a[1] < 0.02 || klot.some((c) => c !== q && Math.hypot(a[0] - c[0], ((a[1] - c[1]) * c[3]) / c[4], a[2] - c[2]) < c[3] * 0.72)) continue
    const n = norm([a[0], (a[1] - 0.35) * 1.3, a[2]])
    k.lagg({ a, y: norm(plus(plus(plus(d, n, 0.4), UPP, 0.45), sfar(r), 0.75)), z: norm(plus(plus(n, UPP, 0.45), sfar(r), 0.7)), n, s: spann(r, 0.2, 0.32), bas: 0.45, ao: Math.max(0.12, (inne ? 0.18 + (f - 0.45) * 1.1 : 0.88) * (0.5 + 0.5 * Math.min(1, a[1] * 1.8))), v: r() < 0.45 ? 0 : 1.4, vind: 0.35 })
  }
  // Nedersta grenarna breder ut sig mot marken, annars ser busken ut som en boll som svävar
  for (let i = 0; i < antal * 0.2; i++) {
    const v = r() * 6.2832, c = Math.cos(v), q = Math.sin(v), f = (0.52 + 0.34 * Math.sqrt(r())) * (1 + buk(c * 3, 0.4, q * 3) * 0.16), y = 0.01 + 0.2 * r() * r() + (0.86 - f) * 0.16, n = norm([c, 0.55, q])
    k.lagg({ a: [c * f, y, q * f], y: norm(plus(plus([c, 0.25, q], sfar(r), 0.6), UPP, 0.15)), z: norm(plus(plus(UPP, n, 0.5), sfar(r), 0.45)), n, s: spann(r, 0.2, 0.3), bas: 0.5, ao: 0.4 + 0.4 * Math.min(1, y * 3), v: r() < 0.6 ? 0 : 1.2, vind: 0.2 })
  }
  return k.bygg()
}
/** Sly i slänterna, som bara syns på håll: stora kvistar som skjuter upp ur en tät mitt, så att konturen blir ojämn. x, z -1..1 och y 0..1. */
function sly(antal: number): Kloss {
  const r = slump(689), k = new Kortnat(r)
  for (let i = 0; i < antal; i++) {
    const d = sfar(r, -0.25), l = 0.62 + 0.3 * r() + buk(d[0] * 4, d[1] * 3, d[2] * 4) * 0.14, a: V3 = [d[0] * l, 0.1 + 0.62 * Math.max(0, d[1]) * (0.75 + 0.35 * r()), d[2] * l]
    k.lagg({ a, y: norm(plus(plus(UPP, d, 0.55), sfar(r), 0.45)), z: norm(plus(plus(d, UPP, 0.3), sfar(r), 0.55)), n: norm(plus(plus(d, UPP, 0.55), sfar(r), 0.25)), s: spann(r, 0.75, 1.2), bas: 0.22, ao: Math.min(1, 0.42 + a[1] * 0.95), v: 1, vind: 0.4 })
  }
  return k.bygg()
}
/** Tätt klippt klot. */
function klot(antal: number): Kloss {
  const r = slump(691), k = new Kortnat(r)
  for (let i = 0; i < antal; i++) { const d = sfar(r, -0.86), djup = i % 4 === 0 ? spann(r, 0.03, 0.07) : spann(r, -0.01, 0.02), a: V3 = [d[0], 0.5 + d[1] * 0.5, d[2]]; klippt(k, r, a, d, 0.115, 0.42 + 0.58 * Math.min(1, a[1] * 1.6), djup, 0.2) }
  return k.bygg()
}
/** Kon eller pelare: tuja, en, liten gran. */
function kon(antal: number): Kloss {
  const r = slump(692), k = new Kortnat(r)
  for (let i = 0; i < antal; i++) {
    const h = 1 - Math.sqrt(r()) * 0.98, v = r() * 6.2832, R = Math.min(1, 1.12 * (1 - h) ** 0.72) * Math.min(1, 0.8 + h * 1.6), d: V3 = [Math.cos(v), 0, Math.sin(v)], n = norm(plus(d, UPP, 0.35)), djup = i % 4 === 0 ? spann(r, 0.03, 0.09) : spann(r, -0.03, 0.02)
    k.lagg({ a: [d[0] * R, h, d[2] * R], y: norm(plus(plus(UPP, d, 0.45), sfar(r), 0.35)), z: norm(plus(d, sfar(r), 0.45)), n, s: spann(r, 0.17, 0.27), bas: 0.55 + djup * 4, ao: Math.max(0.15, (1 - djup * 5) * (0.5 + 0.5 * Math.min(1, h * 4))), vind: 0.25 })
  }
  // Toppskottet: smala kort på höjden, för tujans kort är fyrkantiga
  for (let i = 0; i < 5; i++) k.lagg({ a: [0, 0.95, 0], y: norm(plus(UPP, sfar(r), 0.1)), z: sfar(r), n: UPP, s: 0.2 + i * 0.03, bredd: 0.32, bas: 0.45, ao: 1, vind: 0.5 }, true)
  return k.bygg()
}
/** Högt prydnadsgräs: korten sträcks med måtten. */
function gras(antal: number): Kloss {
  const r = slump(693), k = new Kortnat(r)
  for (let i = 0; i < antal; i++) { const v = r() * 6.2832, d: V3 = [Math.cos(v), 0, Math.sin(v)], l = r() ** 0.8 * 0.55; k.lagg({ a: [d[0] * 0.16 * r(), -0.01, d[2] * 0.16 * r()], y: norm(plus(UPP, d, l)), z: norm(plus(plus(d, UPP, -l), sfar(r), 0.3)), n: norm(plus(d, UPP, 4)), s: spann(r, 0.85, 1.25), bas: 0, ao: 0.55 + 0.45 * l, vind: 0.9 }) }
  return k.bygg()
}
/** Låg perenn eller marktäckare. */
function ort(antal: number): Kloss {
  const r = slump(694), k = new Kortnat(r)
  for (let i = 0; i < antal; i++) { const v = r() * 6.2832, q = Math.sqrt(r()), d: V3 = [Math.cos(v), 0, Math.sin(v)], n = norm(plus(UPP, d, q)); k.lagg({ a: [d[0] * q * 0.85, 0.1 + 0.55 * (1 - q * q) * r(), d[2] * q * 0.85], y: norm(plus(plus(UPP, d, q * 0.9), sfar(r), 0.5)), z: norm(plus(n, sfar(r), 0.5)), n, s: spann(r, 0.12, 0.2), bas: 0.15, ao: spann(r, 0.6, 1), v: r() < 0.6 ? 0 : 0.9, vind: 0.3 }) }
  return k.bygg()
}

/** Träd ur gatutrad.bin (verktyg/vaxter/gatutrad.py): fästena är andelar av `skala`, trädets längsta mått i meter. `del` = hur stor andel av kvistarna som tas med. */
function trad(namn: Tradslag, buf: ArrayBuffer, del: number): Kloss {
  const m = META[namn], r = slump(m.kort), k = new Kortnat(r), kp = new Int16Array(buf, m.kp, m.kort * 4), kx = new Int8Array(buf, m.kx, m.kort * 4), ky = new Int8Array(buf, m.ky, m.kort * 4), kn = new Int8Array(buf, m.kn, m.kort * 4), bj = m.bark === 1, st = 1 / Math.sqrt(del)
  for (let i = 0; i < m.kort * del; i++) {
    const v3 = (a: Int8Array): V3 => [a[i * 4], a[i * 4 + 1], a[i * 4 + 2]], x = v3(kx), y = v3(ky)
    k.lagg({ a: [0, 1, 2].map((c) => kp[i * 4 + c] / 32767) as V3, y, z: norm(kors(x, y)), n: v3(kn), s: (kp[i * 4 + 3] / 32767) * 2 * st, bas: 0, ao: kx[i * 4 + 3] / 127, v: m.bark === 2 ? 1 : r() < (bj ? 0.35 : 0.5) ? 0 : bj ? 1.3 : 1.55, vind: bj ? 0.9 : 0.45, ton: spann(r, 0.25, 0.75) })
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Int16Array(buf, m.p, m.horn * 4), 4, true)); g.setAttribute('kN', new BufferAttribute(new Int8Array(buf, m.n, m.horn * 4), 4, true)); g.setAttribute('kU', new BufferAttribute(new Uint16Array(buf, m.uv, m.horn * 2), 2, true))
  g.setIndex(new BufferAttribute(new Uint16Array(buf, m.i, m.index.reduce((a, b) => a + b, 0)), 1))
  return { ...k.bygg(false), ved: { g, niva: m.index } } // redan i slumpordning
}

export const TRAD = Object.keys(META) as Tradslag[]
export const tradmatt = (t: Tradslag) => META[t]
export function byggKloss(namn: Klossnamn, buf: ArrayBuffer, t: number): Kloss {
  switch (namn) {
    case 'hack': return hack(Math.round(460 * t))
    case 'gavel': return gavel(Math.round(230 * t))
    case 'buske': return buske(Math.round(840 * t))
    case 'sly': return sly(Math.round(110 * Math.max(0.6, t)))
    case 'klot': return klot(Math.round(620 * t))
    case 'kon': return kon(Math.round(1000 * Math.max(0.7, t)))
    case 'gras': return gras(Math.round(110 * Math.max(0.5, t)))
    case 'ort': return ort(Math.round(70 * Math.max(0.5, t)))
    default: return trad(namn, buf, Math.min(1, Math.max(0.35, t)))
  }
}
