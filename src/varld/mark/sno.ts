// Snön runt nr 66: en tjocklekskarta räknas ut en gång och används både av snötäcket (geometri) och av marken under.
import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, RGFormat } from 'three/webgpu'
import { BAK, MATT } from '../hus/matt'
import { SLINGAN, TVARS } from '../gata/mark/former'
import { nattdamp, SNOFARG, uSno } from '../miljo'
import { slump } from '../slump'
import { BILAR, HACK, HUS68, KLOTBUSKE, STENBUMLINGAR } from '../tomt'
import type { Kvalitet } from '../typer'
import { textur } from '../texturer'
import { T, brus, brusCpu, lut, upp, type Nod } from './brus'
import { BAK66, HUSKROPPAR, NARA, STEN68, klamp, mjuk, sdHus, sdMur, sdPoly, sdRekt, sdSten, sdVag, type Pt } from './former'
import { markhojd, niva as marknivan } from './hojd'
import { plogfri } from './plogfri'

// Kartan är tätare mitt på: styckvis linjär väg från meter till uv.
const KX = [NARA.x0, -13, 19, NARA.x1], UX = [0, 0.07, 0.9, 1], KZ = [NARA.z0, -1.5, 20, NARA.z1], UZ = [0, 0.08, 0.98, 1]
const vik = (v: number, k: number[], u: number[]) => { const i = v < k[1] ? 0 : v < k[2] ? 1 : 2; return u[i] + ((v - k[i]) / (k[i + 1] - k[i])) * (u[i + 1] - u[i]) }
const vikNod = (v: Nod, k: number[], u: number[]): Nod => {
  const del = (i: number) => v.clamp(k[i], k[i + 1]).sub(k[i]).mul((u[i + 1] - u[i]) / (k[i + 1] - k[i]))
  return del(0).add(del(1)).add(del(2))
}
const uvNod = (p: Nod): Nod => T.vec2(vikNod(p.x, KX, UX), vikNod(p.y, KZ, UZ))

const kapsel = (x: number, z: number, a: Pt, b: Pt, r: number) => {
  const ex = b[0] - a[0], ez = b[1] - a[1], t = klamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))
  return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t) - r
}
/** Skottat område, negativt innanför. */
export const sdSkottat = (x: number, z: number) => Math.min(
  sdRekt(x, z, { x0: -6.1, x1: -0.2, z0: -0.2, z1: 7.6 }, 0.3),
  kapsel(x, z, [-0.4, 3.85], [5, 3.85], 0.55), kapsel(x, z, [5.02, 8], [5.02, 1.4], 0.66), sdRekt(x, z, { x0: 4.2, x1: 6.1, z0: 0, z1: 2.4 }, 0.3),
  sdRekt(x, z, { x0: 15, x1: 18, z0: -1, z1: 7.6 }, 0.3), sdRekt(x, z, { x0: 28, x1: 31.7, z0: -0.4, z1: 7.6 }, 0.3), kapsel(x, z, [21.7, 8], [21.7, 1.3], 0.6), kapsel(x, z, [21.7, 1.6], [17, 3], 0.55),
  Math.max(sdPoly(x, z, STEN68) + 0.35, -(x + 24)),
  Math.max(sdPoly(x, z, BAK66) + 0.06, z + 10.45) // uteplatsen bak, som i gata/mark på andra sidan Z = -14
)
const tak66 = (x: number, z: number) => Math.min(
  sdRekt(x, z, { x0: -MATT.gavelUtsprangSyd, x1: MATT.bredd + MATT.gavelUtsprang, z0: -11.2, z1: MATT.takfotUtsprang }),
  sdRekt(x, z, { x0: -0.77, x1: 7.09, z0: 0, z1: 3.21 }), sdRekt(x, z, { x0: -4.1, x1: 0, z0: -10.6, z1: 0.4 }),
  sdRekt(x, z, { x0: -0.77, x1: 7.09, z0: BAK.kant, z1: -10 }), sdRekt(x, z, { x0: -4.6, x1: -2.05, z0: -14.15, z1: -10.7 }),
  x < -3 ? sdPoly(x, z, HUS68.carport as unknown as Pt[]) : 9)

