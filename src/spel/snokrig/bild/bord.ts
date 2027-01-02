/**
 * Det som står vid forten, och gränsen runt fältet. Bara pynt, inget av det är i vägen.
 *   bordet    på vintern termosar och muggar som ångar, på sommaren en kanna saft och handdukar
 *   högarna   färdiga snöbollar innanför muren, på sommaren en balja med ballonger
 *   gränsen   låga käppar med snöre och vimplar
 */
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, Vector3, type Material } from 'three/webgpu'
import { Bygge, flytt, instanser, kortnat, sfarRunt, v3, type Yta } from '../../../varld/jul/bygge'
import { T, type Nod } from '../../../varld/mark/brus'
import { nattdamp, uNatt, uTid, uVind } from '../../../varld/miljo'
import { slump } from '../../../varld/slump'
import type { Sammanhang } from '../../../varld/typer'
import type { Bas, Falt, P2 } from '../typer'
import { medFaltsken } from './faltljus'
import { kappar, nasta, vidFortet } from './grans'
import { mjukaNormaler } from './snoyta'
import { yta } from './yta'

/** Bordsskivans höjd. Bordet står längs muren: x åt höger sett från motståndarna, z mot dem. */
export const BORDH = 0.72
export const pabordet = (b: Bas, x: number, z: number): P2 => [b.varm[0] + Math.cos(b.rikt) * x + Math.sin(b.rikt) * z, b.varm[1] - Math.sin(b.rikt) * x + Math.cos(b.rikt) * z]
/** Lagens färger, sRGB. */
export const LAGFARG = [0xa51218, 0x1c4cbc] as const
const TRA: Yta = { farg: 0xa07a50, grov: 0.8, ton: 0.12 }, BALLONG = [0xd42a2a, 0x2464cf, 0xf0b81e, 0x2f9a4b, 0xe8661c, 0xc93a8c]
const KAPPHOJD = 0.62

