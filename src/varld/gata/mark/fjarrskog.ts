/**
 * Skogen som tar vid där husen slutar, ut till där himlens landskap fortsätter (ljus/himmel.ts). Ett sammanhängande krontak i ett enda nät döljer
 * vägar, parkeringar och grunder som inte har några hus, och kort med enskilda träd sticker upp ur det. Två ritanrop. Närmare gatan står skogen i gata/vaxter.
 */
import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardNodeMaterial, PlaneGeometry, type Texture } from 'three/webgpu'
import { SNOFARG, uSno } from '../../miljo'
import { T, brus, brusCpu, type Nod } from '../../mark/brus'
import { slump } from '../../slump'
import { textur } from '../../texturer'
import type { Kvalitet } from '../../typer'
import { mipniva, sattAlfa, uVinter } from '../../vaxter/kort'
import KORT from '../../vaxter/skogkort.json'
import { F, MITT, RACKVIDD, RADIE, avstGatan, avstVag, mjuk, urRam, type Karta } from './former'
import { hojdRam } from './nat'

type K = keyof typeof KORT
/** Sommar- och vinterbild per sort, och höjd i meter. */
const TRAD: Record<'gran' | 'tall' | 'bjork' | 'rund', { kort: [K, K][]; h: [number, number] }> = {
  gran: { kort: [['gran1', 'gran1'], ['gran2', 'gran2'], ['gran3', 'gran3']], h: [13, 21] }, tall: { kort: [['tall1', 'tall1'], ['tall2', 'tall2'], ['tall3', 'tall3']], h: [14, 20] },
  bjork: { kort: [['bjork1s1', 'bjork1v1'], ['bjork1s2', 'bjork1v2'], ['bjork2s1', 'bjork2v1']], h: [12, 18] }, rund: { kort: [['runds1', 'rundv1'], ['runds2', 'rundv2']], h: [10, 14] }
}
const SORT = 230 // hur stora områden som har samma slags skog, meter

export function skapaFjarrskog(k: Karta, kval: Kvalitet) {
  const grans = RACKVIDD[kval] + 14 // husen är en bit längre än till sin mitt
  /** Hårda ytor i kartan här omkring: en väg, en parkering eller en grund. */
  const hart = (X: number, Z: number) => [F.asfalt, F.marksten, F.grus].some((f) => [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]].some(([a, b]) => k.prov(f, X + a, Z + b) > -1.2))
  /** 0 = öppet, 1 = tät skog. Vägarna löper en bit in i skogen, och här och där ligger en äng. */
  const skog = (X: number, Z: number) => {
    const d = avstGatan(...urRam(X, Z)), kant = mjuk(grans, grans + 24, d + 26 * (brusCpu(0, X, Z, 150) - 0.5))
    if (!kant) return 0
    const fri = Math.max(mjuk(3, 9, avstVag(X, Z)), mjuk(130, 190, d)), ang = mjuk(0.63, 0.68, brusCpu(1, X, Z, 620)) * mjuk(RADIE - 50, RADIE - 80, Math.hypot(X - MITT[0], Z - MITT[1]))
    return kant * fri * (ang && !hart(X, Z) ? 1 - ang : 1)
  }

  // --- Krontaket ---
  const steg = kval === 'hog' ? 9 : 13, n = Math.floor(RADIE / steg), r = slump(4711), pos: number[] = [], idx: number[] = [], id = new Map<number, number>(), tat = new Map<number, number>()
  const nyckel = (i: number, j: number) => (j + n) * (2 * n + 1) + i + n, tathet = (i: number, j: number) => { const q = nyckel(i, j); let v = tat.get(q); if (v === undefined) tat.set(q, (v = skog(MITT[0] + i * steg, MITT[1] + j * steg))); return v }
  const horn = (i: number, j: number) => {
    const q = nyckel(i, j); let v = id.get(q)
    if (v === undefined) {
      const X = MITT[0] + (i + (r() - 0.5) * 0.5) * steg, Z = MITT[1] + (j + (r() - 0.5) * 0.5) * steg, t = mjuk(0.3, 1, tathet(i, j))
      id.set(q, (v = pos.length / 3)); pos.push(X, hojdRam(X, Z) - 0.4 + t * (6 + 4 * brusCpu(0, X, Z, 90) + 3 * r()), Z)
    }
    return v
  }
  for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) {
    if (Math.hypot(i + 0.5, j + 0.5) * steg > RADIE || tathet(i, j) + tathet(i + 1, j) + tathet(i, j + 1) + tathet(i + 1, j + 1) < 1.3) continue
    const a = horn(i, j), b = horn(i + 1, j), c = horn(i, j + 1), d = horn(i + 1, j + 1)
    if ((i + j) & 1) idx.push(a, c, b, b, c, d)
    else idx.push(a, c, d, a, d, b)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals()
  const m = new MeshStandardNodeMaterial({ roughness: 0.95 }), p: Nod = T.positionGeometry.xz, krona = brus(p, 104).toVar(), lut = (x: number, z: number) => krona.z.sub(brus(p.add(T.vec2(x, z)), 104).z)
  const lov = T.smoothstep(0.42, 0.6, brus(p, SORT).x.add(krona.w.sub(0.5).mul(0.3))), ljus = T.smoothstep(0.3, 0.95, krona.z.mul(0.85).add(brus(p, 31).z.mul(0.45))).toVar() // kronorna är ljusa, mellan dem är det mörkt
  const sommar = T.mix(T.vec3(0.026, 0.044, 0.018), T.vec3(0.062, 0.092, 0.024), lov).mul(ljus.mul(1.15).add(0.1)), vinter = T.mix(T.vec3(0.02, 0.028, 0.024), T.vec3(0.1, 0.09, 0.085), lov)
  const sno = T.mix(0.42, 0.55, lov).mul(T.smoothstep(0.1, 0.8, ljus)).mul(uSno)
  m.colorNode = T.mix(T.mix(sommar, vinter, uSno), T.color(SNOFARG), sno)
  m.normalNode = T.transformNormalToView(T.normalize(T.normalGeometry.add(T.vec3(lut(1.5, 0), 0, lut(0, 1.5)).mul(4))))
  const tak = new Mesh(g, m)
  tak.receiveShadow = false

  // --- Träden ---
  const avst = { lag: 11, mellan: 10, hog: 9 }[kval], N = Math.floor(RADIE / avst), P: number[] = [], C: number[] = [], V: number[] = [], L: number[] = []
  for (let j = -N; j <= N; j++) for (let i = -N; i <= N; i++) {
    const X = MITT[0] + (i + (j & 1) * 0.5 + (r() - 0.5) * 0.8) * avst, Z = MITT[1] + (j + (r() - 0.5) * 0.8) * avst, v = r(), s = r()
    if (Math.hypot(X - MITT[0], Z - MITT[1]) > RADIE - 8 || skog(X, Z) < 0.1) continue
    const lovskog = mjuk(0.42, 0.6, brusCpu(0, X, Z, SORT)), slag = TRAD[v < 0.12 + lovskog * 0.76 ? (s < 0.75 ? 'bjork' : 'rund') : s < 0.62 ? 'gran' : 'tall'], [so, vi] = slag.kort[Math.floor(r() * slag.kort.length)].map((q) => KORT[q]), w = urRam(X, Z), t = 0.72 + r() * 0.45
    P.push(w[0], hojdRam(X, Z) - 0.2, w[1], slag.h[0] + (slag.h[1] - slag.h[0]) * r())
    C.push(so.x, 1 - so.y - so.h, so.b, so.h); V.push(vi.x, 1 - vi.y - vi.h, vi.b, vi.h); L.push(t, (r() < 0.5 ? -1 : 1) * (0.9 + r() * 0.25))
  }
  const kort = new InstancedBufferGeometry(), bas = new PlaneGeometry(1, 1).translate(0, 0.5, 0)
  kort.setIndex(bas.index); for (const a of ['position', 'uv']) kort.setAttribute(a, bas.getAttribute(a))
  for (const [namn, d, s] of [['sP', P, 4], ['sC', C, 4], ['sV', V, 4], ['sL', L, 2]] as const) kort.setAttribute(namn, new InstancedBufferAttribute(new Float32Array(d), s))
  kort.instanceCount = L.length / 2
  const trad = new Mesh(kort, kortmaterial(kval))
  tak.frustumCulled = trad.frustumCulled = false
  return { tak, trad, antal: L.length / 2 }
}

