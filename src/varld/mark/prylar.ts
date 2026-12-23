// Fasta saker på marken: brunnslock, elskåp, sopkärl, slipers, laddstolpe, lastpallar, lampor, gatlykta och utemöbler.
import { BufferAttribute, BufferGeometry, Color, InstancedMesh, Matrix4, Mesh, MeshStandardNodeMaterial, Quaternion, SpotLight, Vector3 } from 'three/webgpu'
import { medSno, uNatt, uSno } from '../miljo'
import { slump } from '../slump'
import { BRUNNAR, ELSKAP, GATLYKTA, MURAR, SOPKARL, TRADGARDSLAMPA, UPPFART_KANT, VENTIL } from '../tomt'
import type { Kvalitet } from '../typer'
import { Bygge, matris, svarv, type V3, type Yta } from './bygge'
import { T, brus, markTextur, type Nod } from './brus'

const ALU: Yta = { farg: [0.62, 0.62, 0.6], ra: 0.38, metall: 0.25 }
const VAV: Yta = { farg: [0.118, 0.116, 0.112], ra: 0.85, slag: 3 }
const SVART: Yta = { farg: [0.018, 0.018, 0.02], ra: 0.42 }
const JARN: Yta = { farg: [0.085, 0.052, 0.042], ra: 0.68, metall: 0.35, slag: 4 }

export { TRADGARDSLAMPA }
export const LADDSTOLPE = { x: -4.9, z: -0.42, h: 1.22 }
export const UTEBORD = { x: 8.02, z: 0.72, h: 0.72, r: 0.3 }
export const STOLAR = [{ x: 7.2, z: 0.98, rot: 0.42 }, { x: 8.98, z: 0.95, rot: -0.2 }]
/** Låg avsats framför entrédörren: hörnen i husramen, 8 cm hög. */
export const STEG = { h: 0.08, horn: [[4.23, 0.01], [6.08, 0.01], [6.08, 0.98], [5.52, 1.5], [4.23, 1.5]] as [number, number][] }

function lock(b: Bygge, x: number, z: number, r: number, y = 0.017, slat = false) {
  // Ram, lock och mönster av upphöjda knastrar i ringar
  b.svarv([[r * 1.0, -0.02], [r * 1.08, -0.02], [r * 1.08, y + 0.002], [r * 1.0, y + 0.002]], JARN, [x, 0, z], 36)
  b.svarv([[r * 0.975, y - 0.01], [r * 0.975, y - 0.001], [r * 0.93, y], [r * 0.93, y - 0.004], [0, y - 0.004]], JARN, [x, 0, z], 36)
  if (r < 0.15) { b.lada(r * 0.5, 0.004, r * 0.16, JARN, [x, y - 0.002, z], [0, 0.6, 0], 0.001); return }
  if (!slat) for (const [rr, n] of [[0.8, 22], [0.62, 17], [0.44, 12], [0.26, 7]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rr * 3; b.lada(r * 0.13, 0.006, r * 0.09, JARN, [x + Math.cos(a) * r * rr, y - 0.003, z + Math.sin(a) * r * rr], [0, -a, 0], 0) }
  b.svarv([[r * 0.13, y - 0.004], [r * 0.13, y], [0, y]], JARN, [x, 0, z], 12)
}

function karl(b: Bygge, x: number, z: number, rot: number) {
  // 190-literskärl, bredd 0,56 djup 0,68 höjd 1,06, framsidan åt +z i egen ram
  b.bas = matris([x, 0, z], [0, rot, 0])
  const plast: Yta = { farg: [0.022, 0.023, 0.025], ra: 0.5 }, seg = 5
  const g = b.lada(0.54, 0.88, 0.6, plast, [0, 0.53, 0], undefined, 0.03, 2), p = g.attributes.position, inv = b.bas.clone().invert(), v = new Vector3()
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(inv); const t = (v.y - 0.09) / 0.88, k = 0.8 + 0.2 * t; v.set(v.x * k, v.y, v.z * (0.78 + 0.22 * t) - (1 - t) * 0.03); v.applyMatrix4(b.bas); p.setXYZ(i, v.x, v.y, v.z) }
  g.computeVertexNormals()
  b.lada(0.58, 0.035, 0.65, plast, [0, 0.965, 0.0], undefined, 0.012, 2)
  // Lock med svag välvning, handtag fram och gångjärn bak
  b.lada(0.585, 0.05, 0.69, { farg: [0.03, 0.031, 0.034], ra: 0.46 }, [0, 1.005, 0.015], [0.035, 0, 0], 0.022, 2)
  b.lada(0.47, 0.022, 0.52, { farg: [0.03, 0.031, 0.034], ra: 0.46 }, [0, 1.033, 0.0], [0.035, 0, 0], 0.01, 2)
  b.lada(0.3, 0.03, 0.06, plast, [0, 0.99, 0.37], undefined, 0.012, 2)
  for (const s of [-1, 1]) b.lada(0.03, 0.05, 0.12, plast, [s * 0.2, 1.0, -0.37], undefined, 0.008)
  b.stang([-0.22, 1.01, -0.42], [0.22, 1.01, -0.42], plast, 0.016)
  for (let i = 0; i < seg; i++) b.lada(0.018, 0.6, 0.012, plast, [-0.18 + i * 0.09, 0.5, 0.263], [-0.09, 0, 0], 0.005)
  for (const s of [-1, 1]) b.lagg(svarv([[0, -0.03], [0.06, -0.03], [0.095, -0.026], [0.1, 0], [0.095, 0.026], [0.06, 0.03], [0, 0.03]], 20), { farg: [0.012, 0.012, 0.012], ra: 0.8 }, matris([s * 0.25, 0.1, -0.29], [0, 0, Math.PI / 2]))
  b.stang([-0.24, 0.1, -0.29], [0.24, 0.1, -0.29], ALU, 0.01)
  b.bas = new Matrix4()
}

