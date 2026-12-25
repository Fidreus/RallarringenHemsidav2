/**
 * Slöjan mellan stråna. Där gräset är långt ligger den en bit upp, tät och mörk, så att det syns att mattan är tjock och tar slut i en kant.
 * Där det är klippt ligger den på marken, nästan genomskinlig: bara ljusa och mörka ränder och en skugga längs kanten mot det långa. Där syns gräsmattans
 * egen yta (gata/mark), så att den klippta delen har samma struktur och ton som gräset runt om.
 */
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardNodeMaterial } from 'three/webgpu'
import { hojd, lutning } from '../../gata/hojd'
import { T, brus, markTextur, type Nod } from '../../mark/brus'
import type { Kvalitet } from '../../typer'
import { ur12 } from '../vagar'
import { solen, type Grasnod } from './grasnod'
import { RAMEN } from './grasrutor'

/** Rutans sida i nätet, så mycket över marken det ligger, och så mycket till där gräset är långt. */
const STEG: Record<Kvalitet, number> = { lag: 0.42, mellan: 0.26, hog: 0.2 }, UPP = 0.012, TJOCK = 0.024

/** `yta` = meter in från gräsets kant (grasyta.ts). */
export function skapaMatta(kval: Kvalitet, nod: Grasnod, yta: (X: number, Z: number) => number) {
  const p: number[] = [], n: number[] = [], inne: number[] = [], i: number[] = [], nx = Math.ceil((RAMEN.x1 - RAMEN.x0) / STEG[kval]), nz = Math.ceil((RAMEN.z1 - RAMEN.z0) / STEG[kval])
  for (let b = 0; b <= nz; b++) for (let a = 0; a <= nx; a++) {
    const X = RAMEN.x0 + ((RAMEN.x1 - RAMEN.x0) * a) / nx, Z = RAMEN.z0 + ((RAMEN.z1 - RAMEN.z0) * b) / nz, [x, z] = ur12(X, Z), [lx, lz] = lutning(x, z), l = Math.hypot(lx, 1, lz)
    p.push(x, hojd(x, z) + UPP, z); n.push(-lx / l, 1 / l, -lz / l); inne.push(yta(X, Z))
  }
  for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) { const q = b * (nx + 1) + a, r = q + nx + 1; if (Math.max(inne[q], inne[q + 1], inne[r], inne[r + 1]) > -0.05) i.push(q, r, q + 1, q + 1, r, r + 1) }
  const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new Float32BufferAttribute(n, 3)); geo.setAttribute('inne', new Float32BufferAttribute(inne, 1)); geo.setIndex(i)

  const m = new MeshStandardNodeMaterial({ metalness: 0, roughness: 0.95, transparent: true, depthWrite: false }), uSyn = T.uniform(1), pos: Nod = T.positionWorld, q = pos.xz, g = nod.las(q), pg: Nod = T.positionGeometry, vInne = T.attribute('inne', 'float'), hog = nod.las(pg.xz, true).kort.oneMinus().mul(T.smoothstep(0.02, 0.2, vInne))
  m.positionNode = pg.add(T.vec3(0, hog.mul(TJOCK).mul(brus(pg.xz, 1.9).level(0).z.mul(0.7).add(0.65)), 0))
  const K = g.kort, L = K.oneMinus().toVar()
  // Långt: djupt och mörkt mellan stråna, i tuvor. Klippt: en ljus eller mörk ton över marken
  const LJUS = kval === 'lag' ? 1.25 : 1 // färre strån ovanpå
  const b1 = brus(q, 0.62).toVar(), b2 = brus(q, 3.1), tuv = b1.z.mul(0.5).add(b2.z.mul(0.5)), stra = T.texture(markTextur('gras').f, q.div(1.05)).g, langt = T.mix(T.vec3(0.016, 0.043, 0.005), T.vec3(0.044, 0.093, 0.01), tuv).mul(stra.mul(1.9).add(0.05)).mul(b2.x.mul(0.4).add(0.8).mul(LJUS))
  const s = nod.rand(g.rikt, pos.sub(T.cameraPosition)).toVar(), ton = T.mix(T.vec3(0.016, 0.044, 0.008), T.vec3(0.2, 0.3, 0.075), T.step(0, s)).mul(stra.mul(2).add(0.28)), aR = s.abs().mul(K).mul(T.mix(0.42, 0.3, T.step(0, s))), aL = L.mul(0.9)
  // Det långa gräset skuggar en remsa av det klippta, på den sida som är bort från solen
  const l = solen.x / solen.y, lz = solen.z / solen.y, bort = nod.las(q.add(T.vec2(l * 0.07, lz * 0.07))).kort, aS = K.sub(bort).max(0).mul(0.5)
  const a1 = aL.oneMinus(), a2 = aR.oneMinus(), a3 = aS.oneMinus(), a = a1.mul(a2).mul(a3).oneMinus().toVar()
  m.colorNode = langt.mul(aL).mul(a2).mul(a3).add(ton.mul(aR).mul(a3)).div(a.max(0.001))
  m.opacityNode = a.mul(T.smoothstep(0, 0.09, vInne.add(b1.y.sub(0.5).mul(0.05)))).mul(uSyn)
  m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4
  const mesh = new Mesh(geo, m); mesh.name = 'liv klippmatta'; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true
  return { mesh, syn(v: number) { uSyn.value = v; mesh.visible = v > 0.01 }, kasta() { geo.dispose(); m.dispose() } }
}
