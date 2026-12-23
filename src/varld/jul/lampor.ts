import { AdditiveBlending, Box3, Data3DTexture, LinearFilter, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, RGBAFormat, UnsignedByteType, Vector3, type Node } from 'three/webgpu'
import {
  attribute, cameraProjectionMatrix, cameraViewMatrix, color, cross, dot, float, length, max, mix, modelWorldMatrix, normalize, positionGeometry, positionViewDirection, screenSize,
  normalView, smoothstep, step, texture3D, transformNormalToView, uniform, varying, vec2, vec3, vec4
} from 'three/tsl'
import { uNatt, uTid } from '../miljo'
import type { Kvalitet } from '../typer'
import { instanser, kortnat, sfarRunt, svarvad } from './bygge'

/** Lampornas sken på omgivningen, linjärt. */
export const SKEN = [1, 0.52, 0.2] as const

type V3 = Node<'vec3'>

type Sockel = 'gron' | 'vit' | 'svart' | 'ingen'
export interface Lampa {
  p: Vector3
  /** Riktning från sockel mot glas. */
  d: Vector3
  /** Glasets radie och längd i meter. */
  r: number; l: number
  /** Ljusstyrka, 1 = normal lampa. */
  styrka: number
  sockel: Sockel
  /** Radie för glödkortet, 0 = inget. */
  glod?: number
  /** Fladdrar som en levande låga. */
  lever?: boolean
}

const SOCKELFARG: Record<Sockel, number> = { gron: 0, vit: 1, svart: 2, ingen: -1 }

/** Droppformat glas: 0 vid sockeln, 1 i spetsen. */
function glas(sidor: number, ringar: number) {
  const pkt: [number, number][] = []
  for (let k = 0; k <= ringar; k++) { const t = k / ringar; pkt.push([k === ringar ? 0 : 0.55 * (1 - t) ** 1.5 + Math.sin(Math.PI * t ** 0.72) ** 0.8 * 0.93, t]) }
  return svarvad(pkt, sidor)
}
const sockelform = (sidor: number) => svarvad(sidor > 6 ? [[0, -0.75], [0.62, -0.75], [0.72, -0.3], [0.86, -0.22], [0.86, 0.14], [0.5, 0.18]] : [[0.62, -0.75], [0.86, 0.14]], sidor)

const radera = (l: Lampa, fro: number) => [l.p.x, l.p.y, l.p.z, l.r, l.d.x, l.d.y, l.d.z, l.l, l.styrka, fro, SOCKELFARG[l.sockel], l.lever ? 1 : 0]

/** Vrider en form som står längs Y så att den pekar längs instansens riktning. */
function riktad() {
  const A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4')
  const d = B.xyz, h = mix(vec3(1, 0, 0), vec3(0, 0, 1), step(0.8, d.x.abs())), s = normalize(cross(h, d)), t = cross(d, s)
  const v = (q: V3) => s.mul(q.x).add(d.mul(q.y)).add(t.mul(q.z))
  return { A, B, v }
}

/** Långsam, liten variation som en levande låga. fro skiljer lågorna åt. */
export const fladder = (fro: Node<'float'>) => {
  const t = uTid.mul(fro.mul(1.7).add(5.3)).add(fro.mul(91))
  return t.sin().mul(0.5).add(t.mul(2.17).sin().mul(0.3)).add(t.mul(0.31).sin().mul(0.6)).mul(0.13).add(0.95)
}

