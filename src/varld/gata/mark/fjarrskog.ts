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
import { korthojd, mipniva, sattAlfa, uVinter } from '../../vaxter/kort'
import KORT from '../../vaxter/skogkort.json'
import type { P2 } from '../data'
import { F, MITT, RACKVIDD, RADIE, avstGatan, avstVag, mjuk, urRam, type Karta } from './former'
import { hojdRam } from './nat'

type K = keyof typeof KORT
/** Sommar- och vinterbild per sort, och höjd i meter. */
const TRAD: Record<'gran' | 'tall' | 'bjork' | 'rund', { kort: [K, K][]; h: [number, number] }> = {
  gran: { kort: [['gran1', 'gran1'], ['gran2', 'gran2'], ['gran3', 'gran3']], h: [13, 21] }, tall: { kort: [['tall1', 'tall1'], ['tall2', 'tall2'], ['tall3', 'tall3']], h: [14, 20] },
  bjork: { kort: [['bjork1s1', 'bjork1v1'], ['bjork1s2', 'bjork1v2'], ['bjork2s1', 'bjork2v1']], h: [12, 18] }, rund: { kort: [['runds1', 'rundv1'], ['runds2', 'rundv2']], h: [10, 14] }
}
const SORT = 230 // hur stora områden som har samma slags skog, meter

/** Var skogen står. Gatans egen är ringen utanför husen, och trakten har en med stråk för banan (trakten/skog.ts). Husramen. */
export interface Skogsplats {
  mitt: P2; radie: number
  inom(X: number, Z: number, marginal: number): boolean
  /** 0 = öppet, 1 = tät skog. */
  skog(X: number, Z: number): number
  /** Detsamma för krontaket, som bara duger på håll: där man går eller kör förbi får det vara luft under kronorna. */
  tak(X: number, Z: number): number
  /** Får ett ungt träd stå här, på öppen mark intill en tät kant? */
  fri(X: number, Z: number): boolean
  /** Meter mellan träden, och mellan krontakets hörn. */
  avst: number; steg: number
}
function runtGatan(k: Karta, kval: Kvalitet): Skogsplats {
  const grans = RACKVIDD + 14 // husen är en bit längre än till sin mitt
  /** Hårda ytor i kartan här omkring: en väg, en parkering eller en grund. */
  const hart = (X: number, Z: number) => [F.asfalt, F.marksten, F.grus].some((f) => [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]].some(([a, b]) => k.prov(f, X + a, Z + b) > -1.2))
  /** 0 = öppet, 1 = tät skog. Vägarna löper en bit in i skogen, och här och där ligger en äng. */
  const skog = (X: number, Z: number) => {
    const d = avstGatan(...urRam(X, Z)), kant = mjuk(grans, grans + 16, d + 40 * (brusCpu(0, X, Z, 150) - 0.5) + 14 * (brusCpu(2, X, Z, 37) - 0.5))
    if (!kant) return 0
    const fri = Math.max(mjuk(3, 9, avstVag(X, Z)), mjuk(grans + 15, grans + 45, d)), ang = mjuk(0.63, 0.68, brusCpu(1, X, Z, 620)) * mjuk(RADIE - 50, RADIE - 80, Math.hypot(X - MITT[0], Z - MITT[1]))
    return kant * fri * (ang && !hart(X, Z) ? 1 - ang : 1)
  }
  return { mitt: MITT, radie: RADIE, inom: (X, Z, m) => Math.hypot(X - MITT[0], Z - MITT[1]) <= RADIE - m, skog, tak: skog, fri: (X, Z) => avstVag(X, Z) > 4 && !hart(X, Z), avst: { lag: 11, mellan: 10, hog: 9 }[kval], steg: kval === 'hog' ? 9 : 13 }
}

