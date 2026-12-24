/**
 * Krutröken som ligger kvar efter smällarna, driver med vinden och lyses upp av nästa smäll, och snön som yr när en smällare ligger i en driva.
 * Ett ritanrop. Ett moln är några få mjuka kort som räknas ut i vertexsteget ur molnets ålder.
 */
import { BufferAttribute, DataTexture, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial, RGBAFormat, UnsignedByteType, Vector4 } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { hojd } from '../gata/hojd'
import { uMidnatt, uVind } from '../miljo'
import { slump } from '../slump'
import type { Kvalitet } from '../typer'
import type { Lampa } from './sken'
import { VINDEN, VINDFART } from './stjarnor'
import { lage, type Tabla } from './tabla'

const T = TSL as any // eslint-disable-line -- samma som i mark/brus.ts: läsbara uttryck, kontrolleras när shadern byggs
type Nod = any // eslint-disable-line

/** Moln som ryms, och kort per moln. */
const MOLN: Record<Kvalitet, [moln: number, kort: number]> = { lag: [10, 5], mellan: [24, 8], hog: [40, 12] }
const RADER = 4 // läge och ålder, storlek och frö, utdragning och täthet, [snö, stigning, markens höjd]

/** Fyra olika tussar i en bild. Röd = täthet: brus som tunnas ut mot kanten. */
function tussar() {
  const N = 128, r = slump(99), G = 64, tal = Float32Array.from({ length: G * G }, r), d = new Uint8Array(N * N * 4), P = (x: number, y: number) => tal[((y % G) + G) % G * G + (((x % G) + G) % G)]
  const brus = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (P(i, j) * (1 - u) + P(i + 1, j) * u) * (1 - v) + (P(i, j + 1) * (1 - u) + P(i + 1, j + 1) * u) * v }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const h = N / 2, u = ((x % h) + 0.5) / h * 2 - 1, v = ((y % h) + 0.5) / h * 2 - 1, k = (x < h ? 0 : 17) + (y < h ? 0 : 31)
    const b = brus(u * 2 + k + 5, v * 2 + k) * 0.5 + brus(u * 4.3 + k, v * 4.3 + 9) * 0.28 + brus(u * 9 + k, v * 9 + 3) * 0.15 + brus(u * 19 + k, v * 19) * 0.07
    const ut = Math.max(0, 1 - Math.hypot(u, v) * 1.03), o = (y * N + x) * 4
    d[o] = d[o + 1] = d[o + 2] = Math.round(255 * Math.min(1, Math.max(0, ut ** 0.8 * (b * 2.7 - 0.72 + ut * 0.5))))
    d[o + 3] = 255
  }
  const t = new DataTexture(d, N, N, RGBAFormat, UnsignedByteType)
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.needsUpdate = true
  return t
}

interface Moln { fodd: number; x: number; y: number; z: number; vidd: number; stor: number; liv: number; fro: number; sx: number; sy: number; sz: number; tat: number; sno: number; mark: number }