const BILRUTA = [BILAR.model3, BILAR.modelY].map((c) => ({ x0: c.x - 0.95, x1: c.x + 0.95, z0: c.z - 2.35, z1: c.z + 2.35 }))
/** Spår i sidled från gatans mitt. De två mittersta är mest körda. */
const SPAR: [number, number, number][] = [[-1.95, 0.6, 0.17], [-0.62, 0.95, 0.24], [0.72, 1, 0.25], [2.15, 0.55, 0.17]]
/** Så mycket av snön, i meter, som hjulen slitit bort mitt i spåren. */
export const SLITET = 0.0024
/** `a` = läge längs gatan. Spåren är olika breda och vandrar lite i sidled. */
const spar = (l: number, a: number) => { let s = 0; for (const [c, v, b] of SPAR) { const d = (l - c - 0.16 * (brusCpu(1, a, c * 7, 13) - 0.5)) / (b * (0.62 + 0.8 * brusCpu(0, a, c * 5 + 2, 12))); s = Math.max(s, v * Math.exp(-d * d * d * d * 0.7)) } return s }
/** Meter i sidled från gatans mitt på sträckan mellan två av slingans punkter, åt samma håll som i gata/mark. */
const sidled = (n: number) => { const [ax, az] = SLINGAN[n], [bx, bz] = SLINGAN[n + 1], l = Math.hypot(bx - ax, bz - az), s = bx < ax ? -1 : 1, nx = (-(bz - az) / l) * s, nz = ((bx - ax) / l) * s; return (x: number, z: number) => (x - ax) * nx + (z - az) * nz }
const framfor = sidled(7), motInfarten = sidled(8)