export async function skapaFjarrskog(k: Karta, kval: Kvalitet, paus: () => Promise<void>, { mitt: MITT, radie: RADIE, inom, skog, tak: krona_, fri, avst, steg }: Skogsplats = runtGatan(k, kval)) {

  // --- Krontaket. Inne i skogen är rutorna stora. I brynet delas de i DEL x DEL, så att kanten blir en brant och ojämn vägg av kronor och inte en flack kil ---
  const DEL = kval === 'hog' ? 3 : 4, fin = steg / DEL, n = Math.floor(RADIE / steg), r = slump(4711), pos: number[] = [], fot: number[] = [], idx: number[] = [], id = new Map<number, number>(), tat = new Map<number, number>()
  const nyckel = (i: number, j: number) => (j + n * DEL) * (2 * n * DEL + 1) + i + n * DEL, tathet = (i: number, j: number) => { const q = nyckel(i, j); let v = tat.get(q); if (v === undefined) tat.set(q, (v = krona_(MITT[0] + i * fin, MITT[1] + j * fin))); return v }
  const TAT = 0.95, full = (i: number, j: number) => tathet(i * DEL, j * DEL) > TAT
  const horn = (i: number, j: number): number => {
    const q = nyckel(i, j); let v = id.get(q)
    if (v !== undefined) return v
    // På en kant mot en stor ruta följer de små hörnen den, annars blir det springor
    const a = ((i % DEL) + DEL) % DEL, b = ((j % DEL) + DEL) % DEL, I = Math.floor(i / DEL), J = Math.floor(j / DEL), hel = !a && !b
    if (!hel && (!a || !b) && full(I, J) && full(I + +!!a, J + +!!b)) {
      const p = horn(I * DEL, J * DEL) * 3, s = horn((I + +!!a) * DEL, (J + +!!b) * DEL) * 3, t = (a || b) / DEL
      v = pos.length / 3; for (let e = 0; e < 3; e++) pos.push(pos[p + e] * (1 - t) + pos[s + e] * t); fot.push(1)
    } else {
      const skak = (hel ? steg : fin) * 0.5, X = MITT[0] + i * fin + (r() - 0.5) * skak, Z = MITT[1] + j * fin + (r() - 0.5) * skak, t = mjuk(0.3, 0.6, tathet(i, j))
      v = pos.length / 3; pos.push(X, hojdRam(X, Z) - 1 + t * (7 + 4 * brusCpu(0, X, Z, 90) + (hel ? 3 : 4.5) * r()), Z); fot.push(t)
    }
    id.set(q, v)
    return v
  }
  const ruta = (i: number, j: number, s: number) => { const a = horn(i, j), b = horn(i + s, j), c = horn(i, j + s), d = horn(i + s, j + s); if ((i / s + j / s) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b) }
  for (let j = -n; j < n; j++) { await paus(); for (let i = -n; i < n; i++) {
    if (!inom(MITT[0] + (i + 0.5) * steg, MITT[1] + (j + 0.5) * steg, 0)) continue
    const antal = +full(i, j) + +full(i + 1, j) + +full(i, j + 1) + +full(i + 1, j + 1)
    if (antal === 4) { ruta(i * DEL, j * DEL, DEL); continue }
    if (!antal && Math.max(tathet(i * DEL, j * DEL), tathet((i + 1) * DEL, j * DEL), tathet(i * DEL, (j + 1) * DEL), tathet((i + 1) * DEL, (j + 1) * DEL), tathet(i * DEL + 2, j * DEL + 2)) < 0.3) continue
    for (let b = 0; b < DEL; b++) for (let a = 0; a < DEL; a++) { const u = i * DEL + a, v = j * DEL + b; if (Math.max(tathet(u, v), tathet(u + 1, v), tathet(u, v + 1), tathet(u + 1, v + 1)) > 0.3) ruta(u, v, 1) }
  } }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('fot', new BufferAttribute(new Float32Array(fot), 1)); g.setIndex(idx); await paus(); g.computeVertexNormals(); await paus()
  const m = new MeshStandardNodeMaterial({ roughness: 0.95 }), p: Nod = T.positionGeometry.xz, krona = brus(p, 104).toVar(), lut = (x: number, z: number) => krona.z.sub(brus(p.add(T.vec2(x, z)), 104).z)
  const lov = T.smoothstep(0.42, 0.6, brus(p, SORT).x.add(krona.w.sub(0.5).mul(0.3))), ljus = T.smoothstep(0.3, 0.95, krona.z.mul(0.85).add(brus(p, 31).z.mul(0.45))).toVar() // kronorna är ljusa, mellan dem är det mörkt
  const sommar = T.mix(T.vec3(0.026, 0.044, 0.018), T.vec3(0.062, 0.092, 0.024), lov).mul(ljus.mul(1.15).add(0.1)), vinter = T.mix(T.vec3(0.02, 0.028, 0.024), T.vec3(0.1, 0.09, 0.085), lov)
  const sno = T.mix(0.42, 0.55, lov).mul(T.smoothstep(0.1, 0.8, ljus)).mul(uSno)
  // I brynet är det mörkt nere vid marken, och där ligger ingen snö
  const upp = T.smoothstep(0.15, 1, T.attribute('fot', 'float')).toVar()
  m.colorNode = T.mix(T.mix(sommar, vinter, uSno).mul(upp.mul(0.7).add(0.3)), T.color(SNOFARG), sno.mul(upp))
  m.normalNode = T.transformNormalToView(T.normalize(T.normalGeometry.add(T.vec3(lut(1.5, 0), 0, lut(0, 1.5)).mul(4))))
  const tak = new Mesh(g, m)
  tak.receiveShadow = false

  // --- Träden ---
  const P: number[] = [], C: number[] = [], V: number[] = [], L: number[] = []
  /** Öppen mark intill en tät kant utan övergång, som där en äng möter skogen vid en väg. Utan träd framför syns krontaket som en slät vägg. */
  const framfor = (X: number, Z: number) => { const a = Math.round((X - MITT[0]) / fin), b = Math.round((Z - MITT[1]) / fin); return Math.max(tathet(a - 1, b), tathet(a + 1, b), tathet(a, b - 1), tathet(a, b + 1)) > 0.5 && fri(X, Z) }
  /** Sätter träd med `glest` meter emellan där skogen är så tät som `min`..`max`. */
  const plantera = async (glest: number, min: number, max: number, hojd: number, unga: boolean) => {
    const N = Math.floor(RADIE / glest)
    for (let j = -N; j <= N; j++) { await paus(); for (let i = -N; i <= N; i++) {
      const X = MITT[0] + (i + (j & 1) * 0.5 + (r() - 0.5) * 0.8) * glest, Z = MITT[1] + (j + (r() - 0.5) * 0.8) * glest, v = r(), s = r()
      if (!inom(X, Z, 8)) continue
      const q = unga ? krona_(X, Z) : skog(X, Z)
      if ((q < min || q > max) && !(unga && q < min && framfor(X, Z))) continue
      const lovskog = mjuk(0.42, 0.6, brusCpu(0, X, Z, SORT)), slag = TRAD[v < 0.12 + lovskog * 0.76 + (unga ? 0.2 : 0) ? (s < (unga ? 0.45 : 0.75) ? 'bjork' : 'rund') : s < 0.62 ? 'gran' : 'tall'], [so, vi] = slag.kort[Math.floor(r() * slag.kort.length)].map((q) => KORT[q]), w = urRam(X, Z), t = 0.72 + r() * 0.45
      P.push(w[0], hojdRam(X, Z) - 0.2, w[1], (slag.h[0] + (slag.h[1] - slag.h[0]) * r()) * hojd * (unga ? 0.75 + r() * 0.5 : 1))
      C.push(so.x, 1 - so.y - so.h, so.b, so.h); V.push(vi.x, 1 - vi.y - vi.h, vi.b, vi.h); L.push(t, (r() < 0.5 ? -1 : 1) * (0.9 + r() * 0.25))
    } }
  }
  await plantera(avst, 0.1, 1, 1, false)
  await plantera(avst * 0.5, 0.12, 0.8, 0.6, true) // yngre träd tätt i brynet döljer kronornas fot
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
  const sC = A('sC', 'vec4'), sV = A('sV', 'vec4'), barrkort = T.step(sC.y.sub(sV.y).abs().add(sC.x.sub(sV.x).abs()), 0.001)
  m.positionNode = sP.xyz.add(xd.mul(pg.x.mul(sP.w).mul(0.5).mul(sL.y.abs()))).add(T.vec3(0, korthojd(pg.y, sP.w, barrkort), 0))
  const cell = T.mix(sC, sV, uVinter), k = T.varying(cell.xy.add(T.uv().mul(cell.zw))), barr = T.varying(barrkort), kal = barr.oneMinus().mul(uVinter)
  const f = T.texture(textur('vaxter/skog.webp', { farg: true }) as Texture, k).bias(kal.negate()), n = T.texture(textur('vaxter/skog_nor.webp') as Texture, k).xyz.mul(2).sub(1), nW = T.normalize(T.varying(xd.mul(T.sign(sL.y))).mul(n.x).add(T.vec3(0, n.y, 0)).add(T.varying(zd).mul(n.z)))
  m.normalNode = T.cameraViewMatrix.mul(T.vec4(nW, 0)).xyz.normalize()
  const s = T.smoothstep(T.mix(0.4, 0.2, barr), T.mix(0.9, 0.62, barr), nW.y.add(f.g.sub(0.05).mul(1.6))).mul(uSno).mul(T.mix(0.3, 0.9, barr)), mip = mipniva(k, T.vec2(2048, 1024))
  sattAlfa(m, T.mix(f.rgb.mul(T.varying(sL.x)), T.color(SNOFARG), s), f.a.mul(mip.mul(kal.oneMinus()).mul(0.2).add(1)), mip.add(1), kal, kval)
  return m
}
