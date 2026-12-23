// Adventsljusstakar, elljusbågar och pappersstjärnor innanför gatans fönster. Allt ligger i ett enda nät och ritas på glaset (se tillRutan i lampor.ts).
import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Mesh, MeshStandardNodeMaterial, type Material, type Vector3 } from 'three/webgpu'
import { Bygge, v3, type Yta } from '../../jul/bygge'
import { T, type Nod } from '../../mark/brus'
import { uNatt } from '../../miljo'
import { tillRutan, VARM, type Kulor, type Ljus, type Plan } from './lampor'

/** Ett glas att ställa något i: mitt i underkanten på glasets utsida, normalen utåt och glasets mått. */
export interface Ruta { p: Vector3; n: readonly [number, number]; b: number; h: number }
export interface Stakval { trad: number; /** Båge i stället för sluttande armar. */ bage?: boolean }
export const TRASLAG = { vit: 0xf0e2c8, rod: 0x8f1a16, tra: 0xb88a56, svart: 0x26221f } as const

export class Fonsterpynt {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private y: number[] = []; private pl: number[] = []; private r: number[] = []; private s: number[] = []; private i: number[] = []
  antal = { stakar: 0, stjarnor: 0 }
  constructor(private lampor: Ljus[], private rnd: () => number, private fin: number) {}
  get trianglar() { return this.i.length / 3 }

  private ram(r: Ruta) {
    const [nx, nz] = r.n, M = new Matrix4().makeBasis(v3(nz, 0, -nx), v3(0, 1, 0), v3(nx, 0, nz)).setPosition(r.p), plan: Plan = [nx, nz, r.p.x * nx + r.p.z * nz], u = r.p.x * nz - r.p.z * nx
    return { M, plan, kant: [u - r.b / 2, u + r.b / 2, r.p.y, r.p.y + r.h] }
  }
  /** Lägger in en byggd form, med lampornas ljus inbakat i kulören: det som vetter uppåt är ljusast. */
  private in(g: BufferGeometry, R: ReturnType<Fonsterpynt['ram']>) {
    const bas = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, Y = g.attributes.yta, I = g.index!
    for (let k = 0; k < P.count; k++) {
      const s = Y.getZ(k) > 1 ? 1 : 0.62 + 0.38 * N.getY(k)
      this.p.push(P.getX(k), P.getY(k), P.getZ(k)); this.n.push(N.getX(k), N.getY(k), N.getZ(k)); this.c.push(C.getX(k) * s, C.getY(k) * s, C.getZ(k) * s); this.y.push(Y.getX(k), Y.getZ(k)); this.pl.push(...R.plan); this.r.push(...R.kant); this.s.push(0, 0, 0)
    }
    for (let k = 0; k < I.count; k++) this.i.push(bas + I.getX(k))
    g.dispose()
  }

  /** Sju ljus: klassisk ljusstake med sluttande armar, eller en båge. x = sidled från rutans mitt. */
  stake(ruta: Ruta, o: Stakval, x = 0, bredd = 0.4) {
    const R = this.ram(ruta), b = new Bygge(this.rnd, this.fin), tra: Yta = { farg: o.trad, grov: 0.5, glod: o.trad === TRASLAG.vit ? 0.62 : 0.5 }, Z = -0.15, d = bredd / 6, fot = 0.105, lag = this.fin < 0.6
    const topp = (k: number) => (o.bage ? 0.09 + 0.17 * Math.sqrt(1 - (k / 3.7) ** 2) : fot + 0.02 + (3 - Math.abs(k)) * 0.046)
    const lada = (w: number, h: number, l: number, px: number, py: number, rz = 0) => b.lada(w, h, l, new Matrix4().makeRotationZ(rz).setPosition(x + px, py, Z).premultiply(R.M), tra)
    lada(o.bage ? bredd * 1.1 : 0.2, 0.018, 0.085, 0, 0.009)
    if (o.bage) {
      const n = lag ? 8 : 14, kurva = (rr: number, hh: number) => Array.from({ length: n + 1 }, (_, k) => { const a = Math.PI * (k / n); return v3(x - Math.cos(a) * bredd * rr, 0.018 + Math.sin(a) * hh, Z).applyMatrix4(R.M) })
      b.ror(kurva(0.55, 0.222), 0.013, 4, tra); b.ror(kurva(0.4, 0.14), 0.007, 4, tra)
      for (const e of [-1, 0, 1]) lada(0.012, 0.09, 0.012, e * bredd * 0.27, 0.165 - Math.abs(e) * 0.025, -e * 0.5)
    } else {
      lada(0.022, fot + 0.12, 0.022, 0, (fot + 0.12) / 2 + 0.02); if (!lag) lada(d * 5.4, 0.014, 0.018, 0, fot + 0.012)
      for (const e of [-1, 1]) { const L = Math.hypot(d * 3, 0.138), v = Math.atan2(0.138, d * 3); lada(L + 0.03, 0.02, 0.024, e * d * 1.5, fot + 0.063, -e * v) }
    }
    for (let k = -3; k <= 3; k++) {
      const h = topp(k), M = new Matrix4().makeTranslation(x + k * d, 0, Z).premultiply(R.M), noll = v3(0, 0, 0), s = lag ? 3 : 6
      if (!lag) b.svarv(noll, [[0.006, h - 0.012], [0.0155, h + 0.004], [0.0135, h + 0.005]], s, tra, M)
      b.svarv(noll, [[0.0068, h - (lag ? 0.01 : 0)], [0.0068, h + 0.058]], s, { farg: 0xf3ecdc, grov: 0.4, glod: 0.55 }, M)
      b.svarv(noll, lag ? [[0.0095, h + 0.058], [0.0095, h + 0.084], [0, h + 0.112]] : [[0.0072, h + 0.058], [0.0086, h + 0.084], [0.0055, h + 0.1], [0, h + 0.112]], s, { farg: 0xffc98a, grov: 0.4, glod: 7 }, M)
      this.lampor.push({ p: v3(x + k * d, h + 0.085, Z).applyMatrix4(R.M), d: v3(0, 1, 0), r: 0, l: 0, styrka: 2 + this.rnd() * 0.3, glod: 0.07, plan: R.plan })
    }
    this.in(b.geometri(), R); this.antal.stakar++
  }

