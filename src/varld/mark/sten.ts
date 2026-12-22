// Marksten: en fyrkant per sten. Rundning, fas, fog och färg räknas ut i materialet utifrån stenens egna mått.
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardNodeMaterial } from 'three/webgpu'
import { slump } from '../slump'
import { BRUNNAR, RABATT, UPPFART } from '../tomt'
import { T, brus, lut, markTextur, type Nod } from './brus'
import { BADD64, STEN64, STEN66, STEN68, klamp, sdPoly, sdRabatt, sdRekt, type Pt } from './former'
import { STEG } from './prylar'
import { snoPaMark, type Snokarta } from './sno'

const RAD = 0.14 // radbredd
interface Yta { inne(x: number, z: number): number; rot: number; ox: number; oz: number; x0: number; x1: number; z0: number; z1: number; ljus(x: number, z: number, r: number): number; mork: number; y?: number }

export function marksten(sno: Snokarta) {
  const r = slump(140), pos: number[] = [], lok: number[] = [], matt: number[] = [], slag: number[] = [], idx: number[] = []
  /** En sten: mitt, halva mått, vridning. sd ger avstånd till kanten där stenen är kapad. */
  const sten = (cx: number, cz: number, hx: number, hz: number, a: number, y: number, ton: number, sd: (x: number, z: number) => number) => {
    const c = Math.cos(a), s = Math.sin(a), n = pos.length / 3, id = r()
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const lx = u * hx, lz = v * hz, x = cx + lx * c - lz * s, z = cz + lx * s + lz * c
      pos.push(x, y, z); lok.push(lx, lz); matt.push(hx, hz, klamp(sd(x, z), -0.5, 0.5)); slag.push(ton, id, c, s)
    }
    idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3)
  }
  const lagg = (o: Yta) => {
    const c = Math.cos(o.rot), s = Math.sin(o.rot)
    let forra: number[] = []
    for (let j = 0, z = o.z0 + RAD / 2; z < o.z1; j++, z += RAD) {
      const nu: number[] = []
      let x = o.x0 - r() * 0.2
      while (x < o.x1) {
        // Tre längder, aldrig fog mot fog med raden innan
        const q = r()
        let l = q < 0.3 ? 0.14 : q < 0.62 ? 0.175 : 0.21
        if (forra.some((f) => Math.abs(f - (x + l)) < 0.035)) l = l === 0.21 ? 0.14 : l + 0.035
        if (forra.some((f) => Math.abs(f - (x + l)) < 0.03)) l = l > 0.18 ? 0.175 : 0.21
        const mx = x + l / 2, X = o.ox + mx * c - z * s, Z = o.oz + mx * s + z * c
        x += l
        nu.push(x)
        if (o.inne(X, Z) > 0.09) continue
        const mork = r() < o.mork
        sten(X, Z, l / 2, RAD / 2, o.rot, o.y ?? 0.008, klamp((mork ? 0.26 + r() * 0.22 : 0.62 + r() * 0.34) * o.ljus(X, Z, r()), 0, 1.3), o.inne)
      }
      forra = nu
    }
  }
  const hal = (x: number, z: number) => Math.max(...BRUNNAR.map((b) => b.r * 1.07 - Math.hypot(x - b.x, z - b.z)))
  // Kantrad och bågen runt grusrabatten läggs ovanpå fältet
    const falt66 = (x: number, z: number) => Math.max(sdPoly(x, z, STEN66), 0.15 - sdRabatt(x, z), z - 6.86, -sdRekt(x, z, { x0: 0.02, x1: 4.2, z0: 5.5, z1: 8 }), -sdRekt(x, z, { x0: -0.02, x1: 4.23, z0: 2.5, z1: 3.15 }), hal(x, z))
  lagg({
    inne: falt66, rot: 0, ox: 0, oz: 0, x0: -6.3, x1: 10.9, z0: -0.7 - 0.02, z1: 7, mork: 0.27,
    // Ljusare, nyare sten längst åt sydväst, och renare sten under taket
    ljus: (x, z) => (x < -4.98 && z > 3.9 ? 1.24 : 1) * (z < 2.7 && x > 4 ? 0.92 : 1)
  })
  for (let x = UPPFART.x0; x < 5.84;) { const l = [0.14, 0.175, 0.21, 0.21][Math.floor(r() * 4)]; if (x + l / 2 < 0.05 || x + l / 2 > 4.2) sten(x + l / 2, 6.93, l / 2, 0.07, 0, 0.0085, 0.6 + r() * 0.4, (X, Z) => sdPoly(X, Z, STEN66)); x += l }
  // Båge: små stående stenar vinkelrätt mot kanten
  const ring: Pt[] = []
  const rr = 0.75, { x0, x1, z0 } = RABATT
  const steg = (n: number, f: (t: number) => Pt) => { for (let i = 0; i < n; i++) ring.push(f(i / n)) }
  steg(60, (t) => [x0, 6.5 - t * (6.5 - z0 - rr)])
  steg(60, (t) => [x0 + rr - rr * Math.cos((t * Math.PI) / 2), z0 + rr - rr * Math.sin((t * Math.PI) / 2)])
  steg(60, (t) => [x0 + rr + t * (x1 - x0 - 2 * rr), z0])
  steg(60, (t) => [x1 - rr + rr * Math.sin((t * Math.PI) / 2), z0 + rr - rr * Math.cos((t * Math.PI) / 2)])
  steg(60, (t) => [x1, z0 + rr + t * (6.5 - z0 - rr)])
  let kvar = 0
  for (let i = 1; i < ring.length; i++) {
    const [ax, az] = ring[i - 1], [bx, bz] = ring[i], l = Math.hypot(bx - ax, bz - az), a = Math.atan2(bz - az, bx - ax)
    let d = kvar
    for (; d < l; d += 0.107) if (hal(ax + ((bx - ax) * d) / l, az + ((bz - az) * d) / l - 0.075) < -0.05) sten(ax + ((bx - ax) * d) / l + Math.sin(a) * 0.075, az + ((bz - az) * d) / l - Math.cos(a) * 0.075, 0.052, 0.074, a + (r() - 0.5) * 0.05, 0.014, 0.55 + r() * 0.45, () => -1)
    kvar = d - l
  }
  // Avsatsen framför entrén: samma sten en bit upp (kantstenarna ligger bland prylarna)
  lagg({ inne: (x, z) => sdPoly(x, z, STEG.horn) + 0.1, rot: 0, ox: 0, oz: 0, x0: 4.2, x1: 6.1, z0: 0, z1: 1.45, mork: 0.27, ljus: () => 0.95, y: STEG.h })
  // Nr 68: snett mot huset, skarv mellan gammal och ny sten. Nr 64: samma sten, lite mörkare
  const v68 = Math.atan2(0.69 + 7.78, -10.44 + 4.93) + Math.PI / 2
  const skarv68 = (x: number, z: number) => (x + 8.36) * (2.36 + 3.98) - (z + 3.98) * (-12.34 + 8.36)
  lagg({ inne: (x, z) => sdPoly(x, z, STEN68), rot: v68, ox: -12, oz: -1, x0: -14, x1: 12, z0: -12, z1: 13, mork: 0.3, ljus: (x, z) => (skarv68(x, z) > 0 ? 1.12 : 0.74) })
  for (let i = 0; i < 70; i++) {
    // Kantstenar i en båge mot planteringen vid 68
    const K = STEN68.slice(0, 11), t = (i / 70) * (K.length - 1), k = Math.floor(t), f = t - k, [ax, az] = K[k], [bx, bz] = K[k + 1], a = Math.atan2(bz - az, bx - ax)
    const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round((l / 0.11) / (70 / (K.length - 1))))
    for (let q = 0; q < n; q++) { const g = f + q / n / (70 / (K.length - 1)); if (g < 1) sten(ax + (bx - ax) * g + Math.sin(a) * 0.08, az + (bz - az) * g - Math.cos(a) * 0.08, 0.053, 0.075, a, 0.013, 0.6 + r() * 0.4, () => -1) }
  }
  const falt64 = (x: number, z: number) => Math.max(sdPoly(x, z, STEN64), -Math.min(sdRekt(x, z, BADD64[0]), sdRekt(x, z, BADD64[1])))
  lagg({ inne: falt64, rot: 0, ox: 0, oz: 0.04, x0: 14.4, x1: 32.2, z0: -4.5, z1: 7, mork: 0.3, ljus: () => 0.82 })

  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('lok', new BufferAttribute(new Float32Array(lok), 2))
  g.setAttribute('matt', new BufferAttribute(new Float32Array(matt), 3))
  g.setAttribute('slag', new BufferAttribute(new Float32Array(slag), 4))
  g.setIndex(idx)
  const m = new Mesh(g, stenmaterial(sno))
  m.receiveShadow = true
  return m
}

