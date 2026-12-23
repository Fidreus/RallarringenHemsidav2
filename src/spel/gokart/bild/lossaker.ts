/** De lösa sakerna: koner, kartonger, bollar, sopkärl och snögubbar som flyger, tumlar och går i bitar. */
import { DynamicDrawUsage, Euler, Group, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material } from 'three/webgpu'
import { slump } from '../../../varld/slump'
import type { Sammanhang } from '../../../varld/typer'
import type { Bana, Bilddel, Handelse, Losdel, Lopp } from '../typer'
import { Flackar, LAGST, LUT, NIVA, lutning } from './bansaker'
import { HALVHOJD, boll, hatt, kartong, kon, snobit, snogubbe, sopkarl } from './sakmodeller'
import { foljRorelse, lanaBildkarta, sakmaterial } from './sakyta'
import { snodjup } from './snodjup'

type Slag = Losdel['slag']
const { min, max, abs, hypot, sin, cos, PI } = Math
/** Halva måtten längs sakens egna axlar: avgör hur högt mitten ligger när den vält. */
const HALV: Record<Slag, readonly [number, number, number]> = { kon: [0.17, HALVHOJD.kon, 0.17], kartong: [0.33, HALVHOJD.kartong, 0.25], boll: [0, 0, 0], sopkarl: [0.25, HALVHOJD.sopkarl, 0.3], snogubbe: [0.4, HALVHOJD.snogubbe, 0.4] }
const FLACK: Record<Slag, number> = { kon: 0.42, kartong: 0.58, boll: 0.36, sopkarl: 0.6, snogubbe: 0.78 }
const FORMER: Record<Slag, (n: 0 | 1 | 2) => BufferGeometry> = { kon, kartong, boll, sopkarl, snogubbe }
const HATT = 1.63 - HALVHOJD.snogubbe //  hattens höjd över gubbens mitt
const BITAR = 13, MAXTRASIGA = 6 //        snöklumpar per gubbe, och hur många gubbar som kan ligga i bitar samtidigt

const _m = new Matrix4(), _q = new Quaternion(), _r = new Quaternion(), _e = new Euler(0, 0, 0, 'YXZ'), _p = new Vector3(), _s = new Vector3(), _a = new Vector3(), UPP = new Vector3(0, 1, 0)
const EJ = new Matrix4().makeScale(0, 0, 0).setPosition(0, LAGST, 0)

