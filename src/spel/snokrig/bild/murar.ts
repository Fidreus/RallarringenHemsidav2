/**
 * Murarna, skydden och drivorna, i den ordning de står i falt.bitar. Läser hur hela de är ur match.liv och gör skadorna synliga där bollarna slog.
 *   vintern   snöblock som får hål och kanter som släpper, rasar i klumpar och växer upp igen när de lagas
 *   sommaren  halmbalar som blir blöta och mörka, sjunker ihop och till slut välter
 *   drivorna  en mjuk hög ur ett nät som räknas om när den ändras, med kokor i
 */
import { BufferGeometry, DynamicDrawUsage, Euler, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, Quaternion, Sphere, Vector3, type Material } from 'three/webgpu'
import { instanser } from '../../../varld/jul/bygge'
import { brusCpu, T, type Nod } from '../../../varld/mark/brus'
import { slump } from '../../../varld/slump'
import type { Sammanhang } from '../../../varld/typer'
import { Form, flytt, METER, v3 } from '../../gokart/bild/sakform'
import { BAL, halmbal } from '../../gokart/bild/sakmodeller'
import { foljRorelse, halmmaterial, halmtextur } from '../../gokart/bild/sakyta'
import type { Bilddel, Falt, Handelse, Match } from '../typer'
import { blockform, blockmaterial, klumpform, snomaterial } from './snoyta'
import { yta } from './yta'

const { min, max, abs, sin, cos, hypot, sqrt, PI } = Math
const mjuk = (a: number, b: number, x: number) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const LIGGER = 13, BORTA = 2.5 //   så länge klumparna ligger kvar och smälter in i snön, sekunder
const BALTID = 7 //                 så länge en vält bal ligger kvar
const SUTTIT = 0.1 //               så långt ner i snön står det nedersta

interface Klump { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; sx: number; sy: number; sz: number; snurr: number; tid: number; mark: number; still: boolean }

/** En tuss halm, platt på marken. Fjärde färgtalet 1 gör att balens snören inte hamnar på den. */
function halmtuss(stran: number) {
  const f = new Form(), r = slump(12)
  for (let k = 0; k < stran; k++) {
    const a = r() * PI * 2, d = 0.22 * sqrt(r()), l = 0.1 + r() * 0.16, v = r() * PI * 2, p = v3(cos(a) * d, 0.012 + r() * 0.05 * (1 - d * 3), sin(a) * d), q = p.clone().add(v3(cos(v) * l, r() * 0.05 - 0.012, sin(v) * l)), s = v3(-sin(v), 0, cos(v)).multiplyScalar(0.006)
    f.flik(p.clone().add(s), p.clone().sub(s), q, v3(0, 1, 0), { farg: r() < 0.5 ? 0xe8c77c : 0xb98f43, slag: 1 })
  }
  return f.klar()
}
/** En avriven skiva av en bal. */
function halmkaka() { const f = new Form(); f.lada(0.36, 0.13, 0.3, flytt(0, 0, 0), { farg: 0xffffff }, 0.03); return f.klar() }

