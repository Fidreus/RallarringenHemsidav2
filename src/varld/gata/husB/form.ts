/** Formen på husen av typ B och C: tak, väggar och öppningar räknade ur takdelarna i data/gata.json. Ren räkning utan three, så att julen och spelet kan läsa samma mått. */
import { HUSB, type HusB, type OppningB, type P2, type Takdel } from '../data'

export interface Rekt { x0: number; x1: number; z0: number; z1: number }
/** Takplan i husramen: höjd = a·X + b·Z + c. */
export interface Plan { a: number; b: number; c: number }
export type Sida = 'x0' | 'x1' | 'z0' | 'z1'
/** Husets egen ram, som i grannar/plan.ts: punkt = o + X·ex + Z·ez, med ez mot entrén. Golvets marknivå är Y = 0. */
export interface Ram { o: P2; ex: P2; ez: P2; s: 1 }

export interface Del {
  i: number; anv: Takdel['anvandning']; slag: Takdel['slag']
  /** Takets ytterkant och nockens riktning. */
  r: Rekt; langs: 'x' | 'z'
  fot: number; nock: number; tan: number; plan: Plan[]
  /** Väggliv, och de slutna rummen (carporten är bara sluten längst in, entrén vid ena sidan, altantaken inte alls). */
  v: Rekt; rum: Rekt[]
  valmad?: boolean
}
/** Den indragna entrén: öppen yta under entrégaveln med stolpe i ytterhörnet. */
export interface Nisch { x0: number; x1: number; z0: number; z1: number; stolpe: P2; del: number }
export interface Oppn {
  nr: number; slag: OppningB['slag'] | 'fack'; form?: OppningB['form']
  vagg: number
  /** Mitt längs väggen, och samma punkt i husramen. */
  s: number; p: P2; n: P2
  y: number; b: number; h: number
  luft: number; sprojs?: P2; foderbredd?: number; foder?: string; karm?: string; farg?: string; slat?: boolean
  gissat: boolean
}
export interface Vagg { i: number; del: number; sida: Sida; k: number; n: P2; s0: number; s1: number; bitar: P2[][]; hal: Oppn[]; under: number }
/** Yta under tak utan väggar: carport, indragen entré eller altanhörn. Tak i höjden y, balk mellan stolparna. */
export interface Fack { r: Rekt; del: number; slag: 'carport' | 'entre' | 'altan'; stolpar: P2[]; /** Sidorna mot det fria, där balk och gavelspets sitter. */ sidor: Sida[] }
export interface Husform { hus: HusB; ram: Ram; delar: Del[]; vaggar: Vagg[]; oppningar: Oppn[]; fack: Fack[]; nisch?: Nisch; /** Dörren vid husets avlästa entré. */ entre?: Oppn }

/** Takets tjocklek i höjdled, och hur långt väggarna går ner under golvets marknivå. */
export const TJ = 0.17, NER = -0.85
export const BALK = 2.28 // underkant på balken över öppna fack