function bordet(b: Bygge, bas: Bas, y: number, vinter: boolean, r: () => number, anga: Vector3[], fint: boolean) {
  const M = flytt(bas.varm[0], y, bas.varm[1], 0, bas.rikt), pa = (x: number, h: number, z: number, rx = 0, ry = 0, rz = 0) => flytt(x, h, z, rx, ry, rz).premultiply(M), P = (x: number, h: number, z: number) => v3(x, h, z).applyMatrix4(M), lag: Yta = { farg: LAGFARG[bas.lag], grov: 0.8 }
  for (let i = 0; i < 5; i++) b.lada(1.3, 0.026, 0.118, pa(0, BORDH - 0.013, (i - 2) * 0.124), TRA)
  for (const x of [-0.5, 0.5]) {
    for (const s of [-1, 1]) b.ror([P(x, -0.1, s * 0.3), P(x, BORDH - 0.03, -s * 0.2)], 0.02, 4, TRA)
    b.lada(0.05, 0.04, 0.58, pa(x, BORDH - 0.045, 0), TRA)
  }
  b.ror([P(-0.5, 0.33, 0), P(0.5, 0.33, 0)], 0.016, 4, TRA)
  // En löpare i lagets färg som hänger ner på båda sidorna
  b.lada(0.44, 0.006, 0.64, pa(-0.05, BORDH + 0.003, 0), lag)
  for (const s of [-1, 1]) { b.lada(0.44, 0.2, 0.006, pa(-0.05, BORDH - 0.097, s * 0.32), lag); b.lada(0.44, 0.022, 0.008, pa(-0.05, BORDH - 0.17, s * 0.32), { farg: 0xf3efe6, grov: 0.8 }) }
  const t = BORDH + 0.007
  if (vinter) {
    for (const [x, z, h] of [[-0.3, -0.1, 0.3], [-0.17, 0.12, 0.27]] as const) {
      b.svarv(P(x, t, z), [[0, 0], [0.046, 0], [0.05, 0.006], [0.05, h * 0.68], [0.04, h * 0.76], [0.036, h * 0.78]], 16, { farg: LAGFARG[bas.lag], grov: 0.3 })
      b.svarv(P(x, t, z), [[0.052, 0.012], [0.052, 0.03]], 16, { farg: 0xc9ccd0, grov: 0.25, metall: 0.9 })
      b.svarv(P(x, t + h * 0.78, z), [[0.043, 0], [0.043, h * 0.2], [0.036, h * 0.23], [0, h * 0.235]], 16, { farg: 0xd3d6da, grov: 0.22, metall: 0.9 })
      b.ror([0, 0.25, 0.5, 0.75, 1].map((q) => P(x - 0.048 - Math.sin(q * Math.PI) * 0.03, t + h * (0.18 + q * 0.44), z)), 0.006, 5, { farg: 0x1b1d20, grov: 0.5 })
    }
    for (const [x, z] of [[0.02, -0.16], [0.13, 0.05], [0.03, 0.2], [0.25, -0.13], [0.28, 0.17]]) {
      b.svarv(P(x, t, z), [[0, 0], [0.033, 0], [0.039, 0.006], [0.041, 0.08], [0.043, 0.083], [0.038, 0.082], [0.037, 0.066]], 14, { farg: 0xf2efe7, grov: 0.3 })
      b.svarv(P(x, t, z), [[0.0425, 0.073], [0.0435, 0.084], [0.0385, 0.084]], 14, lag)
      b.svarv(P(x, t + 0.068, z), [[0.0375, 0], [0, 0.001]], 12, { farg: 0x4a2412, grov: 0.25 })
      const v = r() * 6; b.ror([0, 0.33, 0.66, 1].map((q) => P(x + Math.cos(v) * (0.039 + Math.sin(q * Math.PI) * 0.028), t + 0.018 + q * 0.046, z + Math.sin(v) * (0.039 + Math.sin(q * Math.PI) * 0.028))), 0.005, 5, { farg: 0xf2efe7, grov: 0.3 })
      anga.push(P(x, t + 0.09, z))
    }
    // Ett fat med bullar
    b.svarv(P(-0.5, t, 0.02), [[0, 0.004], [0.08, 0.004], [0.115, 0.018], [0.112, 0.022], [0.08, 0.01]], 18, { farg: 0xe9e4d8, grov: 0.3 })
    for (let i = 0; i < (fint ? 7 : 4); i++) { const a = i * 1.05, d = i === 6 ? 0 : 0.056; b.klot(P(-0.5 + Math.cos(a) * d, t + (i === 6 ? 0.055 : 0.028), 0.02 + Math.sin(a) * d), 0.031, { farg: 0xa8642a, grov: 0.7, ton: 0.2 }, 1, [1, 0.62, 1]) }
    return
  }
  // Saftkannan av glas, med is, och glas bredvid
  b.svarv(P(-0.22, t, 0), [[0, 0.002], [0.056, 0.002], [0.062, 0.02], [0.066, 0.13], [0.05, 0.19]], 18, { farg: 0xb5142c, grov: 0.08 })
  b.svarv(P(-0.22, t, 0), [[0.0505, 0.19], [0.046, 0.22], [0.054, 0.245], [0.051, 0.245], [0.043, 0.22]], 18, { farg: 0xdfe9ea, grov: 0.08 })
  b.ror([0, 0.25, 0.5, 0.75, 1].map((q) => P(-0.275 - Math.sin(q * Math.PI) * 0.045, t + 0.05 + q * 0.16, 0)), 0.007, 6, { farg: 0xdfe9ea, grov: 0.1 })
  for (const [x, z, full] of [[-0.05, -0.15, 0.8], [0.04, 0.03, 0.55], [-0.06, 0.17, 0.75], [0.13, -0.08, 0.3]]) { b.svarv(P(x, t, z), [[0, 0.002], [0.028, 0.002], [0.029 + 0.005 * full, 0.1 * full], [0, 0.1 * full + 0.001]], 12, { farg: 0xc01c34, grov: 0.1 }); b.svarv(P(x, t, z), [[0.03 + 0.005 * full, 0.1 * full], [0.036, 0.11], [0.034, 0.11]], 12, { farg: 0xe4ecec, grov: 0.08 }) }
  // Handdukar: en hög rullade, och en slängd över kanten
  const TYG = [LAGFARG[bas.lag], 0xf1ece0, 0xe9b949, 0x7fb3c9]
  // Rullarna ligger tre, två och en, med en rand mot änden
  for (const [i, [x, h]] of [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1], [1, 2]].entries()) {
    const X = 0.3 + x * 0.1, Y = t + 0.05 + h * 0.086, f = TYG[i % 4], rulle = (z0: number, z1: number, q: number, farg: number) => b.ror([z0, z1].map((z) => P(X, Y, z)), q, 12, { farg, grov: 1, ton: 0.05 }, { lock: true })
    rulle(-0.13, 0.15, 0.049, f); for (const z of [-0.1, 0.1]) rulle(z, z + 0.02, 0.0505, TYG[(i + 1) % 4])
  }
  const d = { farg: TYG[3], grov: 1 }; b.lada(0.34, 0.01, 0.2, pa(-0.46, t + 0.005, 0.2), d); b.lada(0.34, 0.34, 0.01, pa(-0.46, t - 0.16, 0.315, 0.05), d); for (const h of [0.06, 0.1]) b.lada(0.342, 0.02, 0.012, pa(-0.46, t - 0.31 + h, 0.316, 0.05), { farg: 0xf1ece0, grov: 1 })
}

