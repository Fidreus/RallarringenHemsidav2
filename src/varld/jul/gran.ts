import { Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import { blanda, klamp, mjuk, v3, type Bygge } from './bygge'
import type { Kort } from './barr'

export interface GranVal {
  x: number; z: number
  hojd: number
  /** Kronans radie nertill. */
  radie: number
  /** Avstånd mellan grenvarven och antal grenar per varv. */
  varv: number; grenar: number
  /** Avstånd mellan sidokvistarna på en gren. */
  tathet: number
  /** Största längd på en kvistflik. */
  flik: number
  /** Kvistar som ligger djupare in i kronan än så (0..1) glesas ut. */
  gallra: number
  /** Minsta avstånd mellan lamporna. */
  lampavstand: number
  /** Snöns yta: dit ner når de nedersta grenarna, men inte längre. */
  golv: number
}

const BARK = { farg: 0x5a4636, grov: 0.95, ton: 0.2 }

/** Bygger en gran gren för gren: stam, grenar som hänger under snön, kvistflikar åt sidorna och småkvistar. */
export function byggGran(o: GranVal, rnd: () => number, tra: Bygge) {
  const kort: Kort[] = [], kuddar: Matrix4[] = [], fasten: { p: Vector3; ut: Vector3 }[] = []
  const bas = v3(o.x, 0, o.z), H = o.hojd, y0 = Math.min(0.32, H * 0.07), upp = v3(0, 1, 0), r = (a: number, b: number) => a + (b - a) * rnd()
  const kronradie = (y: number) => { const t = klamp((y - y0) / (H - y0)); return o.radie * ((1 - t) ** 0.94 * 0.97 + 0.03) * mjuk(-0.02, 0.05, t + 0.02) }
  tra.ror(Array.from({ length: 9 }, (_, k) => v3(o.x + Math.sin(k * 1.3) * 0.01 * H / 7, k / 8 * H * 0.97 - 0.05, o.z + Math.cos(k * 1.7) * 0.01 * H / 7)), (t) => blanda(H * 0.0125, H * 0.002, t), 8, BARK)

  const kvist = (p: Vector3, d: Vector3, n: Vector3, l: number, slag: number, boj: number, sno: number, morker = 1) => {
    // Kvistar som pekar ner i snön viker av längs med den
    const under = o.golv - (p.y + (d.y - boj) * l)
    if (under > 0) { d.y = Math.min(0.3, d.y + under / l); d.normalize(); n.addScaledVector(d, -n.dot(d)).normalize() }
    const ex = p.x + d.x * l * 0.6 - o.x, ez = p.z + d.z * l * 0.6 - o.z, a = Math.hypot(ex, ez), R = Math.max(0.12, kronradie(p.y))
    const oppen = mjuk(0.1, 1.0, a / R) * morker
    if (oppen < o.gallra && rnd() < 0.6) return // skyms av kvistarna utanför
    kort.push({ p: [p.x, p.y, p.z], d: [d.x, d.y, d.z], n: [n.x, n.y, n.z], l, slag, boj, ljus: blanda(0.2, 1, oppen), sno: sno * blanda(0.45, 1, oppen), ton: r(0.72, 1.22), ut: [ex / (a + 0.05), ez / (a + 0.05)] })
  }
  const gren = (y: number, az: number, L: number, t: number) => {
    const e = (blanda(-13, 44, t ** 1.25) + r(-6, 6)) * Math.PI / 180, ut = v3(Math.cos(az), 0, Math.sin(az)), sned = r(-0.14, 0.14), sidan = v3(-ut.z, 0, ut.x), lag = o.golv + 0.02 + r(0, 0.1), hang = r(0.1, 0.24) * (1 - t * 0.8), lyft = r(0.2, 0.7) * (1 - t)
    const P = (s: number) => {
      const p = bas.clone().addScaledVector(ut, Math.cos(e) * L * s).addScaledVector(sidan, sned * L * s * s), h = y + Math.sin(e) * L * s - hang * L * s * s + lyft * L * Math.max(0, s - 0.62) ** 2 - lag
      p.y = lag + 0.07 * Math.log(1 + Math.exp(h / 0.07)) // grenen lägger sig längs snön i stället för att gå igenom den
      return p
    }
    const T = (s: number) => P(s + 0.02).sub(P(s - 0.02)).normalize()
    const steg = 4
    tra.ror(Array.from({ length: steg + 1 }, (_, k) => P((k / steg) * 0.93)), (q) => blanda(0.006 + L * 0.0075, 0.0025, q), 3, BARK)
    const antal = Math.max(2, Math.round(L * 0.84 / o.tathet))
    for (let k = 0; k < antal; k++) for (const si of [-1, 1]) {
      const s = 0.13 + 0.83 * ((k + r(0.1, 0.9)) / antal), t0 = T(s), p = P(s), sida = v3(-t0.z, 0, t0.x).normalize().multiplyScalar(si), v = blanda(62, 38, s) * r(0.85, 1.15) * Math.PI / 180
      const d = t0.clone().multiplyScalar(Math.cos(v)).addScaledVector(sida, Math.sin(v)).addScaledVector(upp, -r(0.02, 0.34) * (1 - t * 0.7)).normalize()
      const l = klamp(L * (1 - s) * 0.62 + r(0.1, 0.2) * (0.5 + o.flik), Math.min(0.13, L * 0.5 + 0.03), Math.min(o.flik, L * 0.75 + 0.05)) * r(0.85, 1.15)
      const n = upp.clone().addScaledVector(sida, r(-0.42, 0.3)).addScaledVector(t0, r(-0.3, 0.2)).normalize(); n.addScaledVector(d, -n.dot(d)).normalize()
      kvist(p, d, n, l, l < 0.2 ? 3 + Math.floor(rnd() * 2) : Math.floor(rnd() * 3), r(0.05, 0.3), r(0.75, 1.12))
      if (rnd() < 0.5) fasten.push({ p: p.clone().addScaledVector(d, l * r(0.55, 0.92)).addScaledVector(upp, -0.12 * l), ut: d.clone() })
    }
    // Toppen av grenen och några kvistar ovanpå och under som ger tjocklek.
    const te = T(0.97); let n = upp.clone().addScaledVector(te, -te.y).normalize()
    const lt = klamp(L * 0.5, 0.11, o.flik * 1.05)
    kvist(P(0.93), te, n, lt, lt < 0.2 ? 3 : Math.floor(rnd() * 3), r(0, 0.15), r(0.8, 1.1)); fasten.push({ p: P(0.93).addScaledVector(te, lt * 0.8), ut: te.clone() })
    const extra = Math.round(L / o.tathet * 2.6) + 3
    for (let k = 0; k < extra; k++) {
      const s = r(0.08, 1), t0 = T(s), si = rnd() < 0.5 ? -1 : 1, sida = v3(-t0.z, 0, t0.x).multiplyScalar(si), under = rnd() < 0.62
      const d = t0.clone().multiplyScalar(r(0.35, 1)).addScaledVector(sida, r(0, 0.8)).addScaledVector(upp, under ? -r(0.35, 1.1) * (1 - t * 0.6) : r(0.1, 0.5)).normalize()
      n = upp.clone().addScaledVector(d, -d.y).normalize()
      kvist(P(s).addScaledVector(sida, r(0, 0.12) * L * (1 - s)), d, n, r(0.6, 1) * Math.min(0.29, 0.1 + o.flik * 0.42, L * 0.7 + 0.05), 3 + Math.floor(rnd() * 2), r(0, 0.2), r(0.7, 1), under ? 0.72 : 1)
    }
    // Snö som ligger i kuddar uppe på grenen.
    const nk = L > 0.35 * o.flik ? Math.round(r(0.7, 1.1) * (0.8 + L / (o.flik * 1.25))) : (rnd() < 0.35 ? 1 : 0)
    for (let k = 0; k < nk; k++) {
      const s = klamp(0.34 + 0.62 * ((k + r(0.15, 0.9)) / nk)), t0 = T(s), f = o.flik / 0.55, sida = v3(-t0.z, 0, t0.x).normalize(), off = r(-0.5, 0.5) * L * (1 - s) * 0.45
      const x = t0, z = sida, y1 = v3(0, 0, 0).crossVectors(z, x).normalize(); if (y1.y < 0) y1.negate()
      if (y1.y < 0.72) continue
      const m = new Matrix4().makeBasis(x.clone().multiplyScalar(r(0.1, 0.24) * f), y1.multiplyScalar(r(0.03, 0.062) * f), z.clone().multiplyScalar(r(0.055, 0.125) * f))
      m.setPosition(P(s).addScaledVector(sida, off).addScaledVector(upp, 0.012 * f + 0.006 - Math.abs(off) * 0.16)); kuddar.push(m)
    }
  }
  let az = rnd() * 6
  for (let y = y0; y < H - o.varv * 0.5;) {
    const t = (y - y0) / (H - y0), R = kronradie(y), n = Math.max(5, Math.round(o.grenar * blanda(1, 0.62, t)))
    for (let k = 0; k < n; k++) gren(y + r(-0.18, 0.18) * o.varv, az + ((k + r(-0.22, 0.22)) / n) * Math.PI * 2, R * r(0.84, 1.13), t)
    const m = Math.round(n * 0.7)
    for (let k = 0; k < m; k++) gren(y + o.varv * r(0.3, 0.7), az + ((k + r(0, 1)) / m) * Math.PI * 2, R * r(0.55, 0.88), t)
    az += 2.4; y += o.varv * blanda(1.12, 0.72, t)
  }
  // Toppskottet.
  const topp = v3(o.x, H, o.z)
  for (let k = 0; k < 11; k++) {
    const q = k / 11, a = k * 2.4, d = v3(Math.cos(a) * 0.75, 0.75, Math.sin(a) * 0.75).normalize(), y = H - 0.05 - q * o.varv * 1.5
    kvist(v3(o.x, y, o.z), d, v3(0, 0, 0).crossVectors(d, v3(-Math.sin(a), 0, Math.cos(a))).normalize(), blanda(0.05, 0.17, q) * (0.6 + o.flik * 0.8), 3 + (k % 2), 0.05, 0.9)
  }
  kvist(v3(o.x, H - 0.3 * o.flik / 0.5, o.z), upp.clone(), v3(1, 0, 0), 0.34 * o.flik / 0.5, 3, 0, 0.4)

  // Lampor: jämnt spridda över kronan, i kvistarnas ytterändar.
  const lampor: { p: Vector3; ut: Vector3 }[] = []
  for (const f of fasten.map((f) => ({ f, k: rnd() })).sort((a, b) => a.k - b.k).map((a) => a.f)) {
    const a = Math.hypot(f.p.x - o.x, f.p.z - o.z), R = kronradie(f.p.y)
    if (f.p.y < 0.2 || a < R * 0.66 || f.p.y > H - 0.12) continue
    const dm = o.lampavstand * blanda(1, 0.62, f.p.y / H)
    if (lampor.some((l) => l.p.distanceToSquared(f.p) < dm * dm)) continue
    lampor.push(f)
  }
  return { kort, kuddar, lampor, topp, kronradie }
}

/** Ordnar lamporna i en spiral uppifrån och ner, så att en sladd kan dras mellan dem. */
export function spiral(lampor: { p: Vector3; ut: Vector3 }[], mitt: Vector3, stig: number) {
  const v = (p: Vector3) => (Math.atan2(p.z - mitt.z, p.x - mitt.x) / (Math.PI * 2) + 1) % 1
  return [...lampor].map((l) => { const q = v(l.p), y = (mitt.y - l.p.y) / stig; return { l, k: Math.round(y - q) + q } }).sort((a, b) => a.k - b.k).map((a) => a.l)
}
export const vand = (d: Vector3) => new Quaternion().setFromUnitVectors(v3(0, 1, 0), d)