type Halvplan = (p: P2) => number
/** Delar en konvex polygon i [innanför, utanför]. */
export function dela(p: P2[], d: Halvplan): [P2[], P2[]] {
  const inne: P2[] = [], ute: P2[] = []
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], da = d(a), db = d(b)
    // Hörn som ligger på linjen hör till båda sidor, även när räkningen hamnar en hårsmån bredvid
    if (da >= -1e-9) inne.push(a)
    if (da <= 1e-9) ute.push(a)
    if ((da > 1e-9 && db < -1e-9) || (da < -1e-9 && db > 1e-9)) { const t = da / (da - db), m: P2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; inne.push(m); ute.push(m) }
  }
  return [yta(inne) > 1e-5 ? inne : [], yta(ute) > 1e-5 ? ute : []]
}
export const yta = (p: P2[]) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1] } return Math.abs(a) / 2 }
export const inom = (p: P2[], omr: Halvplan[]) => omr.reduce((q, d) => (q.length ? dela(q, d)[0] : q), p)
/** Bitarna av p som ligger utanför ett konvext område. Orörd om de knappt möts, så att den inte styckas i onödan. */
export function utanfor(p: P2[], omr: Halvplan[]): P2[][] {
  if (yta(inom(p, omr)) < 2e-4) return [p]
  const ut: P2[][] = []
  let rest = p
  for (const d of omr) { if (!rest.length) break; const [i, u] = dela(rest, d); if (u.length) ut.push(u); rest = i }
  return ut
}
export const ruta = (r: Rekt): P2[] => [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]]
export const iRekt = (r: Rekt, x: number, z: number, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m
export const takY = (d: Del, x: number, z: number) => Math.min(...d.plan.map((p) => p.a * x + p.b * z + p.c))

const hoger = (n: P2): P2 => [n[1], -n[0]]
export const tillRam = (r: Ram, p: P2): P2 => { const x = p[0] - r.o[0], z = p[1] - r.o[1]; return [x * r.ex[0] + z * r.ex[1], x * r.ez[0] + z * r.ez[1]] }
export const tillVarlden = (r: Ram, p: P2): P2 => [r.o[0] + p[0] * r.ex[0] + p[1] * r.ez[0], r.o[1] + p[0] * r.ex[1] + p[1] * r.ez[1]]
const riktat = (r: Ram, n: P2): P2 => [n[0] * r.ex[0] + n[1] * r.ez[0], n[0] * r.ex[1] + n[1] * r.ez[1]]

/** Ramens axlar följer huvudkroppens långa kanter, med Z åt det håll där entrén ligger. */
function husram(h: HusB): Ram {
  const p = h.delar[0].poly, o: P2 = [(p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4], n0 = h.delar[0].nock, v = Math.atan2(n0[1][1] - n0[0][1], n0[1][0] - n0[0][0]), e = h.entre!.p!
  let ez: P2 = [0, 1], bast = Infinity
  for (let i = 0; i < 4; i++) { const a = v + (i * Math.PI) / 2, n: P2 = [Math.cos(a), Math.sin(a)], pr = (q: P2) => q[0] * n[0] + q[1] * n[1], f = Math.max(...p.map(pr)) - pr(e); if (f < bast) { bast = f; ez = n } }
  return { o, ez, ex: hoger(ez), s: 1 }
}

function takdel(h: HusB, ram: Ram, d: Takdel, i: number): Del {
  const q = d.poly.map((p) => tillRam(ram, p)), X = q.map((p) => p[0]).sort((a, b) => a - b), Z = q.map((p) => p[1]).sort((a, b) => a - b), m = (a: number, b: number) => (a + b) / 2
  const r: Rekt = { x0: m(X[0], X[1]), x1: m(X[2], X[3]), z0: m(Z[0], Z[1]), z1: m(Z[2], Z[3]) }, [a, b] = d.nock.map((p) => tillRam(ram, p)), langs = Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]) ? 'x' : 'z'
  const ut = { i, anv: d.anvandning, slag: d.slag, r, langs, fot: d.takfot, nock: d.nockhojd, tan: 0, plan: [], v: r, rum: [], valmad: d.valmad } as Del
  // Uterummet på nr 5: plåttaket går in under de båda tegeltakens fot
  if (h.nr === 5 && i === 4) { ut.nock = 2.44; ut.fot = 2.3; ut.r = { x0: r.x0, x1: -4.66, z0: 2.29, z1: r.z1 } }
  return ut
}

function planen(d: Del, nock?: number[]) {
  const { r, fot, nock: N } = d, x = d.langs === 'x', c0 = x ? r.z0 : r.x0, c1 = x ? r.z1 : r.x1, halv = (c1 - c0) / 2, P = (k: number, c: number): Plan => (x ? { a: 0, b: k, c } : { a: k, b: 0, c })
  if (d.slag === 'pulpet') { const t = (N - fot) / (c1 - c0), upp = nock![x ? 1 : 0] > (c0 + c1) / 2; d.tan = t; d.plan = [upp ? P(t, fot - t * c0) : P(-t, fot + t * c1)]; return }
  const t = (d.tan = (N - fot) / halv)
  d.plan = [P(t, fot - t * c0), P(-t, fot + t * c1)]
  if (d.valmad) { const a0 = x ? r.x0 : r.z0, a1 = x ? r.x1 : r.z1, Q = (k: number, c: number): Plan => (x ? { a: k, b: 0, c } : { a: 0, b: k, c }); d.plan.push(Q(t, fot - t * a0), Q(-t, fot + t * a1)) }
}

/** Entrégavelns slutna del och den indragna entrén, avlästa på nr 5, 12, 32 och 48. Huset är samma modell på de andra. */
const SLUTEN = (nr: number) => (nr === 5 ? 4.1 : 3.45), STOLPE = (nr: number) => (nr === 5 ? 5.5 : 5.6)

/** Norra flygelns vägg mot uterummet på nr 5, inmätt i filmen: takfoten sticker ut nästan en meter där. */
const NORRVAGG = 1.86
/** Altantak utan väggar: skärmtaket öster om nr 5 och plåttaket på nr 48:s baksida. */
const OPPET = (nr: number, i: number) => (nr === 5 && i === 5) || (nr === 48 && i === 4)
/** Öppna hörn under taket på vänstra flygelns baksida, sedda i filmen: [mått längs X, mått längs Z]. */
const ALTANHORN: Record<number, { del: number; x: P2; z: P2 }> = { 44: { del: 1, x: [-9, -5.6], z: [-9, -4.1] }, 46: { del: 1, x: [-9, -5], z: [-9, -0.5] } }

