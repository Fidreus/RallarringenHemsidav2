/**
 * Bilkarosser ur mått: en duk runt hela bilen (front, sidor, bak) som följer hjulhusen, en huv, en kupé med riktiga rutor och ett tak.
 * Allt byggs på vänster halva (+x) och speglas. Nosen mot +z, y upp, meter.
 */
import { Vector3 } from 'three/webgpu'
import { LAMPA, SLAG, flytt, kurva, lerp, mjuk, tabell, v3, type P3, type Par, type Yta } from './form'
import { bilhjul } from './hjul'

type Tab = readonly (readonly [number, number])[]
export interface Kupe {
  /** Vindrutans nederkant och överkant: z och höjd vid stolpen, båge framåt och uppåt i mitten, halv bredd. */
  vind: { z: number; x: number; bage: number; kron: number; topz: number; topbage: number }
  /** Takets kant: halv bredd och höjd längs z, och hur mycket det välver sig i mitten. */
  takx: Tab; taky: Tab; kron: number
  /** Bakrutans överkant: z och båge. */
  bakz: number; bakbage: number
  /** Sidans delar bakifrån vindrutestolpen: [z nertill, z upptill, slag på biten som slutar här]. */
  sida: readonly (readonly [number, number, 'ruta' | 'lack' | 'svart'])[]
  /** Glasets över- och underkant som andel av höjden. */
  glas: readonly [number, number]
  bakruta?: boolean
  /** Bakljus uppför stolpen. */
  lykta?: boolean
}
export interface Karossmatt {
  langd: number; bredd: number; hojd: number
  /** Halva konturen uppifrån, från nosens mitt till bakändens mitt: [x, z]. */
  plan: readonly (readonly [number, number])[]
  /** Höjd och indrag per rad fram, på sidan och bak. Lika många rader. */
  fram: Tab; sida: Tab; bak: Tab
  /** Rader med skarpt veck. */
  veck: readonly number[]
  /** Sidans överkant längs z. */
  topp: Tab
  axlar: readonly [number, number]
  hjul: { r: number; b: number; spar: number; ekrar: number; falg: number }
  /** Huvens välvning och hur bred kupan är vid rutan och vid nosen. */
  huv: { kupa: number; bak: number; fram: number }
  kupe: Kupe
  /** Strålkastare: från x till z runt hörnet, från rad till rad. */
  stral: { x: number; z: number; rad: readonly [number, number]; rund?: boolean }
  bakljus: { x: number; z: number; rad: readonly [number, number] }
  grill: { x: number; y: readonly [number, number]; krom: boolean; spjal: number }
  /** Stötfångare i svart plast eller krom, annars lack. */
  fangare?: 'svart' | 'krom'
  dorrar: readonly number[]
  handtag: readonly (readonly [number, number])[]
  lister: readonly number[]
  racken?: 'svart' | 'alu'
  lack: number; metall: number
  skap?: boolean
}

const SVART: Yta = { f: 0x0c0d0e, ra: 0.55 }, PLAST: Yta = { f: 0x15171a, ra: 0.72 }, KROM: Yta = { f: 0xc9ccd0, ra: 0.12, me: 1 }, FOG: Yta = { f: 0x020203, ra: 0.9, ao: 0.4 }, GUMMI: Yta = { f: 0x0a0a0b, ra: 0.75 }
const INRE: Yta = { f: 0x1b1c20, ra: 0.9, ao: 0.55 }, GROP: Yta = { f: 0x050505, ra: 0.95, ao: 0.25 }, SPEGEL: Yta = { f: 0xaab4c0, ra: 0.05, me: 1 }