export function skapaRok(kval: Kvalitet, lampor: readonly Lampa[]) {
  const [M, K] = MOLN[kval], data = Array.from({ length: M * RADER }, () => new Vector4()), rad: Nod = T.uniformArray(data, 'vec4'), ljusdata = lampor.flatMap(() => [new Vector4(), new Vector4()]), ljus: Nod = T.uniformArray(ljusdata, 'vec4')
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }), bild = tussar(), f = (x: number): Nod => T.float(x)
  const vUv: Nod = T.varyingProperty('vec4', 'vRokuv'), vFarg: Nod = T.varyingProperty('vec4', 'vRokfarg')
  m.vertexNode = T.Fn(() => {
    const g = T.positionGeometry, nr = T.instanceIndex.div(T.uint(K)).toVar(), k = T.float(T.instanceIndex.sub(nr.mul(T.uint(K)))).toVar(), bas = T.int(nr).mul(RADER)
    const A = rad.element(bas).toVar(), B = rad.element(bas.add(1)).toVar(), C = rad.element(bas.add(2)).toVar(), D = rad.element(bas.add(3)).toVar(), a = A.w.max(0).toVar(), l = a.div(B.z).min(1).toVar(), sno = D.x
    const fro = T.uint(B.w).mul(T.uint(512)).add(T.uint(k).mul(T.uint(16))).toVar(), h = (n: number): Nod => T.hash(fro.add(T.uint(n))).toVar()
    const h1 = h(1), h2 = h(2), h3 = h(3), h4 = h(4), v = h1.mul(6.2832), y = h2.mul(2).sub(1), w = y.mul(y).oneMinus().max(0).sqrt(), rikt = T.vec3(v.cos().mul(w), y, v.sin().mul(w))
    const ut = f(1).sub(T.exp(a.mul(T.mix(f(-1.1), f(-5), sno)))), oppna = a.mul(0.035).add(ut.mul(0.75).add(0.25))
    // Vinden är svagare nere vid marken. Snön kastas upp och faller tillbaka
    const fart = uVind.mul(VINDFART).mul(T.smoothstep(-5, 45, A.y).mul(0.75).add(0.25)), driv = T.vec3(VINDEN[0], 0, VINDEN[1]).mul(fart.mul(a).mul(h3.mul(0.3).add(0.85)))
    const lyft = T.mix(a.mul(D.y), h3.mul(1.1).add(0.5).mul(B.x).mul(f(1).sub(T.exp(a.mul(-6)))).sub(a.mul(a).mul(0.35)), sno)
    const p = A.xyz.add(rikt.mul(T.vec3(1, T.mix(f(0.8), f(0.35), sno), 1)).mul(B.x.mul(h4.mul(0.6).add(0.4)).mul(oppna))).add(C.xyz.mul(k.add(h3).div(K))).add(driv).add(T.vec3(0, lyft, 0)).toVar()
    const R = B.y.mul(ut.mul(1.5).add(1).add(a.mul(0.07))).mul(h4.mul(0.5).add(0.75)).toVar(), vy = T.cameraViewMatrix.mul(T.vec4(p, 1)).xyz.toVar(), avst = vy.length().toVar()
    const vrid = h1.mul(40).add(a.mul(h2.sub(0.5)).mul(0.25)), c = vrid.cos(), s = vrid.sin(), q = g.xy, hx = q.x.mul(c).sub(q.y.mul(s)), hy = q.x.mul(s).add(q.y.mul(c))
    // Strimman efter raketen är inga runda moln utan band längs banan, som går i varandra
    const langd = T.step(0.1, C.xyz.dot(C.xyz)).toVar(), sv = T.cameraViewMatrix.mul(T.vec4(C.xyz, 0)).xy.toVar(), form = sv.mul(q.y.div(K).mul(1.5)).add(T.vec2(sv.y, sv.x.negate()).div(sv.length().max(0.01)).mul(q.x.mul(R)))
    // Skenet från smällarna, räknat i kortets hörn: den sida som vänds mot smällen blir ljusast
    const V = T.cameraViewMatrix, hoger = T.vec3(V.element(0).x, V.element(1).x, V.element(2).x), upp = T.vec3(V.element(0).y, V.element(1).y, V.element(2).y), mot = T.cameraPosition.sub(p).normalize(), n = hoger.mul(hx).add(upp.mul(hy)).add(mot.mul(0.5)).normalize().toVar(), horn = p.add(hoger.mul(hx).add(upp.mul(hy)).mul(R.mul(0.7))).toVar()
    const e = T.mix(T.mix(T.vec3(0.06, 0.077, 0.13), T.vec3(0.018, 0.023, 0.042), uMidnatt), T.mix(T.vec3(0.12, 0.15, 0.24), T.vec3(0.05, 0.064, 0.105), uMidnatt), sno).toVar()
    lampor.forEach((_, i) => {
      const L = ljus.element(i * 2), F = ljus.element(i * 2 + 1), till = L.xyz.sub(horn).toVar(), d2 = till.dot(till).toVar()
      e.addAssign(F.xyz.mul(till.dot(n).div(d2.sqrt().add(0.01)).max(0).mul(0.6).add(0.4)).div(d2.add(L.w)).mul(T.mix(f(0.15), f(0.26), sno)))
    })
    const slut = l.oneMinus().pow(T.mix(f(1.3), f(0.8), sno)), nara = T.smoothstep(R.mul(0.25), R.mul(1.3), avst)
    vFarg.assign(T.vec4(e, C.w.mul(slut).mul(T.smoothstep(0, T.mix(f(0.5), f(0.05), sno), A.w)).mul(nara)))
    vUv.assign(T.vec4(q.mul(0.48).add(0.5).mul(0.5).add(T.vec2(h2.mul(2).floor().mul(0.5), h3.mul(2).floor().mul(0.5))), l.mul(0.42), 0))
    // Moln nere vid marken dras lite mot kameran, och tunnas ut där de når snön i stället för att skäras av
    const nere = T.step(-500, D.z), fram = T.min(R.mul(0.7).mul(nere), avst.mul(0.35)), hit = vy.mul(f(1).sub(fram.div(avst.max(0.1))))
    vUv.w.assign(T.mix(f(9), p.y.add(mot.y.mul(fram)).add(hoger.y.mul(hx).add(upp.y.mul(hy)).mul(R)).sub(D.z).div(R.mul(0.45)), nere))
    return T.cameraProjectionMatrix.mul(T.vec4(hit.add(T.vec3(T.mix(T.vec2(hx, hy).mul(R), form, langd), 0).mul(T.step(1e-4, vFarg.w))), 1))
  })()
  // Molnet äts upp från kanterna medan det löses upp, i stället för att allt bleknar jämnt
  m.colorNode = vFarg.xyz
  m.opacityNode = T.smoothstep(vUv.z.add(0.04), vUv.z.add(0.62), T.texture(bild, vUv.xy).r).mul(vFarg.w).mul(T.smoothstep(0, 1, vUv.w))

  const geo = new InstancedBufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  geo.setIndex([0, 1, 2, 0, 2, 3])
  geo.instanceCount = K
  const mesh = new Mesh(geo, m), ring: Moln[] = [], p = { x: 0, y: 0, z: 0 }, q = { x: 0, y: 0, z: 0 }
  mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.name = 'krutrök'
  let nasta = 0, sedd = -Infinity, sistSkott = 0
  const nytt = (o: Partial<Moln> & Pick<Moln, 'fodd' | 'x' | 'y' | 'z' | 'vidd' | 'stor' | 'liv' | 'tat'>, fro: number) => { ring[nasta] = { sx: 0, sy: 0, sz: 0, sno: 0, mark: -1000, ...o, fro: (fro * 31 + nasta) % 65536 }; nasta = (nasta + 1) % M }
  return {
    mesh,
    uppdatera(t: Tabla) {
      /** Den som far iväg på sned lämnar tussar där den gått. */
      const sned = (nr: number, tid: number) => {
        const r = t.igang.find((a) => a.nr === nr)
        if (r?.vag) for (const u of [0.15, 0.4, 0.65]) { lage(r, r.stig * u, p); nytt({ fodd: tid - r.stig * (1 - u), x: p.x, y: p.y + 0.2, z: p.z, vidd: 0.5, stor: 0.45, liv: 6, tat: 0.2, mark: Math.min(r.y, p.y) - 0.05 }, nr + u * 20) }
      }
      // Ur listan över det som smällt, så att röken finns även när tablån gått en stund i förväg
      for (const s of t.smallar) {
        if (s.tid <= sedd) continue // tiden och inte numret: den som skjuts först smäller inte alltid först
        if (s.slag === 'smallare' || s.slag === 'snopuff') {
          const stor = s.slag === 'snopuff'
          nytt({ fodd: s.tid, x: s.x, y: s.y + 0.1, z: s.z, vidd: stor ? 1.5 : 0.7, stor: stor ? 0.3 : 0.2, liv: stor ? 2.6 : 1.6, tat: stor ? 0.5 : 0.45, sno: 1, mark: s.y }, s.nr)
          if (kval !== 'lag') { nytt({ fodd: s.tid + 0.1, x: s.x, y: s.y + 0.3, z: s.z, vidd: 0.5, stor: 0.4, liv: 5, tat: 0.2, mark: s.y }, s.nr + 7); sned(s.nr, s.tid) }
          continue
        }
        const k = Math.max(0.25, s.styrka) // de långt bort får små moln, de syns knappt
        nytt({ fodd: s.tid, x: s.x, y: s.y, z: s.z, vidd: 15 * k, stor: 3.2 * k + 0.6, liv: 15 + k * 9, tat: 0.2, mark: s.y < 25 ? hojd(s.x, s.z) : -1000 }, s.nr)
        // Strimman efter raketen, från marken och upp
        const r = kval === 'lag' ? null : t.igang.find((a) => a.nr === s.nr)
        if (r?.vag) sned(s.nr, s.tid)
        else if (r) { lage(r, r.stig * 0.05, p); lage(r, r.stig * 0.75, q); nytt({ fodd: s.tid - r.stig * 0.4, x: p.x, y: p.y, z: p.z, sx: q.x - p.x, sy: q.y - p.y, sz: q.z - p.z, vidd: 0.7, stor: 0.8, liv: 9, tat: 0.075 }, s.nr + 3) }
      }
      sedd = t.tid
      for (const s of t.igang) {
        if (s.nr <= sistSkott) continue
        const font = s.slag === 'fontan'
        // Puffen där den tändes. En fontän ryker så länge den brinner
        if (font) for (let k = 0; k < (kval === 'lag' ? 1 : 3); k++) nytt({ fodd: s.start + 0.6 + k * s.langd * 0.3, x: s.x, y: s.y + s.storlek * 0.5, z: s.z, vidd: 0.9, stor: 0.9, liv: 9, tat: 0.16, mark: s.y }, s.nr + k)
        else if (kval !== 'lag' && (s.vag || (s.slag !== 'smallare' && s.slag !== 'snopuff'))) nytt({ fodd: s.start, x: s.x, y: s.y + 0.4, z: s.z, vidd: 0.8, stor: 0.6, liv: 5, tat: 0.2, mark: s.y }, s.nr + 11)
      }
      sistSkott = t.igang.reduce((a, s) => Math.max(a, s.nr), sistSkott)
      let n = 0
      for (const s of ring) {
        const a = t.tid - s.fodd
        if (a < 0 || a > s.liv) continue
        const i = n++ * RADER
        data[i].set(s.x, s.y, s.z, a); data[i + 1].set(s.vidd, s.stor, s.liv, s.fro); data[i + 2].set(s.sx, s.sy, s.sz, s.tat); data[i + 3].set(s.sno, 0.35, s.mark, 0)
      }
      if (n) lampor.forEach((l, i) => { ljusdata[i * 2].set(l.x, l.y, l.z, i < lampor.length - 1 ? 420 : 1.2); ljusdata[i * 2 + 1].set(l.r, l.g, l.b, 0) })
      geo.instanceCount = Math.max(1, n * K)
      mesh.visible = n > 0
    },
    /** All rök är borta. */
    tom() { ring.length = nasta = 0 },
    kasta() { geo.dispose(); m.dispose(); bild.dispose() }
  }
}
