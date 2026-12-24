/**
 * Snön på festen: upptrampad runt sällskapet, ett spår bort till avfyrningen och tillbaka, eldens och blossens ljus över spåren, och folkets skuggor.
 * Ligger som en hinna ovanpå den vanliga snön och lägger bara till ljus och mörker, så att snön under behåller sin egen färg i alla nätter.
 */
import { BufferGeometry, CustomBlending, DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial, NoColorSpace, OneFactor, OneMinusSrcAlphaFactor, RGBAFormat, UnsignedByteType, Vector4, type BufferAttribute } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { hojd } from '../../gata/hojd'
import { uMidnatt, uNatt, uTid } from '../../miljo'
import { AVFYRNING, FEST } from '../../nyar/platser'
import { slump } from '../../slump'
import { snodjup } from '../../../spel/gokart/bild/snodjup'
import type { Kvalitet } from '../../typer'
import { brus2, klamp, mjuk } from '../manniska/form'
import { BORD, ELD, LADPLATSER, MARSCHALLER, RING, VAGEN } from './festen'
import type { Festljus } from './ljus'

const T = TSL as any // eslint-disable-line -- som i manniska/yta.ts
type Nod = any // eslint-disable-line

const X0 = -39, Z0 = -26, BX = 15, BZ = 33.5
const RUTA: Record<Kvalitet, number> = { lag: 0.05, mellan: 0.03, hog: 0.022 }, NAT: Record<Kvalitet, number> = { lag: 0.75, mellan: 0.5, hog: 0.42 }
/** Så många av ljusen kastar folkets skuggor över snön: elden, sedan de starkaste blossen. */
const SKUGGOR: Record<Kvalitet, number> = { lag: 1, mellan: 2, hog: 3 }
/** Vägen folk kom på, in från gatan i söder. */
const INGANG = [[-31.4, 7.4], [-31.1, 4.6], [-30.9, 2.2]] as const
const SPAR: readonly (readonly (readonly [number, number])[])[] = [[[FEST.x + 1, FEST.z - 1.5], ...VAGEN.map((p) => [p.x, p.z] as const), [AVFYRNING.x, AVFYRNING.z]], INGANG]

const tillstrackan = (x: number, z: number, [ax, az]: readonly [number, number], [bx, bz]: readonly [number, number]) => { const dx = bx - ax, dz = bz - az, t = klamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - ax - dx * t, z - az - dz * t) }
/** Hur upptrampat det är, 0 till 1. */
function trampat(x: number, z: number) {
  const n = 0.7 * brus2(x * 0.45, z * 0.45, 5) + 0.3 * brus2(x * 1.7, z * 1.7, 8)
  let m = mjuk(6.4, 3.4, Math.hypot(x - FEST.x, z - FEST.z) + n * 1.5)
  m = Math.max(m, 0.85 * mjuk(3.6, 1.6, Math.hypot(x - AVFYRNING.x, z - AVFYRNING.z) + n))
  for (const s of SPAR) for (let i = 1; i < s.length; i++) m = Math.max(m, 0.9 * mjuk(0.85, 0.3, tillstrackan(x, z, s[i - 1], s[i]) + n * 0.25))
  return m * mjuk(Z0 + BZ, Z0 + BZ - 1.6, z)
}