/** Den duk som går runt bilen, och frågor om den: var är ytan vid z och y? */
export class Skal {
  private p: Vector3[]; private fore: Vector3; private efter: Vector3
  /** Var dukens kolumner ligger, när bilen är byggd. */
  kol: number[] = []
  constructor(readonly k: Karossmatt) { this.p = kurva(k.plan.map(([x, z]): P3 => [x, 0, z]), 14, true)
    const n = this.p.length, sp = (v: Vector3) => v3(-v.x, 0, v.z)
    this.fore = sp(this.p[1]); this.efter = sp(this.p[n - 2])
  }
  get sista() { return this.p.length - 1 }
  /** x, z och normal längs konturen. */
  lage(s: number): [number, number, number, number] {
    const { p } = this, i = Math.max(0, Math.min(p.length - 2, Math.floor(s))), t = s - i, a = p[i - 1] ?? this.fore, b = p[i], c = p[i + 1], d = p[i + 2] ?? this.efter
    // Tangenten blandas mellan bitarna så att normalen är mjuk
    const tx = lerp(c.x - a.x, d.x - b.x, t), tz = lerp(c.z - a.z, d.z - b.z, t), l = Math.hypot(tx, tz) || 1
    return [lerp(b.x, c.x, t), lerp(b.z, c.z, t), -tz / l, tx / l]
  }
  vidZ(z: number) { const { p } = this; let i = 1; while (i < p.length - 1 && p[i].z > z) i++; return i - 1 + Math.min(1, Math.max(0, (p[i - 1].z - z) / (p[i - 1].z - p[i].z || 1))) }
  vidX(x: number, bak = false) {
    const { p } = this, n = p.length - 1
    let i = 1
    if (!bak) { while (i < n && p[i].x < x) i++; return i - 1 + (x - p[i - 1].x) / (p[i].x - p[i - 1].x || 1) }
    while (i < n && p[n - i].x < x) i++
    return n - (i - 1 + (x - p[n - i + 1].x) / (p[n - i].x - p[n - i + 1].x || 1))
  }
  /** Radernas höjd och indrag vid s. */
  kolumn(s: number): [number, number][] {
    const { k } = this, [, z, , nz] = this.lage(s), f = mjuk(0.3, 0.9, nz), b = mjuk(0.3, 0.9, -nz), m = 1 - f - b, h = k.sida.length - 1, bas = Math.floor(h / 2), y0 = k.sida[bas][0], q = (tabell(k.topp, z) - y0) / (k.sida[h][0] - y0)
    return k.sida.map(([y, inn], j) => [f * k.fram[j][0] + b * k.bak[j][0] + m * (j > bas ? y0 + (y - y0) * q : y), f * k.fram[j][1] + b * k.bak[j][1] + m * inn])
  }
  punkt(s: number, y: number, ut: Vector3, kol = this.kolumn(s)) {
    const [x, z, nx, nz] = this.lage(s), i = tabell(kol, y)
    return ut.set(x - nx * i, y, z - nz * i)
  }
  /** Punkt och normal på ytan. */
  yta(s: number, y: number, ut = 0): [Vector3, Vector3] {
    const e = 0.05, a = v3(), b = v3(), c = v3(), d = v3(), p = v3(), s0 = Math.max(0, s - e), s1 = Math.min(this.sista, s + e)
    this.punkt(s1, y, a); this.punkt(s0, y, b); this.punkt(s, y + 0.012, c); this.punkt(s, y - 0.012, d); this.punkt(s, y, p)
    const n = c.sub(d).cross(a.sub(b)).normalize(), [, , nx, nz] = this.lage(s)
    if (n.x * nx + n.z * nz < 0) n.negate()
    return [p.addScaledVector(n, ut), n]
  }
  /** Punkter längs bilen på höjden y(0..1), en vid varje kolumn så att bandet följer nätet exakt. */
  runt(s0: number, s1: number, y: (h: number) => number, ut = 0) { return [s0, ...this.kol.filter((s) => s > s0 + 0.2 && s < s1 - 0.2), s1].map((s) => this.yta(s, y((s - s0) / (s1 - s0)), ut)) }
  sida(z: number, y: number, ut = 0) { return this.yta(this.vidZ(z), y, ut) }
  front(x: number, y: number, ut = 0) { return this.yta(this.vidX(x), y, ut) }
  bak(x: number, y: number, ut = 0) { return this.yta(this.vidX(x, true), y, ut) }
}

