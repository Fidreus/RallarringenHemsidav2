// Asfalt, gräsmark, grus och den enklare marken längre bort. Allt i husramen.
import { BufferAttribute, BufferGeometry, CanvasTexture, ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, NoColorSpace } from 'three/webgpu'
import { uSno } from '../miljo'
import { slump } from '../slump'
import { textur } from '../texturer'
import type { Kvalitet } from '../typer'
import { T, brus, lut, markTextur, upp, type Nod } from './brus'
import { FLACK, flacktextur } from './flackar'
import { HUSKROPPAR, INFARTER, NARA, STEN64, STEN66, STEN68, VAGAR, klamp, sdGras, sdGrus, sdHus, sdJord, sdSten, sdVag } from './former'
import { markhojd } from './hojd'
import { snoPaMark, snofarg, type Snokarta } from './sno'

/** Rutnät i husramen. `med` avgör vilka rutor som tas med, `egna` ger en extra attributrad per hörn. */
function rutmark(x0: number, x1: number, z0: number, z1: number, s: number, med: (x: number, z: number) => boolean, y: (x: number, z: number) => number, egna?: { namn: string; n: number; f: (x: number, z: number) => number[] }) {
  const nx = Math.round((x1 - x0) / s), nz = Math.round((z1 - z0) / s), id = new Int32Array((nx + 1) * (nz + 1)).fill(-1), pos: number[] = [], ext: number[] = [], idx: number[] = []
  const nod = (i: number, j: number) => {
    const k = j * (nx + 1) + i
    if (id[k] < 0) { id[k] = pos.length / 3; const x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz; pos.push(x, y(x, z), z); if (egna) ext.push(...egna.f(x, z)) }
    return id[k]
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (!med(x0 + ((x1 - x0) * (i + 0.5)) / nx, z0 + ((z1 - z0) * (j + 0.5)) / nz)) continue
    const a = nod(i, j), b = nod(i + 1, j), c = nod(i, j + 1), d = nod(i + 1, j + 1)
    if ((i + j) & 1) idx.push(a, c, b, b, c, d)
    else idx.push(a, c, d, a, d, b)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  if (egna) g.setAttribute(egna.namn, new BufferAttribute(new Float32Array(ext), egna.n))
  return g
}
/** Ritade texturer som ska städas när delen kastas. */
export const egnaTexturer: CanvasTexture[] = []
const P = (): Nod => T.positionGeometry.xz
const yta = (g: BufferGeometry, m: MeshStandardNodeMaterial) => { const o = new Mesh(g, m); o.receiveShadow = true; return o }

/** Upprepningsfri textur: samma bild i två storlekar och vinklar, blandade med brus. */
function tvalager(t: { f: Nod; n: Nod }, p: Nod, meter: number, val: Nod, meter2 = meter * 1.37) {
  const p2 = T.vec2(p.x.mul(0.819).sub(p.y.mul(0.574)), p.x.mul(0.574).add(p.y.mul(0.819))), u1 = p.div(meter), u2 = p2.div(meter2).add(0.37)
  const m = T.smoothstep(0.35, 0.65, val), n2 = T.texture(t.n, u2), l2 = lut(n2)
  // Lutningen i det vridna lagret vrids tillbaka
  const l2v = T.vec2(l2.x.mul(0.819).add(l2.y.mul(0.574)), l2.y.mul(0.819).sub(l2.x.mul(0.574))), n1 = T.texture(t.n, u1)
  return { f: T.mix(T.texture(t.f, u1).rgb, T.texture(t.f, u2).rgb, m), l: T.mix(lut(n1), l2v, m), h: T.mix(n1.z, n2.z, m) }
}

// --- Asfalt ---
const VX0 = -26, VX1 = 39, VZ0 = 6.8, VZ1 = 14.2
/** Sprickor (r), lagningar (g) och fläckar (b) på gatan utanför, ritade en gång. */
function vagritning(kval: Kvalitet) {
  const c = document.createElement('canvas'), sk = kval === 'lag' ? 32 : 63
  c.width = Math.round((VX1 - VX0) * sk); c.height = Math.round((VZ1 - VZ0) * sk)
  const k = c.getContext('2d')!, r = slump(8414), X = (x: number) => (x - VX0) * sk, Z = (z: number) => (z - VZ0) * sk
  k.fillStyle = '#000'; k.fillRect(0, 0, c.width, c.height)
  k.globalCompositeOperation = 'lighter'
  k.lineJoin = 'round'
  k.lineCap = 'butt'
  const linje = (p: number[][], farg: string, bredd: number, hack = 0.05) => {
    k.strokeStyle = farg
    k.lineWidth = bredd * sk
    k.beginPath()
    p.forEach(([x, z], i) => {
      if (!i) return k.moveTo(X(x), Z(z))
      const [ax, az] = p[i - 1], n = Math.max(2, Math.round(Math.hypot(x - ax, z - az) / 0.12))
      for (let q = 1; q <= n; q++) k.lineTo(X(ax + ((x - ax) * q) / n + (r() - 0.5) * hack), Z(az + ((z - az) * q) / n + (r() - 0.5) * hack))
    })
    k.stroke()
  }
  // Den långa skarven och den svagare mittskarven
  const skarv = [[VX0, 8.62], [-4, 8.5], [1, 8.44], [8, 8.36], [17, 8.25], [VX1, 8.12]]
  linje(skarv, 'rgb(120,0,0)', 0.026, 0.014)
  linje([[VX0, 11.2], [0, 11.02], [6.4, 11.05]], 'rgb(84,0,0)', 0.022, 0.016)
  linje([[9.5, 11.02], [VX1, 10.9]], 'rgb(70,0,0)', 0.022, 0.016)
  // Tvärsprickor och en krackelerad fläck
  for (const [x, z0, z1] of [[-9.3, 8.5, 13.3], [2.6, 11, 13.4], [7.1, 8.36, 13.5], [14.2, 7.1, 11], [20.6, 8.2, 13.4], [28.1, 7.2, 13.2]]) {
    const p = [[x, z0]]
    while (p[p.length - 1][1] < z1) p.push([p[p.length - 1][0] + (r() - 0.5) * 0.5, p[p.length - 1][1] + 0.35 + r() * 0.3])
    linje(p, 'rgb(88,0,0)', 0.017, 0.05)
    const m = p[Math.floor(p.length / 2)]
    linje([m, [m[0] + 0.5 * (r() - 0.3), m[1] + 0.25], [m[0] + 0.9, m[1] + 0.2 * r()]], 'rgb(66,0,0)', 0.014, 0.05)
  }
  for (let i = 0; i < 16; i++) { const a = [10.2 + r() * 1.6, 12.2 + r() * 1.1]; linje([a, [a[0] + r() - 0.5, a[1] + (r() - 0.5) * 0.7]], 'rgb(64,0,0)', 0.014, 0.05) }
  // Lagningar: den mörka kilen vid infarten, ljus rund lagning, två rektangulära
  // Kanterna är ojämna och hörnen rundade, som när massan har rakats ut för hand
  const poly = (p: number[][], g: number, hack = 0.035) => {
    const q: number[][] = []
    p.forEach(([x, z], i) => { const [bx, bz] = p[(i + 1) % p.length], n = Math.max(2, Math.round(Math.hypot(bx - x, bz - z) / 0.18)); for (let j = 0; j < n; j++) q.push([x + ((bx - x) * j) / n + (r() - 0.5) * hack * 2, z + ((bz - z) * j) / n + (r() - 0.5) * hack * 2]) })
    const mitt = (i: number) => { const [a, b] = [q[i % q.length], q[(i + 1) % q.length]]; return [X((a[0] + b[0]) / 2), Z((a[1] + b[1]) / 2)] as const }
    k.fillStyle = `rgb(0,${g},0)`; k.beginPath(); k.moveTo(...mitt(0))
    for (let i = 1; i <= q.length; i++) k.quadraticCurveTo(X(q[i % q.length][0]), Z(q[i % q.length][1]), ...mitt(i))
    k.fill()
    // Fogen runt lagningen är seg och mörk
    k.strokeStyle = 'rgb(58,0,0)'; k.lineWidth = 0.022 * sk; k.stroke()
  }
  poly([[-8.2, 6.8], [-3.75, 6.8], [-3.8, 7.09], [-4.05, 7.28], [-4.66, 7.58], [-5.9, 7.63], [-8.2, 7.7]], 230)
  poly([[23.2, 9.2], [24.9, 9.15], [24.95, 10.6], [23.25, 10.65]], 190)
  poly([[-15.5, 11.2], [-13.2, 11.0], [-13.1, 12.1], [-15.4, 12.3]], 150)
  k.fillStyle = 'rgb(0,70,0)'; k.beginPath(); k.ellipse(X(-4.7), Z(8.75), 0.55 * sk, 0.5 * sk, 0, 0, 7); k.fill()
  // Fukt som dröjer kvar i svackan mot andra sidan, och droppar av olja
  for (const [x, z, a, b, s] of [[7.2, 11.95, 1.5, 0.62, 0.75], [6.3, 12.2, 0.9, 0.42, 0.5], [8.1, 11.7, 0.7, 0.4, 0.4], [-2.2, 12.6, 1.4, 0.35, 0.45], [15.5, 12.7, 2.2, 0.4, 0.45], [3.4, 13.1, 1.8, 0.25, 0.4]]) for (let q = 0; q < 7; q++) {
    const cx = X(x + (r() - 0.5) * a), cz = Z(z + (r() - 0.5) * b), R = (0.35 + r() * 0.4) * a * sk, g = k.createRadialGradient(0, 0, 0, 0, 0, R)
    g.addColorStop(0, `rgba(0,0,255,${s * 0.36})`); g.addColorStop(0.6, `rgba(0,0,255,${s * 0.22})`); g.addColorStop(1, 'rgba(0,0,255,0)')
    k.save(); k.translate(cx, cz); k.scale(1, (b / a) * 1.3); k.fillStyle = g; k.fillRect(-R, -R, 2 * R, 2 * R); k.restore()
  }
  for (let i = 0; i < 34; i++) {
    const x = VX0 + r() * (VX1 - VX0), z = 7.2 + r() * 6.1, q = (0.04 + 0.16 * r() ** 3) * sk, g = k.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), q)
    g.addColorStop(0, `rgba(0,0,255,${0.25 + 0.45 * r()})`); g.addColorStop(1, 'rgba(0,0,255,0)')
    k.fillStyle = g; k.fillRect(X(x) - q, Z(z) - q, 2 * q, 2 * q)
  }
  const t = new CanvasTexture(c)
  t.colorSpace = NoColorSpace
  t.flipY = false
  t.wrapS = t.wrapT = ClampToEdgeWrapping
  t.anisotropy = 8
  egnaTexturer.push(t)
  return t
}

