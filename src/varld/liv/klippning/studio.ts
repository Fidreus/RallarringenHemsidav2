/**
 * studio.html?modul=liv/klippning&lage=dag   Barnet på 12 och klipparen, utan gräset och regin. Kameran i världens mått, figurerna står i en rad längs x runt origo.
 * visa = alla (var hållning för sig), klipp, bak, hang, vand, ga, spring, jubla, vinka, sitt, sta: en rad med rörelsens faser bredvid varandra. over = från klippningen till vinkningen.
 * antal=, avst=, per= (sekunder mellan två i raden), t= (sekunder längre fram), vrid=grader, lut= (markens lutning längs x, meter per meter), gles=1 (de former som används långt bort), levande=1 (rör sig).
 */
import { Group, Mesh, MeshStandardNodeMaterial, PlaneGeometry, Vector3 } from 'three/webgpu'
import { tillHus66 } from '../../plats'
import type { Del, Sammanhang, StudioScen } from '../../typer'
import type { Hallning, Rorelse } from '../typer'
import { skapaBarn } from './barn'
import { skapaKlippare } from './klippare'
import { BAKOM, KLIPPARE, nyKlippning, type Klippning } from './matt'

/** En bit av en påhittad runda: sekunder, fart, svängens fart, nosen upp, hållning, hur hårt händerna håller. */
type Bit = readonly [sek: number, fart: number, svang: number, tipp: number, hallning: Hallning, haller: number]
const mot = (a: number, b: number, steg: number) => a + Math.max(-steg, Math.min(steg, b - a))
/** Kör klipparen och barnet genom bitarna, ungefär som regin gör. */
class Runda {
  readonly k: Klippning = Object.assign(nyKlippning(), { syns: true, gar: 1 }); readonly r: Rorelse = { fart: 0, svang: 0, hallning: 'klipp', blick: [0, 0] }
  readonly v = { x: 0, y: 0, z: -BAKOM, yaw: 0 }
  tid = 0; private sne = 0
  constructor(readonly bitar: readonly Bit[], readonly mark: (x: number, z: number) => number = () => 0, x = 0, z = 0, yaw = 0) {
    Object.assign(this.k, { x, z, yaw }); Object.assign(this.v, { x: x - Math.sin(yaw) * BAKOM, z: z - Math.cos(yaw) * BAKOM, yaw }); this.k.haller = bitar[0][5]; this.r.hallning = bitar[0][4]; this.stall()
  }
  private bit() { let t = this.tid; for (const b of this.bitar) { if (t < b[0]) return b; t -= b[0] } return this.bitar[this.bitar.length - 1] }
  private stall() {
    const { k, mark } = this, s = Math.sin(k.yaw), c = Math.cos(k.yaw), e = 0.3
    k.y = mark(k.x, k.z); k.nick = Math.atan((mark(k.x - s * e, k.z - c * e) - mark(k.x + s * e, k.z + c * e)) / (2 * e)); k.rull = Math.atan((mark(k.x + c * e, k.z - s * e) - mark(k.x - c * e, k.z + s * e)) / (2 * e))
  }
  steg(dt: number) {
    const [, fart, svang, tipp, hallning, haller] = this.bit(), { k, r, v } = this, b = KLIPPARE.bakhjul
    this.tid += dt; r.hallning = hallning
    r.fart = mot(r.fart, fart, dt * 0.95); r.svang = mot(r.svang, svang, dt * 3); k.haller = mot(k.haller, haller, dt * 2.5); k.tipp = mot(k.tipp, tipp, dt * 0.6)
    if (hallning === 'klipp') {
      // Vänder på bakhjulen, inte på kniven
      const x = k.x + Math.sin(k.yaw) * b, z = k.z + Math.cos(k.yaw) * b
      k.yaw += r.svang * dt; k.fart = r.fart; k.x = x - Math.sin(k.yaw) * b + Math.sin(k.yaw) * r.fart * dt; k.z = z - Math.cos(k.yaw) * b + Math.cos(k.yaw) * r.fart * dt
      this.sne += (-r.svang * 0.34 - this.sne) * Math.min(1, dt * 5)
      const g = b + (KLIPPARE.styre.z - b) * Math.cos(k.tipp) - Math.sin(k.tipp), a = k.yaw - this.sne, l = BAKOM + KLIPPARE.styre.z - 0.3 * k.tipp
      v.x = k.x + Math.sin(k.yaw) * g - Math.sin(a) * l; v.z = k.z + Math.cos(k.yaw) * g - Math.cos(a) * l; v.yaw = a
    } else { k.fart = 0; v.yaw += r.svang * dt; v.x += Math.sin(v.yaw) * r.fart * dt; v.z += Math.cos(v.yaw) * r.fart * dt }
    this.stall(); v.y = this.mark(v.x, v.z)
  }
}
/** visa -> bitarna, när den första i raden är, sekunder mellan två, och så långt isär de står. */
const VISA: Record<string, readonly [Bit[], number, number, number]> = {
  klipp: [[[60, 0.71, 0, 0, 'klipp', 1]], 4, 0.09, 1.1], bak: [[[60, -0.52, 0, 0, 'klipp', 1]], 4, 0.1, 1.1], hang: [[[60, 0, 0, 0.17, 'klipp', 1]], 3, 0.17, 1.1],
  vand: [[[1, 0.71, 0, 0, 'klipp', 1], [3.2, 0, 1.02, 0.17, 'klipp', 1], [9, 0.71, 0, 0, 'klipp', 1]], 0.9, 0.42, 2.9], over: [[[2, 0, 0, 0, 'klipp', 1], [9, 0, 0, 0, 'vinka', 0]], 2, 0.1, 1],
  ga: [[[60, 0.8, 0, 0, 'ga', 0]], 3, 0.085, 0.7], spring: [[[60, 2, 0, 0, 'spring', 0]], 4, 0.055, 0.9], jubla: [[[60, 0, 0, 0, 'jubla', 0]], 3, 0.0775, 0.8], vinka: [[[60, 0, 0, 0, 'vinka', 0]], 3, 0.11, 0.8], sitt: [[[60, 0, 0, 0, 'sitt', 0]], 3, 0.6, 0.8], sta: [[[60, 0, 0, 0, 'sta', 0]], 3, 0.6, 0.7]
}

