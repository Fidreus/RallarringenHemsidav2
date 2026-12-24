/**
 * Stjärnhimlen över Växjö på nyår: de ljusaste stjärnorna på sina riktiga platser vid tolvslaget (Orion och Sirius över stan i söder, Karlavagnen
 * i nordost, Polstjärnan i norr) och några tusen svaga däremellan, tätast längs Vintergatan. Ett enda ritanrop, utan texturer.
 * Varje stjärna är ett kort som aldrig blir mindre än en bildpunkt: då flimrar den inte när kameran rör sig, och tidsfiltret får något att hålla i.
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu'
import { attribute, cameraProjectionMatrix, cameraViewMatrix, exp, float, max, mix, positionGeometry, screenSize, smoothstep, varying, vec3, vec4 } from 'three/tsl'
import { uTid } from '../miljo'
import { slump } from '../slump'
import type { Kvalitet } from '../typer'
import { VINTERGATSPOL } from './himmel'

/** Rektascension i timmar, deklination i grader, magnitud och färgindex (B-V: under 0 blå, över 1 orange). */
const LJUSA = [
  // Orion och Stora hunden
  6.752, -16.72, -1.46, 0, 5.242, -8.2, 0.13, -0.03, 5.919, 7.41, 0.5, 1.85, 5.419, 6.35, 1.64, -0.22, 5.604, -1.2, 1.69, -0.18, 5.679, -1.94, 1.77, -0.21, 5.533, -0.3, 2.23, -0.22, 5.796, -9.67, 2.09, -0.18, 5.59, -5.91, 2.77, -0.24, 5.588, -5.39, 3.9, -0.05, 5.589, -4.84, 4.6, 0,
  5.585, 9.93, 3.4, -0.18, 4.831, 6.96, 3.19, 0.45, 4.853, 5.6, 3.69, -0.17, 4.904, 2.44, 3.72, -0.18, 6.378, -17.96, 1.98, -0.23, 7.14, -26.39, 1.83, 0.68, 6.977, -28.97, 1.5, -0.21, 7.402, -29.3, 2.45, -0.08, 7.063, -15.63, 4.1, -0.12, 6.945, -24.18, 3.9, 0.2, 7.095, -23.83, 3.02, -0.08,
  // Lilla hunden, Tvillingarna
  7.655, 5.23, 0.34, 0.42, 7.453, 8.29, 2.89, -0.09, 7.755, 28.03, 1.14, 1, 7.577, 31.89, 1.58, 0.03, 6.629, 16.4, 1.93, 0, 6.383, 22.51, 2.88, 1.64, 6.732, 25.13, 2.98, 1.4, 6.248, 22.51, 3.28, 1.6, 7.335, 21.98, 3.53, 0.34, 7.068, 20.57, 3.79, 0.8, 6.755, 12.9, 3.36, 0.43, 7.741, 24.4, 3.57, 0.93, 7.429, 27.8, 3.79, 1.03, 6.88, 33.96, 3.6, 0.1,
  // Oxen med Plejaderna och Hyaderna
  4.599, 16.51, 0.86, 1.54, 5.438, 28.61, 1.65, -0.13, 5.627, 21.14, 3, -0.19, 4.478, 15.87, 3.4, 0.18, 4.33, 15.63, 3.65, 0.99, 4.382, 17.54, 3.76, 0.98, 4.477, 19.18, 3.53, 1.01, 4.011, 12.49, 3.47, -0.12, 3.791, 24.11, 2.87, -0.09, 3.819, 24.05, 3.63, -0.08, 3.748, 24.11, 3.7, -0.11, 3.763, 24.37, 3.87, -0.07, 3.772, 23.95, 4.18, -0.06, 3.753, 24.47, 4.3, -0.11, 3.82, 24.14, 5.05, -0.08,
  // Kusken, Perseus
  5.278, 46, 0.08, 0.8, 5.992, 44.95, 1.9, 0.03, 5.995, 37.21, 2.62, -0.08, 4.95, 33.17, 2.69, 1.53, 5.033, 43.82, 2.99, 0.54, 5.109, 41.23, 3.17, -0.18, 5.041, 41.08, 3.75, 1.2, 3.405, 49.86, 1.79, 0.48, 3.136, 40.96, 2.12, -0.05, 3.902, 31.88, 2.85, 0.12, 3.964, 40.01, 2.89, -0.18, 3.08, 53.51, 2.93, 0.7, 3.715, 47.79, 3.01, -0.13, 3.086, 38.84, 3.39, 1.65, 2.845, 55.9, 3.76, 1.68, 3.983, 35.79, 4.04, 0.01, 3.753, 42.58, 3.77, 0.42,
  // Haren, Eridanus, Valfisken, Väduren, Triangeln
  5.545, -17.82, 2.58, 0.21, 5.471, -20.76, 2.84, 0.82, 5.131, -5.09, 2.79, 0.13, 3.967, -13.51, 2.95, 1.59, 3.038, 4.09, 2.53, 1.64, 2.722, 3.24, 3.47, 0.09, 2.12, 23.46, 2, 1.15, 1.911, 20.81, 2.64, 0.13, 1.892, 19.29, 3.88, -0.04, 2.159, 34.99, 3, 0.14, 1.885, 29.58, 3.41, 0.49,
  // Cassiopeja, Andromeda, Pegasus, Cepheus, Svanen, Vega
  0.675, 56.54, 2.23, 1.17, 0.153, 59.15, 2.27, 0.34, 0.945, 60.72, 2.47, -0.15, 1.43, 60.24, 2.68, 0.13, 1.907, 63.67, 3.37, -0.15, 0.818, 57.82, 3.44, 0.57, 0.14, 29.09, 2.06, -0.11, 1.162, 35.62, 2.05, 1.58, 2.065, 42.33, 2.1, 1.37, 0.655, 30.86, 3.27, 1.28, 23.063, 28.08, 2.42, 1.67, 23.079, 15.21, 2.49, -0.04, 0.221, 15.18, 2.83, -0.23,
  21.31, 62.59, 2.51, 0.22, 23.656, 77.63, 3.21, 1.03, 21.478, 70.56, 3.23, -0.22, 22.181, 58.2, 3.35, 1.57, 20.755, 61.84, 3.43, 0.92, 22.828, 66.2, 3.52, 1.05, 20.69, 45.28, 1.25, 0.09, 20.37, 40.26, 2.23, 0.68, 18.616, 38.78, 0.03, 0,
  // Karlavagnen och resten av Stora björnen, Jakthundarna
  11.062, 61.75, 1.79, 1.07, 11.031, 56.38, 2.37, -0.02, 11.897, 53.69, 2.44, 0, 12.257, 57.03, 3.31, 0.08, 12.9, 55.96, 1.77, -0.02, 13.399, 54.93, 2.04, 0.02, 13.42, 54.99, 3.99, 0.16, 13.792, 49.31, 1.86, -0.19, 8.987, 48.04, 3.14, 0.19, 9.06, 47.16, 3.6, 0, 10.285, 42.91, 3.45, 0.03, 10.372, 41.5, 3.05, 1.59, 11.308, 33.09, 3.48, 1.4, 11.303, 31.53, 3.79, 0.59, 11.161, 44.5, 3.01, 1.14, 9.548, 51.68, 3.17, 0.46, 8.504, 60.72, 3.36, 0.84, 9.525, 63.06, 3.67, 0.33, 9.85, 59.04, 3.8, 0.29, 11.767, 47.78, 3.71, 1.18, 12.934, 38.32, 2.9, -0.12,
  // Lilla björnen med Polstjärnan, Draken
  2.53, 89.26, 1.98, 0.6, 14.845, 74.16, 2.08, 1.47, 15.345, 71.83, 3.05, 0.05, 16.766, 82.04, 4.23, 0.89, 17.537, 86.59, 4.36, 0.02, 15.734, 77.79, 4.32, 0.04, 16.292, 75.76, 4.95, 0.37, 17.943, 51.49, 2.23, 1.53, 17.507, 52.3, 2.79, 0.98, 16.4, 61.51, 2.74, 0.91, 17.146, 65.71, 3.17, -0.12, 15.415, 58.97, 3.29, 1.16, 14.073, 64.38, 3.65, -0.05, 12.558, 69.79, 3.87, -0.13, 11.523, 69.33, 3.82, 1.6, 19.209, 67.66, 3.07, 1, 18.351, 72.73, 3.57, 0.49,
  // Lejonet, Kräftan, Hydran, Björnvaktaren, Lodjuret
  10.139, 11.97, 1.4, -0.11, 11.818, 14.57, 2.14, 0.09, 10.333, 19.84, 2.01, 1.15, 11.235, 20.52, 2.56, 0.12, 11.237, 15.43, 3.34, 0, 10.122, 16.76, 3.49, -0.03, 10.278, 23.42, 3.44, 0.31, 9.764, 23.77, 2.98, 0.8, 9.88, 26.01, 3.88, 1.22, 9.686, 9.89, 3.5, 0.49, 8.275, 9.19, 3.52, 1.48, 8.745, 18.15, 3.94, 1.08, 9.46, -8.66, 1.98, 1.44, 8.923, 5.95, 3.11, 1, 8.78, 6.42, 3.38, 0.68, 8.126, -24.3, 2.81, 0.43, 14.261, 19.18, -0.05, 1.23, 14.535, 38.31, 3.03, 0.19, 9.351, 34.39, 3.13, 1.55
]
/** Växjös breddgrad, och stjärntiden där vid tolvslaget på nyårsafton. Den är densamma varje år på någon minut när. */
const BREDD = (56.9 * Math.PI) / 180, STJARNTID = 6.67