function delarna(h: HusB, ram: Ram): { delar: Del[]; nisch?: Nisch; fack: Fack[] } {
  const D = h.delar.map((d, i) => takdel(h, ram, d, i)), H = D[0], nock = h.delar.map((d) => tillRam(ram, d.nock[0]) as number[]), C = h.typ === 'C'
  planen(H, nock[0])
  const UT = C ? 0.6 : 0.5, GA = C ? 0.5 : 0.4
  let nisch: Nisch | undefined
  const fack: Fack[] = []
  for (const d of D) {
    if (d !== H) {
      if (Math.abs(d.fot - H.fot) < 0.13 && d.slag === 'sadel') d.fot = H.fot
      const lika = d.langs === H.langs
      if (lika && d.slag === 'sadel' && (d.anv === 'entré' || d.anv === 'bostad') && !H.valmad) {
        // Lägre gavel vars yttre takfall ligger i samma plan som huvudtakets
        const [k0, k1] = H.langs === 'x' ? (['z0', 'z1'] as const) : (['x0', 'x1'] as const), mot = Math.abs(d.r[k0] - H.r[k0]) < Math.abs(d.r[k1] - H.r[k1]) ? k0 : k1
        if (Math.abs(d.r[mot] - H.r[mot]) < 0.6) { d.r[mot] = H.r[mot]; d.fot = H.fot; d.nock = H.fot + (H.tan * (d.r[k1] - d.r[k0])) / 2 }
      }
      if (!lika && d.slag === 'sadel') {
        // Tvärställda flyglar går in till huvudnocken, där deras egen lägre nock redan försvunnit in i taket
        const [k0, k1] = H.langs === 'x' ? (['z0', 'z1'] as const) : (['x0', 'x1'] as const), m = (H.r[k0] + H.r[k1]) / 2, inne = (v: number) => v > H.r[k0] + 1 && v < H.r[k1] - 1
        if (inne(d.r[k0])) d.r[k0] = m
        else if (inne(d.r[k1])) d.r[k1] = m
      }
      planen(d, nock[d.i])
    }
    const x = d.langs === 'x', gx = d.slag === 'pulpet' ? 0.12 : x ? GA : UT, gz = d.slag === 'pulpet' ? 0.12 : x ? UT : GA
    d.v = { x0: d.r.x0 + gx, x1: d.r.x1 - gx, z0: d.r.z0 + gz, z1: d.r.z1 - gz }
    if (h.nr === 5 && d.i === 2) d.v.z1 = NORRVAGG
    d.rum = [d.v]
  }
  if (C && H.valmad) {
    // Taket mellan flyglarna går ut över en djup, öppen förstuga med två stolpar, sedd i filmen på nr 6. Nr 4 är samma husmodell.
    const z = H.v.z1, r = { x0: Math.min(...D.filter((d) => d !== H).map((d) => d.v.x1)), x1: Math.max(...D.filter((d) => d !== H).map((d) => d.v.x0)), z0: z - 2.2, z1: z }
    H.rum = [{ ...H.v, z1: z - 2.2 }]
    fack.push({ r, del: 0, slag: 'entre', stolpar: [[-1.66, z - 0.08], [1.66, z - 0.08]], sidor: ['z1'] })
  }
  for (const d of D) {
    if (d.anv === 'carport') {
      // Förrådet ligger längst in, bakom nocken. Gaveln mot grannen är öppen framtill.
      const z = (d.r.z0 + d.r.z1) / 2, v = d.v, ute: Sida = Math.abs(d.r.x0 - H.r.x0) > Math.abs(d.r.x1 - H.r.x1) ? (d.r.x0 < H.r.x0 ? 'x0' : 'x1') : d.r.x1 > H.r.x1 ? 'x1' : 'x0', hx = v[ute], t = ute === 'x0' ? 1 : -1, hus = ute === 'x0' ? H.v.x0 : H.v.x1
      d.rum = [{ ...v, z1: z }]
      fack.push({ r: { x0: Math.min(hx, hus), x1: Math.max(hx, hus), z0: z, z1: v.z1 }, del: d.i, slag: 'carport', stolpar: [[hx + t * 0.08, v.z1 - 0.08], ...(h.nr === 12 || h.nr === 32 ? [[hx + t * (Math.abs(hus - hx) - 0.35), v.z1 - 0.08] as P2] : [])], sidor: ['z1', ute] })
    } else if (OPPET(h.nr, d.i)) {
      d.rum = []
      const v = d.v = { x0: d.r.x0 + 0.15, x1: d.r.x1 - 0.15, z0: d.r.z0 + 0.15, z1: d.r.z1 - 0.15 }
      fack.push({ r: v, del: d.i, slag: 'altan', stolpar: h.nr === 5 ? [[v.x0, v.z0], [v.x1, v.z0]] : [[v.x0, v.z0], [(v.x0 + v.x1) / 2, v.z0], [v.x1, v.z0]], sidor: [] })
    } else if (d.anv === 'entré' && !C) {
      const v = Math.abs(d.r.x0 - H.r.x0) < Math.abs(d.r.x1 - H.r.x1), hx = v ? d.v.x0 : d.v.x1, t = v ? 1 : -1, z0 = H.v.z1, a = hx + t * SLUTEN(h.nr), b = hx + t * STOLPE(h.nr)
      d.r.z0 = z0 - 0.12
      d.rum = [{ x0: Math.min(hx, a), x1: Math.max(hx, a), z0, z1: d.v.z1 }]
      d.v = { x0: Math.min(hx, b), x1: Math.max(hx, b), z0, z1: d.v.z1 }
      nisch = { x0: Math.min(a, b), x1: Math.max(a, b), z0, z1: d.v.z1, stolpe: [b, d.v.z1], del: d.i }
      fack.push({ r: { x0: nisch.x0, x1: nisch.x1, z0, z1: d.v.z1 }, del: d.i, slag: 'entre', stolpar: [[b - t * 0.07, d.v.z1 - 0.07]], sidor: ['z1', v ? 'x1' : 'x0'] })
    } else if (d.anv === 'uterum') {
      // Uterummen står dikt an mot huset
      if (h.nr === 5) d.v = { x0: d.r.x0 + 0.1, x1: -4.65, z0: NORRVAGG, z1: d.r.z1 - 0.12 }
      else d.v = { ...d.v, z1: H.v.z0 }
      d.rum = [d.v]
    }
    const q = ALTANHORN[h.nr]
    if (q?.del === d.i) {
      const v = d.v, x = q.x[1], z = q.z[1]
      d.rum = [{ ...v, z0: z }, { ...v, x0: x, z1: z }]
      fack.push({ r: { x0: v.x0, x1: x, z0: v.z0, z1: z }, del: d.i, slag: 'altan', stolpar: [[v.x0 + 0.07, v.z0 + 0.07]], sidor: ['z0', 'x0'] })
    }
  }
  return { delar: D, nisch, fack }
}

