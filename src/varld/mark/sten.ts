// Marksten: en fyrkant per sten. Rundning, fas, fog och färg räknas ut i materialet utifrån stenens egna mått.
import { Box3, BufferAttribute, BufferGeometry, Mesh, MeshPhysicalNodeMaterial, Sphere, Vector3 } from 'three/webgpu'
import { slump } from '../slump'
import { BRUNNAR, RABATT, UPPFART_KANT } from '../tomt'
import { T, brus, lut, markTextur, type Nod } from './brus'
import { BADD64, BAK64, BAK66, DACK64, NARA, STEN64, STEN66, STEN68, klamp, sdPoly, sdRabatt, sdRekt, type Pt } from './former'
import { STEG } from './prylar'
import { snoPaMark, type Snokarta } from './sno'

const RAD = 0.14 // radbredd
const LANGDER = [0.14, 0.175, 0.21]
interface Yta { inne(x: number, z: number): number; rot: number; ox: number; oz: number; x0: number; x1: number; z0: number; z1: number; ljus(x: number, z: number, r: number): number; mork: number; y?: number; /** Sida på kvadratiska plattor i raka rader. */ platta?: number; /** Större stenar, där de bara syns på håll. */ stor?: number }

/** Ett nät per tomt (68, 66, 64), så att det utanför bilden hoppas över. `synliga` = hur mycket av varje nät som behövs när resten ligger under full snö. */
export function marksten(sno: Snokarta) {
  const r = slump(140), pos: number[] = [], lok: number[] = [], matt: number[] = [], slag: number[] = [], tomter = [0, 1, 2].map(() => ({ idx: [] as number[], dolda: [] as number[] }))
  /** En sten: mitt, halva mått, vridning. sd ger avstånd till kanten där stenen är kapad. */
  const sten = (cx: number, cz: number, hx: number, hz: number, a: number, y: number, ton: number, sd: (x: number, z: number) => number) => {
    const c = Math.cos(a), s = Math.sin(a), n = pos.length / 3, id = r()
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const lx = u * hx, lz = v * hz, x = cx + lx * c - lz * s, z = cz + lx * s + lz * c
      pos.push(x, y, z); lok.push(lx, lz); matt.push(hx, hz, klamp(sd(x, z), -0.5, 0.5)); slag.push(ton, id, c, s)
    }
    tomter[cx < -7.7 ? 0 : cx < 13.4 ? 1 : 2][sno.prov(cx, cz) > 0.035 ? 'dolda' : 'idx'].push(n, n + 2, n + 1, n + 1, n + 2, n + 3)
  }
  const lagg = (o: Yta) => {
    const c = Math.cos(o.rot), s = Math.sin(o.rot), P = o.platta, k = o.stor ?? 1, H = RAD * k
    if (P) {
      for (let z = o.z0 + P / 2; z < o.z1 + P / 2; z += P) for (let x = o.x0 + P / 2; x < o.x1 + P / 2; x += P) if (o.inne(x, z) < P * 0.7) sten(x, z, P / 2, P / 2, 0, o.y ?? 0.008, o.ljus(x, z, r()) * (0.88 + r() * 0.24), o.inne)
      return
    }
    let forra: number[] = []
    for (let j = 0, z = o.z0 + H / 2; z < o.z1; j++, z += H) {
      const nu: number[] = []
      let x = o.x0 - r() * 0.2
      while (x < o.x1) {
        // Tre längder, aldrig fog mot fog med raden innan
        const q = r()
        let n = q < 0.3 ? 0 : q < 0.62 ? 1 : 2
        const mots = (d: number) => forra.some((f) => Math.abs(f - (x + LANGDER[n] * k)) < d * k)
        if (mots(0.035)) n = (n + 1) % 3
        if (mots(0.03)) n = n === 2 ? 1 : 2
        const l = LANGDER[n] * k
        const mx = x + l / 2, X = o.ox + mx * c - z * s, Z = o.oz + mx * s + z * c
        x += l
        nu.push(x)
        if (o.inne(X, Z) > 0.125) continue
        const mork = r() < o.mork
        sten(X, Z, l / 2, H / 2, o.rot, o.y ?? 0.008, klamp((mork ? 0.26 + r() * 0.22 : 0.62 + r() * 0.34) * o.ljus(X, Z, r()), 0, 1.3), o.inne)
      }
      forra = nu
    }
  }
  const hal = (x: number, z: number) => Math.max(...BRUNNAR.map((b) => b.r * 1.07 - Math.hypot(x - b.x, z - b.z)))
  // Kantrad och bågen runt grusrabatten läggs ovanpå fältet
  const falt66 = (x: number, z: number) => Math.max(sdPoly(x, z, STEN66), 0.15 - sdRabatt(x, z), z - 6.86, -sdRekt(x, z, { x0: RABATT.x0 + 0.06, x1: RABATT.x1 - 0.06, z0: 5.5, z1: 8 }), -sdRekt(x, z, { x0: -0.02, x1: 4.23, z0: 2.5, z1: 3.15 }), hal(x, z))
  lagg({
    inne: falt66, rot: 0, ox: 0, oz: 0, x0: -7.7, x1: 10.9, z0: -0.7 - 0.02, z1: 7, mork: 0.16,
    // Ljusare, nyare sten längst åt sydväst, och renare sten under taket
    ljus: (x, z) => (x < -4.98 && z > 3.9 ? 1.32 : 1) * (z < 2.7 && x > 4 ? 0.92 : 1)
  })
  // Baksidan på 66: grå och beige om vartannat som på uppfarten
  lagg({ inne: (x, z) => Math.max(sdPoly(x, z, BAK66), 0.004 - sdPoly(x, z, STEN66), NARA.z0 - 0.05 - z), rot: 0, ox: 0, oz: 0, x0: -2.3, x1: 11.2, z0: NARA.z0 - 0.14, z1: 2, mork: 0.2, ljus: () => 0.96, stor: sno.w < 1000 ? 1.45 : 1 })
  for (let x: number = UPPFART_KANT[4][0]; x < 5.84;) { const l = [0.14, 0.175, 0.21, 0.21][Math.floor(r() * 4)]; if (x + l / 2 < RABATT.x0 || x + l / 2 > RABATT.x1) sten(x + l / 2, 6.93, l / 2, 0.07, 0, 0.0085, 0.6 + r() * 0.4, (X, Z) => sdPoly(X, Z, STEN66)); x += l }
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
  lagg({ inne: (x, z) => sdPoly(x, z, STEG.horn) + 0.1, rot: 0, ox: 0, oz: 0, x0: 4.2, x1: 6.1, z0: 0, z1: 1.45, mork: 0.16, ljus: () => 0.95, y: STEG.h })
  // Nr 68: snett mot huset, skarv mellan gammal och ny sten. Nr 64: samma sten, lite mörkare
  const v68 = Math.atan2(0.69 + 7.78, -10.44 + 4.93) + Math.PI / 2
  const skarv68 = (x: number, z: number) => (x + 8.36) * (2.36 + 3.98) - (z + 3.98) * (-12.34 + 8.36)
  lagg({ inne: (x, z) => sdPoly(x, z, STEN68), rot: v68, ox: -12, oz: -1, x0: -14, x1: 12, z0: -12, z1: 13, mork: 0.3, ljus: (x, z) => (skarv68(x, z) > 0 ? 1.12 : 0.74) })
  {
    // Kantstenar mot planteringen vid 68: en mjuk kurva genom hörnen, varje sten vriden efter tangenten
    const K = STEN68.slice(0, 11), P: Pt[] = []
    for (let k = 0; k < K.length - 1; k++) for (let i = 0; i < 40; i++) {
      const t = i / 40, [a, b, c, d] = [K[Math.max(0, k - 1)], K[k], K[k + 1], K[Math.min(K.length - 1, k + 2)]]
      P.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)) as unknown as Pt)
    }
    for (let i = 1, gick = 0; i < P.length; i++) {
      const [ax, az] = P[i - 1], [bx, bz] = P[i], a = Math.atan2(bz - az, bx - ax)
      gick += Math.hypot(bx - ax, bz - az)
      if (gick < 0.108) continue
      gick -= 0.108
      sten(bx + Math.sin(a) * 0.04, bz - Math.cos(a) * 0.04, 0.052, 0.075, a + (r() - 0.5) * 0.06, 0.014, 0.6 + r() * 0.4, () => -1)
    }
  }
  const falt64 = (x: number, z: number) => Math.max(sdPoly(x, z, STEN64), -Math.min(sdRekt(x, z, BADD64[0]), sdRekt(x, z, BADD64[1])))
  lagg({ inne: falt64, rot: 0, ox: 0, oz: 0.04, x0: 14.4, x1: 32.2, z0: -4.5, z1: 7, mork: 0.3, ljus: () => 0.82 })

  // Plattorna bakom 64: ljusa stora runt huset, mörka på uteplatsen
  const dack = (x: number, z: number) => sdRekt(x, z, DACK64), bak64 = (x: number, z: number) => Math.max(sdPoly(x, z, BAK64), NARA.z0 - z)
  lagg({ inne: (x, z) => Math.max(bak64(x, z), 0.004 - dack(x, z)), rot: 0, ox: 0, oz: 0, x0: 16.95, x1: 32, z0: NARA.z0, z1: -4.4, mork: 0, ljus: () => 1.12, platta: 0.5 })
  lagg({ inne: (x, z) => Math.max(bak64(x, z), dack(x, z)), rot: 0, ox: 0, oz: 0, x0: 17.95, x1: 21.7, z0: NARA.z0, z1: -10.39, mork: 0, ljus: () => 0.1, platta: 0.45 })

  const attr = (d: number[], n: number) => new BufferAttribute(new Float32Array(d), n)
  const delat = { position: attr(pos, 3), normal: attr(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3), lok: attr(lok, 2), matt: attr(matt, 3), slag: attr(slag, 4) }, mat = stenmaterial(sno)
  return tomter.map(({ idx, dolda }) => {
    const g = new BufferGeometry(), alla = [...idx, ...dolda], ram = new Box3(), v = new Vector3()
    for (const [namn, a] of Object.entries(delat)) g.setAttribute(namn, a)
    g.setIndex(alla)
    for (const i of alla) ram.expandByPoint(v.fromArray(pos, i * 3))
    g.boundingBox = ram; g.boundingSphere = ram.getBoundingSphere(new Sphere())
    const o = new Mesh(g, mat)
    o.receiveShadow = true
    return { o, synliga: idx.length }
  })
}