/** Bygger hela bilen. niva 0 = på håll, 1 = mellan, 2 = nära. */
export function byggBil({ tat, glas }: Par, k: Karossmatt, niva: 0 | 1 | 2) {
  const S = new Skal(k), W = k.bredd / 2, R = k.hjul.r + 0.05, fin = niva > 0, lack: Yta = { f: k.lack, ra: 0.38, me: k.metall, slag: SLAG.lack }, plast = k.fangare === 'krom' ? KROM : PLAST, mitt = v3(0, 0.6, 0), J = k.sida.length, K = k.kupe
  const lampa = (s: number): Yta => ({ f: 0xb35a10, ra: 0.18, lampa: s > 0 ? LAMPA.vanster : LAMPA.hoger })

  // --- Duken runt om: kolumnerna tätnar i hörn och hjulhus ---
  const kol: { s: number; valv: number }[] = [], tvinga: number[] = [S.vidX(k.stral.x), S.vidZ(k.stral.z), S.vidX(k.bakljus.x, true), S.vidZ(k.bakljus.z)], kost = niva === 2 ? 1 : niva ? 1.5 : 2.6
  {
    let sum = 0, [x0, z0, nx0, nz0] = [0, k.plan[0][1], 0, 1]
    const mal: number[] = [0, S.sista]
    for (let s = 0.25; s < S.sista; s += 0.25) {
      const [p, n] = [v3(), v3()], q = S.lage(s)
      p.set(q[0], 0, q[1]); n.set(q[2], 0, q[3])
      sum += Math.hypot(p.x - x0, p.z - z0) / 0.34 + Math.acos(Math.min(1, n.x * nx0 + n.z * nz0)) / 0.21
      ;[x0, z0, nx0, nz0] = q
      if (sum > kost) { sum = 0; mal.push(s) }
    }
    const taget = (s: number) => tvinga.some((t) => { const a = v3(), b = v3(); S.punkt(t, 0.5, a); S.punkt(s, 0.5, b); return a.distanceTo(b) < 0.05 })
    for (const s of [...mal.filter((s) => !taget(s)), ...tvinga]) { const z = v3(); S.punkt(s, 0.5, z); if (k.axlar.every((a) => z.x < W * 0.8 || Math.abs(z.z - a) > R + 0.03)) kol.push({ s, valv: 0 }) }
    const n = niva === 2 ? 14 : niva ? 10 : 6
    for (const a of k.axlar) { for (let i = 0; i <= n; i++) kol.push({ s: S.vidZ(a + R * Math.cos((i / n) * Math.PI)), valv: 1 }); kol.push({ s: S.vidZ(a + R + 1e-4), valv: 0 }, { s: S.vidZ(a - R - 1e-4), valv: 0 }) }
    kol.sort((a, b) => a.s - b.s)
    S.kol = kol.map((q) => q.s)
  }
  const kolumner = kol.map(({ s }) => S.kolumn(s)), KP = kol.map(({ s }) => S.punkt(s, 0.5, v3()))
  const rutpunkt = (i: number, j: number, ut: Vector3) => {
    let y = kolumner[i][j][0]
    if (kol[i].valv) { const a = k.axlar.reduce((x, q) => (Math.abs(q - KP[i].z) < Math.abs(x - KP[i].z) ? q : x)), d = KP[i].z - a; y = Math.max(y, k.hjul.r + Math.sqrt(Math.max(0, R * R - d * d))) }
    S.punkt(kol[i].s, y, ut, kolumner[i])
  }
  const sm = (i: number) => (kol[i].s + kol[i + 1].s) / 2, [st0, st1, bl1, bl0] = [S.vidX(k.stral.x), S.vidZ(k.stral.z), S.vidX(k.bakljus.x, true), S.vidZ(k.bakljus.z)]
  const arStral = (i: number, j: number) => sm(i) > st0 && sm(i) < st1 && j >= k.stral.rad[0] && j < k.stral.rad[1], arBak = (i: number, j: number) => sm(i) > bl0 && sm(i) < bl1 && j >= k.bakljus.rad[0] && j < k.bakljus.rad[1]
  const snolack: Yta = { ...lack }, grop: Yta = { f: 0x7d838a, ra: 0.32, me: 0.75, ao: 0.62 }, stral0: Yta = { f: 0xb9bfc6, ra: 0.12, me: 0.5, ao: 0.18, lampa: LAMPA.fram }, bakrod: Yta = { f: 0x6e0508, ra: 0.12, lampa: LAMPA.bak }, vitglas: Yta = { f: 0x9a9da0, ra: 0.12, me: 0.3, lampa: LAMPA.back }
  tat.spegla((s) => {
    const bl = lampa(s)
    tat.duk(kol.length, J, rutpunkt, (i, j) => {
      if (kol[i].valv + kol[i + 1].valv === 1 && Math.abs(KP[i].z - KP[i + 1].z) < 0.002) return null
      if (arStral(i, j)) return fin ? null : stral0
      if (arBak(i, j)) return [bakrod, bl, vitglas][j - k.bakljus.rad[0]] ?? bakrod
      const nz = Math.abs(KP[i].x) < W * 0.93 || Math.abs(KP[i].z) > k.langd / 2 - 0.42
      if (j === 0) return PLAST
      if (k.fangare && nz && (k.fangare === 'krom' ? j === 3 || j === 4 : j < 5)) return plast
      return snolack
    }, { skarpJ: k.veck, mitt, uv: (_, j) => [j >= J - 2 ? 0.7 : 0.3, 0] })
  })
  if (fin) {
    const i0 = kol.findIndex((q) => q.s >= st0 - 1e-6), i1 = kol.findIndex((q) => q.s >= st1 - 1e-6), [j0, j1] = k.stral.rad
    const delar = (inat: number) => (i: number, j: number, ut: Vector3) => { rutpunkt(i + i0, j + j0, ut); if (inat) { ut.z -= inat; ut.x = Math.max(0, ut.x - inat * 0.5) } }
    tat.spegla((s) => {
      tat.duk(i1 - i0 + 1, j1 - j0 + 1, delar(0.075), grop, { mitt })
      // Reflektorerna: helljus innerst, halvljus utanför, blinkern i hörnet
      const x1 = KP[i1 > 0 ? Math.max(i0, i1 - 2) : i0].x, y = (kolumner[i0][j0][0] + kolumner[i0][j1][0]) / 2, h = kolumner[i0][j1][0] - kolumner[i0][j0][0], r = Math.min(h * 0.46, 0.075), nr = k.stral.rund ? 1 : 2
      for (let q = 0; q < nr; q++) {
        const x = lerp(k.stral.x + r * 1.1, Math.min(x1, W - 0.22), nr === 1 ? 0.45 : q * 0.72), p = S.front(x, y, 0)[0]
        tat.med(flytt(p.x, y, p.z - 0.035, 0, -Math.PI / 2), null, () => tat.svarv([[r, 0.012], [r * 0.93, 0], [r * 0.34, -0.045], [r * 0.3, -0.03], [0, -0.024]], niva === 2 ? 18 : 12, (b) => (b < 2 ? SPEGEL : { f: 0xe8eef4, ra: 0.1, me: 0.4, lampa: LAMPA.fram }), 0.5))
      }
      const h1 = S.yta(lerp(st0, st1, 0.86), y, -0.03)
      tat.klot([0.04, h * 0.32, 0.05], 1, flytt(h1[0].x, y, h1[0].z), lampa(s))
    })
    glas.spegla(() => glas.duk(i1 - i0 + 1, j1 - j0 + 1, delar(0), { f: 0xffffff, slag: SLAG.lampglas }, { mitt }))
  }

  // --- Huven: mellan dukens överkant på båda sidor, från nosen till rutan ---
  const V = K.vind, sN = (() => { let s = 0; while (S.lage(s)[3] > 0.72) s += 0.1; return s })(), topp = (s: number) => { const c = S.kolumn(s); return S.punkt(s, c[J - 1][0], v3(), c) }, horn = topp(sN), sB = S.vidZ(V.z + 0.05)
  const T5 = niva ? [0, 0.18, 0.36, 0.52, 0.66, 0.8, 0.92, 1] : [0, 0.45, 0.8, 1], H = niva === 2 ? 12 : niva ? 9 : 5, nosen = T5.map((t) => topp(S.vidX(horn.x * t))), bakmitt = V.z + V.bage + 0.06
  const huvpunkt = (i: number, j: number, ut: Vector3) => {
    const h = i / (H - 1), e = topp(lerp(sN, sB, h * h * 0.25 + h * 0.75)), t = T5[j], v = 1 - t * t
    ut.set(e.x * t, e.y + lerp(nosen[j].y - horn.y, V.kron * 0.75 * v, h), e.z + lerp(nosen[j].z - horn.z, (bakmitt - (V.z + 0.05)) * v, h))
    ut.y += k.huv.kupa * mjuk(0.16, -0.10, ut.x - lerp(k.huv.fram, k.huv.bak, h)) * mjuk(0, 0.25, h)
  }
  tat.spegla(() => {
    tat.duk(H, T5.length, huvpunkt, snolack, { mitt: v3(0, 0, 0.6), uv: (i) => [lerp(0.15, 0.5, i / (H - 1)), 0] })
    // Torpeden och torkarnas skugga
    tat.duk(2, T5.length, (i, j, ut) => { huvpunkt(H - 1, j, ut); if (i) { const t = T5[j]; ut.set(V.x * t, tabell(k.topp, V.z) + V.kron * (1 - t * t) - 0.002, V.z + V.bage * (1 - t * t)) } }, SVART, { mitt: v3(0, 0, 0) })
  })

  // --- Kupén ---
  const Tr = niva ? [0, 0.3, 0.58, 0.8, 0.93, 1] : [0, 0.6, 0.93, 1], tk = (z: number) => tabell(K.takx, z), ty = (z: number) => tabell(K.taky, z), kron = (t: number) => K.kron * (1 - Math.abs(t) ** 2.4)
  type Stn = { n: Vector3; u: Vector3; slag: 'vind' | 'ruta' | 'bak' | 'lack' | 'svart' | 'lykta' }
  const st: Stn[] = [], baktopp = (x: number) => { const p = topp(S.vidX(x, true)); p.y -= 0.004; return p }
  for (const t of Tr) st.push({ n: v3(V.x * t, tabell(k.topp, V.z) + V.kron * (1 - t * t), V.z + V.bage * (1 - t * t)), u: v3(tk(V.topz) * t, ty(V.topz) + kron(t), V.topz + V.topbage * (1 - t * t)), slag: t > 0.94 ? 'svart' : 'vind' })
  const kant = (z: number) => { const p = topp(S.vidZ(z)); p.x -= 0.004; p.y -= 0.004; return p }
  let [fz, fu] = [V.z, V.topz]
  for (const [z0, z1, slag] of K.sida) {
    const d = slag === 'ruta' && niva === 2 ? 3 : slag === 'ruta' && niva ? 2 : 1
    for (let q = 1; q <= d; q++) { const a = lerp(fz, z0, q / d), b = lerp(fu, z1, q / d); st.push({ n: kant(a), u: v3(tk(b), ty(b), b), slag }) }
    fz = z0; fu = z1
  }
  const hx = baktopp(k.bakljus.x + 0.02)
  for (const t of Tr.slice().reverse()) {
    const x = hx.x * t, u = v3(tk(K.bakz) * t, ty(K.bakz) + kron(t), K.bakz - K.bakbage * (1 - t * t))
    st.push({ n: baktopp(x), u, slag: t === 1 ? (K.lykta ? 'lykta' : 'lack') : t > 0.92 ? 'svart' : 'bak' })
  }
  const [g0, g1] = K.glas, rad = niva ? [0, g0, lerp(g0, g1, 0.35), lerp(g0, g1, 0.7), g1, 1] : [0, g0, g1, 1], buk = 0.028
  const kupepunkt = (i: number, v: number, ut: Vector3) => { const { n, u } = st[i]; ut.lerpVectors(n, u, v); const ux = i < Tr.length - 1 || i > st.length - Tr.length ? 0 : 1; ut.x += ux * buk * 4 * v * (1 - v); if (i < Tr.length - 1) ut.z += buk * 4 * v * (1 - v) }
  const arGlas = (q: Stn['slag']) => q === 'vind' || q === 'ruta' || (q === 'bak' && K.bakruta !== false), taklack: Yta = { ...lack }
  tat.spegla(() => {
    tat.duk(st.length, rad.length, (i, j, ut) => kupepunkt(i, rad[j], ut), (i, j) => {
      const { slag } = st[i + 1], glasrad = j > 0 && j < rad.length - 2
      if (arGlas(slag)) return glasrad ? null : j ? (slag === 'ruta' || g1 < 0.8 ? taklack : SVART) : GUMMI
      if (slag === 'svart') return K.bakruta === false && i >= st.length - Tr.length ? taklack : j < rad.length - 2 || (i < Tr.length && g1 > 0.8) ? SVART : taklack
      return slag === 'lykta' && j < rad.length - 2 ? bakrod : slag === 'bak' ? taklack : taklack
    }, { mitt: v3(0, 1, -0.8), uv: () => [0.2, 0] })
    // Taket
    const sidor = st.slice(Tr.length - 1, st.length - Tr.length + 1), n = sidor.length
    tat.duk(n, Tr.length, (i, j, ut) => {
      const t = Tr[j], z = sidor[i].u.z, h = i / (n - 1), b = lerp(V.topbage, -K.bakbage, h)
      ut.set(tk(z) * t, ty(z) + kron(t), z + b * (1 - t * t))
    }, taklack, { mitt: v3(0, 0, -0.8), uv: () => [0.95, 0] })
  })
  // Rutorna var för sig, med egna mått i uv för rimfrosten
  for (let i = 1; i < st.length; ) {
    const { slag } = st[i]
    let e = i
    while (e + 1 < st.length && st[e + 1].slag === slag) e++
    if (arGlas(slag)) {
      const a = i - 1, n = e - a + 1, gr = rad.slice(1, -1), y: Yta = { f: 0xffffff, slag: SLAG.glas, ra: slag === 'vind' ? 0.34 : slag === 'ruta' ? 0.5 : 0.62 }
      glas.spegla(() => glas.duk(n, gr.length, (p, q, ut) => kupepunkt(a + p, gr[q], ut), y, { mitt: v3(0, 1, -0.8), uv: (p, q) => [slag === 'vind' ? 0.5 + p / (n - 1) / 2 : slag === 'bak' ? 1 - (0.5 * p) / (n - 1) : p / (n - 1), q / (gr.length - 1)] }))
    }
    i = e + 1
  }

  // --- Botten, hjulhus och hjul ---
  const y0 = k.sida[0][0] + 0.02, golv: Yta = { f: 0x060607, ra: 0.95, ao: 0.2 }
  tat.lada(k.bredd * 0.78, 0.02, k.langd * 0.84, flytt(0, y0, 0), golv)
  tat.spegla(() => {
    for (const a of k.axlar) {
      tat.med(flytt(0, k.hjul.r, a), null, () => tat.svarv([[R + 0.003, W - 0.022], [R + 0.012, W - k.hjul.b - 0.2], [0, W - k.hjul.b - 0.2]], niva ? 14 : 8, GROP, 0.6, [-1.75, 1.75]))
      if (fin) { const n = niva === 2 ? 16 : 11; tat.band(Array.from({ length: n + 1 }, (_, i) => { const v = -0.06 + (i / n) * (Math.PI + 0.12), y = k.hjul.r + (R + 0.012) * Math.sin(v); return S.sida(a + (R + 0.012) * Math.cos(v), y) }), 0.026, 0.004, k.fangare ? PLAST : snolack) }
      bilhjul(tat, { x: k.hjul.spar, z: a, r: k.hjul.r, b: k.hjul.b, falg: k.hjul.falg, ekrar: k.hjul.ekrar, styr: a > 0 }, niva)
    }
  })

  // --- Grill, skyltar, lister, fogar ---
  const { grill: G } = k, [gy0, gy1] = G.y, galler: Yta = { f: 0x101113, ra: 0.5, slag: SLAG.galler, ao: 0.6 }
  tat.spegla(() => {
    const gx = (y: number) => G.x * lerp(0.86, 1, (y - gy0) / (gy1 - gy0)), lyft = 0.012
    tat.duk(5, 3, (i, j, ut) => { const y = lerp(gy0, gy1, j / 2); ut.copy(S.front((gx(y) * i) / 4, y, lyft)[0]) }, galler, { mitt, uv: (i, j) => [(G.x * i) / 4, ((gy1 - gy0) * j) / 2] })
    if (!fin) return
    if (G.krom) tat.ror([S.front(0, gy1 + 0.006, 0.022)[0], S.front(G.x * 0.5, gy1 + 0.006, 0.022)[0], S.front(G.x, gy1, 0.022)[0], S.front(G.x + 0.006, gy1 - 0.03, 0.020)[0], S.front(gx(gy0 + 0.03), gy0 + 0.03, 0.020)[0], S.front(gx(gy0) - 0.03, gy0, 0.020)[0], S.front(0, gy0 - 0.002, 0.020)[0]], 0.011, 5, KROM)
    for (let q = 0; q < G.spjal; q++) { const x = (G.x * (q + 0.5)) / G.spjal; tat.ror([S.front(x * 0.88, gy0 + 0.008, 0.018)[0], S.front(x, gy1 - 0.006, 0.022)[0]], 0.0045, 3, G.krom ? { ...KROM, f: 0x8d9196 } : SVART) }
    // Luftintag och dimljus i stötfångaren
    const yl = k.fram[1][0] + 0.045, yh = lerp(k.fram[2][0], k.fram[3][0], 0.55)
    if (k.fangare !== 'krom') {
      tat.duk(5, 2, (i, j, ut) => ut.copy(S.front((0.38 * i) / 4, j ? yh : yl, 0.013)[0]), galler, { mitt, uv: (i, j) => [(0.38 * i) / 4, j * 0.1] })
      const d = S.front(W - 0.30, (yl + yh) / 2, 0.004)
      tat.klot([0.05, 0.036, 0.02], 1, flytt(d[0].x, d[0].y, d[0].z), { f: 0x9aa0a6, ra: 0.12, me: 0.8 })
    }
  })
  // Tomma skyltar
  const skylt = (z: Vector3, y: number, at: number) => { tat.lada(0.52, 0.115, 0.012, flytt(0, y, z.z + at * 0.012), SVART); tat.lada(0.50, 0.098, 0.004, flytt(0, y, z.z + at * 0.019), { f: 0xe9ebe8, ra: 0.45 }) }
  const sy = k.fram[4][0] - 0.05, by = K.lykta ? lerp(k.bak[5][0], k.bak[J - 1][0], 0.42) : k.bak[4][0] - 0.06
  skylt(S.front(0, sy)[0], sy, 1); skylt(S.bak(0, by)[0], by, -1)
  if (fin) {
    const midja = (z: number) => tabell(k.topp, z), fog = (p: (readonly [Vector3, Vector3])[]) => tat.band(p, 0.007, 0.0018, FOG), delad = niva === 2 ? 10 : 6
    tat.spegla(() => {
      const yb = k.sida[1][0] + 0.03
      // Dörrarna: raka framkanter, bakdörren viker sig runt hjulhuset
      k.dorrar.forEach((z, i) => {
        const sist = i === k.dorrar.length - 1 && k.dorrar.length > 1, a = k.axlar[1] + R + 0.05
        fog(Array.from({ length: delad + 1 }, (_, q) => { const y = lerp(midja(z) - 0.012, yb, q / delad), zz = sist ? Math.max(z, a - 0.06 + 0.16 * mjuk(0.72, 0.2, y)) : z; return S.sida(zz, y) }))
      })
      if (k.dorrar.length > 1) { const z0 = k.dorrar[0], z1 = Math.max(k.dorrar[k.dorrar.length - 1], k.axlar[1] + R + 0.15); fog(Array.from({ length: 7 }, (_, q) => S.sida(lerp(z0, z1, q / 6), yb))) }
      // Huven, stötfångarna och bakluckan
      fog(Array.from({ length: 9 }, (_, q) => { const p = v3(), h = q / 8; huvpunkt(h * (H - 1), T5.length - 1, p); p.x -= 0.018; return [p, v3(0.25, 0.97, 0)] as const }))
      const f5 = k.fram[5][0], b5 = k.bak[5][0]
      fog(S.runt(S.vidX(k.stral.x * 0.9), S.vidZ(k.axlar[0] + R + 0.02), (h) => f5 - 0.012 - 0.02 * mjuk(0, 1, h)))
      fog(S.runt(S.vidZ(k.axlar[1] - R - 0.02), S.sista, () => b5 - 0.004))
      fog(Array.from({ length: 5 }, (_, q) => S.bak(k.bakljus.x - 0.006, lerp(b5, k.bak[J - 1][0], q / 4))))
      for (const y of k.lister) {
        const z0 = k.axlar[0] - R - 0.05, z1 = k.axlar[1] + R + 0.05
        for (const [a, b] of k.dorrar.length > 1 ? [[k.dorrar[0] - 0.015, k.dorrar[1] + 0.012], [k.dorrar[1] - 0.012, z1]] : [[z0, z1]]) tat.band(Array.from({ length: 5 }, (_, q) => S.sida(lerp(a, b, q / 4), y)), 0.034, 0.007, PLAST)
        tat.band(S.runt(S.vidX(G.x + 0.12), S.vidZ(k.axlar[0] + R + 0.03), () => k.fram[3][0] + 0.055), 0.036, 0.006, PLAST)
        tat.band(S.runt(S.vidZ(k.axlar[1] - R - 0.03), S.sista, () => k.bak[3][0] + 0.05), 0.04, 0.006, PLAST)
      }
      for (const [z, y] of k.handtag) {
        const a = S.sida(z, y), n = a[1]
        tat.klot([0.012, 0.026, 0.085], 1, flytt(a[0].x - 0.004, y, z), GROP)
        tat.ror([S.sida(z + 0.095, y, 0.002)[0], S.sida(z + 0.07, y, 0.026)[0], S.sida(z - 0.06, y + 0.002, 0.028)[0], S.sida(z - 0.095, y + 0.002, 0.004)[0]], 0.0135, 6, k.fangare === 'krom' ? KROM : lack, { lock: true, platt: 0.8, upp: n })
      }
      // Backspegel
      const m = kant(V.z - 0.16), mx = m.x + 0.13, my = m.y + 0.075, mz = V.z - 0.13
      tat.ror([[m.x - 0.02, m.y + 0.02, mz + 0.01], [mx - 0.03, my - 0.035, mz]], 0.022, 5, SVART)
      tat.klot([0.105, 0.070, 0.060], 2, flytt(mx, my, mz), k.fangare ? PLAST : lack, (p) => { p.z = Math.max(p.z, -0.022); p.x *= 1 + p.y })
      tat.duk(2, 2, (i, j, ut) => ut.set(mx + (i ? 0.085 : -0.085), my + (j ? 0.052 : -0.052), mz - 0.0235), SPEGEL, { mitt: v3(mx, my, mz + 1) })
      if (K.bakruta !== false) { const a = v3(), b = v3(); kupepunkt(1, 0.04, a); kupepunkt(4, 0.1, b); tat.ror([a.add(v3(0, 0.012, 0.012)), b.add(v3(0, 0.012, 0.012))], 0.006, 4, SVART) }
    })
    // Takräcken, spoiler, bromsljus, avgasrör
    const z0 = V.topz - 0.22, z1 = K.bakz + 0.12, rk: Yta = k.racken === 'alu' ? { f: 0xa6aaae, ra: 0.3, me: 0.9 } : { f: 0x0d0e10, ra: 0.4 }
    if (k.racken) tat.spegla(() => tat.ror([0, 0.04, 0.12, 0.5, 0.88, 0.96, 1].map((h): P3 => { const z = lerp(z0, z1, h); return [tk(z) - 0.035, ty(z) + 0.02 + 0.045 * mjuk(0, 0.1, h) * mjuk(1, 0.9, h), z] }), 0.0165, 6, rk, { lock: true }))
    const tb = ty(K.bakz) + K.kron * 0.75
    if (!k.skap) tat.duk(5, 3, (i, j, ut) => { const t = i / 2 - 1, v = 1 - t * t; ut.set(t * tk(K.bakz) * 0.96, tb - 0.035 + K.kron * 0.3 * v - (j === 2 ? 0.026 : 0) + (j === 1 ? 0.004 : 0), K.bakz - K.bakbage * v + (j === 0 ? 0.05 : j === 1 ? -0.085 : -0.075)) }, lack, { mitt: v3(0, 0, K.bakz + 1), skarpJ: [1] })
    tat.lada(0.26, 0.018, 0.02, flytt(0, ty(K.bakz) + K.kron * 0.3 - 0.012, K.bakz - K.bakbage - 0.012), { f: 0x5a0406, ra: 0.2, lampa: LAMPA.stopp })
    const gl = S.bak(0, k.bak[5][0] + (K.lykta ? 0.30 : 0.16))[0]
    if (!k.skap) tat.lada(0.44, 0.028, 0.018, flytt(0, gl.y, gl.z - 0.006), k.fangare === 'krom' ? KROM : lack, 0.006)
    tat.ror([[W - 0.42, y0 + 0.02, -k.langd / 2 + 0.25], [W - 0.42, y0 + 0.018, -k.langd / 2 + 0.03]], 0.03, 8, { f: 0x77716a, ra: 0.35, me: 0.9 })
    inredning(tat, k, niva)
  }
  // Olika bilar har olika förare
  const zf = k.kupe.sida[0][0] - 0.92, yf = tabell(k.topp, zf)
  forare(tat, { x: W * 0.41, huvud: [yf + 0.155, zf + 0.02], ratt: [yf - 0.04, zf + 0.5] }, Math.round(k.langd * 100))

  // Tunt snötäcke på taket, ojämnt i kanterna och lite ränder av fartvinden
  const sno: Yta = { f: 0xffffff, ra: 0.9, slag: SLAG.sno, lampa: LAMPA.vinter }, a = V.topz - 0.10, b = K.bakz + 0.04, N = niva ? 14 : 6, M = niva ? 13 : 7
  tat.duk(N, M, (i, j, ut) => {
    const h = i / (N - 1), t = (j / (M - 1)) * 2 - 1, kv = 0.93 - 0.06 * Math.sin(h * 19) * Math.sin(h * 7), z = lerp(a, b, h) + (i ? 0 : -0.10 * (1 + Math.sin(t * 9)) * 0.5), rand = Math.min(1, Math.min(h, 1 - h) * 9, (1 - Math.abs(t)) * 5), x = tk(z) * t * kv
    ut.set(x, ty(z) + kron(t * kv) - 0.012 + 0.052 * Math.sqrt(Math.max(0, rand)) * (0.8 + 0.2 * Math.sin(x * 9 + z * 5)), z + lerp(V.topbage, -K.bakbage, h) * (1 - t * t))
  }, sno, { mitt: v3(0, 0, -0.8) })
}