/** Rund överst och smal mot knuten. */
const ballongform = (q: number) => { const g = new IcosahedronGeometry(q, 2), P = g.getAttribute('position'); for (let i = 0; i < P.count; i++) { const y = P.getY(i) / q, k = 1 - 0.16 * Math.max(0, -y) ** 2; P.setXYZ(i, P.getX(i) * k, P.getY(i) * (y < 0 ? 1.18 : 1), P.getZ(i) * k) } return mjukaNormaler(g) }
/** En balja av plåt med vatten och ballonger, och några på gräset bredvid. */
function baljan(b: Bygge, x: number, y: number, z: number, r: () => number, antal: number) {
  const p = v3(x, y, z), PLAT: Yta = { farg: 0xa9b0b4, grov: 0.38, metall: 0.75 }
  b.svarv(p, [[0.24, 0], [0.25, 0.01], [0.3, 0.25], [0.312, 0.262], [0.3, 0.272], [0.288, 0.255], [0.28, 0.17]], 28, PLAT)
  for (const h of [0.09, 0.17]) b.svarv(p, [[0.25 + h * 0.2, h - 0.008], [0.262 + h * 0.2, h], [0.25 + h * 0.2, h + 0.008]], 28, PLAT)
  b.svarv(p, [[0.292, 0.205], [0, 0.206]], 24, { farg: 0x3f6f86, grov: 0.05 })
  const ballong = (X: number, Y: number, Z: number) => { const q = 0.07 + r() * 0.015, f: Yta = { farg: BALLONG[Math.floor(r() * BALLONG.length)], grov: 0.16 }, M = flytt(X, Y, Z, r() * 6, r() * 6); b.lagg(ballongform(q), M, f); b.klot(v3(0, -q * 1.2, 0).applyMatrix4(M), 0.011, f, 0) }
  for (let i = 0; i < antal; i++) { const a = i * 2.4, d = 0.205 * Math.sqrt((i + 0.5) / antal); ballong(x + Math.cos(a) * d, y + 0.235 + r() * 0.02 + (i < antal / 3 ? 0.05 : 0), z + Math.sin(a) * d) }
  for (let i = 0; i < 4; i++) { const a = r() * 6.28, d = 0.38 + r() * 0.14; ballong(x + Math.cos(a) * d, y + 0.065, z + Math.sin(a) * d) }
}