const ASFALT = [0.254, 0.267, 0.27], ASFALTMORK = [0.075, 0.077, 0.076], JORD = [0.09, 0.068, 0.048]
export function asfalt(sno: Snokarta, kval: Kvalitet) {
  const g = rutmark(NARA.x0, NARA.x1, NARA.z0, NARA.z1, 0.5, (x, z) => sdVag(x, z) < 0.7 && z > -14 && !(z < 6.2 && x > -4), () => 0, { namn: 'kant', n: 2, f: (x, z) => [klamp(sdVag(x, z), -3, 1), klamp(sdSten(x, z) / 0.8)] })
  const m = new MeshPhysicalNodeMaterial({ metalness: 0 }), p = P(), stort = brus(p, 9.3).toVar(), litet = brus(p, 1.35).toVar(), rit = T.texture(vagritning(kval), p.sub(T.vec2(VX0, VZ0)).div(T.vec2(VX1 - VX0, VZ1 - VZ0))).toVar()
  const inne = T.step(VZ0, p.y).mul(T.step(p.y, VZ1))
  const a = tvalager(markTextur('asfalt') as never, p, 1.15, brus(p, 3.1).y)
  const kv = T.attribute('kant', 'vec2'), kant = kv.x, kn = kant.add(litet.y.sub(0.5).mul(0.35)).add(stort.x.sub(0.5).mul(0.3))
  // Remsan närmast tomten är lagd senare: finare och lite mörkare
  const nyare = T.smoothstep(8.52, 8.44, p.y.add(p.x.mul(0.0125))).mul(T.step(-8, p.x)).mul(inne)
  const spricka = T.smoothstep(0.2, 0.46, rit.x.add(litet.w.sub(0.5).mul(0.22)).mul(T.step(0.02, rit.x))).mul(inne).toVar()
  const lagat = T.smoothstep(0.1, 0.16, rit.y).mul(rit.y).mul(inne)
  const korn = a.f.sub(0.5)
  let f: Nod = T.mix(T.vec3(...ASFALT), T.vec3(...ASFALTMORK), nyare.mul(0.16).add(lagat.mul(0.85)).min(1))
  f = f.mul(stort.x.mul(0.2).add(0.9)).mul(stort.y.mul(0.12).add(0.94)).mul(litet.x.mul(0.12).add(0.94))
  // Slitna hjulstråk är ljusare och blankare
  const strak = T.sin(p.y.sub(7.4).mul(2.05)).mul(0.5).add(0.5).mul(inne)
  f = f.mul(strak.mul(0.09).add(0.95))
  f = f.mul(korn.mul(2.3).add(1).max(0.15)).add(T.smoothstep(0.62, 0.9, a.f.x).mul(0.09))
  f = f.mul(T.smoothstep(0.35, 0.62, a.h.add(litet.z.mul(0.12))).mul(0.35).add(0.68))
  // Remsan mot tomten är mörkare och brunare, mest framför gången och gräsmattan
  const hus = T.smoothstep(7.95, 6.95, p.y.add(litet.x.sub(0.5).mul(0.5)).add(stort.z.sub(0.5).mul(0.35))).mul(inne).mul(T.step(p.y, 9)), mest = T.max(T.smoothstep(0.2, 1, p.x).mul(T.smoothstep(3.6, 2.6, p.x)), T.smoothstep(7.4, 8.6, p.x).mul(T.smoothstep(13.6, 12.4, p.x)))
  f = f.mul(T.mix(T.vec3(1), T.vec3(0.64, 0.6, 0.545), hus.mul(mest.mul(0.4).add(0.6))))
  // Finkornig jord och löst grus samlas mot kanterna, mossgrönt längst ut
  const jord = T.smoothstep(-0.36, 0.06, kn).mul(T.smoothstep(0.4, 0.72, litet.z.mul(0.7).add(litet.x.mul(0.3)).add(kn.mul(0.5)).add(0.1))).mul(kv.y.mul(0.85).add(0.15)).toVar()
  f = T.mix(f, T.vec3(...JORD).mul(a.f.mul(1.7).add(0.25)).mul(litet.w.mul(0.7).add(0.65)), jord.mul(0.8))
  f = T.mix(f, T.vec3(0.04, 0.048, 0.02), T.smoothstep(-0.16, 0.1, kn).mul(litet.x).mul(0.6).mul(kv.y))
  // Barr, löv och småsten som blåst ihop: glesa korn, tätare mot kanten
  const smul = brus(p, 0.19).toVar(), strott = T.smoothstep(0.76, 0.82, smul.z.add(T.smoothstep(-1.1, 0, kn).mul(0.12))).mul(T.smoothstep(0.012, 0.004, T.fwidth(p.x).add(T.fwidth(p.y))))
  f = T.mix(f, T.mix(T.vec3(0.15, 0.1, 0.055), T.vec3(0.36, 0.34, 0.31), T.step(0.52, smul.x)), strott.mul(0.6))
  f = T.mix(f, T.vec3(0.03, 0.028, 0.026), spricka.mul(0.88))
  const fukt = T.smoothstep(0.2, 0.66, rit.z.add(litet.x.sub(0.5).mul(0.95)).add(litet.z.sub(0.5).mul(0.5)).add(stort.w.sub(0.5).mul(0.3)).mul(T.smoothstep(0, 0.1, rit.z))).mul(inne).toVar()
  f = f.mul(fukt.mul(0.2).oneMinus())
  m.colorNode = f
  m.roughnessNode = T.float(0.93).sub(strak.mul(0.06)).sub(fukt.mul(0.22)).add(jord.mul(0.05))
  const d = T.fwidth(p.x).add(T.fwidth(p.y)), styrka = T.smoothstep(0.02, 0.002, d).mul(0.75).add(0.3)
  const l = a.l.mul(styrka).add(litet.zw.sub(0.5).mul(0.05)).add(T.vec2(0, spricka.mul(0.5).mul(T.smoothstep(0.02, 0.004, d))))
  snoPaMark(m, sno, p, l, 0.36, 0.62)
  return yta(g, m)
}

