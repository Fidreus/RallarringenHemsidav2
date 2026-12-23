/**
 * Provbiten (nr 64, 66 och 68 med allt runt om) är rikt byggd och kostar hundra ritanrop. Från en stor del av gatan syns den mellan husen, men från den
 * östra delen (nr 28-40) och vid nr 52 är den helt skymd, och det är där det finns mest annat att rita. Varje del har därför ett antal punkter, och syns
 * ingen av dem förbi husen läggs delens nät på skuggornas lager: skuggan finns kvar men nätet ritas inte. En del visas så fort en punkt syns och göms
 * först efter en stund, och en del räknas per bild. Småsaker, som en lampglob, ritas inte när de är mindre än tre fjärdedels grad (som mest 26 av 1,4 miljoner bildpunkter skiljer). Nät med userData.alltid rörs aldrig.
 */
import { Vector3, type Camera, type InstancedMesh, type Mesh, type Object3D } from 'three/webgpu'
import { MATT } from '../hus/matt'
import { niva } from '../mark/hojd'
import { SKUGGLAGER } from '../miljo'
import { tillHus66, tillVarld } from '../plats'
import { BILAR } from '../tomt'
import { HUSA, HUSB, iVarlden, type P2 } from './data'

type Punkt = [number, number, number]
/** Det som skymmer: husens och garagens väggar upp till takfoten, och taket ovanför, räknat flackare än det är så att gränsen ligger på den säkra sidan. */
const HUSVAGGAR: { x: number; z: number; r: number; topp: number; p: P2[] }[] = []
{
  const lagg = (p: P2[], topp: number) => { const x = p.reduce((s, q) => s + q[0], 0) / p.length, z = p.reduce((s, q) => s + q[1], 0) / p.length; HUSVAGGAR.push({ x, z, r: Math.max(...p.map((q) => Math.hypot(q[0] - x, q[1] - z))), topp, p }) }
  for (const h of HUSA) {
    const lada = (x0: number, x1: number, z0: number, z1: number) => lagg([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([X, Z]) => iVarlden(h.plats, X, Z)), h.niva + 2.4)
    lada(0, MATT.bredd, -MATT.djup, 0); lada(0, MATT.utbygg.bredd, 0, MATT.utbygg.djup)
    if (h.garage?.slag === 'garage' && h.garage.X0) lada(h.garage.X0, 0, h.garage.Z0 ?? -10, h.garage.Z1 ?? 0)
  }
  for (const h of HUSB) for (const d of h.delar) if (d.anvandning === 'bostad' || d.anvandning === 'garage') lagg(d.poly, h.niva + Math.min(2.4, d.takfot - 0.1))
}

let senast = 0 // det hus som skymde förra strålen skymmer oftast nästa också
/** Går strålen från o till q genom ett hus? Den sista halvmetern räknas inte, så att en punkt i en vägg inte skyms av den. */
export function skyms(o: Punkt, q: Punkt) {
  const dx = q[0] - o[0], dy = q[1] - o[1], dz = q[2] - o[2], l = Math.hypot(dx, dz), slut = 1 - 0.5 / l
  const traff = (i: number) => {
    const v = HUSVAGGAR[i], ax = v.x - o[0], az = v.z - o[2]
    if (Math.abs(ax * dz - az * dx) > v.r * l) return false
    let t0 = 9, t1 = -9
    for (let k = 0, j = v.p.length - 1; k < v.p.length; j = k++) {
      const [bx, bz] = v.p[j], ex = v.p[k][0] - bx, ez = v.p[k][1] - bz, n = dx * ez - dz * ex
      if (Math.abs(n) < 1e-9) continue
      const t = ((bx - o[0]) * ez - (bz - o[2]) * ex) / n, u = ((bx - o[0]) * dz - (bz - o[2]) * dx) / n
      if (u >= 0 && u <= 1) { t0 = Math.min(t0, t); t1 = Math.max(t1, t) }
    }
    if (!(t0 > 0 && t1 < slut && t1 > t0)) return false
    // Under takfoten där den går in eller ut, eller under taket mitt i huset
    if (o[1] + dy * t0 < v.topp || o[1] + dy * t1 < v.topp) return true
    const tm = (t0 + t1) / 2, mx = o[0] + dx * tm, mz = o[2] + dz * tm
    let kant = 9
    for (let k = 0, j = v.p.length - 1; k < v.p.length; j = k++) { const [bx, bz] = v.p[j], ex = v.p[k][0] - bx, ez = v.p[k][1] - bz, u = Math.min(1, Math.max(0, ((mx - bx) * ex + (mz - bz) * ez) / (ex * ex + ez * ez))); kant = Math.min(kant, Math.hypot(mx - bx - ex * u, mz - bz - ez * u)) }
    return o[1] + dy * tm < v.topp + kant * 0.4
  }
  if (traff(senast)) return true
  for (let i = 0; i < HUSVAGGAR.length; i++) if (i !== senast && traff(i)) { senast = i; return true }
  return false
}