/** Från himlens rutnät till världen: x öst, y upp, z söder. */
function riktning(ra: number, dek: number, ut = new Vector3()) {
  const h = ((STJARNTID - ra) * Math.PI) / 12, d = (dek * Math.PI) / 180, sb = Math.sin(BREDD), cb = Math.cos(BREDD), cd = Math.cos(d), sd = Math.sin(d)
  return ut.set(-cd * Math.sin(h), sb * sd + cb * cd * Math.cos(h), sb * cd * Math.cos(h) - cb * sd)
}

/** Stjärnans färg ur färgindex, ljusstyrkan borträknad. */
const FARGER: [number, number, number, number][] = [[-0.3, 0.66, 0.8, 1], [0, 0.84, 0.91, 1], [0.4, 1, 0.97, 0.92], [0.8, 1, 0.9, 0.74], [1.5, 1, 0.74, 0.47], [1.9, 1, 0.64, 0.36]]
function farg(bv: number) {
  const i = Math.max(1, FARGER.findIndex((f) => f[0] >= bv)), a = FARGER[i - 1], b = FARGER[i], t = Math.min(1, Math.max(0, (bv - a[0]) / (b[0] - a[0])))
  return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * t)
}

const ANTAL: Record<Kvalitet, number> = { lag: 1800, mellan: 3200, hog: 4500 }