// --- Gräsmark ---
/** Gräsytans färg. Gulnar i fläckar som på fotot (mest mot häcken), mörkare grönt annars. */
function grasfarg(p: Nod, tx: { f: Nod; n: Nod }, enkel = false) {
  const stort = brus(p, 23).toVar(), litet = brus(p, 3.7).toVar()
  const t = enkel ? { f: T.texture(tx.f, p.div(2.4)).rgb, l: T.vec2(0, 0), h: T.float(0.5) } : tvalager(tx as never, p, 1.2, litet.y, 1.9)
  const torrt = T.smoothstep(0.45, 0.85, stort.y.mul(0.55).add(litet.x.mul(0.5))).toVar()
  let f: Nod = T.mix(T.vec3(0.043, 0.092, 0.017), T.vec3(0.078, 0.132, 0.028), litet.x)
  f = T.mix(f, T.vec3(0.19, 0.18, 0.065), torrt.mul(0.45))
  f = f.mul(stort.x.mul(0.35).add(0.82))
  // Klöver och småfläckar, en till fem decimeter
  const sma = brus(p, 2.1), tuv = brus(p, 0.85)
  f = T.mix(f, f.mul(T.vec3(0.68, 0.9, 0.95)), T.smoothstep(0.5, 0.72, sma.x)).mul(sma.z.mul(0.5).add(0.75)).mul(tuv.z.mul(0.95).add(0.275)).mul(T.vec3(0.63, 0.77, 0.54))
  // Den gemensamma ytan på andra sidan gatan är äldre, mörkare gräs
  f = f.mul(T.smoothstep(13, 13.8, p.y).mul(0.2).oneMinus())
  return { f: f.mul(t.f.mul(2.1).add(0.12)), l: t.l, torrt }
}
export function gras(sno: Snokarta, kval: Kvalitet) {
  const med = (x: number, z: number) => sdGras(x, z) < 0.35 && sdHus(x, z) > -0.3, att = { namn: 'kant', n: 1, f: (x: number, z: number) => [klamp(sdGras(x, z), -2, 1)] }
  const narmast = (x: number, z: number) => x > 5 && x < 15 && z > -4 && z < 8
  const g1 = rutmark(NARA.x0, NARA.x1, NARA.z0, NARA.z1, 0.5, (x, z) => med(x, z) && !narmast(x, z), markhojd, att), g2 = rutmark(5, 15, -4, 8, kval === 'lag' ? 0.5 : 0.25, med, markhojd, att)
  const m = new MeshStandardNodeMaterial({ metalness: 0 }), p = P(), tx = markTextur('gras') as never as { f: Nod; n: Nod }, y = grasfarg(p, tx), b = brus(p, 0.8), kant = T.attribute('kant', 'float')
  // Fransig kant: enstaka tuvor når ut över stenen och asfalten
  m.maskNode = kant.add(brus(p, 2.7).x.sub(0.5).mul(T.step(13, p.y).mul(0.1).add(0.08))).add(b.x.sub(0.5).mul(0.09)).add(b.w.sub(0.5).mul(0.08)).lessThan(0.03)
  const ute = T.smoothstep(-0.28, 0, kant).mul(b.y), bort = T.step(13, p.y)
  const fl = T.texture(flacktextur(), p.sub(T.vec2(FLACK.x0, FLACK.z0)).div(T.vec2(FLACK.x1 - FLACK.x0, FLACK.z1 - FLACK.z0))).toVar(), stra = y.f.g.mul(6).clamp(0.45, 1.4)
  const glest = brus(p, 1.3)
  let f: Nod = T.mix(y.f, T.vec3(0.2, 0.185, 0.078).mul(stra).mul(glest.z.mul(0.5).add(0.75)), fl.x.mul(T.smoothstep(0.12, 0.62, glest.x.mul(0.6).add(glest.z.mul(0.5)))).mul(0.85))
  f = f.mul(T.mix(T.vec3(1), T.vec3(0.72, 0.9, 0.78), fl.y))
  // Brun, mossig jord där gräset är glest: utmed häcken och plattorna, och i kanten mot gatan
  const jordig = T.max(fl.z.mul(0.85), bort.mul(T.smoothstep(-0.55, -0.02, kant.add(b.x.sub(0.5).mul(0.5)))).mul(0.8)).toVar()
  const torrkant = T.mix(T.vec3(0.13, 0.108, 0.05), T.vec3(0.085, 0.1, 0.034), T.smoothstep(0.4, 0.6, b.z)) // gulnat gräs mot asfalten
  f = T.mix(f, T.mix(T.mix(T.vec3(0.062, 0.046, 0.03), T.vec3(0.045, 0.058, 0.02), T.smoothstep(0.45, 0.7, b.z)), torrkant, bort).mul(stra), jordig)
  m.colorNode = T.mix(f, f.mul(T.vec3(1.5, 1.1, 1)), ute.mul(0.5).mul(bort.oneMinus())).mul(T.smoothstep(0.06, -0.12, kant).mul(0.45).add(0.55))
  m.roughnessNode = T.float(0.96)
  snoPaMark(m, sno, p, T.vec2(T.normalGeometry.x, T.normalGeometry.z).add(y.l.mul(0.8)), 0.62, 0.8)
  return [yta(g1, m), yta(g2, m)]
}