/** Snötjocklek i meter och smutsighet 0..1 när uSno = 1. V, S, E = förberäknade avstånd (väg, skottat, tak). */
let smutsig = 0 // andra returvärdet från tjocklek, för att slippa skapa ett fält per punkt
function tjocklek(x: number, z: number, V: number, S: number, E: number, H: number): number {
  const b0 = brusCpu(0, x, z, 21), b1 = brusCpu(1, x, z, 6.3), b2 = brusCpu(2, x, z, 5.2), b3 = brusCpu(3, x, z, 3.1)
  let t = 0.135 + 0.07 * (b0 - 0.5) + 0.022 * (b1 - 0.5) + 0.007 * (b2 - 0.5) + 0.002 * (b3 - 0.5), smuts = 0
  // Skottat, med vall vid kanten
  const s = S + 0.16 * (b2 - 0.5)
  const kvar = mjuk(-0.1, 0.12, s)
  if (kvar < 1) t = t * kvar + (1 - kvar) * Math.max(0, 0.013 * (b1 - 0.36) + 0.009 * (brusCpu(2, x * 2.2, z * 0.6, 5) - 0.5) + 0.004 * (b3 - 0.4))
  smuts = (1 - kvar) * 0.3
  const v0 = (s - 0.27) / 0.24
  let vall = v0 < 3 ? (0.12 + 0.15 * (b2 - 0.4)) * Math.exp(-v0 * v0) * mjuk(-0.1, 0.3, V) * mjuk(-0.05, 0.05, s) : 0
  // Gatan
  const kv = 1 - mjuk(-0.35, 0.02, V + 0.12 * (b2 - 0.5))
  if (kv > 0) {
    const sicksack = 0.5 * (brusCpu(0, x + z * 0.6, 3.3, 34) - 0.5)
    const huvud = x > -17 ? spar(framfor(x, z) + sicksack, x) * mjuk(-17, -10, x) : 0 // tonas ut där gatan delar sig
    const snett = x * TVARS.x + z * TVARS.z + TVARS.c
    const gren = z > 11 && Math.abs(snett) < 3.4 ? spar(snett + sicksack, x + z) : x < -9 ? spar(motInfarten(x, z) + sicksack, x + z) : 0
    const kor = Math.max(huvud * mjuk(14, 13, z), gren), brott = brusCpu(1, x + 40, z + 40, 31) * 0.6 + brusCpu(2, x, z, 19) * 0.4
    const rand = kor * mjuk(0.52, 0.86, brott + (kor - 0.75) * 0.2) * 0.85
    // Packad snö med lös modd uppkastad bredvid spåren. I spåren är den brun och tunnsliten hela vägen, och bara här och där är asfalten bar
    const pack = 0.012 + 0.022 * b1 * b1 + 0.02 * Math.max(0, b2 - 0.42) + 0.004 * b3, modd = 0.014 * klamp(kor * 3) * (1 - kor) * b2
    const g = (pack + modd) * (1 - kor * 0.55) * (1 - rand) - SLITET * kor * kor - 0.0012 * rand + 0.004 * b3 * b2 * rand
    t = t * (1 - kv) + Math.max(0, g) * kv
    vall *= 1 - kv
    smuts = smuts * (1 - kv) + kv * klamp(0.22 + 0.4 * b1 + 0.7 * kor)
  }
  // Plogvall, bruten vid infarter
  const vidMur = z > 5 && z < 8.5 && x > 0 && x < 13.6 ? 1 : 0, p = (V + (vidMur ? 0.3 : 0.1) + 0.25 * (b1 - 0.5)) / (vidMur ? 0.2 : 0.27)
  if (p > -2.6 && p < 2.6) {
    const h = Math.exp(-p * p) * (0.11 + 0.2 * klamp(b2 * 1.5 - 0.25) + 0.012 * b3) * (vidMur ? 0.62 : 1) * mjuk(0.15, 0.75, S)
    vall += h
    if (h > 0.02) smuts = Math.max(smuts * 0.6, 0.12 + 0.3 * (b3 * 0.5 + b2 * 0.5) * klamp(-p + 0.9))
  }
  t = plogfri(x, z, t, vall)
  if (E < 0.4) t *= 0.03 + 0.97 * mjuk(-0.35, 0.2, E + 0.35 * (b2 - 0.5))
  if (H < 0.8) t *= mjuk(0, 0.12, H) * (0.55 + 0.45 * mjuk(0.05, 0.7, H))
  // Föremål
  if (x > -6.3 && x < 0 && z < 6.5) for (const c of BILRUTA) t *= mjuk(-0.1, 0.22, sdRekt(x, z, c, 0.4))
  if (x > HACK.x0 - 0.5 && x < HACK.x1 + 0.5 && z < HACK.z1 + 0.5) t *= 0.35 + 0.65 * mjuk(-0.35, 0.15, sdRekt(x, z, HACK))
  if (x < 4 && x > -2) t *= 0.15 + 0.85 * mjuk(0.75, 1.25, Math.hypot(x - KLOTBUSKE.x, z - KLOTBUSKE.z))
  if (x > 8 && x < 13 && z > 3.5 && z < 6.5) for (const k of STENBUMLINGAR) { const d = Math.hypot(x - k.x, z - k.z) / k.r; if (d < 2) t = t * mjuk(0.55, 0.95, d) + 0.03 * Math.exp(-(((d - 1.15) / 0.3) ** 2)) }
  if (z > 4 && z < 7.2 && x > -0.5) t *= mjuk(-0.02, 0.03, sdMur(x, z))
  smutsig = smuts
  return t
}