function stol(b: Bygge, x: number, z: number, rot: number) {
  // Staplingsstol: platta ben, armstöd i ett stycke, sits och rygg i spänd väv. Framåt = +z
  b.bas = matris([x, 0, z], [0, rot, 0])
  const w = 0.27, ben: [number, number] = [0.018, 0.032]
  for (const s of [-1, 1]) {
    const X = s * w
    b.stang([X, 0.0, 0.25], [X * 0.985, 0.63, 0.215], ALU, ben)
    b.stang([X, 0.0, -0.29], [X * 0.985, 0.42, -0.2], ALU, ben); b.stang([X * 0.985, 0.42, -0.2], [X * 0.97, 0.64, -0.245], ALU, ben)
    b.stang([X * 0.97, 0.62, -0.24], [X * 0.965, 0.9, -0.335], ALU, ben)
    b.lada(0.04, 0.02, 0.52, ALU, [X, 0.64, -0.01], [0.03, 0, 0], 0.007)
    b.stang([X * 0.93, 0.425, 0.215], [X * 0.93, 0.4, -0.2], ALU, [0.022, 0.026])
    b.lada(0.022, 0.012, 0.036, SVART, [X, 0.006, 0.25], undefined, 0.003); b.lada(0.022, 0.012, 0.036, SVART, [X, 0.006, -0.29], undefined, 0.003)
  }
  b.stang([-w, 0.42, 0.22], [w, 0.42, 0.22], ALU, 0.012); b.stang([-w, 0.4, -0.2], [w, 0.4, -0.2], ALU, 0.012); b.stang([-w * 0.965, 0.89, -0.332], [w * 0.965, 0.89, -0.332], ALU, 0.011)
  // Väven: svagt nedhängd sits och buktig rygg, tunn men med tjocklek
  const duk = (p: (u: number, v: number) => V3, nu: number, nv: number) => {
    const pos: number[] = [], idx: number[] = []
    for (const o of [0.004, -0.004]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = p(i / nu, j / nv); pos.push(a[0], a[1] + o, a[2] + o * 0.5) }
    const n = (nu + 1) * (nv + 1)
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, c = a + nu + 1; idx.push(a, c, a + 1, a + 1, c, c + 1, a + n, a + 1 + n, c + n, a + 1 + n, c + 1 + n, c + n) }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals(); b.lagg(g, VAV)
  }
  const bu = (u: number) => 4 * u * (1 - u)
  duk((u, v) => [(u - 0.5) * 0.49, 0.428 - 0.018 * bu(u) - 0.014 * v, 0.225 - v * 0.43], 6, 5)
  duk((u, v) => [(u - 0.5) * 0.5, 0.46 + v * 0.43, -0.205 - v * 0.127 - 0.03 * bu(u) * (0.4 + 0.6 * v)], 6, 5)
  b.bas = new Matrix4()
}