// --- Grus och jord under planteringar, utmed husen och under häcken ---
export function grus(sno: Snokarta) {
  const g = rutmark(NARA.x0, NARA.x1, NARA.z0, NARA.z1, 0.5, (x, z) => sdGras(x, z) > -0.7 && sdVag(x, z) > -0.75 && sdSten(x, z) > -0.75 && sdHus(x, z) > -0.75, () => -0.006, {
    namn: 'slag', n: 2, f: (x, z) => [klamp(0.5 - sdJord(x, z) / 0.5), klamp(0.5 - sdGrus(x, z) / 0.5)]
  })
  const m = new MeshStandardNodeMaterial({ metalness: 0 }), p = P(), slag = T.attribute('slag', 'vec2'), t = tvalager(markTextur('grus') as never, p, 2.6, brus(p, 2.3).y, 1.9), b = brus(p, 1.7)
  const jord = T.smoothstep(0.35, 0.65, slag.x.add(b.y.sub(0.5).mul(0.4)))
  // Rosagrå granitmakadam enligt fotot
  let f: Nod = T.mix(T.vec3(0.262, 0.238, 0.218), T.vec3(0.215, 0.217, 0.21), b.x).mul(T.mix(T.vec3(0.8), T.vec3(1), slag.y))
  f = f.mul(t.f.mul(2.3).sub(0.2).max(0.05)).mul(brus(p, 1.2).z.mul(1.5).add(0.17))
  f = T.mix(f, T.vec3(0.07, 0.047, 0.032).mul(t.f.mul(2.4).sub(0.35).max(0.12)).mul(b.x.add(0.45)), jord.mul(0.93))
  m.colorNode = f
  m.roughnessNode = T.float(0.95)
  m.aoNode = t.h.mul(0.8).add(0.4).min(1)
  snoPaMark(m, sno, p, t.l.mul(1.1), 0.6, 0.6)
  return yta(g, m)
}