function stenmaterial(sno: Snokarta) {
  const m = new MeshStandardNodeMaterial({ metalness: 0 }), p = T.positionGeometry.xz, L = T.attribute('lok', 'vec2'), M = T.attribute('matt', 'vec3'), S = T.attribute('slag', 'vec4')
  const grov = brus(p, 1.1).toVar(), fin = brus(p, 0.42).toVar(), stort = brus(p, 7.3).toVar()
  // Avstånd till stenens rundade kant, lite ojämn
  const q0 = L.add(fin.zw.sub(0.5).mul(0.006)), R = 0.02, q = q0.abs().sub(M.xy).add(R + 0.0032).toVar()
  const dl = T.max(q, 0).length().add(T.min(T.max(q.x, q.y), 0)).sub(R), d = T.max(dl, M.z).add(fin.y.sub(0.5).mul(0.0035)).toVar()
  m.maskNode = M.z.add(fin.x.sub(0.5).mul(0.02)).lessThan(0.012)
  // Riktning ut mot närmaste kant, i husramen
  const hornvikt = T.step(0, T.min(q.x, q.y)), rikt0 = T.mix(T.vec2(T.step(q.y, q.x), T.step(q.x, q.y)), T.normalize(T.max(q, 1e-4)), hornvikt).mul(T.sign(q0))
  const rikt = T.vec2(rikt0.x.mul(S.z).sub(rikt0.y.mul(S.w)), rikt0.x.mul(S.w).add(rikt0.y.mul(S.z)))
  const px = T.fwidth(L.x).add(T.fwidth(L.y)).mul(0.7).add(1e-5).toVar(), nar = T.clamp(T.float(0.011).div(px), 0, 1).toVar()
  const fog = T.smoothstep(px.mul(-0.6).sub(0.0012), px.mul(0.6).add(0.0012), d).mul(T.mix(0.42, 1, nar)).toVar()
  const fas = T.smoothstep(-0.0105, 0.001, d).mul(fog.oneMinus()).toVar()
  // Stenens yta
  const t = markTextur('betong'), u = p.div(0.95).add(T.vec2(S.y.mul(7.13), S.y.mul(3.71))), tf = T.texture(t.f, u).rgb, tn = T.texture(t.n, u)
  const ton = S.x
  let f: Nod = T.mix(T.vec3(0.15, 0.156, 0.15), T.vec3(0.338, 0.343, 0.309), T.smoothstep(0.1, 1.05, ton)).add(T.max(ton.sub(1), 0).mul(0.22))
  f = f.mul(T.mix(T.vec3(1.03, 1, 0.95), T.vec3(0.95, 1, 1.03), S.y)).mul(tf.sub(0.5).mul(1.35).add(1).max(0.2))
  f = f.mul(stort.x.mul(0.3).add(0.84)).mul(grov.y.mul(0.24).add(0.88))
  // Smuts drar in från fogen, slitna kanter är ljusare
  const inat = T.smoothstep(-0.03, 0, d.add(grov.z.sub(0.5).mul(0.02)))
  f = f.mul(inat.mul(0.26).mul(nar).oneMinus()).add(fas.mul(0.035).mul(nar).mul(fin.x))
  const sand = T.mix(T.vec3(0.17, 0.145, 0.11), T.vec3(0.05, 0.062, 0.022), T.smoothstep(0.5, 0.8, stort.y.mul(0.55).add(grov.x.mul(0.55)))).mul(fin.w.mul(0.9).add(0.5))
  f = T.mix(f, sand.mul(0.62), fog)
  // Däckspår och en oljefläck där bilarna står
  const s1 = (x: number) => T.smoothstep(0.24, 0.05, p.x.sub(x).add(stort.w.sub(0.5).mul(0.1)).abs()), spar = T.max(T.max(s1(-5.55), s1(-3.95)), T.max(s1(-2.35), s1(-0.75))).mul(T.smoothstep(0, 1.5, p.y)).mul(grov.x)
  f = f.mul(spar.mul(0.17).oneMinus()).mul(T.smoothstep(0.34, 0.06, p.sub(T.vec2(-4.6, 4.3)).length().add(grov.y.mul(0.14))).mul(0.3).oneMinus())
  m.colorNode = f
  m.roughnessNode = T.mix(T.float(0.86), 0.97, fog)
  m.aoNode = T.mix(1, 0.45, fog.mul(nar)).mul(T.mix(1, 0.86, inat.mul(nar)))
  const kull = L.div(M.xy), tilt = T.vec2(T.fract(S.y.mul(17.3)), T.fract(S.y.mul(41.9))).sub(0.5).mul(0.045)
  const l = rikt.mul(fas.mul(1.15)).add(kull.mul(0.025)).mul(nar).add(tilt).add(lut(tn, T.clamp(T.float(0.004).div(px), 0, 0.6)).mul(fog.oneMinus())).add(fin.zw.sub(0.5).mul(fog.mul(0.6)).mul(nar))
  snoPaMark(m, sno, p, l, 0.55, 0.5)
  return m
}