export function skapaMurar(falt: Falt, ctx: Sammanhang, sken: ((p: Nod, n: Nod) => Nod) | null): Bilddel & { grupp: Group } {
  const grupp = new Group(), vinter = falt.arstid === 'jul', n = { lag: 0, mellan: 1, hog: 2 }[ctx.kvalitet] as 0 | 1 | 2, r = slump(407), stad: { dispose(): void }[] = []
  const pa = (x: number, z: number) => yta(x, z, falt.arstid), lagg = <O extends Mesh>(namn: string, o: O, skugga: boolean) => { o.name = namn; o.castShadow = skugga; o.receiveShadow = true; o.frustumCulled = false; stad.push(o.geometry); grupp.add(o); return o }
  const _m = new Matrix4(), _q = new Quaternion(), _q2 = new Quaternion(), _e = new Euler(), _p = new Vector3(), _s = new Vector3(), EJ = new Matrix4().makeScale(0, 0, 0)
  const satt = (o: InstancedMesh, k: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number) => o.setMatrixAt(k, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)))

  const halm = vinter ? null : halmtextur(ctx.kvalitet)
  if (halm) stad.push(halm)
  const mLos: Material = vinter ? snomaterial(sken, ctx.kvalitet) : halmmaterial(halm!), mRorlig = ctx.kvalitet === 'hog' ? foljRorelse(vinter ? snomaterial(sken, ctx.kvalitet) : halmmaterial(halm!), 'hog') : mLos
  stad.push(mLos); if (mRorlig !== mLos) stad.push(mRorlig)

  // --- Blocken och balarna ---------------------------------------------------------------------------------------------------------
  const B = falt.bitar, N = B.length, hoga = B.filter((b) => b.slag !== 'driva'), plats = new Int32Array(N).fill(-1), bar = new Map<number, number[]>()
  hoga.forEach((b, k) => { plats[b.id] = k; for (const u of b.under) (bar.get(u) ?? bar.set(u, []).get(u)!).push(b.id) })
  const grund = new Float32Array(N), fro = new Float32Array(N)
  B.forEach((b, i) => { grund[i] = pa(b.x, b.z) - (vinter ? 0.02 : 0.01); fro[i] = r() })
  /** Förra bildens liv, skadan och växten som visas, hur länge en bal legat vält, och hålen: fyra tal per hål, två hål per bit. */
  const forra = new Float32Array(N), skada = new Float32Array(N), vaxt = new Float32Array(N), fall = new Float32Array(N).fill(-1), fallx = new Float32Array(N), fallz = new Float32Array(N), hal = new Float32Array(N * 8), vat = new Float32Array(N)
  let iC: InstancedBufferAttribute | null = null, iD: InstancedBufferAttribute | null = null, iE: InstancedBufferAttribute | null = null, balar: InstancedMesh | null = null, iVat: InstancedBufferAttribute | null = null
  if (vinter) {
    const rader = hoga.map((b) => {
      // Det nedersta går ner i snön. Resten är en aning större än sin plats, så att fogarna sluter tätt
      const ner = b.rad ? 0 : SUTTIT, sk = 0.97 + 0.07 * fro[b.id]
      return [b.x, grund[b.id] + b.y - ner / 2, b.z, b.rikt + (fro[b.id] - 0.5) * 0.07, b.b * 1.025, b.h * 1.045 + ner, b.d * sk, (fro[b.id] * 97) % 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    }), g = instanser(blockform(ctx.kvalitet), ['iA', 'iB', 'iC', 'iD', 'iE'], rader, new Sphere(new Vector3(falt.mitt[0], 0, falt.mitt[1]), 20)), m = blockmaterial(sken, ctx.kvalitet)
    iC = g.getAttribute('iC') as InstancedBufferAttribute; iD = g.getAttribute('iD') as InstancedBufferAttribute; iE = g.getAttribute('iE') as InstancedBufferAttribute
    for (const a of [iC, iD, iE]) a.setUsage(DynamicDrawUsage)
    stad.push(m); lagg('snömurar', new Mesh(g, m), true)
  } else {
    const g = halmbal(n, [70, 150, 260][n]), m = halmmaterial(halm!), V = T.attribute('iVat', 'vec2')
    iVat = new InstancedBufferAttribute(new Float32Array(hoga.length * 2), 2); iVat.setUsage(DynamicDrawUsage); g.setAttribute('iVat', iVat)
    // Vattnet börjar som fläckar och rinner neråt
    const b = T.texture(halm!, T.positionGeometry.xy.add(T.positionGeometry.zy).mul(0.7)).w, v = T.varying(V.x), bl = T.smoothstep(0, 0.5, v.mul(1.5).sub(b.mul(0.55)).sub(T.varying(T.positionGeometry.y).mul(0.5)))
    m.colorNode = (m.colorNode as Nod).mul(T.mix(T.vec3(1), T.vec3(0.42, 0.38, 0.33), bl)); m.roughnessNode = T.mix(0.82, 0.38, bl)
    stad.push(m); balar = lagg('halmbalar', new InstancedMesh(g, m, hoga.length), true); balar.instanceMatrix.setUsage(DynamicDrawUsage)
  }
  /** Står det inget på biten syns ovansidan, och ljuset kommer in där. */
  const overst = (i: number, liv: Float32Array) => { for (const k of bar.get(i) ?? []) if (liv[k] > 0) return 0; return 1 }

  // --- Klumpar: det som rasat ---------------------------------------------------------------------------------------------------------
  const MEST = [50, 110, 170][n], klumpar: Klump[] = [], klumpnat = lagg('klumpar', new InstancedMesh(vinter ? klumpform(n > 1 ? 2 : 1) : halmkaka(), mRorlig, MEST), n > 0)
  klumpnat.instanceMatrix.setUsage(DynamicDrawUsage); for (let k = 0; k < MEST; k++) klumpnat.setMatrixAt(k, EJ)
  let nr = 0
  const klump = (x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number) => {
    const k: Klump = { x, y, z, vx, vy, vz, rx: r() * 6, ry: r() * 6, rz: r() * 6, sx: s * (0.8 + r() * 0.5), sy: s * (0.6 + r() * 0.4), sz: s * (0.8 + r() * 0.5), snurr: (r() - 0.5) * 9, tid: 0, mark: pa(x, z), still: false }
    if (klumpar.length < MEST) klumpar.push(k); else klumpar[nr = (nr + 1) % MEST] = k
  }
  const rasa = (i: number, dx: number, dz: number) => {
    const b = B[i], s = sin(b.rikt), c = cos(b.rikt), antal = vinter ? [5, 8, 11][n] : 3
    for (let k = 0; k < antal; k++) {
      const u = (r() - 0.5) * b.b * 0.8, v = (r() - 0.5) * b.d * 0.6, h = (r() - 0.5) * b.h * 0.7, f = 0.25 + r() * 1.1
      klump(b.x + c * u + s * v, grund[i] + b.y + h, b.z - s * u + c * v, dx * f + (r() - 0.5) * 0.9, r() * 1.1, dz * f + (r() - 0.5) * 0.9, vinter ? 0.05 + 0.1 * r() ** 1.4 : 0.7 + r() * 0.4)
    }
  }
  let rorde = false
  function klumparna(dt: number) {
    if (!klumpar.length && !rorde) return
    rorde = klumpar.length > 0
    for (let k = klumpar.length - 1; k >= 0; k--) {
      const q = klumpar[k]
      q.tid += dt
      if (q.tid > LIGGER + BORTA) { klumpar[k] = klumpar[klumpar.length - 1]; klumpar.pop(); continue }
      if (q.still) continue
      q.vy -= 9.8 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.rx += q.snurr * dt; q.rz += q.snurr * 0.7 * dt
      const golv = q.mark + (vinter ? q.sy * 0.45 : 0.05)
      if (q.y < golv) { q.y = golv; q.mark = pa(q.x, q.z); q.vy *= -0.18; q.vx *= 0.45; q.vz *= 0.45; q.snurr *= 0.35; if (abs(q.vy) < 0.35) { q.still = true; if (!vinter) { q.rx = (r() - 0.5) * 0.3; q.rz = (r() - 0.5) * 0.3 } } }
    }
    for (let k = 0; k < MEST; k++) {
      const q = klumpar[k]
      if (!q) { klumpnat.setMatrixAt(k, EJ); continue }
      const a = 1 - mjuk(LIGGER, LIGGER + BORTA, q.tid)
      satt(klumpnat, k, q.x, q.y - (1 - a) * 0.06, q.z, q.rx, q.ry, q.rz, q.sx * a, q.sy * a, q.sz * a)
    }
    klumpnat.instanceMatrix.needsUpdate = true
  }

  // --- Drivorna, och kokorna i och kring dem ------------------------------------------------------------------------------------------
  const kokor: Matrix4[] = [], koka = (x: number, z: number, s: number, platt = 1, ner = 0.3) => kokor.push(new Matrix4().compose(new Vector3(x, pa(x, z) + (vinter ? s * ner : 0.004), z), new Quaternion().setFromEuler(new Euler(vinter ? r() * 6 : 0, r() * 6, vinter ? r() * 6 : 0)), new Vector3(s * (1 + r() * 0.35), s * platt, s * (1 + r() * 0.35))))
  // Smulor längs murarnas fot: så ser det ut där någon byggt
  for (const b of hoga) if (!b.rad) for (let k = 0, antal = (vinter ? [4, 9, 14] : [2, 4, 6])[n]; k < antal; k++) {
    const u = (r() - 0.5) * b.b * 1.1, v = (r() < 0.5 ? -1 : 1) * (b.d / 2 + (vinter ? 0.01 + 0.1 * r() * r() : 0.03 + 0.25 * r())), s = sin(b.rikt), c = cos(b.rikt)
    koka(b.x + c * u + s * v, b.z - s * u + c * v, vinter ? 0.022 + 0.055 * r() ** 2.4 : 0.6 + r() * 0.7)
  }
  const fasta = kokor.length, KOKOR = [14, 34, 60][n], drivor = falt.murar.flatMap((m, nummer) => (m.slag === 'driva' ? [{ m, bitar: B.filter((b) => b.mur === nummer) }] : [])).map(({ m, bitar }, d) => {
    const NX = [22, 38, 54][n], NZ = [14, 24, 34][n], BX = 3.5, BZ = 2.5, s = sin(m.rikt), c = cos(m.rikt), antal = (NX + 1) * (NZ + 1), g = new BufferGeometry(), P = new Float32BufferAttribute(new Float32Array(antal * 3), 3), Nn = new Float32BufferAttribute(new Float32Array(antal * 3), 3), uv = new Float32Array(antal * 2), ix: number[] = [], H = new Float32Array(antal), mark = new Float32Array(antal), lx = new Float32Array(antal), lz = new Float32Array(antal)
    let bx = 0, bz = 0
    for (const b of bitar) { bx += b.x / bitar.length; bz += b.z / bitar.length }
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const k = j * (NX + 1) + i, u = (i / NX - 0.5) * BX, v = (j / NZ - 0.5) * BZ, x = bx + c * u + s * v, z = bz - s * u + c * v
      lx[k] = u; lz[k] = v; P.setXYZ(k, x, 0, z); mark[k] = pa(x, z); uv[k * 2] = METER + u; uv[k * 2 + 1] = METER + v
      if (i < NX && j < NZ) ix.push(k, k + NX + 1, k + 1, k + 1, k + NX + 1, k + NX + 2)
    }
    g.setAttribute('position', P.setUsage(DynamicDrawUsage)); g.setAttribute('normal', Nn.setUsage(DynamicDrawUsage)); g.setIndex(ix)
    if (!vinter) { g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('color', new Float32BufferAttribute(new Float32Array(antal * 4).fill(1).map((q, k) => (k % 4 === 3 ? 0 : q)), 4)) }
    const o = lagg('driva', new Mesh(g, mLos), true), delar = bitar.map((b) => ({ id: b.id, u: (b.x - bx) * c - (b.z - bz) * s, b: b.b / 2, d: b.d / 2 + 0.06, h: b.h, rad: b.rad })), syns = new Float32Array(bitar.length)
    const lappar = Array.from({ length: KOKOR }, () => ({ u: (r() - 0.5) * 3, v: (r() - 0.5) * 2, s: vinter ? 0.04 + 0.11 * r() ** 2.2 : 0.7 + r(), e: [r() * 6, r() * 6, r() * 6] as const })); for (let k = 0; k < KOKOR; k++) kokor.push(EJ.clone())
    o.visible = false
    const hojden = (u: number, v: number) => {
      let h = 0
      delar.forEach((q, k) => { const w = q.b, a = abs(v) - q.d; if (syns[k] && a < 0.3) h += q.h * syns[k] * (mjuk(-w - 0.24, -w + 0.2, u - q.u) - mjuk(w - 0.2, w + 0.24, u - q.u)) * mjuk(0.28, -0.3, a) })
      // Plogad snö är knölig, mest där den är hög
      return h <= 0.004 ? 0 : h + min(1, h * 2.2) * (0.24 * (brusCpu(2, bx + u, bz + v + d * 3, 6) - 0.5) + 0.3 * (brusCpu(0, bx + u, bz + v, 3.6) - 0.5))
    }
    const rakna = (o2: InstancedMesh) => {
      let finns = false
      for (let k = 0; k < antal; k++) { H[k] = hojden(lx[k], lz[k]); finns ||= H[k] > 0.01 }
      o.visible = finns
      const du = (BX / NX) * 2, dv = (BZ / NZ) * 2
      for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
        const k = j * (NX + 1) + i, gu = (H[j * (NX + 1) + min(NX, i + 1)] - H[j * (NX + 1) + max(0, i - 1)]) / du, gv = (H[min(NZ, j + 1) * (NX + 1) + i] - H[max(0, j - 1) * (NX + 1) + i]) / dv, l = 1 / sqrt(1 + gu * gu + gv * gv)
        P.setY(k, mark[k] + (H[k] > 0.01 ? H[k] - 0.02 : -0.14)); Nn.setXYZ(k, -(gu * c + gv * s) * l, l, (gu * s - gv * c) * l)
      }
      P.needsUpdate = Nn.needsUpdate = true
      lappar.forEach((q, k) => { const h = hojden(q.u, q.v), x = bx + c * q.u + s * q.v, z = bz - s * q.u + c * q.v, t = vinter ? min(1, h * 5) : min(1, h * 3); satt(o2, fasta + d * KOKOR + k, x, pa(x, z) + h + (vinter ? q.s * 0.1 : 0.01), z, vinter ? q.e[0] : 0, q.e[1], vinter ? q.e[2] : 0, q.s * t, q.s * t * 0.8, q.s * t) })
      o2.instanceMatrix.needsUpdate = true
    }
    return { delar, syns, rakna }
  })
  const koknat = lagg('kokor', new InstancedMesh(vinter ? klumpform(1) : halmtuss([12, 20, 30][n]), mLos, kokor.length), false)
  kokor.forEach((m, k) => koknat.setMatrixAt(k, m))

  // --- Varje bild -------------------------------------------------------------------------------------------------------------------
  /** Halet där bollen tog, i blockets egna mått. Andra träffen får det andra hålet, sedan byts det äldsta ut. */
  const traffad = (i: number, x: number, y: number, z: number) => {
    const b = B[i], dx = x - b.x, dz = z - b.z, s = sin(b.rikt), c = cos(b.rikt), klamp = (v: number, m: number) => min(m, max(-m, v)), lx = klamp(dx * c - dz * s, b.b * 0.42), ly = klamp(y - b.y, b.h * 0.42), lz = dx * s + dz * c < 0 ? -b.d * 0.56 : b.d * 0.56, o = i * 8
    if (hal[o + 3] > 0) for (let k = 0; k < 4; k++) hal[o + 4 + k] = hal[o + k]
    hal[o] = lx; hal[o + 1] = ly; hal[o + 2] = lz; hal[o + 3] = 1
  }
  function balen(k: number, i: number) {
    const b = B[i], o = balar!, sk = skada[i], v = vaxt[i], y0 = grund[i] + b.y - b.h / 2, sx = b.b / BAL.l, sy = b.h / BAL.h, sz = b.d / BAL.d, t = fall[i]
    if (t < 0 && v < 0.02) { o.setMatrixAt(k, EJ); return } // borta tills någon lagar den
    if (t < 0) { // sitter i muren: den blöta sjunker ihop och buktar ut
      satt(o, k, b.x, y0, b.z, sk * (fro[i] - 0.3) * 0.1, b.rikt, (fro[i] - 0.5) * 0.03 + sk * (fro[i] - 0.5) * 0.14, sx * (1 + sk * 0.03) * (0.6 + 0.4 * v), sy * (1 - sk * 0.1) * v * 1.02, sz * (1 + sk * 0.1) * (0.6 + 0.4 * v))
      return
    }
    // Välter åt det håll vattnet kom med: runt sin nedre kant, ner på marken
    const tid = 0.5 + b.rad * 0.12, u = min(1, t / tid), e = u * u, stuts = u < 1 ? 0 : 0.05 * abs(sin(min(1, (t - tid) / 0.25) * PI)), bort = mjuk(BALTID - 1.3, BALTID, t), ut = (0.5 + fro[i] * 0.5) * (1 - (1 - u) * (1 - u)), fx = fallx[i], fz = fallz[i], x = b.x + fx * ut, z = b.z + fz * ut, mark = pa(x, z)
    _q.setFromEuler(_e.set(0, b.rikt + (fro[i] - 0.5) * 0.9 * e, 0)); _q2.setFromAxisAngle(_s.set(fz, 0, -fx), e * (PI / 2)); _q2.multiply(_q)
    const mitt = (grund[i] + b.y) * (1 - e) + (mark + b.d * 0.46) * e + stuts
    _p.set(0, -b.h / 2, 0).applyQuaternion(_q2).add(_s.set(x, mitt - bort * b.d * 0.9, z))
    o.setMatrixAt(k, _m.compose(_p, _q2, _s.set(sx, sy, sz)))
  }

  let match: Match | null = null, dx = 0, dz = 0
  return {
    grupp,
    uppdatera(m: Match, handelser: readonly Handelse[], dt: number) {
      const liv = m.liv, ny = m !== match
      if (ny) { match = m; hal.fill(0); fall.fill(-1); klumpar.length = 0; rorde = true; for (let i = 0; i < N; i++) { forra[i] = liv[i]; skada[i] = 1 - liv[i]; vaxt[i] = liv[i] > 0 ? 1 : 0; vat[i] = 0 } }
      for (const h of handelser) {
        if (h.typ !== 'murtraff') continue
        const l = hypot(h.vx, h.vz) || 1, b = B[h.bit]
        dx = h.vx / l; dz = h.vz / l
        if (!b) continue
        traffad(h.bit, h.x, h.y, h.z)
        const y = pa(h.x, h.z) + h.y
        if (vinter) for (let k = 0; k < 2 + n; k++) klump(h.x - dx * 0.08, y, h.z - dz * 0.08, -dx * (0.3 + r()) + (r() - 0.5) * 1.3, 0.3 + r() * 1.3, -dz * (0.3 + r()) + (r() - 0.5) * 1.3, 0.018 + 0.035 * r() * r())
      }
      const steg = 1 - Math.exp(-dt * 9)
      let andrad = ny
      for (const b of hoga) {
        const i = b.id, L = liv[i], rasade = L <= 0 && forra[i] > 0, o = i * 8
        if (rasade) { const a = b.rikt; if (!dx && !dz) { dx = -sin(a); dz = -cos(a) } rasa(i, dx, dz); vaxt[i] = 0; if (!vinter) { fall[i] = 0; const v = Math.atan2(dx, dz) + (r() - 0.5) * 0.7; fallx[i] = sin(v); fallz[i] = cos(v) } andrad = true }
        if (L > 0 && forra[i] <= 0) { hal.fill(0, o, o + 8); skada[i] = 1 - L; vaxt[i] = 0; fall[i] = -1 }
        const mal = L > 0 ? 1 - L : skada[i], v = L > 0 ? min(1, vaxt[i] + dt / 0.7) : vaxt[i], sk = abs(mal - skada[i]) < 0.002 ? mal : skada[i] + (mal - skada[i]) * (mal > skada[i] ? min(1, steg * 3) : steg * 0.5)
        if (fall[i] >= 0) { fall[i] += dt; andrad = true; if (fall[i] > BALTID) fall[i] = -1 }
        if (sk !== skada[i] || v !== vaxt[i] || L !== forra[i]) andrad = true
        skada[i] = sk; vaxt[i] = v; forra[i] = L
      }
      if (andrad) for (const b of hoga) {
        const i = b.id, k = plats[i], sk = skada[i], v = vaxt[i], o = i * 8
        if (vinter) {
          const r0 = sk > 0.004 ? (0.11 + 0.2 * sk) * min(1, sk * 6) : 0
          iC!.setXYZW(k, sk, v, overst(i, liv), 0)
          iD!.setXYZW(k, hal[o], hal[o + 1], hal[o + 2], hal[o + 3] * r0); iE!.setXYZW(k, hal[o + 4], hal[o + 5], hal[o + 6], hal[o + 7] * r0 * 0.9)
        } else { balen(k, i); iVat!.setXY(k, fall[i] >= 0 ? 1 : min(1, sk * 1.25), 0) }
      }
      if (andrad) { if (vinter) iC!.needsUpdate = iD!.needsUpdate = iE!.needsUpdate = true; else balar!.instanceMatrix.needsUpdate = iVat!.needsUpdate = true }
      for (const d of drivor) {
        let nytt = ny
        d.delar.forEach((q, k) => { const mal = liv[q.id], s = d.syns[k], t = ny ? mal : abs(mal - s) < 0.004 ? mal : s + (mal - s) * (mal > s ? 1 - Math.exp(-dt * 2.6) : steg); if (t !== s) { d.syns[k] = t; nytt = true } })
        if (nytt) d.rakna(koknat)
      }
      klumparna(dt)
      dx = dz = 0
    },
    kasta() { grupp.removeFromParent(); for (const s of stad) s.dispose() }
  }
}