export function skapaLossaker(bana: Bana, ctx: Sammanhang): Bilddel & { grupp: Group } {
  const n = NIVA[ctx.kvalitet], grupp = new Group(), stad: { dispose(): void }[] = [], karta = lanaBildkarta(ctx.kvalitet), mat = foljRorelse(sakmaterial(karta.tex, { sno: 0.9 }), ctx.kvalitet), matSno = foljRorelse(sakmaterial(karta.tex), ctx.kvalitet)
  grupp.name = 'lossaker'
  stad.push(mat, matSno)
  const ny = (namn: string, g: BufferGeometry, m: Material, antal: number) => {
    const o = new InstancedMesh(g, m, antal)
    o.name = namn
    o.instanceMatrix.setUsage(DynamicDrawUsage)
    o.castShadow = n > 0; o.receiveShadow = true; o.frustumCulled = false; o.matrixAutoUpdate = false
    for (let k = 0; k < antal; k++) o.setMatrixAt(k, EJ)
    grupp.add(o)
    stad.push(g, o)
    return o
  }
  // Varje sak har en fast plats i sin sorts instanser
  const lista = bana.losa.filter((l) => !l.bara || l.bara === ctx.lage), plats = new Map<number, number>(), N = lista.length
  const antal: Partial<Record<Slag, number>> = {}, nr = lista.map((l, k) => { plats.set(l.id, k); return (antal[l.slag] = (antal[l.slag] ?? 0) + 1) - 1 })
  const mesh: Partial<Record<Slag, InstancedMesh>> = {}
  for (const slag of Object.keys(antal) as Slag[]) mesh[slag] = ny(slag, FORMER[slag](n), slag === 'snogubbe' ? matSno : mat, antal[slag]!)
  const gubbar = antal.snogubbe ?? 0, hattar = gubbar ? ny('hatt', hatt(n), mat, gubbar) : null, bitar = gubbar ? ny('snöbitar', snobit(n), matSno, BITAR * MAXTRASIGA) : null
  if (bitar) bitar.count = 0
  const flackar = N ? new Flackar(N) : null
  if (flackar) grupp.add(flackar.mesh)
  grupp.updateMatrixWorld(true)

  // Läget per sak mellan bilderna: förra platsen (för farten), hur mycket den lagt sig till ro, om den var hel
  const F = new Float32Array(N * 3), V = new Float32Array(N * 3), vila = new Float32Array(N), hel = new Uint8Array(N).fill(1), trasig = new Int16Array(N).fill(-1)
  // Snögubbar i bitar: enkel fallrörelse per klump. x y z vx vy vz storlek vinkel
  const B = new Float32Array(BITAR * MAXTRASIGA * 8), alder = new Float32Array(MAXTRASIGA).fill(1e3), H = new Float32Array(max(1, gubbar) * 9), r = slump(2412)
  let tidForra = 0, forsta = true

  const spricker = (k: number, x: number, y: number, z: number, vx: number, vz: number) => {
    // Första lediga högen, annars tas den äldsta
    let t = 0
    for (let q = 0; q < MAXTRASIGA; q++) { if (alder[q] > 30 && !trasig.includes(q)) { t = q; break } if (alder[q] > alder[t]) t = q }
    for (let q = 0; q < N; q++) if (trasig[q] === t) trasig[q] = -1
    trasig[k] = t
    const v = hypot(vx, vz)
    alder[t] = 0
    for (let b = 0; b < BITAR; b++) {
      const o = (t * BITAR + b) * 8, a = r() * PI * 2, h = b < 3 ? [0.35, 0.95, 1.4][b] : r() * 1.4, s = b < 3 ? [0.27, 0.21, 0.17][b] : 0.055 + r() * 0.1, ut = 0.8 + r() * 2.2
      B[o] = x + cos(a) * 0.15; B[o + 1] = y + h; B[o + 2] = z + sin(a) * 0.15; B[o + 3] = vx * (0.35 + r() * 0.6) + cos(a) * ut; B[o + 4] = 1.2 + r() * 2.6 + h * 0.7 + v * 0.06; B[o + 5] = vz * (0.35 + r() * 0.6) + sin(a) * ut; B[o + 6] = s; B[o + 7] = r() * 6
    }
    // Hatten flyger högst
    const o = nr[k] * 9
    H[o] = x; H[o + 1] = y + 1.63; H[o + 2] = z; H[o + 3] = vx * 0.45 + (r() - 0.5) * 1.6; H[o + 4] = 4.6 + v * 0.13; H[o + 5] = vz * 0.45 + (r() - 0.5) * 1.6; H[o + 6] = 0; H[o + 7] = r() * 6; H[o + 8] = 5 + r() * 5
  }

  function uppdatera(lopp: Lopp, _handelser: readonly Handelse[], dt: number, alfa: number) {
    const steg = lopp.tid - tidForra, bak = (1 - alfa) / 120
    tidForra = lopp.tid
    let hela = 0 // snögubbar som står, tätt packade så att de trasiga inte ritas
    for (const l of lopp.losa) {
      const k = plats.get(l.id)
      if (k === undefined || !flackar) continue
      const slag = lista[k].slag, o = k * 3, hopp = forsta || steg < 0 || hypot(l.x - F[o], l.z - F[o + 2]) > 3
      // Inget regelsteg sedan förra bilden: farten är den den var
      if (hopp) V[o] = V[o + 1] = V[o + 2] = 0
      else if (steg > 1e-4) { V[o] = (l.x - F[o]) / steg; V[o + 1] = (l.y - F[o + 1]) / steg; V[o + 2] = (l.z - F[o + 2]) / steg }
      const vx = V[o], vy = V[o + 1], vz = V[o + 2], fart = hypot(vx, vz)
      F[o] = l.x; F[o + 1] = l.y; F[o + 2] = l.z
      const x = l.x - vx * bak, z = l.z - vz * bak, sno = snodjup(x, z), mark = bana.hojd(x, z), y = max(mark, l.y - vy * bak), h = HALV[slag], m = mesh[slag]!
      if (slag === 'snogubbe') {
        if (hel[k] && !l.hel) spricker(k, l.x, mark + sno, l.z, vx, vz)
        if (!hel[k] && l.hel) trasig[k] = -1
      }
      hel[k] = l.hel ? 1 : 0
      if (!l.hel && slag === 'snogubbe') { flackar.satt(k, 0, LAGST, 0, 0, 0, 0); continue }
      _q.setFromEuler(_e.set(l.rx, l.ry, l.rz))
      let hojd = HALVHOJD.boll
      if (slag !== 'boll') {
        // På marken och nästan stilla: vik ner mot närmaste sida, så att inget står på en kant och svävar
        const lugn = l.y < mark + 0.03 && fart < 1.6
        vila[k] = lugn ? min(1, vila[k] + dt * 3.2) : max(0, vila[k] - dt * 8)
        if (vila[k] > 0 && (abs(l.rx) > 0.01 || abs(l.rz) > 0.01)) {
          let bast = 0, ax = 1, ay = 0, az = 0
          for (let a = 0; a < 3; a++) for (let t = -1; t <= 1; t += 2) {
            if (slag === 'kon' && a === 1 && t < 0) continue // en kon står inte på spetsen
            const u = _a.set(a === 0 ? t : 0, a === 1 ? t : 0, a === 2 ? t : 0).applyQuaternion(_q)
            if (u.y > bast) { bast = u.y; ax = u.x; ay = u.y; az = u.z }
          }
          _r.setFromUnitVectors(_a.set(ax, ay, az), UPP)
          _q.premultiply(_r.set(_r.x * vila[k], _r.y * vila[k], _r.z * vila[k], 1 - vila[k] * (1 - _r.w)).normalize())
        }
        // Avståndet från mitten ner till lägsta hörnet
        const a = _q.x, b = _q.y, c = _q.z, d = _q.w
        hojd = abs(2 * (a * b + d * c)) * h[0] + abs(1 - 2 * (a * a + c * c)) * h[1] + abs(2 * (b * c - d * a)) * h[2]
      }
      const platt = !l.hel ? 0.35 : 1 // en trasig kartong är tillplattad
      m.setMatrixAt(slag === 'snogubbe' ? hela++ : nr[k], _m.compose(_p.set(x, y + sno + hojd * platt, z), _q, _s.set(1, platt, 1)))
      if (slag === 'snogubbe' && hattar) { _a.set(0.01, HATT, 0.02).applyQuaternion(_q); hattar.setMatrixAt(nr[k], _m.compose(_p.add(_a), _r.setFromAxisAngle(_a.set(0.3, 0, 1).normalize().applyQuaternion(_q), 0.12).multiply(_q), _s.setScalar(1))) }
      const over = max(0, y - mark)
      lutning(bana, x, z)
      flackar.satt(k, x, mark + sno, z, FLACK[slag] * (1 + over * 0.35), 0, max(0, 1 - over * 0.55), 0, LUT.x, LUT.z)
    }
    forsta = false
    if (mesh.snogubbe) mesh.snogubbe.count = hela
    for (const slag in mesh) mesh[slag as Slag]!.instanceMatrix.needsUpdate = true

    if (bitar && hattar) {
      let hogar = 0
      for (let t = 0; t < MAXTRASIGA; t++) {
        if (alder[t] > 30) continue
        hogar = t + 1
        alder[t] = min(29, alder[t] + dt)
        // Klumparna ligger kvar tills gubben byggts upp igen, sedan sjunker de undan
        const agare = trasig.indexOf(t), kvar = agare >= 0
        for (let b = 0; b < BITAR; b++) {
          const o = (t * BITAR + b) * 8, s = B[o + 6]
          B[o + 4] -= 9.8 * dt
          B[o] += B[o + 3] * dt; B[o + 1] += B[o + 4] * dt; B[o + 2] += B[o + 5] * dt
          const g = bana.hojd(B[o], B[o + 2]) + snodjup(B[o], B[o + 2]) + s * 0.72
          if (B[o + 1] < g) { B[o + 1] = g; B[o + 4] = B[o + 4] < -2 ? -B[o + 4] * 0.2 : 0; const f = max(0, 1 - 5 * dt); B[o + 3] *= f; B[o + 5] *= f }
          if (!kvar) B[o + 6] = max(0, s - dt * 0.35)
          const v = B[o + 7] + min(alder[t], 1.1) * 7
          bitar.setMatrixAt(t * BITAR + b, s > 0.004 ? _m.compose(_p.set(B[o], B[o + 1], B[o + 2]), _q.setFromEuler(_e.set(v, v * 0.7, 0)), _s.setScalar(s)) : EJ)
        }
        if (!kvar && alder[t] > 3) alder[t] = 1e3
      }
      for (let k = 0; k < N; k++) {
        if (hel[k] || lista[k].slag !== 'snogubbe') continue
        const o = nr[k] * 9
        H[o + 4] -= 7 * dt // lite luftmotstånd
        H[o] += H[o + 3] * dt; H[o + 1] += H[o + 4] * dt; H[o + 2] += H[o + 5] * dt
        const g = bana.hojd(H[o], H[o + 2]) + snodjup(H[o], H[o + 2]) + 0.03
        if (H[o + 1] < g) { H[o + 1] = g; H[o + 4] = H[o + 4] < -1.5 ? -H[o + 4] * 0.35 : 0; const f = max(0, 1 - 6 * dt); H[o + 3] *= f; H[o + 5] *= f; H[o + 6] *= f; H[o + 8] *= f } else H[o + 6] = sin((g + 3 - H[o + 1]) * 1.4) * 0.5
        H[o + 7] += H[o + 8] * dt
        hattar.setMatrixAt(nr[k], _m.compose(_p.set(H[o], H[o + 1], H[o + 2]), _q.setFromEuler(_e.set(H[o + 6], H[o + 7], 0)), _s.setScalar(1)))
      }
      bitar.count = hogar * BITAR // hela gubbar kostar inga bitar
      bitar.instanceMatrix.needsUpdate = hattar.instanceMatrix.needsUpdate = true
    }
  }
  return { grupp, uppdatera, kasta() { grupp.removeFromParent(); karta.kasta(); flackar?.kasta(); for (const s of stad) s.dispose() } }
}