const P = (X: number, Z: number, h: number): Punkt => { const w = tillVarld(X, 0, Z); return [w.x, niva(X, Z) + h, w.z] }
const rutnat = (x0: number, x1: number, z0: number, z1: number, s: number, h: number) => { const ut: Punkt[] = []; for (let x = x0; x <= x1; x += s) for (let z = z0; z <= z1; z += s) ut.push(P(x, z, h)); return ut }
/** Husets hörn och mitten av sidorna, i golvhöjd, brösthöjd och takfot, och nocken. */
const huset = (nr: number): Punkt[] => {
  const h = HUSA.find((q) => q.nr === nr)!, ut: Punkt[] = [], D = MATT.djup
  for (const X of [-4, 0, 2.1, 5, 10]) for (const Z of [-D - 0.3, -D / 2, 0.3, 3]) for (const y of [0.4, 1.6, 2.6]) { const [x, z] = iVarlden(h.plats, X, Z); ut.push([x, h.niva + y, z]) }
  for (const [X, Z] of [[-0.6, -D / 2], [5, -D / 2], [10.6, -D / 2], [2.1, 3.4]]) { const [x, z] = iVarlden(h.plats, X, Z); ut.push([x, h.niva + MATT.nock + 0.6, z]) }
  return ut
}
const MARK = rutnat(-25, 38, -14, 22, 3, 0.5), H66 = huset(66)
const ENHETER: { delar: string[]; punkter: Punkt[] }[] = [
  { delar: ['bilar'], punkter: Object.values(BILAR).flatMap((b) => rutnat(b.x - 1, b.x + 1, b.z - 2.5, b.z + 2.5, 1, 0.3).concat(rutnat(b.x - 1, b.x + 1, b.z - 2.5, b.z + 2.5, 1, 1.5))) },
  { delar: ['hus', 'oppningar'], punkter: H66 },
  { delar: ['grannar'], punkter: [...huset(64), ...huset(68), P(-4, -11.5, 2.5)] },
  { delar: ['mark'], punkter: MARK },
  // Fruktträden, buskarna längst bak på tomterna och de stora buskarna mot nr 68
  { delar: ['vaxter'], punkter: [...MARK, ...rutnat(-11, 13, -40, -14, 4, 1.5), ...rutnat(-10, -4, -5, 7, 3, 2.4), ...[[-87.5, 22.9], [-92.6, 25.6], [-89.4, 5.2], [-79.9, 47.2], [-66.5, 50.5]].flatMap(([x, z]): Punkt[] => { const h = tillHus66(new Vector3(x, 0, z)); return [P(h.x, h.z, 2), P(h.x, h.z, 4.5)] })] },
  { delar: ['jul'], punkter: [...H66, ...huset(64), ...huset(68), ...rutnat(-2, 30, 2, 20, 3, 1), P(9, 19, 3.5), P(9, 19, 7.4)] }
]