  /** Vikt pappersstjärna i sladd från överkanten. n = antal spetsar. */
  stjarna(ruta: Ruta, o: { n: number; R: number; farg: Kulor; hal: boolean }, x = 0, y = 0.5) {
    const ram = this.ram(ruta), Z = -0.16, F = this.fin < 0.6 ? 1 : 3, inre = o.R * (o.n > 7 ? 0.5 : 0.42), djup = 0.06, a = v3(0, 0, 0), b = v3(0, 0, 0), N = v3(0, 0, 0), ny = [ruta.n[1], -ruta.n[0]]
    for (let k = 0; k < o.n; k++) for (const e of [-1, 1]) {
      const v0 = Math.PI / 2 + (k / o.n) * Math.PI * 2, v1 = v0 + (e * Math.PI) / o.n, C = v3(x, y, Z + djup), S = v3(x + Math.cos(v0) * o.R, y + Math.sin(v0) * o.R, Z), V = v3(x + Math.cos(v1) * inre, y + Math.sin(v1) * inre, Z)
      ;[C, S, V].forEach((q) => q.applyMatrix4(ram.M)); N.crossVectors(a.subVectors(S, C), b.subVectors(V, C)).normalize(); if (e < 0) N.negate()
      // Ena sidan av varje veck är lite mörkare, som när lampan hänger snett
      const sk = 0.9 + 0.22 * (N.x * ny[0] + N.z * ny[1]) + 0.08 * N.y, bas = this.p.length / 3
      for (let i = 0; i <= F; i++) for (const j of [0, 1]) {
        const q = (j ? V : C).clone().lerp(S, i / F)
        this.p.push(q.x, q.y, q.z); this.n.push(N.x, N.y, N.z); this.c.push(o.farg[0] * sk, o.farg[1] * sk, o.farg[2] * sk); this.y.push(0.85, 0); this.pl.push(...ram.plan); this.r.push(...ram.kant); this.s.push(i / F, j, o.hal ? 2 : 1)
      }
      for (let i = 0; i < F; i++) { const q = bas + i * 2; if (e > 0) this.i.push(q, q + 2, q + 3, q, q + 3, q + 1); else this.i.push(q, q + 3, q + 2, q, q + 1, q + 3) }
    }
    const s = new Bygge(this.rnd, 1); s.ror([v3(x, y + o.R * 0.45, Z).applyMatrix4(ram.M), v3(x, ruta.h + 0.05, Z).applyMatrix4(ram.M)], 0.003, 3, { farg: 0x1a1714, grov: 0.6, glod: 0.1 })
    this.in(s.geometri(), ram)
    const f = o.farg
    this.lampor.push({ p: v3(x, y, Z + djup).applyMatrix4(ram.M), d: v3(0, 1, 0), r: 0, l: 0, styrka: 0.85, farg: f === PAPPER ? VARM : [f[0], f[1] * 0.8, f[2] * 0.7], glod: o.R * 1.9, plan: ram.plan })
    this.antal.stjarnor++
  }

