// Granarna i trädgårdarna, den stora på triangeln och kransarnas granris. Lampornas ljus räknas ut en gång per kvist, så att alla granar delar ett material och två ritanrop.
import { Matrix4, Vector3 } from 'three/webgpu'
import { barrMaterial, type Kort } from '../../jul/barr'
import { Bygge, kortnat, v3 } from '../../jul/bygge'
import { byggGran, spiral, type GranVal } from '../../jul/gran'
import { sladd, SKEN } from '../../jul/lampor'
import { granbotten, type Skenytor } from '../../jul/sken'
import { T } from '../../mark/brus'
import { uNatt } from '../../miljo'
import type { Kvalitet } from '../../typer'
import { BROKIG, type Kulor, type Ljus } from './lampor'
import { Narmast, type Enhet } from './urval'

export interface Gran { x: number; y: number; z: number; hojd: number; radie: number; brokig?: boolean; /** Ljusstyrka, 1 = vanlig. */ styrka?: number }
/** Stammen för sig: de tunna grenarna syns bara på nära håll, och ligger där bland det fina. */
class Stam extends Bygge { constructor(rnd: () => number, fin: number, private tunn?: Bygge) { super(rnd, fin) } override ror(...a: Parameters<Bygge['ror']>) { if (a[2] > 3) super.ror(...a); else this.tunn?.ror(...a) } }

const NAMN = ['iA', 'iB', 'iC', 'iD', 'iE']

export class Barr {
  private flik: Enhet[] = []; private enkel: Enhet[] = []
  antal = 0
  constructor(private kval: Kvalitet, private rnd: () => number) {}

  /** Kvistar som hör ihop, lysta av lamporna runt om. racker = hur långt varje lampa når, styrka = hur starkt. */
  lagg(kort: Kort[], lampor: { p: Vector3; styrka: number }[], racker: number, styrka: number, nara: number, mitt: Vector3) {
    const rader: [number[], number[]] = [[], []], ordning = kort.map((k) => ({ k, o: this.rnd() })).sort((a, b) => a.o - b.o)
    for (const { k } of ordning) {
      const x = k.p[0] + k.d[0] * k.l * 0.55, y = k.p[1] + k.d[1] * k.l * 0.55, z = k.p[2] + k.d[2] * k.l * 0.55
      let e = 0, a = 0, b = 0, c = 0
      for (const l of lampor) {
        const dx = l.p.x - x, dy = l.p.y - y, dz = l.p.z - z, d2 = dx * dx + dy * dy + dz * dz, f = 1 - d2 / (racker * racker)
        if (f <= 0) continue
        const g = (l.styrka * styrka * f * f) / (d2 + nara * nara), q = g / Math.sqrt(d2 + 1e-4)
        e += g; a += dx * q; b += dy * q; c += dz * q
      }
      const q = e || 1
      rader[k.slag < 3 ? 0 : 1].push(...k.p, k.l, ...k.d, k.boj, ...k.n, k.slag + Math.min(0.99, Math.max(0, k.ton - 0.5)), k.ljus, k.sno, ...k.ut, a / q, b / q, c / q, Math.min(e, 3.2))
    }
    const r = kort.reduce((m, k) => Math.max(m, Math.hypot(k.p[0] - mitt.x, k.p[1] - mitt.y, k.p[2] - mitt.z) + k.l), 0)
    this.flik.push({ p: mitt, r, rader: new Float32Array(rader[0]) }); this.enkel.push({ p: mitt, r, rader: new Float32Array(rader[1]) }); this.antal += kort.length
  }

  /** De två näten, som fylls på ju närmare kameran kommer. */
  nat(): Narmast[] {
    const m = barrMaterial(null), E = T.varying(T.attribute('iE', 'vec4')), lag = this.kval === 'lag', hog = this.kval === 'hog'
    m.emissiveNode = (m.colorNode as never as { rgb: unknown } & Record<string, never>).rgb as never
    m.emissiveNode = T.vec3(...SKEN).mul(m.emissiveNode).mul(E.w).mul(T.dot(T.normalView, T.transformNormalToView(E.xyz)).mul(0.5).add(0.5)).mul(uNatt)
    const andel = (d: number) => Math.min(1, Math.max(lag ? 0.16 : 0.3, (lag ? 9 : hog ? 24 : 16) / Math.max(d - 3, 1)))
    return [new Narmast(kortnat(lag ? 1 : 2, 2), NAMN, m, this.flik, lag ? 1100 : hog ? 2900 : 1500, andel), new Narmast(kortnat(hog ? 2 : 1, 1), NAMN, m, this.enkel, lag ? 3300 : hog ? 6600 : 3600, andel)]
  }
}