/** Fotspår: lista av [x, z, riktning, vänster/höger, sort]. */
function fotspar() {
  const r = slump(6612), ut: { x: number; z: number; a: number; s: number; slag: 'sko' | 'hare' }[] = []
  const ga = (v: Pt[], steg = 0.62) => {
    let kvar = 0, sida = 1
    for (let i = 1; i < v.length; i++) {
      const [ax, az] = v[i - 1], [bx, bz] = v[i], l = Math.hypot(bx - ax, bz - az), a = Math.atan2(bz - az, bx - ax)
      for (let d = kvar; d < l; d += steg * (0.92 + r() * 0.16)) {
        sida = -sida
        const o = sida * (0.095 + r() * 0.03)
        ut.push({ x: ax + Math.cos(a) * d - Math.sin(a) * o + (r() - 0.5) * 0.04, z: az + Math.sin(a) * d + Math.cos(a) * o, a: a + sida * 0.12 + (r() - 0.5) * 0.12, s: sida, slag: 'sko' })
        kvar = d + steg - l
      }
    }
  }
  ga([[5.3, 9.5], [5.05, 6.8], [4.9, 3.5], [4.95, 1.2]])
  ga([[-0.2, 3.9], [2.2, 3.75], [4.6, 3.6], [4.9, 1.6]], 0.55)
  ga([[4.8, 1.5], [4.6, 3.9], [2, 4.0], [-0.6, 3.6]], 0.6)
  ga([[-3.1, 1.2], [-3.15, 4.4], [-3.0, 7.4], [-5.6, 7.7], [-6.4, 6.6]])
  ga([[-13, 12.4], [-4, 12.9], [6, 12.75], [17, 13.0], [32, 12.8]], 0.7)
  ga([[33, 7.7], [20, 7.55], [9, 7.7], [5.6, 7.9]], 0.68)
  ga([[21.7, 7.5], [21.7, 1.8]])
  // Hare tvärs över gräsmattan och bort över gatan mot den gröna triangeln
  const hv: Pt[] = [[12.6, -9], [12.1, -2], [11.4, 1.8], [8.6, 3.6], [7.2, 4.9], [6.9, 6.3], [7.6, 9], [9.5, 14.4], [15, 19], [19, 22]]
  for (let i = 1; i < hv.length; i++) {
    const [ax, az] = hv[i - 1], [bx, bz] = hv[i], l = Math.hypot(bx - ax, bz - az), a = Math.atan2(bz - az, bx - ax), n = Math.round(l / 0.75)
    for (let k = 0; k < n; k++) {
      const f = (k + r() * 0.2) / n, cx = ax + (bx - ax) * f, cz = az + (bz - az) * f
      for (const [fram, sid, lang] of [[-0.12, 0.012, 0], [0.0, -0.012, 0], [0.2, 0.06, 1], [0.21, -0.06, 1]]) ut.push({ x: cx + Math.cos(a) * fram - Math.sin(a) * sid, z: cz + Math.sin(a) * fram + Math.cos(a) * sid, a, s: lang, slag: 'hare' })
    }
  }
  return ut
}

export interface Snokarta { tex: DataTexture; w: number; h: number; t: Float32Array; prov(x: number, z: number): number }

/** Släpper fram webbläsaren när räkningen har hållit på för länge i ett svep. */
function andningspaus(ms = 10) {
  let t = performance.now()
  return async () => { if (performance.now() - t > ms) { await new Promise((r) => setTimeout(r)); t = performance.now() } }
}