const SIDOR: [Sida, P2][] = [['z1', [0, 1]], ['x1', [1, 0]], ['z0', [0, -1]], ['x0', [-1, 0]]]
/** Punkten s meter längs en vägg, i husramen. */
export const paVagg = (v: Pick<Vagg, 'sida' | 'k'>, s: number): P2 => (v.sida[0] === 'x' ? [v.k, s] : [s, v.k])
/** Det som andra slutna delar skymmer av en vägg, som konvexa områden i (s, y). */
function skymt(delar: Del[], v: Vagg): Halvplan[][] {
  const x = v.sida[0] === 'x', ut = v.k + (x ? v.n[0] : v.n[1]) * 0.02, omr: Halvplan[][] = []
  for (const d of delar) for (const r of d.rum) {
    const [a0, a1, b0, b1] = x ? [r.x0, r.x1, r.z0, r.z1] : [r.z0, r.z1, r.x0, r.x1]
    // Väggens egen sida ligger alltid utanför det egna rummet. Ligger två delars väggar i samma liv gäller den senare delens.
    if ((ut <= a0 || ut >= a1) && !(d.i > v.del && Math.abs(r[v.sida] - v.k) < 0.021)) continue
    omr.push([(p) => p[0] - b0, (p) => b1 - p[0], ...d.plan.map((q): Halvplan => (p) => (x ? q.a * ut + q.b * p[0] : q.a * p[0] + q.b * ut) + q.c - TJ - p[1])])
  }
  return omr
}

/** `ner` = hur långt väggarna går ner under golvet. */
function vaggarna(delar: Del[], ner = NER): Vagg[] {
  const ut: Vagg[] = []
  for (const d of delar) for (const r of d.rum) for (const [sida, n] of SIDOR) {
    const x = sida[0] === 'x', k = r[sida], s0 = x ? r.z0 : r.x0, s1 = x ? r.z1 : r.x1, v: Vagg = { i: ut.length, del: d.i, sida, k, n, s0, s1, bitar: [], hal: [], under: ner }
    if (s1 - s0 < 0.2) continue
    // Taket klipper väggen: högsta huset runt om når över 12 m
    const topp = Math.max(12, d.nock + 1), hel = inom([[s0, ner], [s1, ner], [s1, topp], [s0, topp]], d.plan.map((q): Halvplan => (p) => (x ? q.a * k + q.b * p[0] : q.a * p[0] + q.b * k) + q.c - TJ - p[1]))
    if (!hel.length) continue
    v.bitar = skymt(delar, v).reduce((b, o) => b.flatMap((p) => utanfor(p, o)), [hel]).filter((b) => yta(b) > 0.002)
    if (v.bitar.length) ut.push(v)
  }
  ut.forEach((v, i) => (v.i = i))
  return ut
}
export const iPolygon = (p: P2[], q: P2) => { let t = false; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (a[1] > q[1] !== b[1] > q[1] && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) + a[0]) t = !t }); return t }
export const syns = (v: Vagg, s: number, y: number) => v.bitar.some((b) => iPolygon(b, [s, y]))
/** Får en öppning plats här, med fodret? */
export const ryms = (v: Vagg, s: number, o: { y: number; b: number; h: number }, m = 0.1) => [-1, 0, 1].every((e) => [0.03, 0.5, 1].every((t) => syns(v, s + e * (o.b / 2 + m), Math.max(0.05, o.y) + o.h * t)))