/** nara = slipat glas, fjarran = enklare former, bort = bara en liten droppe, för lampor högt upp. */
export function skapaLampor(lampor: { nara: Lampa[]; fjarran: Lampa[]; bort: Lampa[] }, rnd: () => number, kval: Kvalitet) {
  const mg = new MeshStandardNodeMaterial({ roughness: 0.12, metalness: 0 })
  {
    const { A, B, v } = riktad(), C = attribute('iC', 'vec4'), g = positionGeometry
    mg.positionNode = A.xyz.add(v(vec3(g.x.mul(A.w), g.y.mul(B.w), g.z.mul(A.w))))
    mg.normalNode = varying(transformNormalToView(v(attribute('normal', 'vec3')))).normalize()
    // Glaset är mörkt bärnsten i kanten och het i mitten, som en glödtråd bakom slipat glas.
    const nv = max(dot(normalView, positionViewDirection), 0), langs = varying(g.y)
    const het = smoothstep(0.35, 1.0, nv).mul(smoothstep(1.05, 0.25, langs)), st = varying(mix(float(1), fladder(C.y as never), C.w).mul(C.x))
    mg.colorNode = color(0x3a2a18)
    mg.emissiveNode = mix(vec3(1.7, 0.62, 0.16), vec3(17, 11.6, 6.2), het.mul(het)).mul(st).mul(uNatt)
  }
  const ms = new MeshStandardNodeMaterial({ roughness: 0.55 })
  {
    const { A, v } = riktad(), C = attribute('iC', 'vec4'), g = positionGeometry, finns = step(-0.5, C.z), R = A.w.mul(finns)
    ms.positionNode = A.xyz.add(v(vec3(g.x.mul(R), g.y.mul(A.w).mul(1.9), g.z.mul(R))))
    ms.normalNode = varying(transformNormalToView(v(attribute('normal', 'vec3')))).normalize()
    const f = varying(C.z)
    ms.colorNode = mix(mix(color(0x16281c), color(0xd9d6cc), step(0.5, f)), color(0x141416), step(1.5, f))
    ms.emissiveNode = vec3(...SKEN).mul(ms.colorNode as never).mul(smoothstep(-1.4, 0.4, varying(g.y))).mul(0.9).mul(uNatt)
  }
  const meshar: Mesh[] = []
  const satt = (l: Lampa[], sid: number, ring: number) => {
    if (!l.length) return
    const rader = l.map((a) => radera(a, rnd())), sf = sfarRunt(rader, 0.2), n = ['iA', 'iB', 'iC']
    meshar.push(new Mesh(instanser(glas(sid, ring), n, rader, sf), mg))
    const med = l.map((a, k) => [a, rader[k]] as const).filter(([a]) => a.sockel !== 'ingen').map(([, r]) => r)
    if (med.length) meshar.push(new Mesh(instanser(sockelform(sid), n, med, sf), ms))
  }
  if (kval === 'lag') { satt(lampor.nara, 5, 3); satt(lampor.fjarran, 4, 2) } else { satt(lampor.nara, 8, 5); satt(lampor.fjarran, 5, 3) }
  satt(lampor.bort, 4, 2)
  return meshar
}

/**
 * Billiga glödkort. Vänder sig mot kameran, ligger strax framför lampan och blir aldrig mindre än
 * några bildpunkter, så att ljusen syns som lugna punkter även långt bort.
 */
export function skapaGlod(lampor: Lampa[], rnd: () => number) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false })
  const A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), g = positionGeometry
  const w = modelWorldMatrix.mul(vec4(A.xyz, 1)), vy = cameraViewMatrix.mul(w), dist = length(vy.xyz)
  const px = dist.mul(2).div(cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.mul(screenSize.y)) // meter per bildpunkt vid lampan
  const R = max(A.w, px.mul(3.2)), fram = vy.xyz.mul(float(1).sub(B.y.div(max(dist, 0.2))))
  m.vertexNode = cameraProjectionMatrix.mul(vec4(fram.add(vec3(g.x.sub(0.5).mul(2).mul(R), g.y.mul(2).mul(R), 0)), 1))
  const q = varying(vec2(g.x.sub(0.5).mul(2), g.y.mul(2))), r2 = dot(q, q), kant = smoothstep(1, 0.25, r2)
  const lagom = varying(A.w.div(R)), nara = varying(smoothstep(0.15, 0.6, dist))
  const st = varying(mix(float(1), fladder(B.z as never), B.w).mul(B.x))
  const profil = float(0.022).div(r2.add(0.022)).mul(0.5).add(r2.mul(-5).exp().mul(0.055)).mul(kant)
  m.colorNode = vec3(...SKEN).mul(profil).mul(st).mul(lagom.mul(lagom).mul(0.75).add(0.25)).mul(nara).mul(uNatt)
  const rader = lampor.filter((l) => l.glod).map((l) => { const c = l.p.clone().addScaledVector(l.d, l.l * 0.5); return [c.x, c.y, c.z, l.glod!, l.styrka, l.lever ? l.glod! * 0.95 : l.r * 1.2 + 0.015, rnd(), l.lever ? 1 : 0] })
  const mesh = new Mesh(instanser(kortnat(1, 1), ['iA', 'iB'], rader, sfarRunt(rader, 1)), m)
  mesh.renderOrder = 6
  return mesh
}

