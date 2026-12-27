/**
 * Var man kan gå och köra: hinderfältet (avstånd till närmaste vägg, häck eller stolpe), sökaren som hittar en väg mellan två punkter,
 * och körvägarna för bilarna. Byggs en gång per årstid. Ren räkning utan three, så att regin går att prova i node.
 */
import type { Lage } from '../typer'
import { HUSA, HUSB, iVarlden, KARTVAGAR, TOMTER, type P2 } from '../gata/data'
import { plats64, plats68, type Plats } from '../grannar/plan'
import { OPPNINGAR, type Oppning } from '../hus/matt'
import { hojd } from '../gata/hojd'
import { punkt, riktning } from '../gata/husA/fasten'
import { formerna } from '../gata/husA/form'
import { oppningsfasten } from '../gata/husB/fasten'
import { PLATSER as JULPLATSER } from '../gata/jul/platser'
import { HINDER, tillHinder } from '../gata/prylar/hinder'
import { motKanten } from '../gatukant'
import { vaggarOchStolpar, type Pt, type Stolpe, type Vagg } from '../gata/vaggar'

export const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export const mjuk = (t: number) => { const u = klamp(t); return u * u * (3 - 2 * u) }
/** Vinkeln mellan -pi och pi. */
export const vinkel = (a: number) => { const b = (a + Math.PI) % (Math.PI * 2); return (b < 0 ? b + Math.PI * 2 : b) - Math.PI }
export const langd = (x: number, z: number) => Math.sqrt(x * x + z * z)
/** Riktningen från en punkt till en annan: 0 = mot +z, växer åt +x, som rotation.y i three. */
export const mot = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z)

/** Husramen för nr 66 till världen. Samma tal som HUS66 i varld/plats.ts, som inte går att läsa härifrån utan three. */
const RAM = { x: -53.092, z: 29.774, rotY: 1.647 }, C = Math.cos(RAM.rotY), S = Math.sin(RAM.rotY)
export const ur66 = (X: number, Z: number): P2 => [X * C + Z * S + RAM.x, -X * S + Z * C + RAM.z]
const till66 = (x: number, z: number): P2 => { const a = x - RAM.x, b = z - RAM.z; return [a * C - b * S, a * S + b * C] }

// --- Gatans mittlinjer -------------------------------------------------------------------------------------------------------------
const vag = (id: number): Pt[] => KARTVAGAR.find((v) => v.id === id)!.linje.map((p) => [p[0], p[1]])
/** De nio första punkterna är slingan moturs från spetsen i söder, resten är infarten. */
const RINGEN = vag(56087463), INFART = RINGEN.slice(8), KUNGSG = [...vag(237049105).filter((p) => p[1] < 215), ...vag(237051548).slice(1, 4)]
const HALVBREDD = 2.7
/** Slingan medurs från spetsen: upp längs 66 till 56, förbi 50 till 44, och ner längs 22 till 14. */
export const SLINGA: Pt[] = RINGEN.slice(0, 9).reverse()
/** Alla delar av gatan. Linjerna med halva bredden används bara långt ifrån: inom MATT meter räknas avståndet från den uppmätta kanten (gatukant.ts). */
const RALLARRINGEN = [56087463, 56087466, 56476316, 82234890].map(vag), MATT = 6

// --- Hinderfältet --------------------------------------------------------------------------------------------------------------------
const X0 = -140, Z0 = -150, FIN = 0.25, NX = 1040, NZ = 1140, LANGST = 1.8
/** Rutnätet som sökaren går på. */
const GROV = 0.6, GX = Math.floor((NX * FIN) / GROV), GZ = Math.floor((NZ * FIN) / GROV)
const inne = (p: readonly (readonly number[])[], x: number, z: number) => { let i = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > z !== p[b][1] > z && x < ((p[b][0] - p[a][0]) * (z - p[a][1])) / (p[b][1] - p[a][1]) + p[a][0]) i = !i; return i }

/** En bil som står still, eller är på väg in dit (`dit`). s och c = sinus och cosinus för riktningen, l och b = halva längden och bredden. */
export interface Lada { vem: unknown; dit?: boolean; x: number; z: number; s: number; c: number; l: number; b: number }
export interface Falt {
  stolpar: Stolpe[]; vaggar: Vagg[]
  /** Bilar som står still just nu: sökaren går runt dem. */
  bilar: Lada[]
  /** Meter till närmaste hinder, högst 1,8. 0 inne i ett hus och utanför kartan. */
  fritt(x: number, z: number): number
  /** Flyttar ut punkten så att den är minst r från allt. Svarar i `ut`. */
  putta(x: number, z: number, r: number, ut: { x: number; z: number }): void
  /** Meter till asfaltens kant, negativt på gatan, högst 12. */
  gata(x: number, z: number): number
  /** Går det att gå rakt från a till b med r meter fritt på var sida? */
  rakt(ax: number, az: number, bx: number, bz: number, r: number): boolean
  /** Närmaste punkt inom `langst` där det är r meter fritt (och minst `gata` meter från gatan). */
  plats(x: number, z: number, r: number, langst?: number, gata?: number): { x: number; z: number } | null
  /** Vilken sida om gatorna man är på: samma tal = man slipper gå över. 0 = på gatan. */
  sida(x: number, z: number): number
  /** Avstånden på det grova nätet, för sökaren. */
  grov: Float32Array; vagen: Float32Array
}

/** Meter till kanten av en gokartbana som går utanför gatan, negativt på banan. */
export type Korridor = (x: number, z: number) => number
let korridor: Korridor | null = null
/** Under ett lopp räknas banan som gata av alla fält: då håller sig allt levande undan från den på samma sätt som från gatan. null = bara gatan gäller. */
export function sattKorridor(k: Korridor | null) { korridor = k }