export function skapaStjarnor(kval: Kvalitet) {
  const r = slump(1231), A: number[] = [], B: number[] = [], p = new Vector3(), pol = new Vector3(...VINTERGATSPOL)
  // Skärmen har mindre omfång än ögat: en stjärna av magnitud 1 är här tio gånger ljusare än en av magnitud 4, inte sexton. Jämnare än så ser himlen ut som snöfall
  const lagg = (q: Vector3, mag: number, bv: number) => { if (q.y > 0.015) { A.push(q.x, q.y, q.z, 2.5 * 10 ** (-0.335 * mag)); B.push(...farg(bv), r()) } }
  for (let i = 0; i < LJUSA.length; i += 4) lagg(riktning(LJUSA[i], LJUSA[i + 1], p), LJUSA[i + 2], LJUSA[i + 3])
  for (let n = 0; n < ANTAL[kval];) {
    const v = r() * Math.PI * 2, y = r(), c = Math.sqrt(1 - y * y), tat = Math.exp(-((p.set(Math.cos(v) * c, y, Math.sin(v) * c).dot(pol) / 0.2) ** 2))
    if (r() > 0.42 + 0.58 * tat) continue
    // Tre gånger så många för varje magnitud svagare, men aldrig så starka att de stör stjärnbilderna
    lagg(p, 7 + Math.log10(0.02 + 0.98 * r()) / 0.48, -0.15 + r() ** 1.6 * 1.5); n++
  }
  const g = new InstancedBufferGeometry(), kort = new BufferGeometry()
  kort.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); kort.setIndex([0, 1, 2, 0, 2, 3])
  g.index = kort.index; g.setAttribute('position', kort.getAttribute('position')); g.instanceCount = A.length / 4
  g.setAttribute('iA', new InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new InstancedBufferAttribute(new Float32Array(B), 4))
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false }), a = attribute('iA', 'vec4'), b = attribute('iB', 'vec4'), h = a.y
  // Vinkeln för en bildpunkt. På mycket täta skärmar är stjärnorna större än så, annars syns de knappt
  const punkt = max(screenSize.y, 1100).div(1100).mul(2).div(cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.mul(screenSize.y))
  const stor = smoothstep(0.4, 3, a.w).sqrt(), halv = mix(float(1.9), 6, stor), q = positionGeometry.xy, v = cameraViewMatrix.mul(vec4(a.xyz, 0)).xyz
  const k = cameraProjectionMatrix.mul(vec4(v.add(vec3(q.mul(halv).mul(punkt), 0)), 1))
  m.vertexNode = vec4(k.xy, k.w, k.w) // bakom allt annat, som himlen
  // Tindrar, mest lågt ner där ljuset går genom mycket luft. Där bleknar de också i diset
  const t = uTid.mul(b.w.mul(2.2).add(1.6)).add(b.w.mul(300)), tind = t.sin().mul(0.6).add(t.mul(2.7).add(1).sin().mul(0.4)).mul(mix(0.24, 0.08, smoothstep(0.15, 0.7, h))).add(1)
  const styrka = varying(a.w.mul(tind).mul(smoothstep(0.015, 0.3, h))), d = varying(q.mul(halv)), bred = varying(mix(float(0.74), 1.15, stor)), gloria = varying(stor.mul(0.07)), l = d.length()
  // Kärnan stannar under glödens tröskel (bildkedja.ts). Över den skulle stjärnan blinka i den grova glöden när kameran rör sig
  m.colorNode = varying(b.xyz).mul(exp(l.div(bred).pow(2).negate()).mul(styrka.min(0.86)).add(exp(l.mul(-0.95)).mul(gloria).mul(smoothstep(6, 3.5, l))))
  const mesh = new Mesh(g, m)
  mesh.name = 'stjarnor'
  mesh.frustumCulled = false
  mesh.renderOrder = -10 // före all rök och allt annat genomskinligt
  return mesh
}
