/**
 * Fönstrens ljus på snön utanför i djup natt. I skymningen syns det knappt, men mot en mörk tomt är det en varm fläck under varje tänt fönster.
 * Fönstren letas upp i husens egna glas (grannar/material.ts), så att det bara lyser utanför dem som är tända. Ett enda ritanrop.
 */
import { Vector3, type BufferAttribute, type Mesh, type MeshBasicNodeMaterial, type Node, type Object3D } from 'three/webgpu'
import { avstGatan } from '../gata/mark/former'
import { OPPNINGAR66, oppningsMatris } from '../hus/matt'
import { Skenytor } from '../jul/sken'
import { nivaVarld } from '../mark/hojd'
import { uMidnatt } from '../miljo'
import { tillVarld } from '../plats'

interface Fonster { mitt: Vector3; ut: Vector3; b: number; yta: number }
const GLAS = /^hus[AB]-glas$/, NARA = 45 // meter från gatans hus: längre bort syns det inte

/** Alla tända fönster på nedre våningen: rutorna i samma fönster har samma mått och slumptal. */
function tanda(scen: Object3D) {
  const ut = new Map<string, Fonster & { vikt: number }>(), P = [new Vector3(), new Vector3(), new Vector3()], n = new Vector3(), e = new Vector3()
  scen.traverse((o) => {
    if (!GLAS.test(o.name)) return
    const g = (o as Mesh).geometry, [p, nr, f, d] = ['position', 'normal', 'farg', 'data'].map((k) => g.getAttribute(k) as BufferAttribute), i = g.index!
    for (let k = 0; k < i.count; k += 3) {
      const v = [i.getX(k), i.getX(k + 1), i.getX(k + 2)], a = v[0], ljus = f.getX(a)
      if (ljus < 0.15 || d.getW(a) > 2.5) continue
      P.forEach((q, j) => q.fromBufferAttribute(p, v[j]).applyMatrix4(o.matrixWorld))
      n.fromBufferAttribute(nr, a)
      const yta = e.subVectors(P[1], P[0]).cross(new Vector3().subVectors(P[2], P[0])).length() / 2, id = [d.getX(a), d.getY(a), d.getZ(a) * 1e4, n.x * 9, n.z * 9].map((x) => Math.round(x * 100)).join()
      let q = ut.get(id)
      if (!q) ut.set(id, (q = { mitt: new Vector3(), ut: n.clone().setY(0).normalize(), b: d.getX(a), yta: 0, vikt: 0 }))
      for (const h of P) q.mitt.addScaledVector(h, yta / 3)
      q.vikt += yta; q.yta += yta * ljus
    }
  })
  const alla: Fonster[] = [...ut.values()].filter((q) => { q.mitt.divideScalar(q.vikt || 1); return q.yta > 0.12 && q.mitt.y - nivaVarld(q.mitt.x, q.mitt.z) < 2.6 && avstGatan(q.mitt.x, q.mitt.z) < NARA })
  // Rummen i nr 66 är riktiga, så där finns inga sådana rutor
  for (const o of OPPNINGAR66) if (['kok', 'kontor', 'bak-1', 'bak-dorr'].includes(o.id)) {
    const M = oppningsMatris(o), bort = (z: number) => { const q = new Vector3(0, o.h / 2, z).applyMatrix4(M); return tillVarld(q.x, q.y, q.z) }, mitt = bort(0)
    alla.push({ mitt, ut: bort(1).sub(mitt), b: o.b, yta: o.b * o.h * 0.6 })
  }
  return alla
}

export function skapaFonsterljus(scen: Object3D) {
  const sken = new Skenytor(), LANGT = 5.5
  for (const { mitt, ut, b, yta } of tanda(scen)) {
    if (yta < 0.45) continue // ett litet eller dämpat fönster syns inte på snön
    sken.yta(5, 4, (u, v) => {
      const d = 0.1 + u ** 1.4 * LANGT, x = (0.5 - v) * (b + 1 + d * 1.9), X = mitt.x + ut.x * d + ut.z * x, Z = mitt.z + ut.z * d - ut.x * x, y = nivaVarld(X, Z) + 0.05 + 0.2 * Math.min(1, d / 1.2) // strax över snön, som är tunn intill väggen
      const t = Math.min(1, (d - 0.1) / 0.9), h = Math.max(0.6, mitt.y - y), xk = Math.max(0, Math.abs(x) - b * 0.35), r2 = h * h + d * d + xk * xk // rutan är bred: rakt framför den avtar det inte åt sidan
      return { p: new Vector3(X, y, Z), e: Math.min(4, (4.8 * yta * h * d * t * t) / (r2 * r2)) * (1 - u ** 3) * (1 - (2 * v - 1) ** 4) }
    })
  }
  const o = sken.mesh(), m = o.material as MeshBasicNodeMaterial, fram = o.geometry.getAttribute('kort') as BufferAttribute
  for (let i = 0; i < fram.count; i++) fram.setZ(i, 0.6) // en bit mot kameran, så att en rabatt eller snövall som sticker upp också blir belyst
  m.colorNode = (m.colorNode as Node<'vec3'>).mul(uMidnatt)
  o.name = 'fonsterljus'
  return o
}