export async function skapaSnokarta(kval: Kvalitet): Promise<Snokarta> {
  const w = kval === 'hog' ? 1792 : kval === 'mellan' ? 1344 : 896, h = (w * 4) / 7, paus = andningspaus()
  // Avståndsfält på 0,25 m
  const s = 0.25, fw = Math.round((NARA.x1 - NARA.x0) / s) + 2, fh = Math.round((NARA.z1 - NARA.z0) / s) + 2
  const F = [0, 1, 2, 3].map(() => new Float32Array(fw * fh))
  for (let j = 0; j < fh; j++) {
    await paus()
    for (let i = 0; i < fw; i++) {
      const x = NARA.x0 + i * s, z = NARA.z0 + j * s, k = j * fw + i
      F[0][k] = Math.min(6, sdVag(x, z)); F[1][k] = Math.min(6, sdSkottat(x, z)); F[2][k] = Math.min(6, tak66(x, z)); F[3][k] = Math.min(2, sdHus(x, z))
    }
  }
  const X = new Float64Array(w), Z = new Float64Array(h)
  const back = (u: number, k: number[], uu: number[]) => { const i = u < uu[1] ? 0 : u < uu[2] ? 1 : 2; return k[i] + ((u - uu[i]) / (uu[i + 1] - uu[i])) * (k[i + 1] - k[i]) }
  for (let i = 0; i < w; i++) X[i] = back((i + 0.5) / w, KX, UX)
  for (let j = 0; j < h; j++) Z[j] = back((j + 0.5) / h, KZ, UZ)
  const t = new Float32Array(w * h), d = new Float32Array(w * h)
  const falt = (a: Float32Array, k: number, u: number, v: number) => (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + fw] * (1 - u) + a[k + fw + 1] * u) * v
  for (let j = 0; j < h; j++) {
    await paus()
    const z = Z[j], v = (z - NARA.z0) / s, vj = Math.floor(v), vt = v - vj
    for (let i = 0; i < w; i++) {
      const x = X[i], u = (x - NARA.x0) / s, ui = Math.floor(u), ut = u - ui, k = vj * fw + ui
      t[j * w + i] = tjocklek(x, z, falt(F[0], k, ut, vt), falt(F[1], k, ut, vt), falt(F[2], k, ut, vt), falt(F[3], k, ut, vt))
      d[j * w + i] = smutsig
    }
  }
  // Fotspår trycks ner i kartan
  const ix = (x: number) => Math.round(vik(x, KX, UX) * w), iz = (z: number) => Math.round(vik(z, KZ, UZ) * h)
  for (const f of fotspar()) {
    const R = f.slag === 'sko' ? 0.24 : 0.09, c = Math.cos(f.a), sn = Math.sin(f.a)
    await paus()
    if (f.x < NARA.x0 + 1 || f.x > NARA.x1 - 1 || f.z < NARA.z0 + 1 || f.z > NARA.z1 - 1) continue
    for (let j = iz(f.z - R); j <= iz(f.z + R); j++) for (let i = ix(f.x - R); i <= ix(f.x + R); i++) {
      if (i < 0 || j < 0 || i >= w || j >= h) continue
      const dx = X[i] - f.x, dz = Z[j] - f.z, l = dx * c + dz * sn, q = -dx * sn + dz * c, k = j * w + i
      let sd: number
      if (f.slag === 'sko') {
        // Sula + klack
        const bred = 0.05 - 0.012 * mjuk(0.02, -0.06, l) * mjuk(-0.16, -0.06, l) + (l > 0.1 ? -0.012 : 0)
        sd = Math.max(Math.abs(l) - 0.145, Math.abs(q) - bred)
        if (l < -0.03 && l > -0.055) sd = Math.max(sd, -0.004)
      } else sd = Math.hypot(l / (f.s ? 2.1 : 1.3), q) - 0.02
      const inne = mjuk(0.012, -0.014, sd), rand = Math.exp(-(((sd - 0.026) / 0.018) ** 2))
      const djup = f.slag === 'sko' ? 0.2 : 0.55
      t[k] = t[k] * (1 - inne * (1 - djup)) + rand * Math.min(0.012, t[k] * 0.14)
    }
  }
  const data = new Uint16Array(w * h * 2)
  for (let j = 0; j < h; j++) { await paus(); for (let i = j * w; i < (j + 1) * w; i++) { data[i * 2] = DataUtils.toHalfFloat(t[i]); data[i * 2 + 1] = DataUtils.toHalfFloat(d[i]) } }
  const tex = new DataTexture(data, w, h, RGFormat, HalfFloatType)
  tex.wrapS = tex.wrapT = ClampToEdgeWrapping
  tex.magFilter = LinearFilter
  tex.minFilter = LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  const prov = (x: number, z: number) => {
    const u = klamp(vik(x, KX, UX) * w - 0.5, 0, w - 1.001), v = klamp(vik(z, KZ, UZ) * h - 0.5, 0, h - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * w + i
    return (t[k] * (1 - a) + t[k + 1] * a) * (1 - b) + (t[k + w] * (1 - a) + t[k + w + 1] * a) * b
  }
  return { tex, w, h, t, prov }
}