/** Fotspåren som en höjdkarta, och ur den normalen (röd, grön), gropens skugga (blå) och marschallernas sken (alfa). Räknas några rader i taget, så att bilden inte hänger sig. */
export function* ritaSnon(kval: Kvalitet): Generator<void, DataTexture> {
  // Mest är orört: där står det bara platt snö i kartan
  const G = 0.25, gx0 = Math.ceil(BX / G), gz0 = Math.ceil(BZ / G), rort = new Uint8Array((gx0 + 1) * (gz0 + 1))
  for (let j = 0; j <= gz0; j++) { for (let i = 0; i <= gx0; i++) { const x = X0 + (i + 0.5) * G, z = Z0 + (j + 0.5) * G; rort[j * (gx0 + 1) + i] = +(trampat(x, z) > 0.001 || trampat(x + G, z) + trampat(x - G, z) + trampat(x, z + G) + trampat(x, z - G) > 0.001) } if (j % 16 === 15) yield }
  const s = RUTA[kval], nx = Math.round(BX / s), nz = Math.round(BZ / s), H = new Float32Array(nx * nz), r = slump(2027)
  const fot = (x: number, z: number, gir: number, djup: number, l = 0.15) => {
    if (MARSCHALLER.some(([mx, mz]) => Math.hypot(x - mx, z - mz) < 0.42)) return // ingen kliver så nära en låga
    const c = Math.cos(gir), q = Math.sin(gir), R = l + 0.05, i0 = Math.max(0, Math.floor((x - R - X0) / s)), i1 = Math.min(nx - 1, Math.ceil((x + R - X0) / s)), j0 = Math.max(0, Math.floor((z - R - Z0) / s)), j1 = Math.min(nz - 1, Math.ceil((z + R - Z0) / s))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = X0 + (i + 0.5) * s - x, dz = Z0 + (j + 0.5) * s - z, a = dx * c - dz * q, b = (dx * q + dz * c) / l // b längs foten, tån åt +1
      if (b < -1.35 || b > 1.35) continue
      const w = 0.05 + 0.009 * b - 0.007 * Math.cos((b + 0.25) * 4), d = Math.hypot(Math.max(0, Math.abs(b) - 0.72) / 0.28 * w, a) - w, k = j * nx + i // avstånd till sulans kant
      if (d < 0) H[k] = Math.min(H[k] - 0.002, H[k] * 0.3 - djup * mjuk(0.004, -0.012, d) - (Math.abs(((b * 9) % 1)) < 0.5 && kval !== 'lag' ? 0.003 : 0)); else if (d < 0.03) H[k] += 0.012 * mjuk(0.03, 0.004, d) * (H[k] > -0.01 ? 1 : 0.2)
    }
  }
  // Knöligt av allt trampande, mest där det är som mest trampat
  const ar = (i: number, j: number) => rort[Math.floor(((j + 0.5) * s) / G) * (gx0 + 1) + Math.floor(((i + 0.5) * s) / G)]
  for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) if (ar(i, j)) { const x = X0 + (i + 0.5) * s, z = Z0 + (j + 0.5) * s; H[j * nx + i] = 0.016 * brus2(x * 4.3, z * 4.3, 2) + 0.008 * brus2(x * 11, z * 11, 3) } if (j % 24 === 23) yield }
  const barn = () => (r() < 0.25 ? 0.105 : 0.145)
  // Där de står: åt alla håll, tätast i ringen, vid bordet och vid elden
  const mitt = [[RING.x, RING.z, 1.6, 170], [FEST.x - 1.2, FEST.z - 2.7, 1.4, 80], [BORD.x - 0.5, BORD.z, 1.3, 70], [ELD.x, ELD.z, 1.4, 55], [FEST.x - 1.9, FEST.z + 2.75, 0.9, 30], [FEST.x, FEST.z, 4.4, 260], [AVFYRNING.x, AVFYRNING.z, 1.9, 130], ...LADPLATSER.map((p) => [p.x, p.z + 0.5, 0.35, 8])]
  for (const [x, z, R, n] of mitt) for (let i = 0; i < n; i++) { const a = r() * 6.283, d = R * Math.sqrt(-0.55 * Math.log(1 - r() * 0.97)); fot(x + Math.sin(a) * d, z + Math.cos(a) * d, r() * 6.283, (n > 100 ? 0.024 : 0.018) + 0.018 * r(), barn()) }
  yield
  // Spåren: fram och tillbaka några gånger, vänster och höger om en linje som slingrar lite
  for (const [n, v] of SPAR.entries()) for (let g = 0; g < (n ? 9 : 7); g++) {
    const at = g % 2 ? [...v].reverse() : v, sida = (r() - 0.5) * 0.45, steg = 0.58 + r() * 0.2
    let hal = 0, k = 0
    for (let i = 1; i < at.length; i++) {
      const [ax, az] = at[i - 1], [bx, bz] = at[i], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L
      for (; hal < L; hal += steg, k++) { const o = sida + (k % 2 ? 0.085 : -0.085) + (r() - 0.5) * 0.06; fot(ax + dx * hal + dz * o, az + dz * hal - dx * o, Math.atan2(dx, dz) + (k % 2 ? 0.16 : -0.16) + (r() - 0.5) * 0.2, 0.03 + 0.02 * r()) }
      hal -= L
    }
  }
  yield
  const ut = new Uint8Array(nx * nz * 4), las = (i: number, j: number) => H[(j < 0 ? 0 : j >= nz ? nz - 1 : j) * nx + (i < 0 ? 0 : i >= nx ? nx - 1 : i)], v = Math.max(1, Math.round(0.06 / s))
  for (let j = 0; j < nz; j++) { if (j % 24 === 23) yield; for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = X0 + (i + 0.5) * s, z = Z0 + (j + 0.5) * s
    if (!ar(i, j)) { let nara = false; for (const [mx, mz] of MARSCHALLER) nara ||= (x - mx) ** 2 + (z - mz) ** 2 < 9; if (!nara) { ut[k * 4] = ut[k * 4 + 1] = 127; continue } }
    const h = H[k], gx = (las(i + 1, j) - las(i - 1, j)) / (2 * s), gz = (las(i, j + 1) - las(i, j - 1)) / (2 * s), l = 1 / Math.sqrt(1 + gx * gx + gz * gz)
    let runt = 0; for (let q = 0; q < 8; q++) runt += las(i + Math.round(Math.sin(q * 0.785) * v), j + Math.round(Math.cos(q * 0.785) * v))
    let e = 0; for (const [mx, mz] of MARSCHALLER) { const d2 = (x - mx) ** 2 + (z - mz) ** 2; if (d2 < 9) e += (0.17 / Math.sqrt(d2 + 0.03)) / (d2 + 0.05) * Math.max(0, 1 + (gx * (x - mx) + gz * (z - mz)) / Math.sqrt(d2 + 0.03) * 2.4) }
    // Bordet, eldkorgen och marschallerna står i snön och skymmer himlen under sig
    const bx = (x - BORD.x) * Math.cos(BORD.yaw) - (z - BORD.z) * Math.sin(BORD.yaw), bz = (x - BORD.x) * Math.sin(BORD.yaw) + (z - BORD.z) * Math.cos(BORD.yaw)
    const under = Math.max(0.85 * mjuk(0.16, -0.12, Math.max(Math.abs(bx) - 0.62, Math.abs(bz) - 0.34)), 0.4 * mjuk(0.5, 0.1, Math.hypot(x - ELD.x, z - ELD.z)))
    ut[k * 4] = 127.5 - gx * l * 127; ut[k * 4 + 1] = 127.5 - gz * l * 127
    ut[k * 4 + 2] = 255 * klamp(klamp((runt / 8 - h) * 13 + -h * 7, 0, 0.8) + under)
    ut[k * 4 + 3] = 255 * Math.sqrt(klamp(e / 6))
  } }
  const t = new DataTexture(ut, nx, nz, RGBAFormat, UnsignedByteType)
  t.colorSpace = NoColorSpace; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.anisotropy = kval === 'lag' ? 2 : 8; t.needsUpdate = true
  return t
}