function bord(b: Bygge) {
  const { x, z, h, r } = UTEBORD, vit: Yta = { farg: [0.72, 0.71, 0.67], ra: 0.42 }
  b.bas = matris([x, 0, z], [0, 0.35, 0])
  b.svarv([[0, h - 0.014], [r - 0.006, h - 0.014], [r, h - 0.008], [r, h - 0.003], [r - 0.006, h], [0, h]], vit, [0, 0, 0], 40)
  b.svarv([[r - 0.02, h - 0.03], [r - 0.012, h - 0.03], [r - 0.012, h - 0.012], [r - 0.02, h - 0.012]], vit, [0, 0, 0], 32)
  for (const s of [-1, 1]) {
    // Två hopfällbara kryss
    b.stang([-0.24, 0.0, s * 0.17], [0.2, h - 0.02, s * 0.12], vit, 0.009); b.stang([0.24, 0.0, s * 0.155], [-0.2, h - 0.02, s * 0.105], vit, 0.009)
  }
  b.stang([-0.24, 0.02, -0.17], [-0.24, 0.02, 0.17], vit, 0.008); b.stang([0.24, 0.02, -0.155], [0.24, 0.02, 0.155], vit, 0.008); b.stang([0, 0.36, -0.15], [0, 0.36, 0.15], vit, 0.007)
  b.bas = new Matrix4()
}

function pall(b: Bygge, m: Matrix4, r: () => number) {
  b.bas = m
  const t = (): Yta => { const v = 0.75 + r() * 0.5; return { farg: [0.34 * v, 0.265 * v, 0.18 * v], ra: 0.9, slag: 1 } }
  for (const z of [-0.345, -0.18, 0, 0.18, 0.345]) b.lada(1.2, 0.022, Math.abs(z) > 0.3 || z === 0 ? 0.143 : 0.1, t(), [0, 0.133, z], undefined, 0)
  for (const x of [-0.527, 0, 0.527]) { b.lada(0.143, 0.022, 0.8, t(), [x, 0.111, 0], [0, 0, 0], 0); for (const z of [-0.33, 0, 0.33]) b.lada(0.143, 0.078, z ? 0.1 : 0.143, t(), [x, 0.061, z], undefined, 0) }
  for (const z of [-0.33, 0, 0.33]) b.lada(1.2, 0.022, z ? 0.1 : 0.143, t(), [0, 0.011, z], undefined, 0)
  b.bas = new Matrix4()
}