// --- Området runt om, enklare ---
const R = 240, MX = 5, MZ = 5
function omradeskarta(kval: Kvalitet) {
  const S = kval === 'lag' ? 1024 : 2048, c = document.createElement('canvas'), sk = S / (2 * R)
  c.width = c.height = S
  const k = c.getContext('2d')!, X = (x: number) => (x - MX + R) * sk, Z = (z: number) => (z - MZ + R) * sk
  k.fillStyle = '#000'; k.fillRect(0, 0, S, S)
  k.lineJoin = k.lineCap = 'round'
  const poly = (p: readonly (readonly [number, number])[]) => { k.beginPath(); p.forEach(([x, z], i) => (i ? k.lineTo(X(x), Z(z)) : k.moveTo(X(x), Z(z)))); k.closePath(); k.fill() }
  // blå = grus utmed hus, grön = stenlagt, röd = asfalt
  k.strokeStyle = k.fillStyle = '#00f'
  for (const h of HUSKROPPAR) { poly(h.p); k.lineWidth = 0.9 * sk; k.stroke() }
  k.fillStyle = '#0f0'
  for (const i of INFARTER) poly([[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [i.cx + i.ux * i.l * a + i.uz * i.b * b, i.cz + i.uz * i.l * a - i.ux * i.b * b] as const))
  ;[STEN64, STEN66, STEN68].forEach(poly)
  // Hjulspåren (syns bara i snö) är de smala banden med lite lägre rött
  for (const [farg, b] of [['#f00', 0], ['#cc0000', 0.98], ['#f00', 0.38]] as const) for (const v of VAGAR) { k.strokeStyle = farg; k.lineWidth = (b || v.w) * 2 * sk; k.beginPath(); v.linje.forEach(([x, z], i) => (i ? k.lineTo(X(x), Z(z)) : k.moveTo(X(x), Z(z)))); k.stroke() }
  const t = new CanvasTexture(c)
  t.colorSpace = NoColorSpace
  t.flipY = false
  t.wrapS = t.wrapT = ClampToEdgeWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.anisotropy = 8
  egnaTexturer.push(t)
  return t
}
export function omrade(kval: Kvalitet) {
  // Fyra remsor runt det detaljerade området och ett skyddsnät en bit under det
  const F = 520, { x0, x1, z0, z1 } = NARA, rekt = [[-F, F, -F, z0, 0], [-F, F, z1, F, 0], [-F, x0, z0, z1, 0], [x1, F, z0, z1, 0], [x0, x1, z0, z1, -0.07]], pos: number[] = [], idx: number[] = []
  for (const [a, b, c, d, y] of rekt) { const n = pos.length / 3; pos.push(a, y, c, b, y, c, a, y, d, b, y, d); idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3) }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setIndex(idx)
  const m = new MeshStandardNodeMaterial({ metalness: 0 }), p = P(), b = brus(p, 2.9).toVar(), k = T.texture(omradeskarta(kval), p.sub(T.vec2(MX - R, MZ - R)).div(2 * R)).toVar(), y = grasfarg(p, markTextur('gras') as never, true)
  const skarp = (v: Nod) => T.smoothstep(0.36, 0.64, v.add(b.z.sub(0.5).mul(0.22)))
  const vag = skarp(k.x).toVar(), sten = skarp(k.y).mul(vag.oneMinus()).toVar(), gr = skarp(k.z)
  // Långt bort övergår gräsmattorna i ängsmark och skogsbryn
  const avst = p.sub(T.vec2(MX, MZ)).length(), stort = brus(p, 61)
  let f: Nod = T.mix(y.f, y.f.mul(T.vec3(1.25, 1.05, 0.95)), T.smoothstep(0.35, 0.7, stort.x))
  f = T.mix(f, T.vec3(0.05, 0.062, 0.028), T.smoothstep(150, 300, avst).mul(0.8))
  const fa = T.texture(markTextur('asfalt').f, p.div(2.1)).rgb
  f = T.mix(f, T.vec3(0.24, 0.21, 0.19).mul(fa.mul(1.4).add(0.3)), gr)
  // Marksten på håll: rader med varierande grå ton
  const rad = T.floor(p.y.div(0.14)), ruta = T.floor(p.x.div(0.2).add(T.hash(rad.add(4000)).mul(7))), ton = T.hash(ruta.add(5000).mul(3.7).add(rad.add(4000).mul(91.3)))
  const d = T.fwidth(p.x).add(T.fwidth(p.y)), fog = T.max(T.smoothstep(0.42, 0.49, T.fract(p.y.div(0.14)).sub(0.5).abs()), T.smoothstep(0.45, 0.49, T.fract(p.x.div(0.2).add(T.hash(rad.add(4000)).mul(7))).sub(0.5).abs())).mul(T.smoothstep(0.12, 0.02, d))
  f = T.mix(f, T.vec3(0.3, 0.285, 0.255).mul(T.mix(1, ton.mul(0.5).add(0.7), T.smoothstep(0.35, 0.05, d))).mul(fa.mul(0.7).add(0.65)).mul(fog.mul(0.5).oneMinus()), sten)
  f = T.mix(f, T.vec3(...ASFALT).mul(fa.mul(1.5).add(0.25)).mul(b.x.mul(0.25).add(0.86)).mul(stort.y.mul(0.25).add(0.86)), vag)
  // Snö: orörd på gräs, uppkörd på vägar
  const n = T.smoothstep(0.02, 0.5, uSno.add(b.w.sub(0.5).mul(0.2)).add(b.z.sub(0.5).mul(0.2)))
  const s2 = brus(p, 7.7), hjul = T.smoothstep(0.98, 0.84, k.x).mul(T.smoothstep(0.62, 0.78, k.x)).toVar(), bar = T.smoothstep(0.4, 0.62, s2.y.mul(0.6).add(b.y.mul(0.5))).mul(hjul.mul(vag).add(sten.mul(0.45)).add(vag.mul(0.07)).min(1))
  m.colorNode = T.mix(f.mul(T.mix(1, 0.6, uSno)), snofarg(vag.mul(0.5).mul(b.x.add(0.4)).add(hjul.mul(0.25)).min(1), b), n.mul(bar.mul(0.8).oneMinus()))
  m.roughnessNode = T.mix(T.float(0.95), T.float(0.6), bar.mul(uSno))
  const sn = T.texture(textur('mark/sno_n.jpg'), p.div(0.9))
  m.normalNode = upp(b.zw.sub(0.5).mul(0.12).add(s2.xy.sub(0.5).mul(0.2)).add(lut(sn, T.mix(0.05, 0.3, uSno))))
  const o = yta(g, m)
  o.frustumCulled = false
  return o
}