/** Ånga ur muggarna: små slöjor som stiger, vrider sig och löses upp. */
function angan(pkt: readonly Vector3[], per: number, r: () => number) {
  const rader = pkt.flatMap((p) => Array.from({ length: per }, (_, k) => [p.x, p.y, p.z, (k + r() * 0.5) / per, r() * 6.28, r(), r(), 0])), m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false })
  const A = T.attribute('iA', 'vec4'), B = T.attribute('iB', 'vec4'), g = T.positionGeometry, l = uTid.div(3.1) as Nod, u = T.fract(l.add(A.w)), h = u.mul(0.3), s = u.mul(7).add(B.x).add(uTid).sin().mul(u).mul(0.035)
  const vy = T.cameraViewMatrix.mul(T.vec4(A.xyz.add(T.vec3(s.add(u.mul(u).mul(uVind).mul(0.18)), h, s.mul(0.5))), 1)), R = u.mul(0.055).add(0.022), q = T.varying(T.vec2(g.x.sub(0.5).mul(2), g.y.mul(2)))
  m.vertexNode = T.cameraProjectionMatrix.mul(T.vec4(vy.xyz.add(T.vec3(g.x.sub(0.5).mul(2).mul(R), g.y.mul(2.8).mul(R), 0)), 1))
  m.colorNode = T.vec3(0.42, 0.45, 0.52).mul(nattdamp)
  m.opacityNode = T.smoothstep(1, 0, q.length().add(q.y.mul(3).add(T.varying(B.y).mul(20)).sin().mul(0.18))).mul(T.varying(T.smoothstep(0, 0.15, u).mul(u.oneMinus()).mul(0.34)))
  const o = new Mesh(instanser(kortnat(1, 1), ['iA', 'iB'], rader, sfarRunt(rader, 0.5)), m)
  o.renderOrder = 6
  return o
}

/** Vimplarna på snöret: trianglar som fladdrar i nederkanten. */
function vimplar(rad: readonly { a: Vector3; b: Vector3; farg: number }[], sken: ((p: Nod, n: Nod) => Nod) | null) {
  const p: number[] = [], n: number[] = [], c: number[] = [], f = new Color(), N = new Vector3(), g = new BufferGeometry(), m = new MeshStandardNodeMaterial({ roughness: 0.75, side: DoubleSide })
  rad.forEach(({ a, b, farg }) => { N.set(b.z - a.z, 0, a.x - b.x).normalize(); f.set(farg); for (const [q, y, w] of [[a, 0, 0], [b, 0, 0], [a.clone().add(b).multiplyScalar(0.5), -0.15, 1]] as const) { p.push(q.x, q.y + y, q.z); n.push(N.x, N.y, N.z); c.push(f.r, f.g, f.b, w) } })
  g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('normal', new Float32BufferAttribute(n, 3)); g.setAttribute('color', new Float32BufferAttribute(c, 4)); g.computeBoundingSphere()
  const k = T.attribute('color', 'vec4'), P = T.positionGeometry
  m.positionNode = P.add(T.attribute('normal', 'vec3').mul(k.w).mul(uTid.mul(5).add(P.x.mul(3)).add(P.z.mul(2)).sin().mul(0.03).add(uTid.mul(1.3).add(P.x).sin().mul(0.03))))
  m.colorNode = k.xyz; m.emissiveNode = k.xyz.mul(0.035).mul(uNatt)
  return new Mesh(g, medFaltsken(m, sken))
}