function stenmaterial(sno: Snokarta) {
  const m = new MeshPhysicalNodeMaterial({ metalness: 0 }), p = T.positionGeometry.xz, L = T.attribute('lok', 'vec2'), M = T.attribute('matt', 'vec3'), S = T.attribute('slag', 'vec4')
  const grov = brus(p, 1.1).toVar(), fin = brus(p, 0.42).toVar(), stort = brus(p, 7.3).toVar()
  // Avstånd till stenens rundade kant, lite ojämn
  const q0 = L.add(fin.zw.sub(0.5).mul(0.006)), R = 0.02, q = q0.abs().sub(M.xy).add(R + 0.0038).toVar()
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
  let f: Nod = T.mix(T.vec3(0.15, 0.147, 0.137), T.vec3(0.305, 0.298, 0.274), T.smoothstep(0.1, 1.05, ton)).add(T.max(ton.sub(1), 0).mul(0.22))
  f = f.mul(T.mix(T.vec3(1.02, 1, 0.965), T.vec3(0.98, 1, 1.01), S.y)).mul(tf.sub(0.5).mul(1.35).add(1).max(0.2))
  f = f.mul(stort.x.mul(0.3).add(0.84)).mul(grov.y.mul(0.24).add(0.88))
  // Gången till entrén är mer sliten och brunare än uppfarten
  const gang = T.smoothstep(-0.6, 0.6, p.x).mul(T.smoothstep(6.6, 5.6, p.x)).mul(T.smoothstep(2.5, 3, p.y)).mul(grov.x.mul(0.6).add(0.55))
  f = f.mul(T.mix(T.vec3(1), T.vec3(0.87, 0.86, 0.77), gang))
  // Smuts drar in från fogen, slitna kanter är ljusare
  const inat = T.smoothstep(-0.03, 0, d.add(grov.z.sub(0.5).mul(0.02)))
  f = f.mul(inat.mul(0.26).mul(nar).oneMinus()).add(fas.mul(0.035).mul(nar).mul(fin.x))
  const sand = T.mix(T.vec3(0.047, 0.043, 0.036), T.vec3(0.03, 0.041, 0.015), T.smoothstep(0.42, 0.7, stort.y.mul(0.55).add(grov.x.mul(0.55)))).mul(fin.w.mul(0.9).add(0.5))
  f = T.mix(f, sand, fog)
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