/** Var den som kör sitter: huvudets mitt och rattens mitt, i meter. */
export interface Forarplats { x: number; huvud: readonly [y: number, z: number]; ratt: readonly [y: number, z: number] }
/** Påhittade utseenden: tröja, hår och hy. */
const FORARE = [[0x2f3c4c, 0x3a2a1e, 0xc99a7e], [0x5a2f2b, 0x6b4a2c, 0xd2a589], [0x3f4a38, 0x1f1a17, 0xb98768], [0x6a6458, 0x8a7f74, 0xcfa28a]] as const
/** Den som kör: en enkel figur som syns genom rutan, i snön med mössa. Försvinner när bilen står parkerad. Skymd som resten av kupén (ao), annars lägger sig snön på den. */
export function forare(b: Par['tat'], { x, huvud: [hy, hz], ratt: [ry, rz] }: Forarplats, vem = 0) {
  const [trojan, haret, hyn] = FORARE[vem % FORARE.length], lampa = LAMPA.forare, ao = 0.55, troja: Yta = { f: trojan, ra: 0.9, slag: SLAG.tyg, ao, lampa }, hud: Yta = { f: hyn, ra: 0.6, ao, lampa }, har: Yta = { f: haret, ra: 0.8, slag: SLAG.tyg, ao, lampa }, mossa: Yta = { f: 0x2b2f38, ra: 0.95, slag: SLAG.tyg, ao, lampa: LAMPA.mossa }
  b.klot([0.215, 0.3, 0.135], 2, flytt(x, hy - 0.425, hz - 0.035, -0.16), troja, (p) => { p.x *= 1 - 0.16 * mjuk(0.1, 0.3, p.y) })
  b.ror([[x, hy - 0.2, hz - 0.035], [x, hy - 0.07, hz - 0.012]], 0.052, 8, hud)
  // Ansiktet smalnar av mot hakan, och näsa och öron gör att det syns åt vilket håll han eller hon tittar
  b.klot([0.075, 0.112, 0.094], 2, flytt(x, hy, hz), hud, (p) => { const n = mjuk(0, -0.11, p.y); p.x *= 1 - 0.24 * n; p.z += 0.012 * n })
  b.klot([0.013, 0.022, 0.017], 1, flytt(x, hy - 0.008, hz + 0.096, -0.25), hud)
  for (const s of [-1, 1]) b.klot([0.012, 0.028, 0.019], 1, flytt(x + s * 0.076, hy - 0.004, hz - 0.006), hud)
  b.klot([0.083, 0.092, 0.099], 2, flytt(x, hy + 0.034, hz - 0.018, -0.3), har)
  b.klot([0.09, 0.09, 0.106], 2, flytt(x, hy + 0.045, hz - 0.012, -0.2), mossa)
  // Armarna fram till ratten
  for (const s of [-1, 1]) {
    b.ror([[x + s * 0.18, hy - 0.255, hz - 0.03], [x + s * 0.235, hy - 0.47, hz + 0.14], [x + s * 0.165, ry + 0.045, rz - 0.07]], 0.047, 6, troja, { lock: true })
    b.klot([0.036, 0.042, 0.046], 1, flytt(x + s * 0.16, ry + 0.055, rz - 0.025), hud)
  }
}

