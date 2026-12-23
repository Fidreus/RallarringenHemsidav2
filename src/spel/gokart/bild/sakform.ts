/**
 * Formbygge för banans saker: små former samlas till en geometri med färg och yta per hörn, så att nästan allt
 * kan dela ett enda material (sakyta.ts) och varje sort blir ett ritanrop.
 */
import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, Matrix4, Vector3 } from 'three/webgpu'

/** Hur ytan ser ut på nära håll. */
export const SLAG = { slat: 0, tra: 1, papper: 2 } as const
export interface Yta {
  farg: number
  grov?: number
  metall?: number
  slag?: number
  /** Egen glöd, gånger färgen: positiv lyser i mörker, negativ alltid. 10, 11, 12 = startlampa 1 till 3. */
  glod?: number
}
/** Ruta i bildkartan: u0, v0, u1, v1. */
export type Ruta = readonly [number, number, number, number]
/** Får ändra färgen på ett hörn, till exempel mörka den nedåt. */
export type Farga = (x: number, y: number, z: number, c: Color) => void

/** Som `metall`: sopad ren, ingen snö lägger sig här. */
export const SOPAD = -1
/** Så långt bort från bildkartans 0..1 ligger de uv som räknas i meter (för ådring och fibrer). */
export const METER = -100
const A = new Vector3(), B = new Vector3(), C = new Vector3(), D = new Vector3(), S = new Vector3(), U = new Vector3()
const c = new Color(), T = new Matrix4()

export const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z)
/** Vrid (gir, sedan lutning kring z, sedan kring x) och flytta. */
export const flytt = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1) =>
  new Matrix4().makeRotationY(ry).multiply(T.makeRotationZ(rz)).multiply(T.makeRotationX(rx)).multiply(T.makeScale(s, s, s)).setPosition(x, y, z)