export default (ctx: Sammanhang): StudioScen => {
  const q = new URLSearchParams(location.search), allt = new Group(), fler: Del[] = [], tal = (n: string, a: number) => (q.has(n) ? Number(q.get(n)) : a), visa = q.get('visa') ?? 'alla', lut = tal('lut', 0), mark = (x: number) => x * lut
  const gras = new MeshStandardNodeMaterial({ color: 0x3f6b22, roughness: 0.95 }), avstand = q.has('gles') ? 60 : 2
  const en = (x: number, z: number, slag: string, T: number, levande: boolean) => {
    // Banan räknas först i förväg, så att den kan börja där den slutar rätt i raden
    const gir = (tal('vrid', 0) * Math.PI) / 180, s = Math.sin(gir), c = Math.cos(gir), P = new Runda(VISA[slag][0])
    for (let t = 0; t < T; t += 1 / 60) P.steg(1 / 60)
    const ox = slag === 'vand' ? 0 : P.v.x, oz = slag === 'vand' ? 0 : P.v.z, R = new Runda(VISA[slag][0], mark, x - ox * c - oz * s, z - oz * c + ox * s, gir)
    const t0 = performance.now(), b = skapaBarn(ctx, () => R.k, mark), ms = performance.now() - t0, m = slag in { klipp: 1, bak: 1, hang: 1, vand: 1, over: 1 } ? skapaKlippare(ctx) : null
    if (!allt.children.length) console.info(`barnet: byggt på ${Math.round(ms)} ms, ${(b.nat.nara.index!.count / 3) | 0} trianglar nära och ${(b.nat.fjarran.index!.count / 3) | 0} långt bort`)
    const fram = (dt: number) => { R.steg(dt); b.grupp.position.set(R.v.x, R.v.y, R.v.z); b.grupp.rotation.y = R.v.yaw; b.uppdatera(dt, R.r, avstand); m?.uppdatera(dt, R.k, avstand) }
    allt.add(b.grupp); if (m) allt.add(m.grupp)
    let klar = false
    fler.push({ grupp: new Group(), uppdatera(dt) { if (levande) fram(dt); else if (!klar) { klar = true; for (let t = 0; t < T; t += 1 / 60) fram(1 / 60) } }, kasta() { b.kasta(); m?.kasta() } })
  }
  const slag = visa === 'alla' ? ['sta', 'ga', 'spring', 'klipp', 'hang', 'vinka', 'jubla', 'sitt'] : visa.split(','), levande = q.has('levande')
  if (visa === 'alla') slag.forEach((s, i) => en((i - (slag.length - 1) / 2) * 0.95, 0, s, VISA[s][1] + tal('t', 0), levande))
  else slag.forEach((s, j) => { const [, start, per, avst] = VISA[s], n = tal('antal', 8); for (let i = 0; i < n; i++) en((i - (n - 1) / 2) * tal('avst', avst), -j * 6, s, start + i * tal('per', per) + tal('t', 0), levande) })
  const golv = new Mesh(new PlaneGeometry(60, 60), gras)
  golv.rotation.set(-Math.PI / 2, 0, Math.atan(lut), 'ZYX'); golv.receiveShadow = true
  allt.add(golv)
  return { del: [{ grupp: allt, kasta() {} }, ...fler], golv: false, kamera: [...tillHus66(new Vector3(0, 1.2, 5.8)).toArray(), ...tillHus66(new Vector3(0, 0.6, 0)).toArray(), 48] } // studion räknar den i husramen
}