export interface Tillagg { del: number; sida: Sida; /** Läget längs väggen i husramen: X för z-sidor, Z för x-sidor. */ vid: number; slag: Oppn['slag']; y: number; b: number; h: number; luft?: number; sprojs?: P2; form?: OppningB['form']; foder?: string; karm?: string; farg?: string; /** Dörr utan fönster. */ slat?: true; /** Avläst i drönarfilmen, inte gissad. */ sedd?: true }
const F = (del: number, sida: Sida, vid: number, b = 1.05, h = 1.15, luft = 1, y = 0.9, sprojs?: P2): Tillagg => ({ del, sida, vid, slag: 'fonster', y, b, h, luft, sprojs })
const A = (del: number, sida: Sida, vid: number, b = 1.6, luft = 2, sprojs?: P2): Tillagg => ({ del, sida, vid, slag: 'altandorr', y: 0.1, b, h: 2.02, luft, sprojs })
const G = (del: number, sida: Sida, vid: number, b: number, luft: number, y = 0.1, h = 2.05): Tillagg => ({ del, sida, vid, slag: 'glasparti', y, b, h, luft })
const E = (del: number, sida: Sida, vid: number, farg?: string, b = 0.95): Tillagg => ({ del, sida, vid, slag: 'dorr', y: 0.05, b, h: 2.05, luft: 1, farg })
const K: P2 = [2, 2]
const S = (...t: Tillagg[]): Tillagg[] => t.map((q) => ({ ...q, sedd: true }))
const VITD = '#efeeea', D = (del: number, sida: Sida, vid: number, b = 0.95): Tillagg => ({ ...E(del, sida, vid, VITD, b), slat: true })
/** Flyglarnas yttre långsida på nr 4 och 6: två uteplatser, var och en med fönster, och en glasdörr mellan två höga fönster. Och gaveln mot förstugan med två små fönster högt upp. */
const FLYGEL = (del: number, sida: Sida): Tillagg[] => [F(del, sida, -6.55, 1, 1.15, 1, 0.98), F(del, sida, -4.12, 1.02, 1.45, 1, 0.68), A(del, sida, -2.93, 0.95, 1), F(del, sida, -1.75, 1, 1.45, 1, 0.68), F(del, sida, 0.5, 1, 1.15, 1, 0.98), F(del, sida, 3.22, 1.02, 1.45, 1, 0.68), A(del, sida, 4.42, 0.95, 1), F(del, sida, 5.6, 1, 1.45, 1, 0.68)]
const GAVEL = (del: number, sida: Sida, a: number, b: number) => [a, b].map((s) => F(del, sida, s, 0.7, 0.62, 2, 1.6))

/**
 * Öppningar som inte är avlästa i data, i samma stil som husets övriga. Del räknas som i data/gata.json, sidorna i husramen där z1 är entrésidan.
 * `sedd` är avläst i drönarfilmen med kamerans läge. Sedda i ett flygfoto men med uppskattat läge: 5 östra gaveln (D0 och D2 z0), 12 baksidan (D0 z0, D4 z0), 44 altanhörnet, 46 altanhörnet, 48 östra flygelns gavel och baksida.
 * Allt annat här är rena gissningar för väggar som inget foto visar.
 */