export function prylar(kval: Kvalitet) {
  const enkel = kval === 'hog' ? [0, 1] : kval === 'mellan' ? [0.012, 0.8] : [1, 0.5]
  const b = new Bygge(enkel[0], enkel[1]), glas = new Bygge(enkel[0], enkel[1]), r = slump(9)
  for (const k of BRUNNAR) lock(b, k.x, k.z, k.r)
  lock(b, VENTIL.x, VENTIL.z, VENTIL.r, 0.007)
  lock(b, -13.3, 2.2, 0.32, 0.017, true) // brunnen på infarten vid 68
  SOPKARL.forEach((k, i) => karl(b, k.x, k.z, Math.PI / 2 - 0.12 + i * 0.2))

  // Lådan i rabatten: nästan svart med blå ton, grått lutande lock
  const bla: Yta = { farg: [0.012, 0.032, 0.072], ra: 0.5 }, e = ELSKAP
  b.bas = matris([e.x - 0.22, 0, e.z + 0.02], [0, 0.12, 0])
  b.lada(0.27, e.h - 0.06, 0.2, bla, [0, (e.h - 0.06) / 2 + 0.02, 0], undefined, 0.008, 2)
  b.lada(0.3, 0.035, 0.235, { farg: [0.075, 0.15, 0.215], ra: 0.42 }, [0, e.h - 0.015, 0.0], [0.07, 0, 0], 0.01, 2)
  b.lada(0.23, 0.33, 0.006, bla, [0, 0.25, 0.102], undefined, 0.002); b.lada(0.018, 0.045, 0.012, SVART, [0.085, 0.27, 0.106], undefined, 0.003)
  b.lada(0.31, 0.06, 0.24, { farg: [0.2, 0.2, 0.2], ra: 0.9, slag: 2 }, [0, 0.02, 0], undefined, 0.006)
  b.bas = new Matrix4()

  // Träkant mot planteringen, och den låga ljusa kanten bakom bilen
  const tra = (v: number): Yta => ({ farg: [0.15 * v, 0.093 * v, 0.066 * v], ra: 0.92, slag: 1 })
  for (let i = 1; i < UPPFART_KANT.length; i++) {
    const [ax, az] = UPPFART_KANT[i - 1], bx = UPPFART_KANT[i][0], bz = Math.min(6.55, UPPFART_KANT[i][1]), l = Math.hypot(bx - ax, bz - az), v = Math.atan2(bx - ax, bz - az), n = Math.max(1, Math.round(l / 2.4)), q = l / n
    // Hörnens gavlar möts, så att ingen springa syns när kanten svänger
    for (let k = 0; k < n; k++) {
      const m = (k + 0.5) / n, x = ax + (bx - ax) * m - Math.cos(v) * 0.03, z = az + (bz - az) * m + Math.sin(v) * 0.03
      for (const h of [0, 1]) b.lada(0.055, 0.118, q + 0.004, tra(0.75 + r() * 0.5), [x + (r() - 0.5) * 0.01, 0.05 + h * 0.12, z], [0, v + (r() - 0.5) * 0.006, (r() - 0.5) * 0.03], 0.006)
      b.lada(0.05, 0.3, 0.05, tra(0.7), [x - Math.cos(v) * 0.055 - (Math.sin(v) * q) / 3, 0.09, z + Math.sin(v) * 0.055 - (Math.cos(v) * q) / 3], [0, v, 0], 0.004)
    }
  }
  for (const h of [0, 1]) b.lada(1.42, 0.19, 0.045, { farg: [0.36, 0.35, 0.33], ra: 0.9, slag: 1 }, [-5.55, 0.1 + h * 0.195, -0.66 + h * 0.004], [0, -0.03, 0], 0.005)
  for (let z = -0.7; z > -9; z -= 2.4) b.lada(0.045, 0.15, 2.39, tra(1 + r() * 0.4), [-5.16, 0.06, z - 1.2], [0, 0, 0.02], 0.005)

  // Laddstolpe med blå diod
  const l = LADDSTOLPE
  b.lada(0.11, l.h, 0.09, SVART, [l.x, l.h / 2, l.z], undefined, 0.012, 2); b.lada(0.17, 0.27, 0.11, { farg: [0.02, 0.02, 0.022], ra: 0.25 }, [l.x, l.h - 0.12, l.z + 0.03], undefined, 0.025, 3)
  b.lada(0.2, 0.02, 0.18, JARN, [l.x, 0.01, l.z], undefined, 0.004)
  glas.lada(0.06, 0.008, 0.004, { farg: [0.05, 0.25, 1], ra: 7 }, [l.x, l.h - 0.06, l.z + 0.086])

  // Lastpallar lutade mot garagets långsida
  for (let i = 0; i < 3; i++) pall(b, matris([-4.28 - i * 0.155, 0.37, -2.35 - i * 0.12], [0, Math.PI / 2, 0]).multiply(matris([0, 0, 0], [Math.PI / 2 - 0.3 + i * 0.02, 0, 0])), r)

  // Lampa i gräset: smal svart stolpe, platt hatt, glasklot under
  const g = TRADGARDSLAMPA
  b.stang([g.x, -0.02, g.z], [g.x + 0.025, g.h, g.z + 0.03], SVART, 0.011)
  b.bas = matris([g.x + 0.025, g.h, g.z + 0.03], [0.05, 0, -0.04])
  b.svarv([[0, -0.004], [0.085, -0.006], [0.088, 0.0], [0.07, 0.014], [0.02, 0.028], [0, 0.03]], { farg: [0.03, 0.055, 0.055], ra: 0.35, metall: 0.4 }, [0, 0, 0], 22)
  b.svarv([[0.02, -0.16], [0.034, -0.155], [0.034, -0.14], [0.012, -0.135]], SVART, [0, 0, 0], 16)
  b.bas = new Matrix4()
  glas.svarv([[0.012, -0.135], [0.034, -0.125], [0.05, -0.09], [0.052, -0.06], [0.042, -0.025], [0.03, -0.008]], { farg: [1, 0.72, 0.42], ra: 3 }, [g.x + 0.025, g.h, g.z + 0.03], 18)

  // Gatlyktan: konisk galvad stolpe, arm mot gatan, platt armatur
  const L = GATLYKTA, stal: Yta = { farg: [0.42, 0.43, 0.435], ra: 0.5, metall: 0.55 }, hy = L.h
  b.svarv([[0.13, 0], [0.13, 0.015], [0.085, 0.02], [0.082, 0.035], [0.076, 1.2], [0.045, hy - 0.05], [0.04, hy], [0, hy + 0.005]], stal, [L.x, 0, L.z], 18)
  b.lada(0.075, 0.3, 0.02, { ...stal, farg: [0.36, 0.37, 0.375] }, [L.x, 0.75, L.z - 0.072], undefined, 0.006)
  b.stang([L.x, hy - 0.02, L.z], [L.x, hy + 0.12, L.z + 0.75], stal, 0.026, 12)
  b.bas = matris([L.x, hy + 0.135, L.z + 1.02], [-0.06, 0, 0])
  const sv: Yta = { farg: [0.2, 0.205, 0.21], ra: 0.45, metall: 0.4 }
  b.lada(0.24, 0.07, 0.62, sv, [0, 0.0, 0], undefined, 0.028, 3); b.lada(0.17, 0.03, 0.36, sv, [0, 0.045, -0.06], undefined, 0.012, 2)
  glas.bas = b.bas.clone()
  glas.lada(0.19, 0.012, 0.42, { farg: [1, 0.76, 0.5], ra: 13 }, [0, -0.036, 0.05], undefined, 0.004)
  b.bas = new Matrix4(); glas.bas = new Matrix4()

  // Kantsten runt avsatsen vid entrén
  for (let i = 1; i < STEG.horn.length - 1; i++) {
    const [ax, az] = STEG.horn[i], [cx, cz] = STEG.horn[i + 1], len = Math.hypot(cx - ax, cz - az), a = Math.atan2(cz - az, cx - ax), n = Math.max(2, Math.round(len / 0.205)), q = len / n
    for (let k = 0; k < n; k++) { const d = (k + 0.5) * q, v = 0.8 + r() * 0.4; b.lada(q - 0.005, STEG.h + 0.03, 0.1, { farg: [0.29 * v, 0.285 * v, 0.25 * v], ra: 0.9, slag: 2 }, [ax + ((cx - ax) * d) / len - Math.sin(a) * 0.05, STEG.h / 2 - 0.012 + (r() - 0.5) * 0.003, az + ((cz - az) * d) / len + Math.cos(a) * 0.05], [0, -a, 0], 0.008) }
  }

  for (const s of STOLAR) stol(b, s.x, s.z, s.rot)
  bord(b)

  const m = new MeshStandardNodeMaterial(), P = T.attribute('egen', 'vec3'), N = T.attribute('egenN', 'vec3').abs(), F = T.attribute('farg', 'vec3'), Y = T.attribute('yta', 'vec3'), slag = Y.z
  const ar = (n: number) => T.step(n - 0.5, slag).mul(T.step(slag, n + 0.5)), plan = T.vec2(P.x.add(P.z.mul(N.x)), P.y.add(P.z.mul(N.y)))
  const b1 = brus(plan, 0.55), b2 = brus(plan.add(3.3), 0.13)
  // Trä: fibrer längs den längsta ledden (x eller z)
  const tb = brus(T.vec2(T.mix(P.z, P.x, T.step(0.5, N.z)).mul(0.6).add(F.x.mul(40)), P.y.add(T.mix(P.x, P.z, T.step(0.5, N.y))).mul(9)), 0.7)
  const tf = T.texture(markTextur('betong').f, plan.div(0.7)).rgb
  let f: Nod = F.mul(b1.x.mul(0.16).add(0.92))
  f = T.mix(f, F.mul(tb.z.mul(0.75).add(tb.x.mul(0.5)).add(0.35)), ar(1))
  f = T.mix(f, F.mul(tf.mul(1.6).add(0.2)), ar(2))
  const v = T.sin(P.x.mul(2200)).mul(T.sin(P.y.add(P.z).mul(2200))), vn = T.smoothstep(0.004, 0.0006, T.fwidth(P.x).add(T.fwidth(P.y)).add(T.fwidth(P.z)))
  f = T.mix(f, F.mul(v.mul(0.5).mul(vn).add(1)), ar(3))
  f = T.mix(f, T.mix(F, T.vec3(0.13, 0.068, 0.04), b2.z.mul(b1.x)).mul(b2.w.mul(0.5).add(0.75)), ar(4))
  // Damm och stänk nära marken
  const lag = T.smoothstep(0.22, 0.0, T.positionGeometry.y.add(b1.y.mul(0.08)))
  m.colorNode = T.mix(f, T.vec3(0.13, 0.12, 0.1), lag.mul(0.28))
  m.roughnessNode = Y.x.add(b1.z.sub(0.5).mul(0.2)).add(lag.mul(0.2)).clamp(0.05, 1)
  m.metalnessNode = Y.y
  medSno(m, { lutning: [0.75, 0.96], brus: 0.35, styrka: 0.92 })
  // Det som ligger platt på marken eller är litet kastar ingen skugga som syns: det läggs sist, och skuggpasset stannar före
  const smatt = (g: BufferGeometry) => { g.computeBoundingBox(); g.computeBoundingSphere(); return g.boundingBox!.max.y < 0.06 || g.boundingSphere!.radius < 0.1 }
  const stort = b.delar.filter((g) => !smatt(g)), skuggantal = stort.reduce((s, g) => s + g.index!.count, 0)
  b.delar = [...stort, ...b.delar.filter((g) => !stort.includes(g))]
  const nat = b.klar(), o = new Mesh(nat, m)
  o.castShadow = o.receiveShadow = true
  o.onBeforeShadow = () => nat.setDrawRange(0, skuggantal)
  o.onAfterShadow = () => nat.setDrawRange(0, Infinity)

  const gm = new MeshStandardNodeMaterial({ roughness: 0.25, color: 0xd8d8d4 })
  gm.emissiveNode = T.attribute('farg', 'vec3').mul(T.attribute('yta', 'vec3').x).mul(uNatt)
  const lampglas = new Mesh(glas.klar(), gm)

  const ljus = new SpotLight(0xffd3a0, 0, 26, 1.15, 0.85, 2)
  ljus.position.set(L.x, hy + 0.05, L.z + 1.05)
  ljus.target.position.set(L.x - 1.2, 0, L.z + 3.2)
  return { delar: [o, lampglas, ljus, ljus.target], ljus }
}

