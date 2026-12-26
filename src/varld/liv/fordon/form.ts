/** Formbygge för fordonen: dukar, rör, lådor och svarvade former samlas till ett enda nät med färg, yta och rörlig led per hörn. */
import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, Matrix4, ShapeUtils, Sphere, Vector2, Vector3 } from 'three/webgpu'

/** Mönster som räknas i shadern. Från GLAS och uppåt bor de i det genomskinliga nätet. */
export const SLAG = { slat: 0, lack: 1, dack: 2, tra: 3, tyg: 4, reflex: 5, sno: 6, galler: 7, plat: 8, gran: 9, kedja: 10, maskin: 11, glas: 20, mark: 21, rok: 22, stank: 23, varnpol: 24, gloria: 25, lampglas: 26 } as const
/** Vad som lyser. Från VINTER och uppåt: när delen finns. */
export const LAMPA = { fram: 1, bak: 2, stopp: 3, vanster: 4, hoger: 5, back: 6, arbete: 7, varning: 8, vinter: 20, sommar: 21, forare: 22, gran: 23, paket: 24, kapell: 25, rulle: 26, mossa: 27 } as const
/** Hur delen rör sig. Alla utom hjulen gungar med karossen. `redskap` följer lastararmen utan att vridas, `vinge` vrids dessutom kring plogens mitt (led.x = vilken sida, och hur mycket den följer med). */
export const LED = { kaross: 0, hjul: 1, styrhjul: 2, styr: 3, arm: 5, vev: 6, pedal: 7, framvagn: 8, framhjul: 9, still: 10, redskap: 11, vinge: 12, tunghjul: 13 } as const
/** Läggs till leden på allt som sitter framför midjan på ett midjestyrt fordon. */
export const FRAMFOR = 100

export interface Yta { f: number; ra?: number; me?: number; ao?: number; slag?: number; lampa?: number }
export type P3 = readonly [number, number, number]

export const v3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const A = v3(), B = v3(), C = v3(), D = v3(), S = v3(), U = v3(), c = new Color(), T1 = new Matrix4()
/** Vrid (gir, sedan kring x, sedan kring z) och flytta. */
export const flytt = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new Matrix4().makeRotationY(ry).multiply(T1.makeRotationX(rx)).multiply(T1.makeRotationZ(rz)).setPosition(x, y, z)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const mjuk = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Rät linje mellan tabellens punkter [x, y], sorterad i x. */
export const tabell = (t: readonly (readonly [number, number])[], x: number) => {
  if (x <= t[0][0]) return t[0][1]
  for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return lerp(t[i - 1][1], t[i][1], (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0] || 1))
  return t[t.length - 1][1]
}
/** Mjuk kurva genom punkterna (Catmull-Rom), `steg` bitar mellan två. `spegel`: ändarna ligger på mittlinjen x = 0 och fortsätter spegelvänt. */
export function kurva(pkt: readonly P3[], steg: number, spegel = false) {
  const n = pkt.length - 1, sp = (p: P3): P3 => (spegel ? [-p[0], p[1], p[2]] : p), ut: Vector3[] = [], q = (i: number): P3 => (i < 0 ? (spegel ? sp(pkt[1]) : pkt[0]) : i > n ? (spegel ? sp(pkt[n - 1]) : pkt[n]) : pkt[i])
  for (let i = 0; i < pkt.length - 1; i++) for (let s = 0; s < steg; s++) {
    const t = s / steg, t2 = t * t, t3 = t2 * t, w = [-t3 + 2 * t2 - t, 3 * t3 - 5 * t2 + 2, -3 * t3 + 4 * t2 + t, t3 - t2], k = [0, 1, 2].map((a) => 0.5 * [0, 1, 2, 3].reduce((r, j) => r + w[j] * q(i - 1 + j)[a], 0))
    ut.push(v3(k[0], k[1], k[2]))
  }
  ut.push(v3(...pkt[pkt.length - 1]))
  return ut
}

export interface Duk {
  /** Kolumner och rader där ytan har ett skarpt veck. */
  skarpI?: readonly number[]; skarpJ?: readonly number[]
  uv?: (i: number, j: number) => readonly [number, number]
  /** Normalerna pekar bort från punkten. Utan den: di x dj. */
  mitt?: Vector3
}

/** Roten ur färgen i linjärt ljus, en gång per kulör. */
const farger = new Map<number, [number, number, number]>()