export const GISSADE: Record<number, Tillagg[]> = {
  5: [F(2, 'z0', -5.3, 0.8, 1.6, 1, 0.45), F(2, 'z0', -4.15, 0.8, 1.6, 1, 0.45), F(2, 'z0', -3, 0.8, 1.6, 1, 0.45), A(2, 'z0', -1.2, 0.95, 1), F(0, 'z0', 1.3, 1, 1.2, 1, 0.85), F(0, 'z0', 3.4, 1, 1.2, 1, 0.85), F(1, 'x1', -4.2, 1.05), F(1, 'x1', -0.7, 1.7, 1.15, 2), F(1, 'x1', 2.6, 1.05), A(1, 'z0', 6.3, 1.5)],
  12: [{ ...G(0, 'z0', 2.7, 3.6, 3, 0.1, 2.1), sprojs: K }, F(4, 'z0', -4, 0.5, 1.6, 1, 0.5), F(4, 'z0', -0.35, 0.5, 1.6, 1, 0.5), A(4, 'x1', -11.2, 0.95, 1), F(0, 'x0', -7.4), F(0, 'x0', -4, 1.05), F(0, 'x1', -7.6, 1.6, 1.15, 2), F(0, 'x1', -5), A(0, 'x1', -2, 1.6), F(0, 'x1', 7.6, 1.05), F(2, 'x1', 1.3), F(2, 'x1', 4.1), F(2, 'z0', 6.2)],
  32: [F(0, 'z0', -3.4, 1.05, 1.1, 1, 1, K), A(0, 'z0', -1, 1.6, 2, K), F(1, 'z0', 2, 1.05, 1.1, 1, 1, K), F(1, 'z0', 5.8, 1.05, 1.1, 1, 1, K), A(1, 'x1', -3.5, 1.6, 2, K), F(1, 'x1', 0.5, 1.05, 1.1, 1, 1, K), F(1, 'z1', 6.1, 1.05, 1.1, 1, 1, K), F(0, 'x1', 4.2, 1.05, 1.1, 1, 1, K), E(2, 'z1', -5.6, '#efeeea')],
  36: [E(0, 'z1', 0.55, '#f1f0ec', 1), G(0, 'z1', -0.4, 0.3, 1, 0.15, 2), F(0, 'z1', -2.9, 1, 1, 1, 0.95), F(4, 'z1', 3, 1.35, 1.1, 2, 0.95), { del: 1, sida: 'z1', vid: 6.55, slag: 'port', y: 0.04, b: 2.4, h: 2.08 }, E(1, 'x1', 2.9, '#e8e7e2', 0.9), F(1, 'x1', -0.6, 1, 0.6, 1, 1.4), F(1, 'x1', -4.1), F(1, 'z0', 6.4), F(0, 'x0', -5, 1.05, 1.15, 1, 0.9, K), F(0, 'x0', 4.2, 1.6, 1.15, 2, 0.9, K), F(2, 'x0', -0.8, 1.6, 1.15, 2, 0.9), G(3, 'x0', -7.8, 2.2, 3, 0.4, 1.7), G(3, 'x1', -7.8, 2.2, 3, 0.4, 1.7)],
  44: [F(1, 'z1', -6.35, 1, 1, 1, 0.95), F(1, 'x0', -1, 1.05), A(1, 'x0', -5.6, 1.6), F(1, 'z0', -6.8, 1.05), F(0, 'x0', 4.5, 1.4, 1.1, 2, 0.95), E(2, 'z1', 6.1, '#efeeea', 0.9), F(2, 'z0', 6.2, 0.6, 0.6, 1, 1.4)],
  46: [F(1, 'z1', -6.1, 0.95, 1, 1, 0.95), F(1, 'x0', 2.1, 1.6, 1.15, 2), A(1, 'x0', -1.8, 1.6), F(1, 'z0', -6.2, 0.95), F(0, 'x0', -4.8, 1.05), F(0, 'x0', -7.7, 1.05), F(0, 'x0', 7, 1.05), F(0, 'x1', -7.7, 1.05), F(0, 'x1', -4.2, 1.05), A(0, 'z0', -0.6, 1.5), E(2, 'z1', 6.2, '#efeeea', 0.9)],
  48: [A(0, 'z0', -3.6, 1.6, 2, K), F(0, 'z0', -1.5, 1.2, 1.25, 1, 0.8, K), F(1, 'z0', 1.7, 1.2, 1.25, 1, 0.8, K), F(1, 'z0', 3.8, 1.2, 1.25, 1, 0.8, K), G(1, 'z0', 6.3, 2, 2), G(1, 'x1', -4.4, 2, 2), F(1, 'x1', -0.3, 1.15, 1.25, 1, 0.8, K), F(0, 'x1', 4.2, 1.15, 1.25, 2, 0.8, K), E(2, 'z1', -6.4, '#e9e8e3', 0.9)],
  2: [...S({ del: 0, sida: 'z1', vid: -8.2, slag: 'fack', y: 0, b: 3.9, h: 2.3 }, D(0, 'z1', -11.75, 1), D(0, 'z1', -5.2), D(0, 'z1', -2.55, 1.15), E(0, 'z1', 0.25, VITD), F(0, 'z1', 2.62, 0.95, 1.25, 1, 0.95), F(0, 'z1', 5.05, 0.95, 1.25, 1, 0.95), F(0, 'z1', 7, 0.95, 1.25, 1, 0.95), E(0, 'z1', 9.05, VITD), F(0, 'z1', 11.25, 0.95, 1.25, 1, 0.95), E(0, 'x0', -3, VITD), D(0, 'x0', 1.6)), F(0, 'x1', -2.4, 1.6, 1.2, 2), F(0, 'x1', 2.4), F(0, 'z0', -11.2), A(0, 'z0', -8.8), F(0, 'z0', -6, 1.6, 1.2, 2), F(0, 'z0', 6.2, 1.6, 1.2, 2), A(0, 'z0', 8.8), F(0, 'z0', 11.2), F(1, 'z0', -1.5, 1.6, 1.2, 2), A(1, 'z0', 2.2), F(1, 'x0', -7), F(1, 'x1', -7)],
  4: [E(0, 'z1', 0.35, VITD), F(0, 'z1', -4), F(0, 'z1', -1.9, 1.6, 1.2, 2), F(0, 'z1', 2.5, 1.6, 1.2, 2), F(0, 'z1', 4.3), ...GAVEL(1, 'z1', 7.1, 9.6), ...GAVEL(2, 'z1', -9.2, -7), ...FLYGEL(1, 'x1'), ...FLYGEL(2, 'x0'), ...GAVEL(1, 'z0', 7.6, 10), ...GAVEL(2, 'z0', -10, -7.6), F(0, 'z0', -3.8, 1.6, 1.2, 2), A(0, 'z0', -1.2), A(0, 'z0', 1.4), F(0, 'z0', 4, 1.6, 1.2, 2)],
  6: [E(0, 'z1', 0.05, VITD), G(0, 'z1', -1.1, 0.5, 1, 0.15, 2), F(0, 'z1', -3.6, 1.6, 1.2, 2), F(0, 'z1', 2.4), F(0, 'z1', 4.3), ...S(...GAVEL(1, 'z1', -9.2, -7), ...GAVEL(2, 'z1', 7.1, 9.6), ...FLYGEL(1, 'x0')), ...FLYGEL(2, 'x1'), ...GAVEL(1, 'z0', -10, -7.6), ...GAVEL(2, 'z0', 7.6, 10), F(0, 'z0', -3.6, 1.6, 1.2, 2), A(0, 'z0', -0.9), F(0, 'z0', 1.6), F(0, 'z0', 4)]
}