/**
 * Lampornas sken i en volym: en grov 3D-textur med riktning (rgb) och styrka (a). Ger varje barr, snökudde och gren
 * varmt ljus från hundratals lampor för priset av en texturläsning.
 */
export function ljusvolym(lampor: { p: Vector3; styrka: number }[], o: { cell: number; racker: number; nara: number; styrka: number }) {
  const b = new Box3().setFromPoints(lampor.map((l) => l.p)).expandByScalar(o.racker * 0.8), st = b.getSize(new Vector3())
  const n = [st.x, st.y, st.z].map((s) => Math.max(4, Math.ceil(s / o.cell))), [nx, ny, nz] = n
  const E = new Float32Array(nx * ny * nz), D = new Float32Array(nx * ny * nz * 3)
  for (const l of lampor) {
    const c = [(l.p.x - b.min.x) / st.x * nx - 0.5, (l.p.y - b.min.y) / st.y * ny - 0.5, (l.p.z - b.min.z) / st.z * nz - 0.5], R = [0, 1, 2].map((k) => o.racker / (([st.x, st.y, st.z][k]) / n[k]))
    for (let z = Math.max(0, Math.ceil(c[2] - R[2])); z <= Math.min(nz - 1, c[2] + R[2]); z++) for (let y = Math.max(0, Math.ceil(c[1] - R[1])); y <= Math.min(ny - 1, c[1] + R[1]); y++) for (let x = Math.max(0, Math.ceil(c[0] - R[0])); x <= Math.min(nx - 1, c[0] + R[0]); x++) {
      const dx = (c[0] - x) * st.x / nx, dy = (c[1] - y) * st.y / ny, dz = (c[2] - z) * st.z / nz, d2 = dx * dx + dy * dy + dz * dz, f = Math.max(0, 1 - d2 / (o.racker * o.racker))
      if (!f) continue
      const e = l.styrka * o.styrka * f * f / (d2 + o.nara * o.nara), i = (z * ny + y) * nx + x, k = e / Math.sqrt(d2 + 1e-4)
      E[i] += e; D[i * 3] += dx * k; D[i * 3 + 1] += dy * k; D[i * 3 + 2] += dz * k
    }
  }
  const MAXE = 4, u = new Uint8Array(nx * ny * nz * 4)
  for (let i = 0; i < E.length; i++) {
    const e = Math.max(E[i], 1e-6)
    for (let k = 0; k < 3; k++) u[i * 4 + k] = Math.round((D[i * 3 + k] / e * 0.5 + 0.5) * 255)
    u[i * 4 + 3] = Math.round(Math.sqrt(Math.min(1, E[i] / MAXE)) * 255)
  }
  const t = new Data3DTexture(u, nx, ny, nz)
  t.format = RGBAFormat; t.type = UnsignedByteType; t.minFilter = t.magFilter = LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true
  const lo = uniform(b.min.clone()), inv = uniform(new Vector3(1 / st.x, 1 / st.y, 1 / st.z))
  return {
    textur: t,
    /** Infallande varmt ljus vid en punkt (i gruppens ram) mot en normal i samma ram. */
    sken(p: V3, n: V3) {
      const s = texture3D(t, p.sub(lo).mul(inv) as never), e = s.a.mul(s.a).mul(MAXE), inne = step(vec3(0), p.sub(lo)).mul(step(p.sub(lo).mul(inv), vec3(1)))
      const v = dot(s.rgb.mul(2).sub(1), n).mul(0.5).add(0.5)
      return vec3(...SKEN).mul(e).mul(v).mul(inne.x.mul(inne.y).mul(inne.z)).mul(uNatt)
    }
  }
}
export type Ljusvolym = ReturnType<typeof ljusvolym>

/** Punkter längs en hängande sladd mellan två fästen. */
export function sladd(a: Vector3, b: Vector3, hang: number, n = 5) {
  const ut: Vector3[] = []
  for (let k = 0; k <= n; k++) { const t = k / n, p = a.clone().lerp(b, t); p.y -= hang * 4 * t * (1 - t); ut.push(p) }
  return ut
}