/** Bygger en gran med slinga. Ger toppens läge. */
export async function skapaGran(o: Gran, ut: { barr: Barr; ved: Bygge; fin: Bygge; kuddar: Matrix4[]; lampor: Ljus[]; sken: Skenytor }, mark: (x: number, z: number) => number, rnd: () => number, kval: Kvalitet, paus: () => Promise<void>, bottenstyrka = 1) {
  const stor = o.hojd > 5, lag = kval === 'lag', f = o.hojd / 2.6, glest = { lag: stor ? 1.75 : 1.9, mellan: 1.3, hog: 1.05 }[kval], tunn = new Bygge(rnd, stor ? 0.8 : 0.6), ved = new Stam(rnd, 0.6, lag ? undefined : tunn), M = new Matrix4().makeTranslation(o.x, o.y, o.z)
  const val: GranVal = { x: 0, z: 0, hojd: o.hojd, radie: o.radie, varv: (stor ? 0.44 : 0.2 * Math.max(0.9, f)) * (lag ? 1.25 : 1), grenar: (stor ? 11 : 9) - (lag ? 3 : 0), tathet: (stor ? 0.15 : 0.088 * Math.max(0.85, f)) * glest, flik: (stor ? 0.6 : 0.4 * Math.max(0.8, f)) * (lag ? 1.18 : 1), lampavstand: (stor ? 0.5 : 0.2 * Math.max(0.85, f)) * (lag ? 1.25 : 1), golv: 0.02, gallra: stor ? 0.18 : 0.13 }
  await paus()
  const g = byggGran(val, rnd, ved), r = stor ? 0.021 : 0.0085, flytta = (p: Vector3) => p.applyMatrix4(M)
  await paus()
  const punkter = spiral(g.lampor, g.topp, o.hojd / (stor ? 18 : 14)), ut0 = ut.lampor.length
  punkter.forEach((a, k) => {
    const farg: Kulor | undefined = o.brokig ? BROKIG[k % 5] : undefined
    ut.lampor.push({ p: flytta(a.p.clone()), d: a.ut.clone().multiplyScalar(0.5).add(v3((rnd() - 0.5) * 0.7, rnd() * 1.2 - 0.25, (rnd() - 0.5) * 0.7)).normalize(), r, l: r * 2.7, styrka: (0.8 + rnd() * 0.4) * (o.styrka ?? 1), farg, sockel: 0, glod: stor ? 0.24 : 0.085, takt: k % 6 === 0 ? 2 : 0 })
  })
  const lampor = ut.lampor.slice(ut0)
  if (!lag) for (let k = 1; k < punkter.length; k++) if (punkter[k].p.distanceTo(punkter[k - 1].p) < val.lampavstand * 3.2) tunn.ror(sladd(punkter[k - 1].p, punkter[k].p, 0.03, 2), stor ? 0.004 : 0.0022, 3, { farg: 0x101312, grov: 0.55 })
  const topp = flytta(g.topp.clone()), kallor = stor ? [...lampor, { p: topp.clone().add(v3(0, 0.3, 0)), styrka: 12 }] : lampor, mal = o.brokig ? 0.55 : 1
  for (const k of g.kort) { k.sno *= 0.78; k.p[0] += o.x; k.p[1] += o.y; k.p[2] += o.z }
  await paus()
  ut.barr.lagg(g.kort, kallor, stor ? 1.5 : 0.75, (stor ? 0.034 : 0.0062) * mal, stor ? 0.14 : 0.06, v3(o.x, o.y + o.hojd * 0.4, o.z))
  await paus()
  const tak = lag ? (stor ? 90 : 26) : kval === 'hog' ? (stor ? 420 : 85) : stor ? 240 : 70, steg = Math.max(1, g.kuddar.length / tak)
  for (let k = 0; k < g.kuddar.length; k += steg) ut.kuddar.push(g.kuddar[Math.floor(k)].premultiply(M))
  lampor.forEach((l, k) => { if (!lag || k % 3 === 0) ut.sken.kort(l.p, (stor ? 0.42 : 0.16) * (lag ? 1.4 : 1), stor ? 0.3 : 0.1, (stor ? 1.3 : 1.2) * mal, l.d) })
  granbotten(ut.sken, kallor, o.x, o.z, o.radie, (a, c) => mark(a, c) + (lag ? 0.045 : kval === 'mellan' ? 0.025 : 0.01) * (stor ? 2 : 1), stor ? 7.5 : 1.9 * Math.max(1, f), (stor ? 5 : 1.5) * bottenstyrka * mal, lag ? (stor ? [9, 24] : [5, 12]) : stor ? [13, 32] : [6, 14])
  for (const [a, b] of [[ved, ut.ved], [tunn, ut.fin]] as const) if (a.trianglar) b.lagg(a.geometri(), M, { farg: 0x4a3a2d, grov: 0.95 })
  return topp
}