/** Rättade lägen: s = meter längs väggen i husramen, v = [del, sida], h = höjd. Entrédörren hamnar annars i stolpen eller på den slutna gaveln, och norrgaveln på nr 46 har flyttat ut sedan fotot togs. */
const JUSTERA: Record<number, Record<number, { s?: number; v?: [number, Sida]; y?: number; h?: number; form?: 'rund' }>> = {
  5: { 2: { s: -6.15 }, 3: { s: -5.12 }, 4: { s: -0.12 }, 6: { h: 1.98 }, 7: { s: -3.75, y: 1.35, form: 'rund' }, 8: { s: -0.7, y: 0.33, h: 1.76 } }, 32: { 1: { s: -0.45 } }, 44: { 1: { s: -0.42 }, 2: { s: 0.4 } },
  46: { 1: { s: -0.13 }, 2: { s: 0.66 }, 4: { v: [0, 'z0'] }, 5: { v: [0, 'z0'] }, 6: { v: [0, 'z0'] } }
}

function oppningarna(h: Pick<HusB, 'nr' | 'oppningar'>, ram: Ram, vaggar: Vagg[], till: Tillagg[] = GISSADE[h.nr] ?? []): Oppn[] {
  const ut: Oppn[] = []
  type Matt = Omit<Tillagg, 'sida' | 'del' | 'vid'> & { foderbredd?: number }
  /** Närmaste läge där öppningen får plats utan att krocka med hörn eller andra öppningar. */
  const plats = (v: Vagg, s0: number, o: Matt) => {
    const fb = o.b < 0.45 ? 0.03 : 0.1, krock = (s: number) => v.hal.some((q) => Math.abs(q.s - s) < (q.b + o.b) / 2 + 0.03 && q.y < o.y + o.h && o.y < q.y + q.h)
    for (let k = 0; k <= 80; k++) { const t = s0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.05; if (ryms(v, t, o, fb) && !krock(t)) return t }
    return NaN
  }
  const lagg = (v: Vagg, s: number, o: Matt, gissat: boolean) => {
    const q: Oppn = { nr: h.nr, slag: o.slag, form: o.form, vagg: v.i, s, p: paVagg(v, s), n: v.n, y: o.y, b: o.b, h: o.h, luft: o.luft ?? 1, sprojs: o.sprojs, foderbredd: o.foderbredd, foder: o.foder, karm: o.karm, farg: o.farg, slat: o.slat, gissat }
    v.hal.push(q); ut.push(q)
  }
  ;(h.oppningar ?? []).forEach((r, i) => {
    const j = JUSTERA[h.nr]?.[i], o = { ...r, y: j?.y ?? r.y, h: j?.h ?? r.h, form: j?.form ?? r.form }
    const [X, Z] = tillRam(ram, o.p), n: P2 = [o.n[0] * ram.ex[0] + o.n[1] * ram.ex[1], o.n[0] * ram.ez[0] + o.n[1] * ram.ez[1]], fast = j?.s
    let bast = Infinity, val: Vagg | null = null, var_ = 0
    for (const v of vaggar) {
      if (v.n[0] * n[0] + v.n[1] * n[1] < 0.85 || (j?.v && (j.v[0] !== v.del || j.v[1] !== v.sida))) continue
      const x = v.sida[0] === 'x', s0 = x ? Z : X, s = fast ?? plats(v, s0, o), kost = Math.abs((x ? X : Z) - v.k) + Math.abs(s - s0) * 0.8
      if (kost < bast && (fast === undefined || syns(v, s, 1.4))) { bast = kost; val = v; var_ = s }
    }
    if (val) lagg(val, var_, o, !!o.gissat || bast > 1.6)
  })
  for (const t of till) {
    let v: Vagg | undefined, s = NaN
    for (const q of vaggar) if (q.del === t.del && q.sida === t.sida) { const y = plats(q, t.vid, t); if (!isNaN(y) && Math.abs(y - t.vid) < Math.abs(s - t.vid || 9)) { v = q; s = y } }
    if (v) lagg(v, s, t, !t.sedd)
  }
  return ut
}

