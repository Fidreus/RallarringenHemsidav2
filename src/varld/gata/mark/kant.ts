/** Kantsten i betong mot gatan: en meter långa stenar, några centimeter höga vid gräset och nedsänkta vid uppfarterna. Riktig geometri längs asfaltens avlästa kant. */
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardNodeMaterial } from 'three/webgpu'
import { medSno, uSno } from '../../miljo'
import { T, brus, lut, markTextur, type Nod } from '../../mark/brus'
import type { Kvalitet } from '../../typer'
import { F, KANTSTEN, avstRekt, klamp, mjuk, tillRam, type Karta } from './former'
import { hojdRam } from './nat'

const BRED = 0.12, NER = 0.05
/** Snittet från gatan och bakåt: [ut från asfalten, höjd i delar av h, normal ut, normal upp]. */
const SNITT: [number, number, number, number][] = [[0, -1, -1, 0], [0.004, 0.8, -1, 0.15], [0.018, 1, -0.35, 0.94], [BRED - 0.01, 1, 0.2, 0.98], [BRED, 0.85, 1, 0.2], [BRED, -1, 1, 0]]

export function skapaKantsten(k: Karta, kval: Kvalitet): Mesh {
  const pos: number[] = [], nor: number[] = [], bag: number[] = [], idx: number[] = [], dl = kval === 'hog' ? 0.25 : 0.5
  for (const { linje, h } of KANTSTEN) {
    const p = linje.map((q) => tillRam(q[0], q[1])), punkter: [number, number][] = []
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / dl)), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l
      for (let s = i === 1 ? 0 : 1; s <= n; s++) {
        const x = a[0] + ((b[0] - a[0]) * s) / n, z = a[1] + ((b[1] - a[1]) * s) / n
        // Flytta punkten till asfaltens kant, vinkelrätt mot linjen
        let bast = 0, minst = 1e9
        for (let o = -1; o <= 1; o += 0.05) { const d = Math.abs(k.prov(F.asfalt, x + nx * o, z + nz * o)) + Math.abs(o) * 0.02; if (d < minst) { minst = d; bast = o } }
        if (minst < 0.12) punkter.push([x + nx * bast, z + nz * bast])
      }
    }
    for (let v = 0; v < 3; v++) for (let i = 1; i < punkter.length - 1; i++) for (let q = 0; q < 2; q++) punkter[i][q] = punkter[i][q] * 0.5 + (punkter[i - 1][q] + punkter[i + 1][q]) * 0.25
    let s = 0, forra = -1
    for (let i = 0; i < punkter.length; i++) {
      const [x, z] = punkter[i], a = punkter[Math.max(0, i - 1)], b = punkter[Math.min(punkter.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      if (i) s += Math.hypot(x - punkter[i - 1][0], z - punkter[i - 1][1])
      if (avstRekt(x, z, k.hal) < 0.15 || (i && Math.hypot(x - punkter[i - 1][0], z - punkter[i - 1][1]) > 2)) { forra = -1; if (avstRekt(x, z, k.hal) < 0.15) continue }
      let ux = -(b[1] - a[1]) / l, uz = (b[0] - a[0]) / l
      if (k.prov(F.asfalt, x + ux * 0.4, z + uz * 0.4) > k.prov(F.asfalt, x - ux * 0.4, z - uz * 0.4)) { ux = -ux; uz = -uz }
      // Nedsänkt där uppfarten går ut
      const upp = Math.max(k.prov(F.marksten, x + ux * 0.6, z + uz * 0.6), k.prov(F.asfalt, x + ux * 0.9, z + uz * 0.9)), H = h + (0.012 - h) * mjuk(-0.7, 0.1, upp), slut = Math.min(1, i / 2, (punkter.length - 1 - i) / 2), y = hojdRam(x, z), rad = pos.length / 3
      for (const [o, v, n, m] of SNITT) { pos.push(x + ux * (o - 0.01), y + (v < 0 ? -NER : H * v * (0.25 + 0.75 * slut)), z + uz * (o - 0.01)); const q = Math.hypot(n, m); nor.push((ux * n) / q, m / q, (uz * n) / q); bag.push(s, klamp(o / BRED)) }
      if (forra >= 0) for (let q = 0; q + 1 < SNITT.length; q++) idx.push(forra + q, rad + q, forra + q + 1, forra + q + 1, rad + q, rad + q + 1)
      forra = rad
    }
  }
  // Varvet beror på vilken sida gatan ligger: vänd trianglar som pekar in i stenen
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], u = [0, 1, 2].map((q) => pos[b + q] - pos[a + q]), v = [0, 1, 2].map((q) => pos[c + q] - pos[a + q]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    if (n[0] * nor[a] + n[1] * nor[a + 1] + n[2] * nor[a + 2] < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); geo.setAttribute('bag', new BufferAttribute(new Float32Array(bag), 2)); geo.setIndex(idx)
  geo.computeBoundingSphere()
  const m = new MeshStandardNodeMaterial({ metalness: 0 }), p: Nod = T.positionGeometry.xz, g: Nod = T.attribute('bag', 'vec2'), bt = markTextur('betong'), sten = T.floor(g.x), fog = T.smoothstep(0.012, 0.004, T.fract(g.x).sub(0.5).abs().sub(0.5).abs()), ton = T.hash(sten.add(71)), b = brus(p, 0.8), c = brus(p, 0.21)
  const f: Nod = T.vec3(0.34, 0.33, 0.305).mul(ton.mul(0.2).add(0.86)).mul(T.texture(bt.f, T.vec2(g.x, g.y.mul(0.12)).div(0.7)).r.sub(0.5).mul(1.1).add(1)).mul(b.y.mul(0.35).add(0.78)).toVar()
  m.colorNode = T.mix(T.mix(f, T.vec3(0.075, 0.075, 0.045), T.smoothstep(0.5, 0.78, c.y.mul(0.4).add(b.x.mul(0.6))).mul(0.5)), T.vec3(0.05, 0.045, 0.035), fog.mul(0.85)).mul(T.mix(1, 0.6, T.smoothstep(0, 0.3, uSno)))
  m.roughnessNode = T.float(0.88)
  m.normalNode = T.transformNormalToView(T.normalize(T.normalGeometry.add(T.vec3(lut(T.texture(bt.n, p.div(0.5)), 0.5).x, 0, lut(T.texture(bt.n, p.div(0.5)), 0.5).y))))
  medSno(m)
  const o = new Mesh(geo, m)
  o.receiveShadow = true
  return o
}