export interface Skymd {
  /** Räknar en del per bild, och alla när kameran har hoppat. */
  uppdatera(kamera: Camera): void
  /** Visar allt igen: görs innan materialen byggs och innan något annat rör lagren. */
  visa(): void
}

export function skapaSkymd(delar: { id: string; del: { grupp: Object3D } }[]): Skymd {
  const oga = new Vector3(), mitt = tillVarld(6, 0, 2), o: Punkt = [0, 0, 0]
  const smatt: { m: Object3D; mask: number; c: Vector3; r: number }[] = []
  const enheter = ENHETER.map(({ delar: namn, punkter }) => {
    const nat: { m: Object3D; mask: number }[] = []
    for (const { id, del } of delar) if (namn.includes(id)) del.grupp.traverse((m) => {
      if (!(m as Mesh).isMesh || !m.frustumCulled || m.userData.alltid) return
      const g = (m as Mesh).geometry
      if (!g.boundingSphere) g.computeBoundingSphere()
      m.updateWorldMatrix(true, false)
      const r = g.boundingSphere!.radius * m.matrixWorld.getMaxScaleOnAxis() // bilarnas nät är packade och skalas upp av matrisen
      if (r < 1.1 && !(m as InstancedMesh).isInstancedMesh) { smatt.push({ m, mask: m.layers.mask, c: g.boundingSphere!.center.clone().applyMatrix4(m.matrixWorld), r }) } else nat.push({ m, mask: m.layers.mask })
    })
    return { nat, punkter, gomd: false, tom: 0, forst: 0 }
  })
  type Enhet = (typeof enheter)[number]
  const satt = (e: Enhet, gomd: boolean) => { if (e.gomd === gomd) return; e.gomd = gomd; for (const n of e.nat) n.m.layers.mask = gomd ? 1 << SKUGGLAGER : n.mask }
  /** Från ögat och en och en halv meter åt vardera sidan, så att inget dyker upp mitt i ett steg. Den punkt som syntes senast provas först. */
  const syns = (e: Enhet) => {
    const dx = mitt.x - oga.x, dz = mitt.z - oga.z, l = Math.hypot(dx, dz), n = e.punkter.length
    for (let k = 0; k < n; k++) for (const s of [0, -1.5, 1.5]) {
      const i = (e.forst + k) % n
      o[0] = oga.x + (dz / l) * s; o[1] = oga.y; o[2] = oga.z - (dx / l) * s
      if (!skyms(o, e.punkter[i])) { e.forst = i; return true }
    }
    return false
  }
  let tur = 0
  const forra = new Vector3(1e6, 0, 0)
  return {
    uppdatera(kamera) {
      kamera.getWorldPosition(oga)
      for (const q of smatt) q.m.layers.mask = q.c.distanceTo(oga) * 0.0065 > q.r ? 1 << SKUGGLAGER : q.mask
      // Uppifrån och på nära håll syns alltid något
      if (oga.y > 9 || Math.hypot(oga.x - mitt.x, oga.z - mitt.z) < 45) { for (const e of enheter) { e.tom = 0; satt(e, false) } return }
      // Efter ett hopp (en ny plats, en länk till ett hus) räknas allt på en gång
      const hopp = forra.distanceTo(oga) > 5
      forra.copy(oga)
      if (hopp) { for (const e of enheter) { e.tom = 0; satt(e, !syns(e)) } return }
      const e = enheter[tur++ % enheter.length]
      if (syns(e)) { e.tom = 0; satt(e, false) } else if (++e.tom > 3) satt(e, true)
    },
    visa() { forra.set(1e6, 0, 0); for (const q of smatt) q.m.layers.mask = q.mask; for (const e of enheter) { e.tom = 0; satt(e, false) } } // nästa bild räknar allt på en gång
  }
}