/** Kort som vänder sig mot kameran, med bilderna från gata/vaxter/skog.ts men utan det som bara syns på nära håll. */
function kortmaterial(kval: Kvalitet) {
  const m = new MeshStandardNodeMaterial({ roughness: 0.9 }), A = (n: string, t: string): Nod => T.attribute(n, t), sP = A('sP', 'vec4'), sL = A('sL', 'vec2'), pg: Nod = T.positionGeometry
  const zd = T.normalize(T.cameraPosition.sub(sP.xyz).mul(T.vec3(1, 0, 1))), xd = T.normalize(T.cross(T.vec3(0, 1, 0), zd))
  m.positionNode = sP.xyz.add(xd.mul(pg.x.mul(sP.w).mul(0.5).mul(sL.y.abs()))).add(T.vec3(0, pg.y.mul(sP.w), 0))
  const sC = A('sC', 'vec4'), sV = A('sV', 'vec4'), cell = T.mix(sC, sV, uVinter), k = T.varying(cell.xy.add(T.uv().mul(cell.zw))), barr = T.varying(T.step(sC.y.sub(sV.y).abs().add(sC.x.sub(sV.x).abs()), 0.001)), kal = barr.oneMinus().mul(uVinter)
  const f = T.texture(textur('vaxter/skog.webp', { farg: true }) as Texture, k).bias(kal.negate()), n = T.texture(textur('vaxter/skog_nor.webp') as Texture, k).xyz.mul(2).sub(1), nW = T.normalize(T.varying(xd.mul(T.sign(sL.y))).mul(n.x).add(T.vec3(0, n.y, 0)).add(T.varying(zd).mul(n.z)))
  m.normalNode = T.cameraViewMatrix.mul(T.vec4(nW, 0)).xyz.normalize()
  const s = T.smoothstep(T.mix(0.4, 0.2, barr), T.mix(0.9, 0.62, barr), nW.y.add(f.g.sub(0.05).mul(1.6))).mul(uSno).mul(T.mix(0.3, 0.9, barr)), mip = mipniva(k, T.vec2(2048, 1024))
  sattAlfa(m, T.mix(f.rgb.mul(T.varying(sL.x)), T.color(SNOFARG), s), f.a.mul(mip.mul(kal.oneMinus()).mul(0.2).add(1)), mip.add(1), kal, kval)
  return m
}