/** Nedfallna björklöv på gatan och i vinklar, som i kvällsfotot. Sjunker undan när snön kommer. */
export function lov(kval: Kvalitet) {
  const n = kval === 'hog' ? 620 : kval === 'mellan' ? 320 : 110, r = slump(1212), g = new BufferGeometry()
  // Litet skålat blad: sex hörn
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0.25, 0, -0.3, 0.02, 0.5, 0.45, 0.05, 0.42, 1, 0.3, 0, 0.45, 0.12, -0.42, -0.3, 0.1, -0.5]), 3))
  g.setIndex([0, 1, 5, 1, 2, 5, 2, 4, 5, 2, 3, 4])
  g.computeVertexNormals()
  const m = new MeshStandardNodeMaterial({ roughness: 0.7, metalness: 0, side: 2 })
  m.positionNode = T.positionLocal.sub(T.vec3(0, uSno.mul(0.05), 0))
  const o = new InstancedMesh(g, m, n), M = new Matrix4(), q = new Quaternion(), f = new Color(), upp = new Vector3(0, 1, 0)
  const farger = [[0.42, 0.3, 0.07], [0.5, 0.36, 0.12], [0.3, 0.17, 0.06], [0.2, 0.12, 0.05], [0.36, 0.34, 0.1]]
  for (let i = 0; i < n; i++) {
    const v = r(), m2 = MURAR[1]
    let x: number, z: number
    if (v < 0.3) { x = 5.6 + r() * 7.8; z = m2.z1 + 0.02 + r() * r() * 0.35 } // vid murens fot
    else if (v < 0.42) { x = 4.2 + r() * 1.7; z = 4 + r() * 3.1 }
    else if (v < 0.55) { x = -6 + r() * 6; z = 0.2 + r() * 6.8 }
    else if (v < 0.62) { x = 4.4 + r() * 6; z = 0.1 + r() * 0.35 }
    else { x = -14 + r() * 38; z = r() < 0.5 ? 7 + 6.4 * r() ** 2.2 : 13.45 - 6.4 * r() ** 2.4 } // blåst ihop mot gatans båda kanter
    const s = 0.012 + r() * 0.016
    q.setFromAxisAngle(upp, r() * 6.3).multiply(new Quaternion().setFromAxisAngle(new Vector3(r() - 0.5, 0, r() - 0.5).normalize(), (r() - 0.5) * 0.7))
    o.setMatrixAt(i, M.compose(new Vector3(x, 0.012, z), q, new Vector3(s, s, s)))
    const c = farger[Math.floor(r() * farger.length)], l = 0.7 + r() * 0.6
    o.setColorAt(i, f.setRGB(c[0] * l, c[1] * l, c[2] * l))
  }
  o.receiveShadow = true
  return o
}
