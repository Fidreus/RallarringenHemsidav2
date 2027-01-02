/**
 * Det som syns på marken: upptrampat runt forten och mellan skydden från början, och under matchen fotspår, märken efter bollar, Sigges tassar
 * och hjullastarens däck. På sommaren nertrampat gräs och blöta fläckar som torkar.
 *
 * Allt multiplicerar marken som redan är ritad. Den behåller då sin egen färg och sitt ljus, och spåren stämmer i skymning, djup natt och sol.
 * Det trampade är en karta som räknas en gång. Spåren är små lappar i ett ringminne: ett nytt spår skickar tolv tal till grafikkortet, inget annat.
 */
import { BufferGeometry, CustomBlending, DataTexture, DstColorFactor, DynamicDrawUsage, Float32BufferAttribute, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial, NoColorSpace, OneMinusSrcAlphaFactor, RGBAFormat, Sphere, UnsignedByteType, Vector3, type InstancedBufferAttribute, type Material, type Object3D } from 'three/webgpu'
import { instanser } from '../../../varld/jul/bygge'
import { brus2 } from '../../../varld/liv/manniska/form'
import { brus, T, type Nod } from '../../../varld/mark/brus'
import { slump } from '../../../varld/slump'
import type { Kvalitet, Sammanhang } from '../../../varld/typer'
import { kring } from '../runtom'
import { LAGSTORLEK, type Bilddel, type Falt, type Handelse, type Match, type P2 } from '../typer'
import { tillLinjen } from './grans'
import { yta } from './yta'