function inredning(b: Par['tat'], k: Karossmatt, niva: number) {
  const V = k.kupe.vind, z = k.kupe.sida[0][0] - 0.92, y = tabell(k.topp, z), w = k.bredd
  const stol = (x: number, zz: number, br: number) => {
    b.lada(br, 0.62, 0.13, flytt(x, y - 0.22, zz - 0.2, -0.2), INRE, 0.04)
    b.lada(br * 0.52, 0.16, 0.09, flytt(x, y + 0.2, zz - 0.29, -0.15), INRE, 0.035)
    b.lada(br, 0.14, 0.5, flytt(x, y - 0.48, zz + 0.1, -0.1), INRE, 0.04)
  }
  stol(w * 0.205, z, 0.48); stol(-w * 0.205, z, 0.48)
  if (!k.skap) { stol(w * 0.21, z - 0.92, 0.6); stol(-w * 0.21, z - 0.92, 0.6) } else b.lada(w * 0.86, 1.5, 0.03, flytt(0, y + 0.05, z - 0.5), INRE)
  // Instrumentbräda och ratt
  b.duk(3, 5, (i, j, ut) => ut.set((j / 2 - 1) * w * 0.42, y - 0.02 - (i === 2 ? 0.3 : 0) + 0.02 * Math.cos((j / 2 - 1) * 1.5), V.z + (i === 0 ? 0.02 : i === 1 ? -0.36 : -0.32)), INRE, { mitt: v3(0, 0, V.z + 0.3), skarpI: [1] })
  const n = niva === 2 ? 18 : 12
  b.med(flytt(w * 0.205, y - 0.04, z + 0.5, 1.15), null, () => b.ror(Array.from({ length: n + 1 }, (_, i): P3 => [Math.cos((i / n) * 6.2832) * 0.185, 0, Math.sin((i / n) * 6.2832) * 0.185]), 0.014, 5, GUMMI, { ring: true, upp: v3(0, 1, 0) }))
}