/** Snöfärg med smuts. */
const SMUTS = [0.34, 0.31, 0.28]
export const snofarg = (smuts: Nod, b: Nod): Nod => T.mix(T.color(SNOFARG).mul(b.z.mul(0.08).add(0.94)), T.vec3(...SMUTS), smuts.mul(b.z.mul(0.9).add(0.25)).clamp(0, 0.85))

/** Lägger tunn snö (allt under en dryg centimeter) i ett plant markmaterial. `vat` = hur mycket mörkare ytan blir av väta. */
export function snoPaMark(mat: MeshStandardNodeMaterial, k: Snokarta, p: Nod, lutning: Nod, vat = 0.6, vatGlans = 0.5) {
  const s = T.texture(k.tex, uvNod(p)).toVar(), b = brus(p, 0.9), t = s.x.mul(uSno)
  const m = T.smoothstep(0.0006, 0.0055, t.add(b.w.sub(0.5).mul(0.005)).add(b.z.sub(0.5).mul(0.003))).mul(T.smoothstep(0, 0.04, uSno)).toVar()
  const blot = T.smoothstep(0, 0.3, uSno)
  const f = mat.colorNode as Nod
  mat.colorNode = T.mix(f.mul(T.mix(1, vat, blot)), snofarg(s.y, b), m)
  mat.roughnessNode = T.mix(T.mix(mat.roughnessNode as Nod, vatGlans, blot.mul(0.8)), 0.82, m)
  mat.normalNode = upp(lutning.mul(m.mul(0.75).oneMinus()))
  // Våt mark i flack vinkel skulle annars spegla det varma stråket vid horisonten och se ut som rost
  if (mat instanceof MeshPhysicalNodeMaterial) mat.specularIntensityNode = T.mix(1, 0.22, blot.mul(m.oneMinus()))
  return m
}

/** Snömaterial. `lutning` = extra lutning i husramen (x,z) för marktäcket, annars används geometrins normal. */
export function snomaterial(k?: Snokarta) {
  const mat = new MeshStandardNodeMaterial({ metalness: 0 }), p = T.positionGeometry.xz, tn = textur('mark/sno_n.jpg')
  const b = brus(p, 0.7), fin = lut(T.texture(tn, p.div(0.9)), 0.22).add(lut(T.texture(tn, p.yx.div(0.31)), 0.16)).add(b.zw.sub(0.5).mul(0.12))
  let smuts: Nod = T.float(0), l: Nod = fin
  if (k) {
    const uv = uvNod(p), s = T.texture(k.tex, uv).toVar(), e = 0.014
    const h = (dx: number, dz: number) => T.texture(k.tex, uvNod(p.add(T.vec2(dx, dz)))).x
    // Täcket tunnas ut mot områdets kant (T0 i snotacke), så lutning och skugga i gropar gör det också. Annars tar de slut tvärt där gatans snö tar vid
    const kant = T.smoothstep(0, 2.5, T.min(T.min(p.x.sub(NARA.x0), T.float(NARA.x1).sub(p.x)), T.min(p.y.sub(NARA.z0), T.float(NARA.z1).sub(p.y))))
    const g = T.vec2(h(-e, 0).sub(h(e, 0)), h(0, -e).sub(h(0, e))).div(2 * e).mul(uSno).mul(kant)
    smuts = s.y
    l = g.add(fin)
    mat.normalNode = upp(l)
    const t = s.x.mul(uSno).add(b.w.sub(0.5).mul(0.006))
    mat.maskNode = t.greaterThan(0.0042)
    // Fördjupningar blir lite mörkare och blåare
    const gemensam = T.texture(k.tex, uv).level(3.5).x.mul(uSno), djup = gemensam.sub(s.x.mul(uSno)).mul(9).clamp(0, 0.45).mul(kant)
    mat.colorNode = snofarg(smuts, b).mul(T.mix(T.vec3(1), T.vec3(0.55, 0.68, 0.9), djup))
  } else {
    mat.colorNode = snofarg(T.float(0), b)
    mat.normalNode = T.transformNormalToView(T.normalize(T.normalGeometry.add(T.vec3(fin.x, 0, fin.y).mul(0.7))))
  }
  mat.roughnessNode = T.float(0.8)
  // Glitter: enstaka korn som blänker i vissa vinklar, bara på nära håll
  const cell = T.floor(p.add(40).mul(260)), r = T.hash(cell.x.mul(1.37).add(cell.y.mul(917.3))), r2 = T.hash(cell.y.mul(3.11).add(cell.x.mul(431.7)))
  const vy = T.cameraPosition.sub(T.positionWorld).normalize(), fas = T.fract(r.mul(37).add(vy.x.mul(9).add(vy.z.mul(7)).add(vy.y.mul(5)).mul(r2.add(0.3))))
  const nara = T.smoothstep(2.4, 0.5, T.fwidth(p.x).add(T.fwidth(p.y)).mul(260))
  mat.emissiveNode = T.vec3(0.75, 0.88, 1).mul(T.smoothstep(0.975, 1, fas).mul(T.step(0.9, r2)).mul(nara).mul(0.5).mul(smuts.oneMinus()).mul(uSno)).mul(nattdamp)
  return mat
}