const { min, max, abs, sin, cos, hypot, sqrt, round, floor } = Math
const klamp = (x: number, a = 0, b = 1) => min(b, max(a, x)), mjuk = (a: number, b: number, x: number) => { const t = klamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const RUTA: Record<Kvalitet, number> = { lag: 0.05, mellan: 0.032, hog: 0.024 }, NAT: Record<Kvalitet, number> = { lag: 0.75, mellan: 0.5, hog: 0.42 }, MEST: Record<Kvalitet, number> = { lag: 700, mellan: 1500, hog: 2200 }
/** Vad en lapp är. */
const FOT = 0, GROP = 1, DACK = 2, VATT = 3
const DACKSTEG = 3 / 5.2
/** Så högt över marken: dess trianglar når lite högre än höjden mellan hörnen. */
const LYFT = { jul: 0.02, dag: 0.034 } as const

/** Fältets egna mått: u framåt från det röda fortet, v åt höger. Kartan blir hälften så stor som en rak. */
function ramen(f: Falt) {
  const [a] = f.baser, s = sin(f.rikt), c = cos(f.rikt), till = (x: number, z: number): P2 => [(x - a.x) * s + (z - a.z) * c, -(x - a.x) * c + (z - a.z) * s], fran = (u: number, v: number): P2 => [a.x + s * u - c * v, a.z + c * u + s * v]
  const h = f.grans.map(([x, z]) => till(x, z)), U0 = min(...h.map((p) => p[0])) - 0.8, V0 = min(...h.map((p) => p[1])) - 0.8
  return { s, c, till, fran, U0, V0, BU: max(...h.map((p) => p[0])) + 0.8 - U0, BV: max(...h.map((p) => p[1])) + 0.8 - V0 }
}
type Ram = ReturnType<typeof ramen>

/** Stigarna: från fort till fort förbi skydden, och hem till bordet och flaggan. */
function stigar(f: Falt): P2[][] {
  const [a, b] = f.baser, skydd = f.murar.filter((m) => m.slag === 'skydd'), sida = (s: 1 | -1) => skydd.filter((m) => { const d = (m.x - a.x) * -cos(f.rikt) + (m.z - a.z) * sin(f.rikt); return d * s > 0 }).sort((p, q) => hypot(p.x - a.x, p.z - a.z) - hypot(q.x - a.x, q.z - a.z))
  // Bakom skyddet, alltså på den sida man kommer ifrån
  const bakom = (m: { x: number; z: number }, t: 1 | -1): P2 => [m.x + sin(f.rikt) * 0.75 * t, m.z + cos(f.rikt) * 0.75 * t]
  return ([1, -1] as const).map((s): P2[] => { const m = sida(s), ut = (q: { x: number; z: number }, t: 1 | -1): P2 => [q.x + cos(f.rikt) * -s * 2.7 + sin(f.rikt) * 0.4 * t, q.z + sin(f.rikt) * s * 2.7 + cos(f.rikt) * 0.4 * t]; return [[a.x, a.z], ut(a, 1), ...m.map((q, i) => bakom(q, i ? 1 : -1)), ut(b, -1), [b.x, b.z]] })
}
const trampat = (f: Falt, vag: readonly P2[][], x: number, z: number) => {
  const n = 0.7 * brus2(x * 0.45, z * 0.45, 5) + 0.3 * brus2(x * 1.7, z * 1.7, 8)
  let m = 0
  for (const b of f.baser) m = max(m, mjuk(3.3, 1.5, hypot(x - b.x, z - b.z) + n), 0.9 * mjuk(1.9, 0.6, hypot(x - b.varm[0], z - b.varm[1]) + n * 0.7), 0.8 * mjuk(1.1, 0.3, hypot(x - b.flagga[0], z - b.flagga[1]) + n * 0.5))
  for (const v of vag) m = max(m, 0.62 * mjuk(1.15, 0.25, tillLinjen(x, z, v) + n * 0.45))
  for (const s of f.murar) if (s.slag === 'skydd') m = max(m, 0.75 * mjuk(1.9, 0.7, hypot(x - s.x, z - s.z) + n * 0.6))
  return m
}

/** Marken som en höjdkarta, och ur den lutningen (röd, grön), gropens skugga (blå) och hur trampat det är (alfa). */
function rita(f: Falt, R: Ram, vag: readonly P2[][], kval: Kvalitet) {
  const s = RUTA[kval], nx = round(R.BU / s), nz = round(R.BV / s), H = new Float32Array(nx * nz), W = new Float32Array(nx * nz), r = slump(611), vinter = f.arstid === 'jul', G = 8
  // Hur trampat det är ändras sakta: räknas i var åttonde ruta och dras ut däremellan
  const gx = Math.ceil(nx / G) + 1, gz = Math.ceil(nz / G) + 1, g = new Float32Array(gx * gz)
  for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) { const [x, z] = R.fran(R.U0 + i * G * s, R.V0 + j * G * s); g[j * gx + i] = trampat(f, vag, x, z) }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const p = i / G, q = j / G, a = floor(p), b = floor(q), t = p - a, u = q - b, k = b * gx + a, w = (g[k] * (1 - t) + g[k + 1] * t) * (1 - u) + (g[k + gx] * (1 - t) + g[k + gx + 1] * t) * u
    W[j * nx + i] = w
    if (w > 0.004) { const x = i * s, z = j * s; H[j * nx + i] = w * (0.02 * brus2(x * 4.3, z * 4.3, 2) + 0.009 * brus2(x * 11, z * 11, 3)) }
  }
  const fot = (u: number, v: number, gir: number, djup: number, l: number) => {
    const c = cos(gir), q = sin(gir), m = l + 0.05, i0 = max(0, floor((u - m - R.U0) / s)), i1 = min(nx - 1, Math.ceil((u + m - R.U0) / s)), j0 = max(0, floor((v - m - R.V0) / s)), j1 = min(nz - 1, Math.ceil((v + m - R.V0) / s))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const du = R.U0 + (i + 0.5) * s - u, dv = R.V0 + (j + 0.5) * s - v, a = -du * q + dv * c, b = (du * c + dv * q) / l
      if (b < -1.35 || b > 1.35) continue
      const w = 0.05 + 0.009 * b - 0.007 * cos((b + 0.25) * 4), d = hypot((max(0, abs(b) - 0.72) / 0.28) * w, a) - w, k = j * nx + i
      if (d < 0) H[k] = min(H[k] - 0.002, H[k] * 0.3 - djup * mjuk(0.004, -0.012, d)); else if (d < 0.03) H[k] += 0.012 * mjuk(0.03, 0.004, d) * (H[k] > -0.01 ? 1 : 0.2)
    }
  }
  const djup = () => (vinter ? 0.022 + 0.022 * r() : 0.008), langd = () => 0.125 + 0.03 * r()
  for (const b of f.baser) {
    const [u, v] = R.till(b.x, b.z), [bu, bv] = R.till(...b.varm), [fu, fv] = R.till(...b.flagga)
    for (const [cu, cv, m, n] of [[u, v, 1.95, 330], [bu, bv, 1.2, 90], [fu, fv, 0.7, 24]]) for (let i = 0; i < n; i++) { const a = r() * 6.283, d = m * sqrt(r()); fot(cu + sin(a) * d, cv + cos(a) * d, r() * 6.283, djup(), langd()) }
  }
  for (const m of f.murar) if (m.slag === 'skydd') { const [u, v] = R.till(m.x, m.z); for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = 0.5 + 1.1 * sqrt(r()); fot(u + sin(a) * d, v + cos(a) * d, r() * 6.283, djup(), langd()) } }
  // Några gånger fram och tillbaka längs stigarna
  for (const stig of vag) for (let varv = 0; varv < 5; varv++) {
    const p = (varv % 2 ? [...stig].reverse() : stig).map(([x, z]) => R.till(x, z)), sida = (r() - 0.5) * 0.9, steg = 0.6 + r() * 0.22
    let hal = 0, k = 0
    for (let i = 1; i < p.length; i++) {
      const [au, av] = p[i - 1], [bu, bv] = p[i], L = hypot(bu - au, bv - av), du = (bu - au) / L, dv = (bv - av) / L
      for (; hal < L; hal += steg, k++) { const o = sida + (k % 2 ? 0.09 : -0.09) + (r() - 0.5) * 0.08; fot(au + du * hal - dv * o, av + dv * hal + du * o, Math.atan2(dv, du) + (k % 2 ? 0.14 : -0.14) + (r() - 0.5) * 0.25, djup(), langd()) }
      hal -= L
    }
  }
  // Murarna och borden skymmer himlen vid sin fot
  const fotter = f.bitar.filter((b) => !b.rad && b.slag !== 'driva').map((b) => { const [u, v] = R.till(b.x, b.z), a = b.rikt - f.rikt; return { u, v, c: cos(a), s: sin(a), b: b.b / 2, d: b.d / 2, m: 0.6 } }), rutor = new Map<number, typeof fotter>()
  for (const b of f.baser) { const [u, v] = R.till(...b.varm); fotter.push({ u, v, c: cos(b.rikt - f.rikt), s: sin(b.rikt - f.rikt), b: 0.5, d: 0.16, m: 0.36 }) }
  for (const b of fotter) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = (floor(b.u) + i + 50) * 100 + floor(b.v) + j + 50; (rutor.get(k) ?? rutor.set(k, []).get(k)!).push(b) }
  const ut = new Uint8Array(nx * nz * 4), las = (i: number, j: number) => H[(j < 0 ? 0 : j >= nz ? nz - 1 : j) * nx + (i < 0 ? 0 : i >= nx ? nx - 1 : i)], o = max(1, round(0.06 / s))
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, u = R.U0 + (i + 0.5) * s, v = R.V0 + (j + 0.5) * s
    let under = 0
    for (const b of rutor.get((floor(u) + 50) * 100 + floor(v) + 50) ?? []) { const du = u - b.u, dv = v - b.v, d = hypot(max(0, abs(dv * b.c - du * b.s) - b.b), max(0, abs(du * b.c + dv * b.s) - b.d)); under = max(under, b.m * mjuk(0.34, 0, d)) }
    const h = H[k]
    if (!h && !under) { ut[k * 4] = ut[k * 4 + 1] = 127; ut[k * 4 + 3] = 255 * W[k]; continue }
    const a = (las(i + 1, j) - las(i - 1, j)) / (2 * s), b = (las(i, j + 1) - las(i, j - 1)) / (2 * s), l = 1 / sqrt(1 + a * a + b * b)
    let runt = 0; for (let q = 0; q < 8; q++) runt += las(i + round(sin(q * 0.785) * o), j + round(cos(q * 0.785) * o))
    ut[k * 4] = 127.5 - a * l * 127; ut[k * 4 + 1] = 127.5 - b * l * 127; ut[k * 4 + 2] = 255 * klamp(klamp((runt / 8 - h) * 13 - h * 8, 0, 0.85) + under); ut[k * 4 + 3] = 255 * W[k]
  }
  const t = new DataTexture(ut, nx, nz, RGBAFormat, UnsignedByteType)
  t.colorSpace = NoColorSpace; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.anisotropy = kval === 'lag' ? 2 : 8; t.needsUpdate = true
  return t
}