  /** Slingor som hänger lodrätt innanför glaset. */
  gardin(ruta: Ruta, tathet = 0.22) {
    const R = this.ram(ruta), n = Math.max(2, Math.round(ruta.b / tathet))
    for (let i = 0; i < n; i++) { const L = ruta.h * (0.45 + 0.45 * Math.abs(Math.sin(i * 2.3))); for (let y = 0.06; y < L; y += 0.17) this.lampor.push({ p: v3(-ruta.b / 2 + ((i + 0.5) / n) * ruta.b, ruta.h - y, -0.07).applyMatrix4(R.M), d: v3(0, -1, 0), r: 0, l: 0, styrka: 0.75 + this.rnd() * 0.3, glod: 0.042, takt: i % 3 ? 0 : 2, plan: R.plan }) }
  }

  /** Alla kvarter delar ett material. */
  mesh(delat?: Material) {
    const g = new BufferGeometry(), satt = (n: string, a: number[], k: number) => g.setAttribute(n, new Float32BufferAttribute(a, k))
    satt('position', this.p, 3); satt('normal', this.n, 3); satt('color', this.c, 3); satt('ytan', this.y, 2); satt('plan', this.pl, 3); satt('kant', this.r, 4); satt('stj', this.s, 3); g.setIndex(this.i)
    g.computeBoundingSphere(); g.boundingSphere!.radius += 1
    if (delat) return new Mesh(g, delat)
    const m = new MeshStandardNodeMaterial(), P = T.positionGeometry, pl = T.attribute('plan', 'vec3'), n = T.vec3(pl.x, 0, pl.y), djup = pl.z.sub(T.dot(P, n))
    // Det som står djupast in hamnar närmast glaset, så att delarna skymmer varandra i rätt ordning
    const q = tillRutan(P, pl, T.float(0.0014).add(T.float(0.24).sub(djup).clamp(0, 0.24).mul(0.02))), k = T.varying(T.attribute('kant', 'vec4')), u = T.varying(q.x.mul(pl.y).sub(q.z.mul(pl.x))), h = T.varying(q.y)
    m.vertexNode = T.cameraProjectionMatrix.mul(T.cameraViewMatrix).mul(T.vec4(q, 1))
    m.maskNode = u.greaterThan(k.x).and(u.lessThan(k.y)).and(h.greaterThan(k.z)).and(h.lessThan(k.w))
    const f = T.attribute('color', 'vec3'), y = T.attribute('ytan', 'vec2'), s = T.varying(T.attribute('stj', 'vec3')), stj = T.step(0.5, s.z)
    // Papperet är ljusast mitt i, där lampan hänger. Hålen släpper igenom ljuset rakt av: två rader längs åsen och vecket, och blad mellan dem
    const px = T.fwidth(s.x).mul(110), ring = (steg: number, fran: number, till: number, v: number, r: number, rv: number): Nod => {
      const a = T.fract(s.x.sub(fran).div(steg)).sub(0.5).mul(steg / r), b = s.y.sub(v).div(rv)
      return T.smoothstep(T.float(1).add(px), T.float(1).sub(px).max(0), T.length(T.vec2(a, b))).mul(T.step(fran, s.x)).mul(T.step(s.x, till))
    }
    const hal = ring(0.054, 0.173, 0.87, 0.13, 0.011, 0.028).max(ring(0.05, 0.195, 0.545, 0.8, 0.011, 0.028)).max(ring(0.095, 0.2225, 0.79, 0.42, 0.034, 0.045)).mul(T.step(1.5, s.z)).div(px.mul(px).mul(0.5).add(1))
    const av = T.float(1).div(s.x.mul(s.x).mul(7).add(0.8)), veck = T.smoothstep(0, 0.05, s.y).mul(T.smoothstep(1, 0.93, s.y)).mul(0.22).add(0.78)
    const papper = f.mul(av).mul(veck).mul(1.75).add(f.add(T.vec3(0.1, 0.22, 0.2)).mul(hal).mul(av.mul(0.6).add(0.4)).mul(3.2))
    m.colorNode = f.mul(T.mix(1, 0.5, stj)); m.roughnessNode = y.x
    m.emissiveNode = T.mix(f.mul(T.vec3(1, 0.72, 0.45)).mul(y.y), papper, stj).mul(uNatt)
    return new Mesh(g, m)
  }
}

export const PAPPER: Kulor = [1, 0.53, 0.22], ROD: Kulor = [1, 0.13, 0.05], GUL: Kulor = [1, 0.42, 0.08]
export const lin = (hex: number): Kulor => { const c = new Color(hex); return [c.r, c.g, c.b] }