const BITX = 21, BITZ = 18 // meter: täcket läggs i sex bitar, så att de utanför bilden hoppas över
/** Snötäcket som geometri. Varje kvadratmeter delas så fint som snön där kräver. Höjden skalas med uSno. */
export function snotacke(k: Snokarta, kval: Kvalitet): Mesh[] {
  const nx = NARA.x1 - NARA.x0, nz = NARA.z1 - NARA.z0, [fel, finast, storsta] = kval === 'hog' ? [0.026, 3, 0.045] : kval === 'mellan' ? [0.04, 3, 1] : [0.05, 2, 1]
  // Medelvärde över några centimeter: resten av formen ligger i normalen. Snön tunnas ut mot det detaljerade områdets kant
  const M = 0.04, medel = (x: number, z: number) => (k.prov(x, z) * 2 + k.prov(x - M, z - M) + k.prov(x + M, z - M) + k.prov(x - M, z + M) + k.prov(x + M, z + M)) / 6
  const T0 = (x: number, z: number) => medel(x, z) * mjuk(0, 2.5, Math.min(x - NARA.x0, NARA.x1 - x, z - NARA.z0, NARA.z1 - z))
  const niva = new Int8Array(nx * nz).fill(-1)
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = NARA.x0 + i, z = NARA.z0 + j, m = 12, H: number[] = []
    for (let b = 0; b <= m; b++) for (let a = 0; a <= m; a++) H.push(T0(x + a / m, z + b / m))
    if (Math.max(...H) < 0.004) continue
    // Största avvikelsen från en rät yta mellan punkterna, för varje delning
    const tal = Math.hypot(Math.max(0, -14 - x, x - 20), 0) > 0 ? 2.4 : 1
    // Vallarna framför huset ses på nära håll och får ett steg finare nät där de är som knöligast
    const nara = kval === 'hog' && x > -8 && x < 14 && z > 5 && z < 15
    let L = 0
    for (; L < finast + +nara; L++) {
      const d = 2 ** L; let varst = 0
      for (let b = 0; b <= m && varst < storsta * 2; b++) for (let a = 0; a <= m; a++) {
        const u = (a / m) * d, v = (b / m) * d, ui = Math.min(d - 1, Math.floor(u)), vi = Math.min(d - 1, Math.floor(v)), s = u - ui, t = v - vi, P = (q: number, w: number) => T0(x + q / d, z + w / d)
        varst = Math.max(varst, Math.abs(H[b * (m + 1) + a] - ((P(ui, vi) * (1 - s) + P(ui + 1, vi) * s) * (1 - t) + (P(ui, vi + 1) * (1 - s) + P(ui + 1, vi + 1) * s) * t)))
      }
      if (varst < (L === finast ? storsta : fel * tal)) break
    }
    niva[j * nx + i] = L
  }
  // En granne får vara högst två steg grövre
  for (let varv = 0; varv < 3; varv++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const n = j * nx + i; if (niva[n] >= 0) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (i + a >= 0 && i + a < nx && j + b >= 0 && j + b < nz) niva[n] = Math.max(niva[n], niva[(j + b) * nx + i + a] - 2) }
  /** Marken under snön. Själva nivån läggs på av gata/lyft.ts, punkt för punkt. I branten mot 68 skiljer rutorna för mycket för att jämkas (g nedan). */
  const grund = (x: number, z: number) => markhojd(x, z) + marknivan(x, z)
  /** Snön (T0) och marken under den (grund) följer längs en rutkant den grövre av rutorna, så att det inte blir glipor. */
  const kantad = (i: number, j: number, a: number, b: number, d: number, hojd: (x: number, z: number) => number): number => {
    const x = NARA.x0 + i, z = NARA.z0 + j, granne = (p: number, q: number) => (p < 0 || q < 0 || p >= nx || q >= nz || niva[q * nx + p] < 0 ? 99 : 2 ** niva[q * nx + p])
    const langs = (g: number, u: number, f: (v: number) => number) => { const v = u * g, n = Math.min(g - 1, Math.floor(v)); return f(n / g) * (1 - v + n) + f((n + 1) / g) * (v - n) }
    if ((a === 0 || a === d) && b > 0 && b < d) { const g = granne(i + (a ? 1 : -1), j); if (g < d) return langs(g, b / d, (v) => hojd(x + (a ? 1 : 0), z + v)) }
    if ((b === 0 || b === d) && a > 0 && a < d) { const g = granne(i, j + (b ? 1 : -1)); if (g < d) return langs(g, a / d, (v) => hojd(x + v, z + (b ? 1 : 0))) }
    return hojd(x + a / d, z + b / d)
  }
  const mat = snomaterial(k), bitar: Mesh[] = []
  mat.positionNode = T.positionGeometry.add(T.vec3(0, T.attribute('tjocklek', 'float').mul(uSno).sub(0.003), 0))
  for (let J = 0; J < nz; J += BITZ) for (let I = 0; I < nx; I += BITX) {
    const pos: number[] = [], tj: number[] = [], idx: number[] = []
    for (let j = J; j < Math.min(nz, J + BITZ); j++) for (let i = I; i < Math.min(nx, I + BITX); i++) {
      const L = niva[j * nx + i], d = 2 ** L, bas = tj.length
      if (L < 0) continue
      const H: number[] = []
      for (let b = 0; b <= d; b++) for (let a = 0; a <= d; a++) { const x = NARA.x0 + i + a / d, z = NARA.z0 + j + b / d, h = kantad(i, j, a, b, d, T0), g = kantad(i, j, a, b, d, grund) - grund(x, z); H.push(h); pos.push(x, markhojd(x, z) + (Math.abs(g) < 0.03 ? g : 0), z); tj.push(h < 0.003 ? -0.03 : h) }
      for (let b = 0; b < d; b++) for (let a = 0; a < d; a++) {
        const q = b * (d + 1) + a, r = q + d + 1
        if (Math.max(H[q], H[q + 1], H[r], H[r + 1]) < 0.004) continue
        // Rutan delas längs den diagonal som ligger närmast snöns yta
        if (Math.abs(H[q] - H[r + 1]) > Math.abs(H[q + 1] - H[r])) idx.push(bas + q, bas + r, bas + q + 1, bas + q + 1, bas + r, bas + r + 1)
        else idx.push(bas + q, bas + r, bas + r + 1, bas + q, bas + r + 1, bas + q + 1)
      }
    }
    if (!idx.length) continue
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    g.setAttribute('tjocklek', new BufferAttribute(new Float32Array(tj), 1))
    g.setIndex(idx)
    g.computeBoundingSphere(); g.boundingSphere!.radius += 0.4
    const m = new Mesh(g, mat)
    m.receiveShadow = true
    bitar.push(m)
  }
  return bitar
}
export { HUSKROPPAR, sdSten }