/** Bygger fältet. Tar några tiotal millisekunder. `extra` = fler platser dit ingen får gå. */
export function skapaFalt(lage: Lage, extra: readonly Stolpe[] = []): Falt {
  const { vaggar, stolpar, husytor } = vaggarOchStolpar(lage), d = new Float32Array(NX * NZ).fill(LANGST)
  stolpar.push(...extra)
  const lada = (x0: number, x1: number, z0: number, z1: number, f: (x: number, z: number) => number) => {
    const a = Math.max(0, Math.ceil((x0 - X0) / FIN)), b = Math.min(NX - 1, Math.floor((x1 - X0) / FIN)), c = Math.max(0, Math.ceil((z0 - Z0) / FIN)), e = Math.min(NZ - 1, Math.floor((z1 - Z0) / FIN))
    for (let j = c; j <= e; j++) for (let i = a, k = j * NX + a; i <= b; i++, k++) { const v = f(X0 + i * FIN, Z0 + j * FIN); if (v < d[k]) d[k] = v < 0 ? 0 : v }
  }
  for (const w of vaggar) {
    const t = w.tjock ?? 0.05, m = LANGST + t, [ax, az] = w.a, ex = w.b[0] - ax, ez = w.b[1] - az, l2 = ex * ex + ez * ez || 1
    lada(Math.min(ax, ax + ex) - m, Math.max(ax, ax + ex) + m, Math.min(az, az + ez) - m, Math.max(az, az + ez) + m, (x, z) => { const u = klamp(((x - ax) * ex + (z - az) * ez) / l2), px = x - ax - ex * u, pz = z - az - ez * u; return Math.sqrt(px * px + pz * pz) - t })
  }
  for (const s of stolpar) { const m = LANGST + s.r; lada(s.x - m, s.x + m, s.z - m, s.z + m, (x, z) => langd(x - s.x, z - s.z) - s.r) }
  for (const p of husytor) { const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); lada(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), (x, z) => (inne(p, x, z) ? 0 : LANGST)) }

  // Det grova nätet: hur fritt det är, och hur långt det är till gatan
  const grov = new Float32Array(GX * GZ), vagen = new Float32Array(GX * GZ).fill(12)
  const langs = (l: Pt[], b: number) => { for (let n = 1; n < l.length; n++) {
    const [ax, az] = l[n - 1], ex = l[n][0] - ax, ez = l[n][1] - az, l2 = ex * ex + ez * ez, m = 12 + b
    const i0 = Math.max(0, Math.ceil((Math.min(ax, ax + ex) - m - X0) / GROV)), i1 = Math.min(GX - 1, Math.floor((Math.max(ax, ax + ex) + m - X0) / GROV)), j0 = Math.max(0, Math.ceil((Math.min(az, az + ez) - m - Z0) / GROV)), j1 = Math.min(GZ - 1, Math.floor((Math.max(az, az + ez) + m - Z0) / GROV))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = X0 + i * GROV - ax, z = Z0 + j * GROV - az, u = klamp((x * ex + z * ez) / l2), v = langd(x - ex * u, z - ez * u) - b, k = j * GX + i; if (v < vagen[k]) vagen[k] = v }
  } }
  for (const l of RALLARRINGEN) langs(l, HALVBREDD)
  // Nära Rallarringen gäller den uppmätta kanten
  for (let j = 0, k = 0; j < GZ; j++) for (let i = 0; i < GX; i++, k++) if (vagen[k] < MATT + 3) { const v = motKanten(X0 + i * GROV, Z0 + j * GROV); vagen[k] = v < MATT ? v : Math.max(MATT, vagen[k]) }
  langs(KUNGSG, 4)
  const las = (f: Float32Array, steg: number, nx: number, nz: number, utanfor: number) => (x: number, z: number) => {
    const u = (x - X0) / steg, v = (z - Z0) / steg, i = Math.floor(u), j = Math.floor(v)
    if (!(i >= 0 && j >= 0 && i < nx - 1 && j < nz - 1)) return utanfor
    const a = u - i, b = v - j, k = j * nx + i
    return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + nx] * (1 - a) + f[k + nx + 1] * a) * b
  }
  const fritt = las(d, FIN, NX, NZ, 0), gatan = las(vagen, GROV, GX, GZ, 12), gata = (x: number, z: number) => (korridor ? Math.min(gatan(x, z), korridor(x, z)) : gatan(x, z))
  for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) grov[j * GX + i] = fritt(X0 + i * GROV, Z0 + j * GROV)

  const putta: Falt['putta'] = (x, z, r, ut) => {
    for (let n = 0; n < 6; n++) {
      const v = fritt(x, z)
      if (v >= r) break
      const e = 0.13, gx = fritt(x + e, z) - fritt(x - e, z), gz = fritt(x, z + e) - fritt(x, z - e), l = langd(gx, gz)
      if (l < 1e-4) break
      const s = Math.min(0.2, r - v + 0.003)
      x += (gx / l) * s; z += (gz / l) * s
    }
    ut.x = x; ut.z = z
  }
  const bilar: Lada[] = []
  const rakt: Falt['rakt'] = (ax, az, bx, bz, r) => {
    for (const q of bilar) {
      // Sträckan i bilens ram mot en låda som är r större
      const x = ax - q.x, z = az - q.z, dx = bx - ax, dz = bz - az, l0 = x * q.s + z * q.c, t0 = x * q.c - z * q.s, l1 = dx * q.s + dz * q.c, t1 = dx * q.c - dz * q.s
      // Står man redan tätt intill får man gå därifrån, men inte rakt igenom
      const nara = Math.abs(l0) < q.l + r && Math.abs(t0) < q.b + r, m = nara ? Math.min(r, Math.max(Math.abs(l0) - q.l, Math.abs(t0) - q.b) - 0.02) : r
      let a = 0, b = 1
      for (const [p, d, h] of [[l0, l1, q.l + m], [t0, t1, q.b + m]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(p) > h) b = -1 } else { const u = (-h - p) / d, v = (h - p) / d; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)) } }
      if (a < b) return false
    }
    const l = langd(bx - ax, bz - az), ux = (bx - ax) / (l || 1), uz = (bz - az) / (l || 1)
    for (let s = 0; ;) {
      const v = fritt(ax + ux * s, az + uz * s)
      if (v < r) return false
      if (s >= l) return true
      s = Math.min(l, s + Math.max(0.12, v - r))
    }
  }
  const plats: Falt['plats'] = (x, z, r, langst = 4, g = -99) => {
    for (let q = 0; q <= langst; q += 0.3) for (let n = q ? Math.ceil(q * 14) : 1, i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, px = x + Math.sin(a) * q, pz = z + Math.cos(a) * q; if (fritt(px, pz) >= r && gata(px, pz) >= g) return { x: px, z: pz } }
    return null
  }
  /** Det grova nätet med banan inräknad, till sökaren och sidorna. Räknas om bara när banan byts. */
  let medbana = vagen, medfor: Korridor | null = null
  const vagnat = () => {
    const f = korridor
    if (medfor !== f) { medfor = f; medbana = f ? vagen.map((v, k) => Math.min(v, f(X0 + (k % GX) * GROV, Z0 + Math.floor(k / GX) * GROV))) : vagen }
    return medbana
  }
  // Sidorna räknas först när någon frågar: bara loppet behöver dem
  let sidor: Uint8Array | null = null, sidfor = vagen
  const sida: Falt['sida'] = (x, z) => {
    const natet = vagnat()
    if (!sidor || sidfor !== natet) {
      sidor = new Uint8Array(GX * GZ); sidfor = natet
      const ko = new Int32Array(GX * GZ)
      let nr = 0
      for (let s = 0; s < GX * GZ; s++) {
        if (sidor[s] || natet[s] < 1.5 || grov[s] < 0.42) continue
        let a = 0, b = 0
        nr = Math.min(255, nr + 1)
        ko[b++] = s; sidor[s] = nr
        while (a < b) { const k = ko[a++], i = k % GX; for (const n of [i ? k - 1 : -1, i < GX - 1 ? k + 1 : -1, k - GX, k + GX]) if (n >= 0 && n < GX * GZ && !sidor[n] && natet[n] >= 1.5 && grov[n] >= 0.42) { sidor[n] = nr; ko[b++] = n } }
      }
    }
    const i = Math.round((x - X0) / GROV), j = Math.round((z - Z0) / GROV)
    for (let r = 0; r < 3; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const v = sidor[(j + b) * GX + i + a]; if (v) return v }
    return 0
  }
  return { stolpar, vaggar, bilar, fritt, putta, gata, rakt, plats, sida, grov, get vagen() { return vagnat() } }
}