export class Snosken {
  readonly mesh: Mesh
  /** Per person: x, z, längd, syns. Fötterna: vänster x och z, höger x och z. Lådorna: x, z, syns, sot. */
  readonly kropp: Vector4[]; readonly fot: Vector4[]; readonly lador: Vector4[]
  private geo = new BufferGeometry(); private mat: MeshBasicNodeMaterial

  /** bild = kartan ur ritaSnon */
  constructor(kval: Kvalitet, antal: number, private ljus: Festljus, private bild: DataTexture) {
    this.kropp = Array.from({ length: antal }, () => new Vector4(0, -99, 1.7, 0)); this.fot = Array.from({ length: antal }, () => new Vector4()); this.lador = LADPLATSER.map((p) => new Vector4(p.x, p.z, 0, 0))
    // Nätet: bara de rutor där det är trampat eller når ljus
    const s = NAT[kval], nx = Math.ceil(BX / s), nz = Math.ceil(BZ / s), p: number[] = [], m: number[] = [], ix: number[] = [], hit = new Map<number, number>()
    const vikt = (x: number, z: number) => Math.max(trampat(x, z), mjuk(8, 5, Math.hypot(x - FEST.x, z - FEST.z)))
    // Ljuset når snön hos sällskapet, och där borta runt den som sitter vid lådan med tändaren och stubinen
    const horn = (i: number, j: number) => { const k = j * (nx + 1) + i; let n = hit.get(k); if (n === undefined) { const x = Math.min(X0 + BX, X0 + i * s), z = Math.min(Z0 + BZ, Z0 + j * s); hit.set(k, (n = m.length / 2)); p.push(x, 0, z); m.push(trampat(x, z), Math.min(mjuk(X0, X0 + 1, x), mjuk(X0 + BX, X0 + BX - 1, x), mjuk(Z0 + BZ, Z0 + BZ - 1, z)) * Math.max(mjuk(8, 6, Math.hypot(x - FEST.x, z - FEST.z)), mjuk(3.4, 2.2, Math.hypot(x - AVFYRNING.x, z - AVFYRNING.z)))) } return n }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (vikt(X0 + (i + 0.5) * s, Z0 + (j + 0.5) * s) > 0.004) { const a = horn(i, j), b = horn(i + 1, j), c = horn(i + 1, j + 1), d = horn(i, j + 1); ix.push(a, d, b, b, d, c) }
    this.geo.setAttribute('position', new Float32BufferAttribute(p, 3)); this.geo.setAttribute('vikt', new Float32BufferAttribute(m, 2)); this.geo.setIndex(ix)
    this.mat = this.material(kval)
    this.mesh = new Mesh(this.geo, this.mat)
    this.mesh.name = 'firare snö'; this.mesh.renderOrder = 3; this.mesh.receiveShadow = false
    this.lagg()
  }
  /** Lägger hinnan på snön. Hur hög den är vet man först när hela marken är byggd. */
  lagg() {
    const P = this.geo.getAttribute('position') as BufferAttribute
    for (let i = 0; i < P.count; i++) P.setY(i, snohojd(P.getX(i), P.getZ(i)) + 0.02)
    P.needsUpdate = true; this.geo.computeBoundingSphere()
  }