/**
 * Hinnorna på marken ritas strax efter den, bland det täta, och allt som står på fältet efter dem. De dras lite mot kameran för att inte flimra mot marken,
 * och det som redan var ritat fick då också färg närmast marken: en lysande rand längs varje mur. Lyktornas pölar på gatan ritas i samma ordning (gata/prylar/material.ts).
 */
const TRAMPAT = 2.1, SPAR = 2.2, STAR = 2.5 // skenet från lamporna har 2 (jul/sken.ts)
/** Hjullastarens ljus och skugga på marken: ovanpå spåren, under det som står där. */
export const UNDER = 2.3
export const efterMarken = (g: Object3D) => g.traverse((o) => { const m = (o as Mesh).material as Material | undefined; if (m && !m.transparent && !o.renderOrder) o.renderOrder = STAR })

const gangrar = () => { const m = new MeshBasicNodeMaterial({ depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -12 }); m.blending = CustomBlending; m.blendSrc = DstColorFactor; m.blendDst = OneMinusSrcAlphaFactor; return m }

export function skapaSpar(falt: Falt, ctx: Sammanhang, sken: ((p: Nod, n: Nod) => Nod) | null): Bilddel & { grupp: Group } {
  const grupp = new Group(), kval = ctx.kvalitet, vinter = falt.arstid === 'jul', R = ramen(falt), vag = stigar(falt), karta = rita(falt, R, vag, kval), lyft = LYFT[falt.arstid], pa = (x: number, z: number) => yta(x, z, falt.arstid)
  const inne = kring(falt.grans), upp = T.vec3(0, 1, 0)
  /** Så många gånger ljusare eller mörkare blir snön: blå skugga i gropen, ljus på den sida som vetter mot himlen i norr eller mot en lampa. */
  const snoton = (P: Nod, N: Nod, grop: Nod): Nod => {
    const lut = N.x.mul(0.6).add(N.z.mul(0.8)), c = T.mix(T.vec3(1), T.vec3(0.34, 0.4, 0.54), grop).mul(T.float(1).sub(lut.max(0).mul(0.55)).add(lut.negate().max(0).mul(0.4)))
    if (!sken || kval === 'lag') return c
    const grund = T.vec3(0.05, 0.07, 0.13)
    return c.mul(grund.add(sken(P, N)).div(grund.add(sken(P, upp))).clamp(0.5, 1.7))
  }

  // --- Det trampade --------------------------------------------------------------------------------------------------------------------
  const s = NAT[kval], nx = Math.ceil(R.BU / s), nz = Math.ceil(R.BV / s), p: number[] = [], w: number[] = [], ix: number[] = [], hit = new Map<number, number>()
  const horn = (i: number, j: number) => { const k = j * (nx + 1) + i; let q = hit.get(k); if (q === undefined) { const u = R.U0 + min(R.BU, i * s), v = R.V0 + min(R.BV, j * s), [x, z] = R.fran(u, v); hit.set(k, (q = w.length)); p.push(x, pa(x, z) + lyft, z); w.push(min(1, 1.2 * min(u - R.U0, R.U0 + R.BU - u, v - R.V0, R.V0 + R.BV - v))) } return q }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const [x, z] = R.fran(R.U0 + (i + 0.5) * s, R.V0 + (j + 0.5) * s); if (trampat(falt, vag, x, z) > 0.002 || falt.bitar.some((b) => hypot(b.x - x, b.z - z) < 1.1)) { const a = horn(i, j), b = horn(i + 1, j), c = horn(i + 1, j + 1), d = horn(i, j + 1); ix.push(a, d, b, b, d, c) } }
  const gH = new BufferGeometry(), mH = gangrar()
  gH.setAttribute('position', new Float32BufferAttribute(p, 3)); gH.setAttribute('vikt', new Float32BufferAttribute(w, 1)); gH.setIndex(ix); gH.computeBoundingSphere()
  {
    const P = T.varying(T.positionGeometry), vikt = T.varying(T.attribute('vikt', 'float')), dx = P.x.sub(falt.baser[0].x), dz = P.z.sub(falt.baser[0].z), uv = T.vec2(dx.mul(R.s).add(dz.mul(R.c)), dz.mul(R.s).sub(dx.mul(R.c)))
    mH.outputNode = T.Fn(() => {
      const t = T.texture(karta, uv.sub(T.vec2(R.U0, R.V0)).div(T.vec2(R.BU, R.BV))).toVar(), q = t.xy.mul(2).sub(1).mul(vikt), ny = T.float(1).sub(q.dot(q)).max(0.05).sqrt(), N = T.vec3(q.x.mul(R.s).sub(q.y.mul(R.c)), ny, q.x.mul(R.c).add(q.y.mul(R.s)))
      if (vinter) return T.vec4(snoton(P, N, t.z.mul(0.72).mul(vikt)).mul(T.float(1).sub(t.w.mul(0.1).mul(vikt))), 1)
      // Gräset: nerlagt och ljusare där någon gått, jord fram där många gått
      const b = brus(P.xz, 1.9), slitet = T.smoothstep(0.5, 1.15, t.w.add(b.z.mul(0.45)).add(b.x.mul(0.2))), lagt = T.smoothstep(0.15, 0.7, t.w.add(b.y.sub(0.5).mul(0.5)))
      return T.vec4(T.mix(T.vec3(1), T.mix(T.vec3(1.22, 1.1, 0.95), T.vec3(1.5, 0.95, 0.85), slitet), lagt.mul(0.8)).mul(T.float(1).sub(t.z.mul(0.42))).sub(1).mul(vikt).add(1), 1)
    })()
  }
  const hinna = new Mesh(gH, mH); hinna.name = 'upptrampat'; hinna.renderOrder = TRAMPAT; grupp.add(hinna)

  // --- Spåren ------------------------------------------------------------------------------------------------------------------------------
  const M = MEST[kval], lapp = new BufferGeometry()
  lapp.setAttribute('position', new Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); lapp.setIndex([0, 2, 1, 0, 3, 2])
  const gS = instanser(lapp, ['iA', 'iB', 'iC'], Array.from({ length: M }, () => [0, -99, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), new Sphere(new Vector3(falt.mitt[0], 0, falt.mitt[1]), 20)), mS = gangrar(), uNr = T.uniform(0), uNu = T.uniform(0)
  const attr = ['iA', 'iB', 'iC'].map((k) => gS.getAttribute(k) as InstancedBufferAttribute)
  for (const a of attr) a.setUsage(DynamicDrawUsage)
  {
    // iA = plats och riktning, iB = halva bredden och längden, slag och födelsetid, iC = markens lutning åt x och z, styrka och frö
    const A = T.attribute('iA', 'vec4'), B = T.attribute('iB', 'vec4'), C = T.attribute('iC', 'vec4'), g = T.positionGeometry, l = g.xz.mul(B.xy), sn = A.w.sin(), cs = A.w.cos(), d = T.vec2(l.x.mul(cs).add(l.y.mul(sn)), l.y.mul(cs).sub(l.x.mul(sn)))
    mS.positionNode = T.vec3(A.x.add(d.x), A.y.add(d.x.mul(C.x)).add(d.y.mul(C.y)).add(lyft + 0.003), A.z.add(d.y))
    const q = T.varying(l), slag = T.varying(B.z), halv = T.varying(B.xy), fro = T.varying(C.w), vr = T.varying(T.vec2(sn, cs)), P = T.varying(mS.positionNode as Nod)
    // De äldsta tonar bort innan deras plats tas av nya
    const alder = T.varying(uNr.sub(T.float(T.instanceIndex)).add(M * 2 - 1).mod(M).div(M)), gammal = T.varying(uNu.sub(B.w)), ar = (i: number): Nod => T.step(slag.sub(i).abs(), 0.5)
    const styrka = T.varying(C.z).mul(T.smoothstep(1, 0.9, alder))
    const knol = brus(q.add(fro.mul(3)), 0.5).toVar()
    /** Höjden i lappens egna mått, meter. */
    const hojden = (v: Nod): Nod => {
      // Sulan: smal på mitten, bredast fram
      const b = v.y.div(halv.y.mul(0.8)), w = b.mul(0.009).add(0.05).sub(b.add(0.25).mul(4).cos().mul(0.007)).mul(halv.x.div(0.087)), dF = T.length(T.vec2(v.x, b.abs().sub(0.72).max(0).div(0.28).mul(w))).sub(w)
      const fot = T.smoothstep(0.008, -0.024, dF).mul(-0.027).add(T.smoothstep(0.034, 0.008, dF).mul(T.smoothstep(-0.008, 0.008, dF)).mul(0.005)).sub(T.smoothstep(-0.014, -0.024, dF).mul(b.mul(7).fract().sub(0.5).abs().mul(0.005)))
      // Gropen: ojämn rund, med en krage av snö som kastats ut
      const a = v.div(halv), rr = a.length().mul(knol.x.sub(0.5).mul(0.7).add(1)), grop = T.smoothstep(0.62, 0.15, rr).mul(-0.05).add(T.smoothstep(0.5, 0.68, rr).mul(T.smoothstep(1, 0.7, rr)).mul(0.016))
      // Däcket: platt, med mönstret i fiskben
      const band = T.smoothstep(1, 0.66, a.x.abs()).mul(T.smoothstep(1, 0.8, a.y.abs())), dack = band.mul(-0.02).sub(T.smoothstep(0.28, 0.42, v.y.add(v.x.abs().mul(0.8)).mul(5.2).fract().sub(0.5).abs()).mul(band).mul(0.012))
      return fot.mul(ar(FOT)).add(grop.mul(ar(GROP))).add(dack.mul(ar(DACK)))
    }
    mS.outputNode = T.Fn(() => {
      const e = 0.008, h = hojden(q).toVar(), hx = hojden(q.add(T.vec2(e, 0))).sub(h).div(e), hy = hojden(q.add(T.vec2(0, e))).sub(h).div(e), far = T.smoothstep(22, 9, T.cameraPosition.distance(P)).mul(0.6).add(0.4)
      const n = T.vec2(hx, hy).mul(-0.75).clamp(-1, 1), N = T.normalize(T.vec3(n.x.mul(vr.y).add(n.y.mul(vr.x)), 1, n.y.mul(vr.y).sub(n.x.mul(vr.x)))), grop = h.negate().mul(vinter ? 15 : 11).clamp(0, 0.66)
      if (vinter) return T.vec4(T.mix(T.vec3(1), snoton(P, T.mix(upp, N, far), grop), styrka), 1)
      const a = q.div(halv), vr2 = a.length().add(knol.y.sub(0.5).mul(0.75)).add(knol.z.sub(0.5).mul(0.25)), vat = T.smoothstep(0.92, 0.62, vr2).mul(T.smoothstep(55, 8, gammal)).mul(ar(VATT))
      return T.vec4(T.mix(T.vec3(1), T.vec3(0.74, 0.78, 0.62), grop.mul(1.3).min(1).mul(styrka)).mul(T.mix(T.vec3(1), T.vec3(0.44, 0.5, 0.46), vat.mul(styrka))), 1)
    })()
  }
  const spar = new Mesh(gS, mS); spar.name = 'spår'; spar.renderOrder = SPAR; spar.frustumCulled = false; grupp.add(spar)

  // Där många gått blir varje nytt spår svagare, annars blir det till slut svart
  const C0 = 0.34, cx = Math.ceil(R.BU / C0) + 1, cz = Math.ceil(R.BV / C0) + 1, satt = new Float32Array(cx * cz), r = slump(93)
  let nr = 0, nu = 0, lagda = 0
  const lagg = (slag: number, x: number, z: number, rikt: number, hx: number, hz: number, styrka: number) => {
    const [u, v] = R.till(x, z), i = floor((u - R.U0) / C0), j = floor((v - R.V0) / C0)
    if (i >= 0 && j >= 0 && i < cx && j < cz) { const k = j * cx + i; styrka /= 1 + satt[k] * (slag === FOT ? 0.3 : 0.15); satt[k] += slag === FOT ? 1 : 0.4 }
    const gx = (pa(x + 0.22, z) - pa(x - 0.22, z)) / 0.44, gz = (pa(x, z + 0.22) - pa(x, z - 0.22)) / 0.44
    attr[0].setXYZW(nr, x, pa(x, z), z, rikt); attr[1].setXYZW(nr, hx, hz, slag, nu); attr[2].setXYZW(nr, gx, gz, styrka * (slag === FOT ? 1 - 0.55 * trampat(falt, vag, x, z) : 1), r())
    for (const a of attr) a.addUpdateRange(nr * 4, 4)
    nr = (nr + 1) % M; lagda++
  }

  const gangare = Array.from({ length: LAGSTORLEK * 2 + 1 }, () => ({ x: NaN, z: 0, gatt: 0, sida: 1, gjorde: 0 })), hjul = { x: NaN, z: 0 }
  let match: Match | null = null
  return {
    grupp,
    uppdatera(m: Match, handelser: readonly Handelse[], dt: number) {
      nu += dt; lagda = 0
      if (m !== match) { match = m; satt.fill(0); for (const g of gangare) g.x = NaN; hjul.x = NaN; attr[0].array.fill(-99); attr[0].clearUpdateRanges(); attr[0].needsUpdate = true; nr = 0 }
      const ga = (k: number, x: number, z: number, vx: number, vz: number, steg: number, hx: number, hz: number, brett: number, styrka: number) => {
        const g = gangare[k]
        if (Number.isNaN(g.x)) { g.x = x; g.z = z; return }
        const dx = x - g.x, dz = z - g.z, l = hypot(dx, dz)
        g.x = x; g.z = z
        if (l > 1.5) return
        g.gatt += l
        if (g.gatt < steg || hypot(vx, vz) < 0.15) return
        g.gatt = 0; g.sida = -g.sida
        const a = Math.atan2(vx, vz), o = g.sida * (brett + (r() - 0.5) * 0.03)
        lagg(hz > 0.1 ? FOT : GROP, x + cos(a) * o, z - sin(a) * o, a + g.sida * 0.12 + (r() - 0.5) * 0.15, hx, hz, styrka)
      }
      for (const s of m.spelare) {
        ga(s.id, s.x, s.z, s.vx, s.vz, 0.56 + hypot(s.vx, s.vz) * 0.06, 0.08, 0.165, 0.1, 0.9)
        // Den som kramar bollar gräver en grop framför sig, och knäna sätter sina
        const g = gangare[s.id]
        if (s.gor && s.gorAndel < g.gjorde && vinter) lagg(GROP, s.x + sin(s.rikt) * 0.5 + (r() - 0.5) * 0.3, s.z + cos(s.rikt) * 0.5 + (r() - 0.5) * 0.3, r() * 6, 0.2 + r() * 0.08, 0.17 + r() * 0.08, 0.7)
        g.gjorde = s.gor ? s.gorAndel : 0
      }
      if (m.sigge.ute && vinter) ga(LAGSTORLEK * 2, m.sigge.x, m.sigge.z, m.sigge.vx, m.sigge.vz, 0.17, 0.045, 0.05, 0.045, 0.8)
      const J = m.lastare
      if (J.ute) {
        // När han backar går hjulen i samma spår som han kom i
        if (Number.isNaN(hjul.x) || (J.x - hjul.x) * sin(J.rikt) + (J.z - hjul.z) * cos(J.rikt) < 0) { hjul.x = J.x; hjul.z = J.z }
        // Tre mönsterlängder mellan lapparna, så att de går ihop till ett spår
        for (let l = hypot(J.x - hjul.x, J.z - hjul.z); l > DACKSTEG; l -= DACKSTEG) { hjul.x += ((J.x - hjul.x) / l) * DACKSTEG; hjul.z += ((J.z - hjul.z) / l) * DACKSTEG; for (const o of [-1, 1]) { const x = hjul.x + cos(J.rikt) * o, z = hjul.z - sin(J.rikt) * o; if (inne(x, z) < 0.75) lagg(DACK, x, z, J.rikt, 0.3, 0.325, vinter ? 0.62 : 0.5) } }
      } else hjul.x = NaN
      for (const h of handelser) {
        if (h.typ === 'miss' && h.mot === 'mark') { const a = Math.atan2(h.vx, h.vz), b = vinter ? 0.17 + r() * 0.06 : 0.42 + r() * 0.16; lagg(vinter ? GROP : VATT, h.x, h.z, a, b * 0.9, b * 1.15, vinter ? 0.85 : 0.9) }
        else if (!vinter && (h.typ === 'traff' || h.typ === 'murtraff' || (h.typ === 'miss' && h.mot !== 'sigge'))) lagg(VATT, h.x + (r() - 0.5) * 0.3, h.z + (r() - 0.5) * 0.3, r() * 6, 0.4 + r() * 0.15, 0.36 + r() * 0.15, 0.65)
      }
      uNu.value = nu
      if (!lagda) return
      uNr.value = nr
      for (const a of attr) a.needsUpdate = true
    },
    kasta() { grupp.removeFromParent(); gH.dispose(); gS.dispose(); mH.dispose(); mS.dispose(); karta.dispose() }
  }
}