export class Bygge {
  #p: number[] = []; #n: number[] = []; #u: number[] = []; #f: number[] = []; #d: number[] = []; #l: number[] = []; #i: number[] = []
  /** Läggs på allt som byggs. */
  bas = new Matrix4()
  /** -1 = spegelvänt, för vänster och höger sida av samma sak. */
  sx = 1
  led: readonly [number, number, number, number] = [0, 0, 0, LED.kaross]
  /** Mindre fasade kanter än så här blir raka, för en enklare form. */
  minstaFas = 0
  get trianglar() { return this.#i.length / 3 }

  /** Bygger samma sak på båda sidor. */
  spegla(gor: (s: number) => void) { for (const s of [1, -1]) { this.sx = s; gor(s) } this.sx = 1 }
  /** Allt i `gor` får matrisen och leden. */
  med(m: Matrix4 | null, led: readonly [number, number, number, number] | null, gor: () => void) {
    const { bas, led: forra } = this
    if (m) this.bas = bas.clone().multiply(m)
    if (led) this.led = led
    gor()
    this.bas = bas; this.led = forra
  }

  horn(p: Vector3, n: Vector3, u: number, v: number, y: Yta, led = this.led) {
    A.copy(p).applyMatrix4(this.bas); B.copy(n).transformDirection(this.bas)
    let f = farger.get(y.f)
    if (!f) { c.set(y.f); farger.set(y.f, (f = [Math.sqrt(c.r) * 255, Math.sqrt(c.g) * 255, Math.sqrt(c.b) * 255])) }
    this.#p.push(A.x * this.sx, A.y, A.z); this.#n.push(B.x * this.sx, B.y, B.z); this.#u.push(u, v)
    this.#f.push(f[0], f[1], f[2], (y.ra ?? 0.6) * 255)
    this.#d.push((y.me ?? 0) * 255, (y.ao ?? 1) * 255, y.slag ?? 0, y.lampa ?? 0)
    this.#l.push(led[0] * this.sx, led[1], led[2], led[3])
    return this.#p.length / 3 - 1
  }
  tri(a: number, b: number, d: number) { if (this.sx > 0) this.#i.push(a, b, d); else this.#i.push(a, d, b) }
  fyrkant(a: number, b: number, d: number, e: number) { this.tri(a, b, d); this.tri(a, d, e) }

  /** Yta genom n x m punkter med mjuka normaler. `yta` per ruta, null = hål. */
  duk(n: number, m: number, punkt: (i: number, j: number, ut: Vector3) => void, yta: Yta | ((i: number, j: number) => Yta | null), o: Duk = {}) {
    const P: Vector3[] = [], nor = new Map<number, Vector3>(), sI = new Int32Array(n), sJ = new Int32Array(m), id = new Map<Yta, number>(), horn = new Map<number, number>()
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = v3(); punkt(i, j, p); P.push(p) }
    for (let i = 1, s = 0; i < n; i++) { if (o.skarpI?.includes(i)) s++; sI[i] = s }
    for (let j = 1, s = 0; j < m; j++) { if (o.skarpJ?.includes(j)) s++; sJ[j] = s }
    const nyckel = (i: number, j: number, ci: number, cj: number) => ((i * m + j) * 32 + sI[ci]) * 32 + sJ[cj], H = [[0, 0], [1, 0], [1, 1], [0, 1]]
    let at = 0
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) {
      const a = P[i * m + j], b = P[(i + 1) * m + j], d = P[(i + 1) * m + j + 1], e = P[i * m + j + 1]
      C.subVectors(d, a).cross(D.subVectors(e, b))
      if (o.mitt) at += C.dot(S.addVectors(a, d).multiplyScalar(0.5).sub(o.mitt))
      for (const [x, y] of H) { const k = nyckel(i + x, j + y, i, j), v = nor.get(k); if (v) v.add(C); else nor.set(k, C.clone()) }
    }
    const vand = at < 0
    for (const v of nor.values()) { v.normalize(); if (vand) v.negate() }
    // Mittlinjen på en spegelvänd halva: normalen ligger i mittplanet
    for (const [k, v] of nor) if (Math.abs(P[Math.floor(k / 1024)].x) < 1e-5 && this.bas.elements[12] === 0) { v.x = 0; v.normalize() }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) {
      const y = typeof yta === 'function' ? yta(i, j) : yta
      if (!y) continue
      let yi = id.get(y)
      if (yi === undefined) id.set(y, (yi = id.size))
      const h = H.map(([x, w]) => {
        const k = nyckel(i + x, j + w, i, j), kk = k * 64 + yi!
        let q = horn.get(kk)
        if (q === undefined) { const uv = o.uv?.(i + x, j + w); horn.set(kk, (q = this.horn(P[(i + x) * m + j + w], nor.get(k)!, uv?.[0] ?? 0, uv?.[1] ?? 0, y))) }
        return q
      }), q = H.map(([x, w]) => P[(i + x) * m + j + w])
      const yta3 = (a: number, b: number, d: number) => { if (C.subVectors(q[b], q[a]).cross(D.subVectors(q[d], q[a])).lengthSq() > 1e-12) { if (vand) this.tri(h[a], h[d], h[b]); else this.tri(h[a], h[b], h[d]) } }
      yta3(0, 1, 2); yta3(0, 2, 3)
    }
  }

  /** Låda med fasade kanter. fas = 0 ger tolv trianglar. uv i meter, u längs den längsta sidan. */
  lada(b: number, h: number, d: number, m: Matrix4, y: Yta, fas = 0) {
    if (fas < this.minstaFas) fas = 0
    const H = [b / 2, h / 2, d / 2], f = Math.min(fas, H[0] * 0.49, H[1] * 0.49, H[2] * 0.49), lang = H.indexOf(Math.max(...H)), id: number[][] = [], p = v3(), n = v3()
    for (let k = 0; k < 8; k++) {
      const s = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1]
      id.push([0, 1, 2].map((a) => {
        const q = [0, 1, 2].map((j) => s[j] * (j === a ? H[j] : H[j] - f)), langs = a === lang ? (a + 1) % 3 : lang
        p.set(q[0], q[1], q[2]).applyMatrix4(m); n.set(a === 0 ? s[0] : 0, a === 1 ? s[1] : 0, a === 2 ? s[2] : 0).transformDirection(m)
        return this.horn(p, n, q[langs], q[3 - a - langs], y)
      }))
    }
    const yta = (a: number, b1: number, c1: number, d1: number, ut: boolean) => (ut ? this.fyrkant(a, b1, c1, d1) : this.fyrkant(a, d1, c1, b1))
    for (let a = 0; a < 3; a++) {
      const u = 1 << ((a + 1) % 3), w = 1 << ((a + 2) % 3), i = (a + 1) % 3, j = (a + 2) % 3
      for (const s of [0, 1 << a]) yta(id[s][a], id[s | u][a], id[s | u | w][a], id[s | w][a], s > 0)
      if (f) for (const s of [0, u, w, u | w]) yta(id[s][i], id[s][j], id[s | (1 << a)][j], id[s | (1 << a)][i], s === 0 || s === (u | w))
    }
    if (f) for (let k = 0; k < 8; k++) { const neg = 3 - ((k & 1) + ((k >> 1) & 1) + ((k >> 2) & 1)); if (neg % 2) this.tri(id[k][0], id[k][2], id[k][1]); else this.tri(id[k][0], id[k][1], id[k][2]) }
  }

  /** Skiva ur tjock plåt: konturen [z, y] med hål, `tjock` meter i sidled kring x. Kanterna är mjuka där konturen svänger lite. uv i meter, på maskinlack hur mycket snö som får ligga på kanterna. */
  skiva(pkt: readonly (readonly [number, number])[], x: number, tjock: number, y: Yta, o: { hal?: readonly (readonly (readonly [number, number])[])[]; kant?: Yta; sno?: number } = {}) {
    const vand = (k: readonly (readonly [number, number])[], moturs: boolean) => { const a = k.map((q) => new Vector2(q[0], q[1])); return ShapeUtils.isClockWise(a) === moturs ? a.reverse() : a }
    const ut = vand(pkt, true), hal = (o.hal ?? []).map((h) => vand(h, false)), alla = [ut, ...hal], yk = o.kant ?? y, sno = o.sno ?? 0.85, lack = y.slag === SLAG.maskin, p = v3(), n = v3()
    const tri = ShapeUtils.triangulateShape(ut, hal), P = alla.flat()
    for (const s of [-1, 1]) {
      const id = P.map((q) => this.horn(p.set(x + (s * tjock) / 2, q.y, q.x), n.set(s, 0, 0), lack ? 0 : q.x, lack ? 0 : q.y, y))
      for (const [a, b, d] of tri) if (s < 0) this.tri(id[a], id[b], id[d]); else this.tri(id[a], id[d], id[b])
    }
    for (const k of alla) {
      const m = k.length, nor = k.map((q, i) => { const r = k[(i + 1) % m]; return new Vector2(r.y - q.y, q.x - r.x).normalize() })
      for (let i = 0; i < m; i++) {
        const horn = (j: number, granne: number, s: number) => { const g = nor[(granne + m) % m], e = nor[i], mjukt = g.dot(e) > 0.78, q = k[j % m]; return this.horn(p.set(x + (s * tjock) / 2, q.y, q.x), n.set(0, e.y + (mjukt ? g.y : 0), e.x + (mjukt ? g.x : 0)).normalize(), sno, 0, yk) }
        this.fyrkant(horn(i, i - 1, -1), horn(i, i - 1, 1), horn(i + 1, i + 1, 1), horn(i + 1, i + 1, -1))
      }
    }
  }

  /** Rör längs punkter. uv: meter längs röret och varvet 0..1. `led` = egen led längs röret, för en cylinder mellan två delar som rör sig olika. */
  ror(pkt: readonly (Vector3 | P3)[], r: number | ((t: number) => number), sidor: number, y: Yta, o: { lock?: boolean; platt?: number; upp?: Vector3; ring?: boolean; led?: (t: number) => readonly [number, number, number, number] } = {}) {
    const P = pkt.map((q) => (q instanceof Vector3 ? q : v3(...q))), n = P.length, ringar: number[][] = [], forra = (o.upp ?? v3(0.13, 1, 0.21)).clone().normalize(), pl = o.platt ?? 1, p = v3(), q = v3()
    let langs = 0
    for (let j = 0; j < n; j++) {
      if (o.ring) D.subVectors(P[(j + 1) % (n - 1)], P[(j + n - 2) % (n - 1)]).normalize()
      else D.subVectors(P[Math.min(n - 1, j + 1)], P[Math.max(0, j - 1)]).normalize()
      if (Math.abs(D.dot(forra)) > 0.98) forra.set(D.y, D.z, D.x)
      S.crossVectors(D, forra).normalize(); U.crossVectors(S, D).normalize()
      if (!o.upp) forra.copy(U)
      if (j) langs += P[j].distanceTo(P[j - 1])
      const R = typeof r === 'number' ? r : r(j / (n - 1)), s = S.clone(), u = U.clone(), ring: number[] = []
      for (let k = 0; k <= sidor; k++) {
        const v = (k / sidor) * Math.PI * 2 + Math.PI / sidor, x = Math.cos(v), w = Math.sin(v)
        p.copy(P[j]).addScaledVector(s, x * R).addScaledVector(u, w * R * pl); q.set(0, 0, 0).addScaledVector(s, x * pl).addScaledVector(u, w).normalize()
        ring.push(this.horn(p, q, langs, k / sidor, y, o.led?.(j / (n - 1))))
        if (j && k) { const f = ringar[j - 1]; this.fyrkant(f[k - 1], ring[k - 1], ring[k], f[k]) }
      }
      ringar.push(ring)
      if (o.lock && (j === 0 || j === n - 1)) {
        q.copy(D).multiplyScalar(j ? 1 : -1)
        const id = Array.from({ length: sidor }, (_, k) => { const v = (k / sidor) * Math.PI * 2 + Math.PI / sidor; return this.horn(p.copy(P[j]).addScaledVector(s, Math.cos(v) * R).addScaledVector(u, Math.sin(v) * R * pl), q, 0, 0, y, o.led?.(j / (n - 1))) })
        for (let k = 1; k < sidor - 1; k++) if (j) this.tri(id[0], id[k + 1], id[k]); else this.tri(id[0], id[k], id[k + 1])
      }
    }
  }

  /** Svarvad form kring x-axeln: [radie, x] i ordning. Hörn som viker mer än `skarp` radianer får egna normaler. En väg mot +x har normalen utåt, en mot axeln har den mot +x. uv: varvet i radianer och `tvars` per punkt. */
  svarv(profil: readonly (readonly [number, number])[], sidor: number, y: Yta | ((bit: number) => Yta | null), skarp = 0.6, varv: readonly [number, number] = [0, Math.PI * 2], tvars?: readonly number[]) {
    const n = profil.length, dir = (i: number) => { const l = Math.hypot(profil[i + 1][0] - profil[i][0], profil[i + 1][1] - profil[i][1]) || 1; return [(profil[i + 1][0] - profil[i][0]) / l, (profil[i + 1][1] - profil[i][1]) / l] }, p = v3(), q = v3()
    for (let i = 0; i < n - 1; i++) {
      const yt = typeof y === 'function' ? y(i) : y, d = dir(i)
      if (!yt) continue
      const norm = (g: number) => { if (g < 0 || g > n - 2) return d; const e = dir(g); return e[0] * d[0] + e[1] * d[1] > Math.cos(skarp) ? [e[0] + d[0], e[1] + d[1]] : d }
      const ring = (k: number, e: number[]) => Array.from({ length: sidor + 1 }, (_, s) => { const v = lerp(varv[0], varv[1], s / sidor), r = profil[k][0]; return this.horn(p.set(profil[k][1], r * Math.cos(v), r * Math.sin(v)), q.set(-e[0], e[1] * Math.cos(v), e[1] * Math.sin(v)).normalize(), v, tvars?.[k] ?? 0, yt) })
      const a = ring(i, norm(i - 1)), b = ring(i + 1, norm(i + 1))
      for (let k = 0; k < sidor; k++) { if (profil[i][0] > 1e-4) this.tri(a[k], a[k + 1], b[k + 1]); if (profil[i + 1][0] > 1e-4) this.tri(a[k], b[k + 1], b[k]) }
    }
  }

  /** Rund kropp med halvaxlarna `r`. */
  klot(r: P3, detalj: number, m: Matrix4, y: Yta, form?: (p: Vector3) => void) {
    const g = new IcosahedronGeometry(1, detalj), P = g.attributes.position, karta = new Map<string, number>(), id: number[] = [], pkt: Vector3[] = [], nor: Vector3[] = []
    for (let k = 0; k < P.count; k++) {
      const p = v3(P.getX(k), P.getY(k), P.getZ(k)), nyckel = `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`
      let i = karta.get(nyckel)
      if (i === undefined) { i = pkt.length; karta.set(nyckel, i); p.set(p.x * r[0], p.y * r[1], p.z * r[2]); form?.(p); pkt.push(p); nor.push(v3()) }
      id.push(i)
    }
    g.dispose()
    for (let k = 0; k < id.length; k += 3) { C.subVectors(pkt[id[k + 1]], pkt[id[k]]).cross(D.subVectors(pkt[id[k + 2]], pkt[id[k]])); for (let q = 0; q < 3; q++) nor[id[k + q]].add(C) }
    const h = pkt.map((p, k) => { nor[k].normalize().transformDirection(m); p.applyMatrix4(m); return this.horn(p, nor[k], p.x + p.y * 0.3, p.z + p.y * 0.8, y) })
    for (let k = 0; k < id.length; k += 3) this.tri(h[id[k]], h[id[k + 1]], h[id[k + 2]])
  }

  /** Smalt band på en yta: punkter med normal, lyft `ut` meter. */
  band(pkt: readonly (readonly [Vector3, Vector3])[], bredd: number, ut: number, y: Yta) {
    let fa = -1, fb = -1, langs = 0
    pkt.forEach(([p, n], i) => {
      D.subVectors(pkt[Math.min(pkt.length - 1, i + 1)][0], pkt[Math.max(0, i - 1)][0]).normalize()
      S.crossVectors(n, D).normalize().multiplyScalar(bredd / 2)
      if (i) langs += p.distanceTo(pkt[i - 1][0])
      const a = this.horn(U.copy(p).addScaledVector(n, ut).add(S), n, langs, 0, y), b = this.horn(U.copy(p).addScaledVector(n, ut).sub(S), n, langs, 1, y)
      if (i) this.fyrkant(fa, fb, b, a)
      fa = a; fb = b
    })
  }

  /** Ruta som vänds mot kameran i shadern: `p` = källan, `fart` m/s, `tal` = [frö, livslängd, storlek från, till]. */
  flinga(p: Vector3, fart: Vector3, tal: readonly [number, number, number, number], y: Yta) {
    const bas = this.#p.length / 3
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.horn(p, v3(0, 1, 0), u, v, y, [0, 0, 0, 0])
      const n = this.#n.length, l = this.#l.length
      this.#n[n - 3] = fart.x; this.#n[n - 2] = fart.y; this.#n[n - 1] = fart.z
      for (let k = 0; k < 4; k++) this.#l[l - 4 + k] = tal[k]
    }
    this.#i.push(bas, bas + 1, bas + 2, bas, bas + 2, bas + 3)
  }

  klar(radie: number, hojd: number) {
    const g = new BufferGeometry(), byte = (a: number[]) => { const u = new Uint8ClampedArray(a); return new BufferAttribute(new Uint8Array(u.buffer), 4, true) }
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.#p), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.#n), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.#u), 2))
    g.setAttribute('farg', byte(this.#f))
    g.setAttribute('data', byte(this.#d))
    g.setAttribute('led', new BufferAttribute(new Float32Array(this.#l), 4))
    g.setIndex(new BufferAttribute(this.#p.length / 3 > 65535 ? new Uint32Array(this.#i) : new Uint16Array(this.#i), 1))
    g.boundingSphere = new Sphere(v3(0, hojd, 0), radie) // delarna rör sig i shadern
    return g
  }
}
/** Det täta och det genomskinliga nätet. */
export interface Par { tat: Bygge; glas: Bygge }