/** `mSak` = det gemensamma materialet för allt som byggts med Bygge, `mSno` = snö. */
export function skapaPynt(falt: Falt, ctx: Sammanhang, sken: ((p: Nod, n: Nod) => Nod) | null, mSak: Material, mSno: Material | null): { grupp: Group; kasta(): void } {
  const grupp = new Group(), n = { lag: 0, mellan: 1, hog: 2 }[ctx.kvalitet], vinter = falt.arstid === 'jul', r = slump(2204), b = new Bygge(r, [0.45, 0.8, 1][n]), sno = new Bygge(r), anga: Vector3[] = [], egna: (BufferGeometry | Material)[] = [], pa = (x: number, z: number) => yta(x, z, falt.arstid)
  const lagg = (namn: string, o: Mesh, skugga: boolean) => { o.name = namn; o.castShadow = o.receiveShadow = skugga; egna.push(o.geometry); if (o.material !== mSak && o.material !== mSno) egna.push(o.material as Material); grupp.add(o) }
  for (const bas of falt.baser) {
    bordet(b, bas, pa(...bas.varm), vinter, r, anga, n > 0)
    for (const s of [-1, 1]) {
      const [x, z] = vidFortet(falt, bas.lag, 0.5, s * 1.62), y = pa(x, z)
      if (!vinter) { baljan(b, x, y - 0.01, z, r, [9, 14, 18][n]); continue }
      // En pyramid av färdiga bollar
      for (let k = 0; k < 4; k++) for (let i = 0; i < 4 - k; i++) for (let j = 0; j < 4 - k; j++) {
        if (k === 3 && s > 0) continue
        const u = (i - (3 - k) / 2) * 0.135, v = (j - (3 - k) / 2) * 0.135, c = Math.cos(bas.rikt + s * 0.4), q = Math.sin(bas.rikt + s * 0.4)
        sno.klot(v3(x + c * u + q * v + (r() - 0.5) * 0.012, y + 0.05 + k * 0.094, z - q * u + c * v + (r() - 0.5) * 0.012), 0.066 + r() * 0.005, { farg: 0xffffff }, n > 1 ? 2 : 1)
      }
      for (let i = 0; i < 3; i++) { const a = r() * 6.28, d = 0.36 + r() * 0.12, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; sno.klot(v3(X, pa(X, Z) + 0.045, Z), 0.066, { farg: 0xffffff }, n > 1 ? 2 : 1) }
    }
  }
  // Gränsen
  const runt = kappar(falt, 2.4), fana: { a: Vector3; b: Vector3; farg: number }[] = [], FARG = [LAGFARG[0], 0xf1ede4, LAGFARG[1], 0xf1ede4]
  let nr = 0
  runt.forEach((k, i) => {
    const y = pa(k.x, k.z), lut = (r() - 0.5) * 0.05, topp = (q: { x: number; z: number }) => v3(q.x, pa(q.x, q.z) + KAPPHOJD - 0.035, q.z)
    b.ror([v3(k.x - lut, y - 0.1, k.z - lut), v3(k.x, y + KAPPHOJD, k.z)], 0.014, 6, TRA, { lock: true })
    if (!vinter) b.klot(v3(k.x, y + KAPPHOJD, k.z), 0.019, { farg: 0xf1ede4, grov: 0.6 }, 1); else sno.klot(v3(k.x, y + KAPPHOJD + 0.005, k.z), 0.026, { farg: 0xffffff }, 1, [1, 0.7, 1])
    if (!k.vidare) return
    const p = topp(k), q = topp(nasta(runt, i)), l = p.distanceTo(q), pkt = (t: number) => v3(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t - 0.28 * t * (1 - t) * Math.min(1, l / 2.4), p.z + (q.z - p.z) * t)
    b.ror(Array.from({ length: 7 }, (_, j) => pkt(j / 6)), 0.0045, 3, { farg: 0xd8d2c2, grov: 0.9 })
    for (let j = 0, antal = Math.max(1, Math.round(l / 0.42)); j < antal; j++) { const t = (j + 0.5) / antal, d = 0.055 / l; fana.push({ a: pkt(t - d), b: pkt(t + d), farg: FARG[nr++ % 4] }) }
  })
  lagg('pynt', new Mesh(b.geometri(), mSak), true)
  if (mSno && sno.trianglar) lagg('bollhögar', new Mesh(sno.geometri(), mSno), true)
  lagg('vimplar', vimplar(fana, sken), false)
  if (anga.length) lagg('ånga', angan(anga, [3, 5, 7][n], r), false)
  return { grupp, kasta() { grupp.removeFromParent(); for (const q of egna) q.dispose() } }
}