  private material(kval: Kvalitet) {
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -12 }), K = T.uniformArray(this.kropp, 'vec4'), F = T.uniformArray(this.fot, 'vec4'), L = T.uniformArray(this.lador, 'vec4'), ns = SKUGGOR[kval], nk = this.kropp.length
    const P = T.varying(T.modelWorldMatrix.mul(T.vec4(T.positionGeometry, 1)).xyz), w = T.varying(T.attribute('vikt', 'vec2'))
    m.colorNode = T.vec3(0)
    m.outputNode = T.Fn(() => {
      const t = T.texture(this.bild, P.xz.sub(T.vec2(X0, Z0)).div(T.vec2(BX, BZ))).toVar(), q = t.xy.mul(2).sub(1).mul(w.x), N = T.vec3(q.x, T.float(1).sub(q.dot(q)).max(0.05).sqrt(), q.y).toVar()
      // Skuggorna: rakt under kroppen, under var fot, och bort från elden och blossen
      let tak: Nod = T.float(1)
      for (let i = 0; i < nk; i++) {
        const k = K.element(i), f = F.element(i), d = P.xz.sub(k.xy), a = P.xz.sub(f.xy), b = P.xz.sub(f.zw), r = k.z.div(1.75)
        tak = tak.mul(T.float(1).sub(d.dot(d).div(r.mul(r).mul(-0.13)).exp().mul(0.4).mul(k.w))).mul(T.float(1).sub(a.dot(a).mul(-62).exp().add(b.dot(b).mul(-62).exp()).min(1).mul(0.62).mul(k.w)))
      }
      let sot: Nod = T.float(0)
      for (let i = 0; i < this.lador.length; i++) { const l = L.element(i), d = P.xz.sub(l.xy), d2 = d.dot(d); tak = tak.mul(T.float(1).sub(d2.mul(-22).exp().mul(0.75).mul(l.z))); sot = sot.add(d2.mul(-3.4).exp().mul(l.w)) }
      const skugga = (i: number, d: Nod): Nod | null => {
        if (i === this.ljus.lykta) return null // bordet står i vägen för lyktan nästan ända bort till ringen
        if (i >= ns) return T.float(1)
        let v: Nod = T.float(1)
        const v2 = d.xz, l2 = v2.dot(v2).max(1e-3), len = l2.sqrt()
        for (let j = 0; j < nk; j++) {
          // Så nära går strålen från ljuset kroppen, och hur högt över marken är den där
          const k = K.element(j), a = k.xy.sub(P.xz), s = a.dot(v2).div(l2).clamp(0, 1), n = a.sub(v2.mul(s)).length(), h = d.y.mul(s).div(k.z), mjukt = s.mul(len).mul(0.09).add(0.025), bredd = T.mix(0.2, 0.09, T.smoothstep(0.76, 0.84, h)).mul(k.z.div(1.75))
          v = v.mul(T.float(1).sub(T.smoothstep(bredd.add(mjukt), bredd.sub(mjukt), n).mul(T.smoothstep(1.02, 0.95, h)).mul(T.smoothstep(0.01, 0.05, s)).mul(k.w).mul(0.9)))
        }
        return v
      }
      const flam = uTid.mul(9.1).sin().mul(0.5).add(uTid.mul(5.3).add(P.x).sin().mul(0.5)).mul(0.12).add(1)
      const e = this.ljus.infall(P, N, 0.12, skugga).mul(w.y).add(T.vec3(1, 0.42, 0.11).mul(t.w.mul(t.w).mul(1.9).mul(flam)))
      const grop = t.z.mul(0.46).mul(w.x), lut = N.x.mul(0.6).add(N.z.mul(0.8)), mork = T.float(1).sub(T.float(1).sub(grop).mul(T.float(1).sub(lut.max(0).mul(0.5))).mul(tak).mul(T.float(1).sub(sot.mul(0.62).min(0.8))))
      // Sluttningen mot den ljusa himlen i norr får lite av den
      const himmel = T.vec3(0.05, 0.075, 0.13).mul(lut.negate().max(0)).mul(T.mix(1, 0.4, uMidnatt)).mul(w.x)
      const ljust = T.vec3(0.86, 0.9, 0.96).mul(e).mul(T.float(1).sub(grop.mul(0.55))).mul(T.mix(1, tak, 0.75)).mul(T.float(1).sub(sot.mul(0.7).min(0.85))).add(himmel)
      return T.vec4(ljust.mul(uNatt), mork)
    })()
    m.blending = CustomBlending; m.blendSrc = OneFactor; m.blendDst = OneMinusSrcAlphaFactor
    return m
  }
  kasta() { this.geo.dispose(); this.bild.dispose(); this.mat.dispose() }
}
/** Markens trianglar är stora och når upp till 29 mm över höjden mellan hörnen. Så mycket högre än kartan står hinnan och allt på den, annars sticker den mörka snön igenom i vassa flisor. */
const MARGINAL = 0.012
/** Snöns yta i världen. Bara barmarken innan snödjupet är läst. */
export const snohojd = (x: number, z: number) => hojd(x, z) + snodjup(x, z) + MARGINAL