// --- Sökaren ---------------------------------------------------------------------------------------------------------------------------
/** Vad som är jobbigt för den som går. `gata` = hur många gånger längre en meter på gatan känns, `hinder` = lägsta avståndet till gatan. */
export interface Vana { r: number; gata: number; hinder?: number }
export interface Fraga { ax: number; az: number; bx: number; bz: number; vana: Vana; /** null = det går inte. Punkterna ligger som x, z, x, z ... utan den första. */ svar(vag: Float32Array | null): void; avbruten?: boolean }

/** A* på det grova nätet. En fråga i taget, några hundra rutor per bild, så att ingen bild blir lång. */
export class Sokare {
  #f: Falt
  #g = new Float32Array(GX * GZ)
  #fran = new Int32Array(GX * GZ)
  #tur = new Uint32Array(GX * GZ) // 2n = öppen i sökning n, 2n + 1 = klar
  #hog = new Int32Array(1 << 17)
  #vikt = new Float32Array(1 << 17)
  #n = 0
  #nr = 0
  #ko: Fraga[] = []
  #nu: Fraga | null = null
  #mal = 0
  #utvidgade = 0
  #tak = 25000
  /** Räknat sedan start, för provet. */
  rutor = 0
  sokningar = 0
  /** Vilka rutor som hänger ihop, en karta per kroppsbredd: en plats bakom en häck utan öppning får svar direkt i stället för efter en lång sökning. */
  #delar = new Map<number, Uint16Array>()
  constructor(f: Falt) { this.#f = f }
  #karta(r: number) {
    let m = this.#delar.get(r)
    if (m) return m
    this.#delar.set(r, (m = new Uint16Array(GX * GZ)))
    const { grov } = this.#f, ko = this.#hog
    for (let s = GX + 1, nr = 0; s < GX * (GZ - 1); s++) {
      if (m[s] || grov[s] < r) continue
      m[s] = ++nr
      let n = 0
      for (ko[n++] = s; n;) {
        const k = ko[--n], i = k % GX
        for (const d of [1, -1, GX, -GX]) { const q = k + d, x = q % GX; if (!m[q] && grov[q] >= r && q >= GX && q < GX * (GZ - 1) && Math.abs(x - i) <= 1 && n < ko.length) { m[q] = nr; ko[n++] = q } }
      }
    }
    return m
  }
  /** Kartorna räknas medan världen byggs: första sökningen ska inte märkas. */
  forbered(...r: number[]) { for (const v of r) this.#karta(v) }
  /** Går det att gå från a till b, om inga bilar står i vägen? */
  nar(ax: number, az: number, bx: number, bz: number, r: number) {
    const a = this.#cell(ax, az, r), b = this.#cell(bx, bz, r), m = this.#karta(r)
    return a >= 0 && b >= 0 && m[a] === m[b]
  }
  /** Närmaste punkt rakt fram åt något håll, med minst `smal` åt sidorna, som hänger ihop med målet. */
  utvag(ax: number, az: number, bx: number, bz: number, r: number, smal: number): { x: number; z: number } | null {
    const b = this.#cell(bx, bz, r), m = this.#karta(r), { grov, fritt, rakt } = this.#f, har = Math.min(smal, fritt(ax, az) - 0.03)
    let ut: { x: number; z: number } | null = null, bast = 12
    if (b >= 0) for (let n = 0; n < 160; n++) {
      const S = Math.sin((n / 160) * Math.PI * 2), C = Math.cos((n / 160) * Math.PI * 2)
      for (let s = 0.3; s < bast; s += 0.15) {
        const x = ax + S * s, z = az + C * s
        if (fritt(x, z) < (s < 0.7 ? har : smal)) break
        const i = Math.round((x - X0) / GROV), j = Math.round((z - Z0) / GROV), k = j * GX + i
        if (fritt(x, z) < r || grov[k] < r || m[k] !== m[b] || langd(X0 + i * GROV - x, Z0 + j * GROV - z) > 0.3 || !rakt(ax, az, x, z, har)) continue
        ut = { x, z }; bast = s
      }
    }
    return ut
  }
  get vantar() { return this.#ko.length + (this.#nu ? 1 : 0) }
  fraga(q: Fraga) { this.#ko.push(q); return q }

  #cell(x: number, z: number, r: number) {
    const i = Math.round((x - X0) / GROV), j = Math.round((z - Z0) / GROV), { grov } = this.#f
    let bast = -1, d = 1e9
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      const p = i + a, q = j + b, k = q * GX + p
      if (p < 1 || q < 1 || p > GX - 2 || q > GZ - 2 || grov[k] < r) continue
      const e = langd(X0 + p * GROV - x, Z0 + q * GROV - z)
      if (e < d && this.#f.rakt(x, z, X0 + p * GROV, Z0 + q * GROV, Math.min(r, this.#f.fritt(x, z)) - 0.06)) { d = e; bast = k }
    }
    return bast
  }
  #in(k: number, v: number) {
    if (this.#n >= this.#hog.length - 1) return
    let i = this.#n++
    while (i > 0) { const p = (i - 1) >> 1; if (this.#vikt[p] <= v) break; this.#vikt[i] = this.#vikt[p]; this.#hog[i] = this.#hog[p]; i = p }
    this.#vikt[i] = v; this.#hog[i] = k
  }
  #ut() {
    const k = this.#hog[0], n = --this.#n, v = this.#vikt[n], q = this.#hog[n]
    let i = 0
    for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && this.#vikt[c + 1] < this.#vikt[c]) c++; if (this.#vikt[c] >= v) break; this.#vikt[i] = this.#vikt[c]; this.#hog[i] = this.#hog[c]; i = c }
    this.#vikt[i] = v; this.#hog[i] = q
    return k
  }
  #pris(v: Vana, vagen: number, fritt: number) {
    return (vagen < 0 ? v.gata : 1) * (fritt < v.r + 0.3 ? 1.5 : 1) * (v.hinder !== undefined && vagen < v.hinder ? 40 : 1)
  }
  /** Arbetar vidare, högst `antal` rutor. */
  stega(antal: number) {
    const { grov, vagen } = this.#f, g = this.#g, tur = this.#tur
    while (antal > 0) {
      if (!this.#nu) {
        const q = this.#ko.shift()
        if (!q) return
        if (q.avbruten) continue
        antal -= 20
        const { vana } = q
        if (this.#f.rakt(q.ax, q.az, q.bx, q.bz, vana.r) && vana.gata <= 1.01 && vana.hinder === undefined) { q.svar(new Float32Array([q.bx, q.bz])); continue }
        const a = this.#cell(q.ax, q.az, vana.r), b = this.#cell(q.bx, q.bz, vana.r)
        if (a < 0 || b < 0 || this.#karta(vana.r)[a] !== this.#karta(vana.r)[b]) { q.svar(null); continue }
        this.#nu = q; this.#mal = b; this.#n = 0; this.#nr++; this.#utvidgade = 0; this.sokningar++
        // En bil kan ha stängt in målet. Är det nära ger den upp tidigare, annars får de andra i kön vänta länge på svar
        this.#tak = Math.min(25000, 7000 + 260 * langd(q.bx - q.ax, q.bz - q.az))
        // Rutorna under en parkerad bil räknas som klara redan från början
        for (const c of this.#f.bilar) { const m = c.l + 1, ax = q.ax - c.x, az = q.az - c.z, luft = Math.max(Math.abs(ax * c.s + az * c.c) - c.l, Math.abs(ax * c.c - az * c.s) - c.b), mr = luft < vana.r + 0.05 ? luft - 0.35 : vana.r; for (let j = Math.floor((c.z - m - Z0) / GROV); j <= (c.z + m - Z0) / GROV; j++) for (let i = Math.floor((c.x - m - X0) / GROV); i <= (c.x + m - X0) / GROV; i++) { const x = X0 + i * GROV - c.x, z = Z0 + j * GROV - c.z, k = j * GX + i; if (k >= 0 && k < tur.length && k !== b && Math.abs(x * c.s + z * c.c) < c.l + mr && Math.abs(x * c.c - z * c.s) < c.b + mr) tur[k] = this.#nr * 2 + 1 } }
        g[a] = 0; tur[a] = this.#nr * 2; this.#fran[a] = -1; this.#in(a, 0)
      }
      const q = this.#nu, { vana } = q, r = vana.r, m = this.#mal, mi = m % GX, mj = (m - mi) / GX, oppen = this.#nr * 2
      let klar = q.avbruten ?? false
      while (antal > 0 && !klar) {
        if (!this.#n || this.#utvidgade > this.#tak) { this.#nu = null; q.svar(null); klar = true; break }
        const k = this.#ut()
        if (tur[k] === oppen + 1) continue
        tur[k] = oppen + 1
        antal--; this.rutor++; this.#utvidgade++
        if (k === m) { this.#nu = null; klar = true; q.svar(this.#rata(q)); break }
        const i = k % GX, j = (k - i) / GX
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          if (!a && !b) continue
          const p = i + a, s = j + b, n = s * GX + p
          if (p < 1 || s < 1 || p > GX - 2 || s > GZ - 2 || tur[n] === oppen + 1 || grov[n] < r) continue
          if (a && b && (grov[k + a] < r || grov[k + b * GX] < r)) continue
          const kostar = g[k] + (a && b ? 1.4142 : 1) * GROV * this.#pris(vana, vagen[n], grov[n])
          if (tur[n] === oppen && kostar >= g[n]) continue
          tur[n] = oppen; g[n] = kostar; this.#fran[n] = k
          const dx = Math.abs(p - mi), dz = Math.abs(s - mj)
          this.#in(n, kostar + 1.25 * GROV * (Math.max(dx, dz) + 0.4142 * Math.min(dx, dz)))
        }
      }
      if (q.avbruten) this.#nu = null
    }
  }
  /** Rätar ut kedjan av rutor till några få raka bitar, men aldrig så att den blir dyrare (rakt ut på gatan). */
  #rata(q: Fraga) {
    const l: number[] = []
    for (let k = this.#mal; k >= 0; k = this.#fran[k]) l.push(k)
    l.reverse()
    const { r } = q.vana, X = (k: number) => X0 + (k % GX) * GROV, Z = (k: number) => Z0 + Math.floor(k / GX) * GROV, ut: number[] = []
    const dyr = (a: number, b: number) => {
      const n = Math.ceil(langd(X(b) - X(a), Z(b) - Z(a)) / GROV)
      let s = 0
      for (let i = 1; i <= n; i++) { const t = i / n, x = X(a) + (X(b) - X(a)) * t, z = Z(a) + (Z(b) - Z(a)) * t; s += this.#pris(q.vana, this.#f.gata(x, z), this.#f.fritt(x, z)) }
      return (s / n) * langd(X(b) - X(a), Z(b) - Z(a))
    }
    let i = 0
    while (i < l.length - 1) {
      let b = i + 1
      for (let steg = 32; steg >= 1; steg >>= 1) while (b + steg < l.length && this.#f.rakt(X(l[i]), Z(l[i]), X(l[b + steg]), Z(l[b + steg]), r) && dyr(l[i], l[b + steg]) <= (this.#g[l[b + steg]] - this.#g[l[i]]) * 1.02 + 0.1) b += steg
      ut.push(X(l[b]), Z(l[b])); i = b
    }
    // Den sista rutan ligger intill målet
    if (ut.length >= 4 && this.#f.rakt(ut[ut.length - 4], ut[ut.length - 3], q.bx, q.bz, r)) ut.length -= 2
    ut.push(q.bx, q.bz)
    return new Float32Array(ut)
  }
}

// --- Körvägarna ------------------------------------------------------------------------------------------------------------------------
const STEG = 0.25
/** En väg för bakaxelns mitt, med riktning och krökning i varje punkt. */
export class Kurva {
  readonly n: number
  readonly langd: number
  readonly x: Float32Array
  readonly z: Float32Array
  readonly rikt: Float32Array // utan hopp mellan pi och -pi
  readonly krok: Float32Array
  constructor(l: readonly Pt[], slat = 0) {
    const p = jamna(tata(l, STEG), slat / STEG), n = (this.n = p.length)
    this.langd = (n - 1) * STEG
    this.x = Float32Array.from(p, (q) => q[0]); this.z = Float32Array.from(p, (q) => q[1]); this.rikt = new Float32Array(n); this.krok = new Float32Array(n)
    for (let i = 0; i < n; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], v = mot(a[0], a[1], b[0], b[1]); this.rikt[i] = i ? this.rikt[i - 1] + vinkel(v - this.rikt[i - 1]) : v }
    for (let i = 0; i < n; i++) this.krok[i] = (this.rikt[Math.min(n - 1, i + 2)] - this.rikt[Math.max(0, i - 2)]) / ((Math.min(n - 1, i + 2) - Math.max(0, i - 2)) * STEG)
  }
  /** Läget s meter in. rikt = åt vilket håll vägen går, krok = 1/radien, positivt åt vänster. */
  punkt(s: number, ut: { x: number; z: number; rikt: number; krok: number }) {
    const u = klamp(s / STEG, 0, this.n - 1.0001), i = Math.floor(u), t = u - i, f = (a: Float32Array) => a[i] + (a[i + 1] - a[i]) * t
    ut.x = f(this.x); ut.z = f(this.z); ut.rikt = f(this.rikt); ut.krok = f(this.krok)
    return ut
  }
  /** Som `punkt`, men utanför ändarna går vägen rakt vidare. */
  bortom(s: number, ut: { x: number; z: number; rikt: number; krok: number }) {
    this.punkt(s, ut)
    const ur = s < 0 ? s : Math.max(0, s - this.langd)
    if (ur) { ut.x += Math.sin(ut.rikt) * ur; ut.z += Math.cos(ut.rikt) * ur; ut.krok = 0 }
    return ut
  }
  /** Var på vägen en punkt ligger närmast. */
  narmast(x: number, z: number, fran = 0, till = this.langd) {
    let d = 1e9, s = 0
    for (let i = Math.max(0, Math.floor(fran / STEG)), e = Math.min(this.n - 1, Math.ceil(till / STEG)); i <= e; i++) { const a = x - this.x[i], b = z - this.z[i], v = a * a + b * b; if (v < d) { d = v; s = i } }
    return { s: s * STEG, d: Math.sqrt(d) }
  }
  bit(fran: number, till: number): Pt[] { const l: Pt[] = []; for (let i = Math.max(0, Math.round(fran / STEG)), e = Math.min(this.n - 1, Math.round(till / STEG)); i <= e; i++) l.push([this.x[i], this.z[i]]); return l }
}
/** Lika långt mellan alla punkter. */
function tata(l: readonly Pt[], steg: number): Pt[] {
  const ut: Pt[] = [[l[0][0], l[0][1]]]
  let kvar = steg
  for (let i = 1; i < l.length; i++) {
    let [ax, az] = l[i - 1], d = langd(l[i][0] - ax, l[i][1] - az)
    const ux = (l[i][0] - ax) / (d || 1), uz = (l[i][1] - az) / (d || 1)
    while (d >= kvar) { ax += ux * kvar; az += uz * kvar; d -= kvar; ut.push([ax, az]); kvar = steg }
    kvar -= d
  }
  return ut
}
/** Rundar hörnen med en klockkurva. Ändarna ligger kvar: där räknas linjen som rak vidare utanför. */
function jamna(p: Pt[], s: number): Pt[] {
  if (s < 0.5) return p
  const K = Math.ceil(s * 2.6), n = p.length, w = Array.from({ length: K * 2 + 1 }, (_, i) => Math.exp(-((i - K) ** 2) / (2 * s * s))), sum = w.reduce((a, b) => a + b)
  const P = (i: number): Pt => (i < 0 ? [2 * p[0][0] - p[Math.min(n - 1, -i)][0], 2 * p[0][1] - p[Math.min(n - 1, -i)][1]] : i >= n ? [2 * p[n - 1][0] - p[Math.max(0, 2 * n - 2 - i)][0], 2 * p[n - 1][1] - p[Math.max(0, 2 * n - 2 - i)][1]] : p[i])
  return tata(p.map((_, i): Pt => { let x = 0, z = 0; for (let j = -K; j <= K; j++) { const q = P(i + j); x += q[0] * w[j + K]; z += q[1] * w[j + K] } return [x / sum, z / sum] }), STEG)
}

export type Hall = 'medurs' | 'moturs'
/** Rundar varje hörn med en cirkelbåge, så stor som sträckorna mellan hörnen tillåter. */
function runda(l: readonly Pt[], hogst = 12): Pt[] {
  const n = l.length, ut: Pt[] = [l[0]], v = (i: number) => mot(l[i][0], l[i][1], l[i + 1][0], l[i + 1][1])
  const tan = l.map((_, i) => (i && i < n - 1 ? Math.tan(Math.abs(vinkel(v(i) - v(i - 1))) / 2) : 0)), e = l.map((p, i) => (i < n - 1 ? langd(l[i + 1][0] - p[0], l[i + 1][1] - p[1]) : 0))
  for (let i = 1; i < n - 1; i++) {
    const a = v(i - 1), b = v(i), r = Math.min(hogst, (e[i - 1] * 0.98) / (tan[i - 1] + tan[i] + 1e-6), (e[i] * 0.98) / (tan[i] + tan[i + 1] + 1e-6))
    if (tan[i] < 0.002) ut.push(l[i])
    else ut.push(...horn(l[i], [Math.sin(a), Math.cos(a)], [Math.sin(b), Math.cos(b)], r))
  }
  return [...ut, l[n - 1]]
}
/**
 * Två ställen där man inte håller sig mitt i filen: i hörnet i nordost står häcken på 42 ända ute vid asfalten, så där går man en decimeter längre in,
 * och mitt för 64 brukar hjullastaren stå, så den som kommer i filen på andra sidan går en dryg decimeter längre ut.
 */
const HACKEN: Pt = [26.9, -70.7]
const sidled = (x: number, z: number, f: number) => {
  const [X, Z] = till66(x, z), nara = (d: number) => klamp(2 - d / 9)
  return (Z > 9.7 && Z < 14 ? 0.14 * nara(Math.abs(X - 21)) : 0) - 0.1 * nara(langd(x - HACKEN[0], z - HACKEN[1])) + f
}
/** En linje `f` meter till höger om en annan. Det är 2,7 m till kanten: 1,55 m är två decimeter utanför filens mitt, så att två bilar kan mötas. `radie` = största rundningen i hörnen. */
function fil(mitt: readonly Pt[], f = 1.55, radie = 12): Kurva {
  const k = new Kurva(runda(mitt, radie), 0.8), l: Pt[] = []
  for (let i = 0; i < k.n; i++) {
    const a = -Math.cos(k.rikt[i]), b = Math.sin(k.rikt[i]), g = sidled(k.x[i] + a * f, k.z[i] + b * f, f)
    l.push([k.x[i] + a * g, k.z[i] + b * g])
  }
  return new Kurva(l, 1)
}
const KORS = KUNGSG.findIndex((p) => langd(p[0] - INFART[INFART.length - 1][0], p[1] - INFART[INFART.length - 1][1]) < 1), UTE_N = KUNGSG.slice(KORS + 1).reverse(), UTE_S = KUNGSG.slice(0, KORS)
/** Hela varvet i högerfilen: in från Kungsgårdsvägen, slingan runt, och ut igen. */
export function varvet(hall: Hall, fran: 'norr' | 'soder', ut: 'norr' | 'soder'): Kurva {
  const s = hall === 'medurs' ? SLINGA : [...SLINGA].reverse()
  return fil([...(fran === 'norr' ? UTE_N : UTE_S), ...[...INFART].reverse(), ...s.slice(1), ...INFART.slice(1), ...[...(ut === 'norr' ? UTE_N : UTE_S)].reverse()].filter((p, i, a) => !i || langd(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 0.5))
}
/** Bara slingan, från och till en punkt på den. För lådcykeln, som håller sig till höger. Den svänger snävt, annars skär den över öns spets i söder. */
export function slingan(hall: Hall, sida = 1.75): Kurva {
  const s = hall === 'medurs' ? SLINGA : [...SLINGA].reverse()
  return fil([...s, ...s.slice(1), s[1]], sida, 5)
}

/** En parkering vid ett hus: bakaxeln ställs i (x, z) med nosen åt `in_`. */
export interface Ficka { nr: number; x: number; z: number; in_: number }
/** Rundat hörn mellan två linjer: från a genom hörnet h till b, med radien r. */
function horn(h: Pt, da: Pt, db: Pt, r: number): Pt[] {
  const v = Math.abs(vinkel(Math.atan2(db[0], db[1]) - Math.atan2(da[0], da[1]))), t = r * Math.tan(v / 2), l: Pt[] = [], n = Math.max(2, Math.ceil((v * r) / STEG))
  const s = Math.sign(da[1] * db[0] - da[0] * db[1]), c: Pt = [h[0] - da[0] * t + da[1] * r * s, h[1] - da[1] * t - da[0] * r * s], a0 = Math.atan2(h[0] - da[0] * t - c[0], h[1] - da[1] * t - c[1])
  for (let i = 0; i <= n; i++) { const a = a0 + (s * v * i) / n; l.push([c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r]) }
  return l
}
/** In till vänster från filen, och ut igen baklänges med aktern bakåt i samma fil. Då pekar nosen åt samma håll som förut. */
export function infart(vagen: Kurva, f: Ficka, radie: number, fran = 0, till = vagen.langd) {
  const ux = Math.sin(f.in_), uz = Math.cos(f.in_)
  // Där infartens linje skär filen
  let s0 = 0, d = 1e9
  for (let s = fran; s < till; s += STEG) { const p = vagen.punkt(s, punkt_), a = p.x - f.x, b = p.z - f.z, tv = Math.abs(a * uz - b * ux), l = -(a * ux + b * uz); if (l > 0 && l < 40 && tv < d) { d = tv; s0 = s } }
  const p = vagen.punkt(s0, { x: 0, z: 0, rikt: 0, krok: 0 }), t: Pt = [Math.sin(p.rikt), Math.cos(p.rikt)], h: Pt = [p.x, p.z], slut: Pt = [f.x, f.z]
  // Svängen ska vara klar en bit innan bilen står: är uppfarten kort svänger den snävare
  const vin = Math.abs(vinkel(f.in_ - p.rikt)), rakt = (f.x - p.x) * ux + (f.z - p.z) * uz - 0.8, snav = (v: number) => Math.min(radie, rakt / Math.tan(v / 2))
  const rin = snav(vin), rut = snav(Math.PI - vin), inat = horn(h, t, [ux, uz], rin), utat = horn(h, [-ux, -uz], [-t[0], -t[1]], rut)
  const Tin = rin * Math.tan(vin / 2), Tut = rut * Math.tan((Math.PI - vin) / 2)
  return {
    /** Här lämnar man filen, och hit kommer man tillbaka. */
    s: s0 - Tin, sut: s0 - Tut - 1.5, snavast: Math.min(rin, rut),
    in_: new Kurva([...vagen.bit(s0 - Tin - 6, s0 - Tin - 0.3), ...inat, slut], 0.7),
    /** Körs baklänges. */
    ut: new Kurva([slut, ...utat, [h[0] - t[0] * (Tut + 1.5), h[1] - t[1] * (Tut + 1.5)]], 0.7)
  }
}
const punkt_ = { x: 0, z: 0, rikt: 0, krok: 0 }

/** Hjullastarens varv: som i högerfilen, men den breda plogen håller sig en knapp halvmeter från allt som står i kanten. */
export function plogvarvet(k: Kurva, f: Falt, halv = 1.78): Kurva {
  const n = k.n, d = new Float32Array(n), fonster = (a: Float32Array, m: number, topp: boolean) => a.map((_, i) => { let v = 0, l = 0; for (let j = Math.max(0, i - m * 4); j <= Math.min(n - 1, i + m * 4); j++) { v = topp ? Math.max(v, a[j]) : v + a[j]; l++ } return topp ? v : v / l })
  for (let i = 0; i < n; i++) {
    const S = Math.sin(k.rikt[i]), C = Math.cos(k.rikt[i])
    if (k.x[i] < -112) continue
    for (let u = 0; u < 1.3; u += 0.05) { d[i] = u; let fri = true; for (let t = 0.9; fri && t <= halv + 0.01; t += 0.22) fri = f.fritt(k.x[i] + C * (u - t), k.z[i] - S * (u - t)) > 0.36; if (fri) break }
  }
  // Först brett, sedan jämnt: då är den ur vägen i god tid och svänger mjukt tillbaka
  const e = fonster(fonster(fonster(d, 8, true), 4, false), 4, false)
  return new Kurva(Array.from({ length: n }, (_, i): Pt => [k.x[i] + Math.cos(k.rikt[i]) * e[i], k.z[i] - Math.sin(k.rikt[i]) * e[i]]), 0.8)
}
/**
 * Hjullastaren vid 64. Med plogen är den över åtta meter lång och uppfarten är sju meter djup, så den kör in med plogen och framvagnen och har bakvagnen kvar i gatan.
 * Till kaffet står den längs gatan på husets sida, med stegen mitt för gången: då kommer andra förbi i sin fil. Måtten är husramens, i världen däremellan.
 */
export function lastarvagar(k: Kurva) {
  const RADIE = 4.8, INFART = 28.1, DJUP = 6.2, STA: P2 = [21, 8.55], BAKOM = 7, IGEN = 36.5
  const vid = (X: number) => { const [x, z] = ur66(X, 11.6), s = k.narmast(x, z, 200, k.langd - 120).s, p = k.punkt(s, punkt_); return { s, Z: till66(p.x, p.z)[1] } }
  // In: framaxeln stannar på DJUP och bakaxeln följer efter i samma båge
  const a = vid(INFART), sin = a.s - RADIE - 8, in_ = new Kurva([...k.bit(sin, a.s - RADIE - 0.3), ...horn(ur66(INFART, a.Z), [Math.cos(RAM.rotY), -Math.sin(RAM.rotY)], [-Math.sin(RAM.rotY), -Math.cos(RAM.rotY)], RADIE), ur66(INFART, DJUP - 0.8)], 0.8)
  const djup = Math.floor((in_.narmast(...ur66(INFART, DJUP)).s - 3.05) / STEG) * STEG
  // Från filen in till kanten, och ut igen: en mjuk våg i sidled
  const vag_ = (X0: number, Z0: number, X1: number, Z1: number) => Array.from({ length: 41 }, (_, i): Pt => { const t = i / 40; return ur66(X0 + (X1 - X0) * t, Z0 + (Z1 - Z0) * t * t * t * (t * (6 * t - 15) + 10)) })
  const b = vid(BAKOM), c = vid(IGEN)
  return {
    /** Här lämnar den filen, och hit kommer den tillbaka. */
    sin, sut: c.s, /** Och här om den bara ska ställa sig. */ sbak: b.s,
    in_, /** Så långt in på in_ kör den. */ djup,
    /** Baklänges från uppfarten, ut i filen och ett stycke bakåt längs gatan. */
    bak: new Kurva([...k.bit(b.s, sin), ...in_.bit(STEG, in_.langd)].reverse()), /** Där på den som bakaxeln står längst in. */ inne: Math.round((in_.langd - djup) / STEG) * STEG,
    intill: new Kurva([ur66(BAKOM, b.Z), ...vag_(BAKOM + 3, b.Z, STA[0] - 0.2, STA[1]), ur66(...STA)], 0.5),
    ivag: new Kurva([ur66(...STA), ...vag_(STA[0] + 1.6, STA[1], IGEN, c.Z)], 0.5),
    /** Här står den, och så här långt från bakaxeln är stegen. */
    sta: ur66(...STA)
  }
}

/** Punkter i ett hus egen ram (typ A): X längs fasaden, Z ut mot gatan. */
export const husram = (nr: number) => { const h = HUSA.find((q) => q.nr === nr); return h ? (X: number, Z: number): P2 => iVarlden(h.plats, X, Z) : null }
/** Riktningen rakt ut från framsidan, 0 = +z. */
export const husut = (nr: number) => { const h = HUSA.find((q) => q.nr === nr)!; return Math.atan2(h.plats.ez[0], h.plats.ez[1]) }

/** Nr 12 är av typ B och saknar ram i data. Här räknat från ytterdörren: X längs fasaden mot nr 10, Z ut mot gatan. */
const RAM12: Plats = { o: [-29.51, 42.89], ex: [-0.5057, 0.8627], ez: [-0.8627, -0.5057], s: 1 }
export const ur12 = (X: number, Z: number): P2 => iVarlden(RAM12, X, Z), UTE12 = Math.atan2(RAM12.ez[0], RAM12.ez[1])

export interface Fonsterplats {
  nr: number; x: number; z: number
  /** Dit man tittar. */
  yaw: number
  /** Meter upp till glaset. */
  kant?: number
  /** Går att hänga i: blecket är på rätt höjd för en nisse och inget står i vägen. y = blecket i världen, vagg = meter till väggen, bleck = så långt det sticker ut. */
  hang?: { y: number; vagg: number; bleck: number }
}
/** Så högt upp över marken ska ett bleck sitta för att en nisse ska behöva hoppa, och kunna. */
export const HANGHOJD = [0.65, 1.45] as const
/** En öppning på nedre våningen: mitt i underkanten på väggens utsida, normalen utåt, och hur många rutor den har i bredd. */
interface Ruta { nr: number; x: number; y: number; z: number; nx: number; nz: number; b: number; rutor: number; bleck: number }

/** Var man kan stå och titta in: 0,6 m från ett fönster på nedre våningen, där det finns plats för fötterna. Läst ur husen så som de är byggda. */
export function fonsterplatser(f: Falt): Fonsterplats[] {
  const ut: Fonsterplats[] = [], R: Ruta[] = [], M: Record<string, [axel: 'x' | 'z', fast: number, at: 1 | -1]> = { fram: ['x', 0, 1], 'utbygg-fram': ['x', 2.72, 1], 'utbygg-syd': ['z', 0, -1], 'utbygg-nord': ['z', 4.23, 1], 'gavel-nord': ['z', 9.97, 1], bak: ['x', -10.39, -1] }
  // 64, 66 och 68 ritas för sig ur OPPNINGAR (grannar/nara.ts), med ett smalare bleck. Runda fönster och dörrar har inget att hålla i
  const EGNA: [nr: number, plats: Plats, byt: Record<string, Partial<Oppning>>][] = [[66, { o: ur66(0, 0), ex: [C, -S], ez: [S, C], s: 1 }, {}], [64, plats64(), { 'gavel-n-3': { mitt: -5.12, y: 0.73, b: 0.77 }, 'bak-1': { mitt: 8.65, b: 1.05 }, 'bak-dorr': { mitt: 7.5 } }], [68, plats68(), { kontor: { luft: 2, b: 1.3 }, 'bak-1': { mitt: 8.2, y: 0.75, b: 1.4, luft: 2 } }]]
  for (const [nr, plats, byt] of EGNA) for (const q of OPPNINGAR) {
    const o = { ...q, ...byt[q.id] }, m = M[o.vagg]
    if (!m || (o.slag !== 'fonster' && o.slag !== 'altandorr') || o.y > 1.7) continue
    const [a, b] = m[0] === 'x' ? [iVarlden(plats, o.mitt, m[1]), iVarlden(plats, o.mitt, m[1] + m[2])] : [iVarlden(plats, m[1], o.mitt), iVarlden(plats, m[1] + m[2], o.mitt)]
    R.push({ nr, x: a[0], y: HUSA.find((h) => h.nr === nr)!.niva + o.y, z: a[1], nx: b[0] - a[0], nz: b[1] - a[1], b: o.b, rutor: o.luft ?? 1, bleck: o.slag === 'fonster' && o.y > 0.36 ? 0.0545 : 0 })
  }
  for (const { h, op } of formerna()) for (const o of op) if ((o.slag === 'fonster' || o.slag === 'altandorr') && o.p[1] <= 1.7) {
    const p = punkt(h, o.p), n = riktning(h, o.n)
    R.push({ nr: h.nr, x: p[0], y: p[1], z: p[2], nx: n[0], nz: n[2], b: o.b, rutor: (o.luft ?? 1) * (o.sprojs?.[0] ?? 1), bleck: o.slag === 'fonster' && !o.form && !o.fylld && o.p[1] > 0.36 ? 0.082 : 0 })
  }
  for (const o of oppningsfasten()) if (o.slag === 'fonster') {
    const [x, y, z] = o.underkant, niva = HUSB.find((h) => h.nr === o.nr)!.niva
    if (y - niva <= 1.7) R.push({ nr: o.nr, x, y, z, nx: o.normal[0], nz: o.normal[1], b: o.bredd, rutor: o.luft * (o.sprojs?.[0] ?? 1), bleck: !o.form && y - niva > 0.36 ? 0.082 : 0 })
  }
  const buskar = TOMTER.flatMap((t) => t.buskar)
  for (const r of R) {
    // Mitt för en ruta, inte för posten mellan två. Väggen kan stå längre in än hinderfältet tror: då står man ett steg längre ut
    const steg = r.b / r.rutor, forsta = r.rutor % 2 ? 0 : steg / 2, sidor = r.rutor > 1 ? [forsta, forsta - steg, forsta + steg] : [0]
    let bast: Fonsterplats | null = null
    for (const s of sidor) for (let d = 0.6; d < 0.96 && Math.abs(s) < r.b / 2 - 0.12; d += 0.05) {
      const x = r.x + r.nx * d + r.nz * s, z = r.z + r.nz * d - r.nx * s
      if (f.fritt(x, z) <= 0.33) continue
      const kant = r.y - hojd(x, z), p: Fonsterplats = { nr: r.nr, x, z, yaw: Math.atan2(-r.nx, -r.nz), kant }
      if (r.bleck && r.b > 0.45 && kant > HANGHOJD[0] - 0.02 && kant < HANGHOJD[1] + 0.02 && fri(x, z, r, s)) p.hang = { y: r.y, vagg: d, bleck: r.bleck }
      if (!bast || (p.hang && !bast.hang)) bast = p
      break
    }
    if (bast) ut.push(bast)
  }
  return ut
  /** Är det tomt hela vägen från platsen in till väggen? Hinderfältet vet inget om låga buskar, krukor och grenar. */
  function fri(x: number, z: number, r: Ruta, s: number) {
    const vx = r.x + r.nz * s - x, vz = r.z - r.nx * s - z, till = (px: number, pz: number) => { const u = klamp(((px - x) * vx + (pz - z) * vz) / (vx * vx + vz * vz)); return langd(px - x - vx * u, pz - z - vz * u) }
    if (f.stolpar.some((q) => till(q.x, q.z) < q.r + (q.slag === 'trad' ? 0.55 : 0.26)) || buskar.some((b) => till(b.x, b.z) < b.radie + 0.2)) return false
    if (JULPLATSER.some((q) => till(q[2], q[3]) < 0.35)) return false
    for (let u = 0; u <= 1; u += 0.25) for (const h of HINDER) if (h.h > 0.1 && tillHinder(h, x + vx * u, z + vz * u) < 0.26) return false
    return true
  }
}