export class Form {
  #p: number[] = []; #n: number[] = []; #u: number[] = []; #c: number[] = []; #y: number[] = []; #i: number[] = []
  /** Yttre matris för allt som läggs till. */
  bas = new Matrix4()
  /** Knuffar varje hörn innan `bas`, till exempel för att smalna av en låda nedåt. */
  forma: ((p: Vector3) => void) | null = null
  /** `enkel`: lådor utan fasade kanter, 12 trianglar i stället för 44. För den lägsta nivån. */
  constructor(public enkel = false) {}
  get trianglar() { return this.#i.length / 3 }
  get antal() { return this.#p.length / 3 }

  horn(p: Vector3, n: Vector3, u: number, v: number, y: Yta, farg?: Farga) {
    A.copy(p)
    this.forma?.(A)
    A.applyMatrix4(this.bas); B.copy(n).transformDirection(this.bas)
    c.set(y.farg)
    farg?.(p.x, p.y, p.z, c)
    this.#p.push(A.x, A.y, A.z); this.#n.push(B.x, B.y, B.z); this.#u.push(u, v)
    this.#c.push(c.r, c.g, c.b, y.slag ?? 0); this.#y.push(y.grov ?? 0.6, y.metall ?? 0, y.glod ?? 0)
    return this.#p.length / 3 - 1
  }
  tri(a: number, b: number, d: number) { this.#i.push(a, b, d) }
  fyrkant(a: number, b: number, d: number, e: number) { this.#i.push(a, b, d, a, d, e) }

  /** Låda med fasade kanter som ser rundade ut: 24 hörn, 44 trianglar. Ådringen följer den längsta sidan. Med `ruta` får alla sidor samma bild. */
  lada(b: number, h: number, d: number, m: Matrix4, y: Yta, fas = 0.008, farg?: Farga, ruta?: Ruta) {
    const { enkel } = this, H = [b / 2, h / 2, d / 2], f = enkel ? 0 : Math.min(fas, H[0] * 0.49, H[1] * 0.49, H[2] * 0.49), lang = H.indexOf(Math.max(...H)), id: number[][] = []
    const p = v3(0, 0, 0), n = v3(0, 0, 0)
    for (let k = 0; k < 8; k++) {
      const s = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1], rad: number[] = []
      for (let a = 0; a < 3; a++) {
        const q = [0, 1, 2].map((j) => s[j] * (j === a ? H[j] : H[j] - f)), langs = a === lang ? (a + 1) % 3 : lang, tvars = 3 - a - langs
        p.set(q[0], q[1], q[2]).applyMatrix4(m)
        n.set(a === 0 ? s[0] : 0, a === 1 ? s[1] : 0, a === 2 ? s[2] : 0).transformDirection(m)
        const u = q[langs], w = q[tvars]
        rad.push(ruta ? this.horn(p, n, u < 0 ? ruta[0] : ruta[2], w < 0 ? ruta[1] : ruta[3], y, farg) : this.horn(p, n, METER + u, METER + w + a * 0.37, y, farg))
      }
      id.push(rad)
    }
    const yta = (a: number, b1: number, c1: number, d1: number, ut: boolean) => (ut ? this.fyrkant(a, b1, c1, d1) : this.fyrkant(a, d1, c1, b1))
    for (let a = 0; a < 3; a++) {
      const u = 1 << ((a + 1) % 3), w = 1 << ((a + 2) % 3)
      for (const s of [0, 1 << a]) yta(id[s][a], id[s | u][a], id[s | u | w][a], id[s | w][a], s > 0)
      if (enkel) continue
      // Kanterna längs a, mellan sidorna i de två andra leden
      const i = (a + 1) % 3, j = (a + 2) % 3
      for (const s of [0, u, w, u | w]) yta(id[s][i], id[s][j], id[s | (1 << a)][j], id[s | (1 << a)][i], s === 0 || s === (u | w))
    }
    if (!enkel) for (let k = 0; k < 8; k++) { const neg = 3 - ((k & 1) + ((k >> 1) & 1) + ((k >> 2) & 1)); if (neg % 2) this.tri(id[k][0], id[k][2], id[k][1]); else this.tri(id[k][0], id[k][1], id[k][2]) }
  }

  /** Rör längs punkter, radie per punkt eller konstant. `platt` trycker ihop tvärsnittet, `upp` styr dess riktning. */
  ror(pkt: readonly Vector3[], r: number | ((t: number) => number), sidor: number, y: Yta, o: { lock?: boolean; platt?: number; upp?: Vector3; farg?: Farga } = {}) {
    const n = pkt.length, bas = this.antal, forra = (o.upp ?? v3(0.13, 1, 0.21)).clone().normalize(), pl = o.platt ?? 1, p = v3(0, 0, 0), q = v3(0, 0, 0)
    let langs = 0
    for (let j = 0; j < n; j++) {
      D.subVectors(pkt[Math.min(n - 1, j + 1)], pkt[Math.max(0, j - 1)]).normalize()
      if (Math.abs(D.dot(forra)) > 0.98) forra.set(D.y, D.z, D.x)
      S.crossVectors(D, forra).normalize(); U.crossVectors(S, D).normalize(); forra.copy(U)
      if (j) langs += pkt[j].distanceTo(pkt[j - 1])
      const R = typeof r === 'number' ? r : r(j / (n - 1)), sx = S.x, sy = S.y, sz = S.z, ux = U.x, uy = U.y, uz = U.z
      for (let k = 0; k <= sidor; k++) {
        const v = (k / sidor) * Math.PI * 2 + Math.PI / sidor, x = Math.cos(v), w = Math.sin(v)
        p.set(pkt[j].x + (sx * x + ux * w * pl) * R, pkt[j].y + (sy * x + uy * w * pl) * R, pkt[j].z + (sz * x + uz * w * pl) * R)
        q.set(sx * x * pl + ux * w, sy * x * pl + uy * w, sz * x * pl + uz * w).normalize()
        this.horn(p, q, METER + langs, METER + (k / sidor) * R * 6.28, y, o.farg)
        if (j < n - 1 && k < sidor) { const a = bas + j * (sidor + 1) + k; this.fyrkant(a, a + sidor + 1, a + sidor + 2, a + 1) }
      }
    }
    if (o.lock) for (const j of [0, n - 1]) {
      q.subVectors(pkt[j], pkt[j ? n - 2 : 1]).normalize()
      const m = this.horn(pkt[j], q, METER, METER, y, o.farg), P = this.#p, ring: number[] = []
      // Hörnen ligger redan i yttre ramen, så de skrivs direkt
      for (let k = 0; k < sidor; k++) { const f = bas + j * (sidor + 1) + k; ring.push(this.horn(p.set(0, 0, 0), q, METER, METER, y, o.farg)); const g = ring[k] * 3; P[g] = P[f * 3]; P[g + 1] = P[f * 3 + 1]; P[g + 2] = P[f * 3 + 2] }
      for (let k = 0; k < sidor; k++) { const g = ring[(k + 1) % sidor]; if (j) this.tri(m, g, ring[k]); else this.tri(m, ring[k], g) }
    }
  }

  /** Svarvad form kring y: [radie, höjd] nerifrån och upp. Hörn som viker mer än `skarp` radianer får egna normaler. */
  svarv(profil: readonly (readonly [number, number])[], sidor: number, y: Yta | ((del: number) => Yta), m: Matrix4 = new Matrix4(), skarp = 0.7, farg?: Farga, ruta?: Ruta) {
    const vinkel = (i: number) => Math.atan2(profil[i + 1][1] - profil[i][1], profil[i + 1][0] - profil[i][0]), p = v3(0, 0, 0), n = v3(0, 0, 0)
    let forra: number[] | null = null, langs = 0
    const hojd = profil[profil.length - 1][1] - profil[0][1]
    for (let i = 0; i < profil.length - 1; i++) {
      const [r0, y0] = profil[i], [r1, y1] = profil[i + 1], v = vinkel(i), l = Math.hypot(r1 - r0, y1 - y0), yt = typeof y === 'function' ? y(i) : y
      const fore = i && Math.abs(vinkel(i - 1) - v) < skarp ? (vinkel(i - 1) + v) / 2 : v, efter = i < profil.length - 2 && Math.abs(vinkel(i + 1) - v) < skarp ? (vinkel(i + 1) + v) / 2 : v
      const ring = (r: number, h: number, a: number, L: number) => {
        const ut: number[] = []
        for (let k = 0; k <= sidor; k++) {
          const t = (k / sidor) * Math.PI * 2, s = Math.sin(t), co = Math.cos(t)
          p.set(r * s, h, r * co).applyMatrix4(m); n.set(Math.sin(a) * s, -Math.cos(a), Math.sin(a) * co).transformDirection(m)
          ut.push(ruta ? this.horn(p, n, ruta[0] + (ruta[2] - ruta[0]) * (k / sidor), ruta[1] + (ruta[3] - ruta[1]) * ((h - profil[0][1]) / hojd), yt, farg) : this.horn(p, n, METER + L, METER + (k / sidor) * Math.max(r0, r1) * 6.28, yt, farg))
        }
        return ut
      }
      const a = forra && typeof y !== 'function' && fore !== v ? forra : ring(r0, y0, fore, langs), b = ring(r1, y1, efter, langs + l)
      langs += l
      for (let k = 0; k < sidor; k++) { if (r0 > 1e-4) this.tri(a[k], a[k + 1], b[k + 1]); if (r1 > 1e-4) this.tri(a[k], b[k + 1], b[k]) }
      forra = b
    }
  }

  /** Rund kropp. `form` får knuffa punkterna, normalerna räknas då om. */
  klot(r: number, detalj: number, m: Matrix4, y: Yta, form?: (p: Vector3) => void, farg?: Farga) {
    const g = new IcosahedronGeometry(1, detalj), P = g.attributes.position, karta = new Map<string, number>(), id: number[] = [], pkt: Vector3[] = [], nor: Vector3[] = []
    for (let k = 0; k < P.count; k++) {
      const p = v3(P.getX(k), P.getY(k), P.getZ(k)), nyckel = `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`
      let i = karta.get(nyckel)
      if (i === undefined) { i = pkt.length; karta.set(nyckel, i); form?.(p); pkt.push(p.multiplyScalar(r)); nor.push(v3(0, 0, 0)) }
      id.push(i)
    }
    g.dispose()
    for (let k = 0; k < id.length; k += 3) { C.subVectors(pkt[id[k + 1]], pkt[id[k]]).cross(D.subVectors(pkt[id[k + 2]], pkt[id[k]])); for (let q = 0; q < 3; q++) nor[id[k + q]].add(C) }
    const bas = this.antal, n = v3(0, 0, 0)
    pkt.forEach((p, k) => { n.copy(nor[k]).normalize().transformDirection(m); this.horn(p.applyMatrix4(m), n, METER + p.x + p.y * 0.3, METER + p.z + p.y * 0.8, y, farg) })
    for (let k = 0; k < id.length; k += 3) this.tri(bas + id[k], bas + id[k + 1], bas + id[k + 2])
  }

  /** Plan bild i xy-planet, vänd mot +z. */
  bild(b: number, h: number, ruta: Ruta, m: Matrix4, y: Yta) {
    const p = v3(0, 0, 0), n = v3(0, 0, 1).transformDirection(m), id = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, q]) => this.horn(p.set((x * b) / 2, (q * h) / 2, 0).applyMatrix4(m), n, x < 0 ? ruta[0] : ruta[2], q < 0 ? ruta[1] : ruta[3], y))
    this.fyrkant(id[0], id[1], id[2], id[3])
  }

  /** Enkel triangel med egen normal, till exempel ett strå. */
  flik(a: Vector3, b: Vector3, d: Vector3, n: Vector3, y: Yta, farg?: Farga) {
    this.tri(this.horn(a, n, METER, METER, y, farg), this.horn(b, n, METER, METER + 0.01, y, farg), this.horn(d, n, METER + 0.1, METER, y, farg))
  }

  klar() {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.#p, 3))
    g.setAttribute('normal', new Float32BufferAttribute(this.#n, 3))
    g.setAttribute('uv', new Float32BufferAttribute(this.#u, 2))
    g.setAttribute('color', new Float32BufferAttribute(this.#c, 4))
    g.setAttribute('yta', new Float32BufferAttribute(this.#y, 3))
    g.setIndex(this.#i)
    g.computeBoundingSphere()
    return g
  }
}

/** Mörkar nedåt: billig skugga där en sak möter marken. */
export const markskugga = (y0: number, y1: number, styrka = 0.45): Farga => (_x, y, _z, f) => { const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0))); f.multiplyScalar(1 - styrka * (1 - t) * (1 - t)) }