function form(h: HusB): Husform {
  const ram = husram(h), { delar, nisch, fack } = delarna(h, ram), vaggar = vaggarna(delar), oppningar = oppningarna(h, ram, vaggar), [x, z] = tillRam(ram, h.entre!.p!), avst = (o: Oppn) => Math.hypot(o.p[0] - x, o.p[1] - z)
  return { hus: h, ram, delar, vaggar, nisch, fack, oppningar, entre: oppningar.filter((o) => o.slag === 'dorr' && o.n[1] > 0.5).sort((a, b) => avst(a) - avst(b))[0] }
}
/** Fristående småhus och hus i bakgrunden: rektanglar med egna tak i en given ram, med samma räkning som gatans hus. */
export interface Lada { r: Rekt; langs: 'x' | 'z'; fot: number; nock: number; slag: Del['slag']; /** Taksprång vid långsida och gavel. */ ut: [number, number]; /** Pulpettakets höga sida. */ hog?: Sida; oppen?: { sida: Sida; djup: number }; valmad?: boolean }
export function ladform(nr: number, ram: Ram, niva: number, lador: Lada[], till: Tillagg[] = [], ner = NER): Husform {
  const fack: Fack[] = [], delar = lador.map((l, i): Del => {
    const x = l.langs === 'x', gx = x ? l.ut[1] : l.ut[0], gz = x ? l.ut[0] : l.ut[1], r = l.r, v = { x0: r.x0 + gx, x1: r.x1 - gx, z0: r.z0 + gz, z1: r.z1 - gz }, d: Del = { i, anv: 'bostad', slag: l.slag, r, langs: l.langs, fot: l.fot, nock: l.nock, tan: 0, plan: [], v, rum: [v], valmad: l.valmad }
    planen(d, l.hog?.[1] === '1' ? [1e6, 1e6] : [-1e6, -1e6])
    if (l.oppen) {
      const { sida, djup } = l.oppen, a = sida[0] as 'x' | 'z', b = a === 'x' ? 'z' : 'x', lag = sida[1] === '0', f = { ...v }, hel = { ...v }
      f[`${a}${lag ? 1 : 0}`] = hel[sida] = lag ? v[sida] + djup : v[sida] - djup
      d.rum = [hel]
      const q = v[sida] + (lag ? 0.08 : -0.08), P = (t: number): P2 => (a === 'x' ? [q, t] : [t, q])
      fack.push({ r: f, del: i, slag: 'carport', stolpar: [P(v[`${b}0`] + 0.08), P(v[`${b}1`] - 0.08)], sidor: [sida, `${b}0`, `${b}1`] })
    }
    return d
  }), vaggar = vaggarna(delar, ner)
  return { hus: { nr, typ: 'B', niva } as HusB, ram, delar, vaggar, fack, oppningar: oppningarna({ nr }, ram, vaggar, till) }
}

let klara: Husform[] | null = null
/** Alla hus av typ B och C, räknade en gång. */
export const former = (): Husform[] => (klara ??= HUSB.map(form))

/** Väggens normal och öppningens mittpunkt i världen. */
export const iVarldenB = (f: Husform, p: P2, y: number): [number, number, number] => { const q = tillVarlden(f.ram, p); return [q[0], f.hus.niva + y, q[1]] }
export const riktningB = (f: Husform, n: P2): P2 => riktat(f.ram, n)

/** De delar av en takkant eller nock som inte är täckta av en annan takdel: [från, till] i 0..1. y(t) = kantens höjd. */
export function fria(delar: Del[], d: Del, a: P2, b: P2, y: (t: number) => number): [number, number][] {
  let kvar: [number, number][] = [[0, 1]]
  const P = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  for (const o of delar) {
    if (o === d) continue
    const r = o.r, G = [(t: number) => P(t)[0] - r.x0, (t: number) => r.x1 - P(t)[0], (t: number) => P(t)[1] - r.z0, (t: number) => r.z1 - P(t)[1], ...o.plan.map((q) => (t: number) => { const p = P(t); return q.a * p[0] + q.b * p[1] + q.c - y(t) + 0.02 })]
    let lo = 0, hi = 1
    for (const g of G) { const g0 = g(0) + 1e-6, g1 = g(1) + 1e-6; if (g0 < 0 && g1 < 0) { lo = 1; hi = 0; break } if (g0 < 0) lo = Math.max(lo, g0 / (g0 - g1)); else if (g1 < 0) hi = Math.min(hi, g0 / (g0 - g1)) }
    if (hi - lo < 1e-3) continue
    // Gemensam kant i samma höjd: bara den första delen ritar den
    const m = (lo + hi) / 2, p = P(m)
    if (o.i > d.i && !iRekt(r, p[0], p[1], -0.04) && Math.abs(takY(o, p[0], p[1]) - y(m)) < 0.04) continue
    kvar = kvar.flatMap(([p, q]): [number, number][] => [[p, Math.min(q, lo)], [Math.max(p, hi), q]]).filter(([p, q]) => q - p > 2e-3) as [number, number][]
  }
  return kvar
}
