/**
 * Allt som far genom luften på festen i ett enda ritanrop: gnistorna som sprakar runt blosset och grenar sig i små stjärnor, den glödande spetsen, spåret
 * den lämnar när man vevar, glöden ur elden, blossens rök och andedräkten. Bitarna skrivs när de föds och räknas sedan i shadern.
 */
import { CustomBlending, DoubleSide, Float32BufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, Sphere, Vector3 } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { uMidnatt, uNatt } from '../../miljo'
import type { Kvalitet } from '../../typer'
import type { Festljus } from './ljus'

const T = TSL as any // eslint-disable-line -- som i manniska/yta.ts
type Nod = any // eslint-disable-line

/** gnista: ett streck längs farten. stjarna: där gnistan spricker. glod: rund och skarp. halo: skenet runt. spar: strecket efter spetsen, farten är hur långt den hann. rok: mjuk puff. */
export const BIT = { gnista: 0, stjarna: 1, glod: 2, halo: 3, spar: 4, rok: 5 } as const
/** Så många bitar sitter fast i det som brinner: två för varje bloss, tre för tändaren, en för stubinen och en för elden. */
export const FASTA = 17
const TAL: Record<Kvalitet, { lugna: number; snabba: number }> = { lag: { lugna: 56, snabba: 260 }, mellan: { lugna: 110, snabba: 850 }, hog: { lugna: 170, snabba: 1700 } }

export class Luft {
  readonly mesh: Mesh
  tid = 0
  private uT = T.uniform(0)
  private d: Float32Array; private buf: InstancedInterleavedBuffer; private geo = new InstancedBufferGeometry(); private mat: MeshBasicNodeMaterial
  private n: number; private lugn0 = FASTA; private snabb0: number; private lugn: number; private snabb: number
  private a = 1e9; private b = -1; private forra = { start: 0, count: 0 }; private fast = { start: 0, count: FASTA * 16 }

  constructor(k: Kvalitet, ljus: Festljus) {
    const { lugna, snabba } = TAL[k]
    this.snabb0 = this.snabb = FASTA + lugna; this.lugn = FASTA; this.n = this.snabb0 + snabba
    const d = (this.d = new Float32Array(this.n * 16)), g = this.geo
    for (let i = 0; i < this.n; i++) d[i * 16 + 3] = -1e4
    this.buf = new InstancedInterleavedBuffer(d, 16, 1)
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    ;['iA', 'iB', 'iC', 'iD'].forEach((q, i) => g.setAttribute(q, new InterleavedBufferAttribute(this.buf, 4, i * 4)))
    g.instanceCount = this.n; g.boundingSphere = new Sphere(new Vector3(), 1e4)
    this.mat = this.material(k, ljus)
    const m = (this.mesh = new Mesh(g, this.mat))
    m.name = 'firare luft'; m.frustumCulled = false; m.renderOrder = 7
  }

  private skriv(i: number, slag: number, x: number, y: number, z: number, fodd: number, vx: number, vy: number, vz: number, liv: number, r0: number, r1: number, fro: number, styrka: number, broms: number, tyngd: number) {
    const d = this.d, o = i * 16
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = fodd; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = liv
    d[o + 8] = r0; d[o + 9] = r1; d[o + 10] = slag; d[o + 11] = fro; d[o + 12] = styrka; d[o + 13] = broms; d[o + 14] = tyngd; d[o + 15] = 0
  }
  /** Föder en bit. om = sekunder tills den syns. Rök och glöd ur elden lever länge och har en egen kö, så att gnistorna inte knuffar ut dem. */
  fod(slag: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, liv: number, r0: number, r1: number, fro: number, styrka: number, broms = 3, tyngd = 0, om = 0, lange = false) {
    let i: number
    if (lange) { i = this.lugn; this.lugn = i + 1 < this.snabb0 ? i + 1 : this.lugn0 } else { i = this.snabb; this.snabb = i + 1 < this.n ? i + 1 : this.snabb0 }
    this.skriv(i, slag, x, y, z, this.tid + om, vx, vy, vz, liv, r0, r1, fro, styrka, broms, tyngd)
    if (i < this.a) this.a = i
    if (i > this.b) this.b = i
  }
  /** Det som alltid lyser någonstans: plats i nummer 0 till 13, styrka 0 släcker den. */
  fasta(i: number, slag: number, x: number, y: number, z: number, r: number, styrka: number, fro = 0) { if (i < FASTA) this.skriv(i, slag, x, y, z, styrka > 0 ? this.tid : -1e4, 0, 0, 0, 1e3, r, r, fro, styrka, 1, 0) }
  tom() { for (let i = 0; i < this.n; i++) this.d[i * 16 + 3] = -1e4; this.a = 0; this.b = this.n - 1 }
  uppdatera(dt: number) {
    this.tid += dt
    if (this.tid > 900) { this.tid = 0; this.tom() } // tiden hålls liten så att den räcker till i shadern
    this.uT.value = this.tid
    const r = this.buf.updateRanges
    // Har den förra omgången inte kommit fram skickas den en gång till ihop med den här
    if (r.length) { const f = this.forra, s = Math.min(f.start, this.b < 0 ? f.start : this.a * 16), e = Math.max(f.start + f.count, this.b < 0 ? 0 : (this.b + 1) * 16); f.start = s; f.count = e - s } else { this.forra.start = this.b < 0 ? 0 : this.a * 16; this.forra.count = this.b < 0 ? 0 : (this.b + 1 - this.a) * 16 }
    r.length = 0; r.push(this.fast); if (this.forra.count) r.push(this.forra)
    this.buf.needsUpdate = true; this.a = 1e9; this.b = -1
  }

  private material(kval: Kvalitet, ljus: Festljus) {
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: DoubleSide }), A = T.attribute('iA', 'vec4'), B = T.attribute('iB', 'vec4'), C = T.attribute('iC', 'vec4'), D = T.attribute('iD', 'vec4'), g = T.positionGeometry
    const ar = (i: number): Nod => T.step(T.abs(C.z.sub(i)), 0.5), gnista = ar(BIT.gnista), spar = ar(BIT.spar), rok = ar(BIT.rok), streck = gnista.add(spar), fast = T.step(500, B.w)
    const t = this.uT.sub(A.w).toVar(), l = t.div(B.w).clamp(0, 1).toVar(), lever = T.step(0, t).mul(T.step(l, 0.9999))
    const vid = (s: Nod): Nod => { const q = s.max(0); return A.xyz.add(B.xyz.mul(T.float(1).sub(D.y.mul(q).negate().exp()).div(D.y.max(0.01)))).add(T.vec3(0, D.z.mul(q).mul(q).mul(-0.5), 0)) }
    // Strecket är så långt som gnistan hinner medan slutaren är öppen
    const p1 = T.mix(vid(t), A.xyz.add(B.xyz), spar), p0 = T.mix(T.mix(p1, vid(t.sub(0.02)), gnista), A.xyz, spar)
    const v1 = T.cameraViewMatrix.mul(T.vec4(p1, 1)).xyz.toVar(), v0 = T.cameraViewMatrix.mul(T.vec4(p0, 1)).xyz.toVar(), dl = v1.xy.sub(v0.xy).toVar(), n = dl.length().toVar(), dir = T.mix(T.vec2(1, 0), dl.div(n.max(1e-5)), T.step(1e-4, n).mul(streck)).toVar()
    // Tunnare än en bildpunkt ritas som en bildpunkt, men svagare
    const px = v1.z.negate().max(0.05).mul(2).div(T.cameraProjectionMatrix.mul(T.vec4(0, 1, 0, 0)).y.mul(T.screenSize.y)), R0 = T.mix(C.x, C.y, T.float(1).sub(T.float(1).sub(l).pow(2))), R = R0.max(px.mul(T.mix(1.6, 0.8, streck))), tunn = T.mix(R0.div(R).pow(2), R0.div(R), streck)
    const vr = C.w.mul(40).add(t.mul(C.w.sub(0.5)).mul(1.4)).mul(rok.add(ar(BIT.stjarna))), cv = vr.cos(), sv = vr.sin(), hx = g.x.mul(cv).sub(g.y.mul(sv)), hy = g.x.mul(sv).add(g.y.mul(cv))
    const mitt = T.mix(v1, v0.add(v1.sub(v0).mul(g.y.mul(0.5).add(0.5))), streck), ut = T.mix(T.vec2(hx, hy).mul(R), dir.mul(g.y.mul(R)).add(T.vec2(dir.y.negate(), dir.x).mul(g.x.mul(R))), streck)
    // Haloar flyttas lite mot kameran: då skär de inte av mot vanten som håller i blosset
    const fram = T.float(1).sub(ar(BIT.halo).mul(0.12).add(ar(BIT.glod).mul(0.015)).div(v1.z.negate().max(0.4)))
    m.vertexNode = T.cameraProjectionMatrix.mul(T.vec4(mitt.mul(fram).add(T.vec3(ut.mul(lever), 0)), 1))

    const u = T.varying(g.xy), vS = T.varying(C.z), vf = T.varying(C.w), vl = T.varying(l), vt = T.varying(D.x.mul(lever).mul(tunn)), vfast = T.varying(fast), is = (i: number): Nod => T.step(T.abs(vS.sub(i)), 0.5)
    const varm = T.varying(ljus.infall(p1, null).mul(rok).min(1.6))
    m.colorNode = T.vec3(0)
    m.outputNode = T.Fn(() => {
      const r = u.length().toVar(), kant = T.float(1).sub(T.abs(u.x)).max(0), slut = T.mix(T.float(1).sub(vl), T.float(1), vfast)
      // Gnistan svalnar från vitt till orange på vägen
      const het = T.mix(T.vec3(1, 0.36, 0.07), T.vec3(1, 0.8, 0.5), slut.pow(1.4)), streckform = kant.pow(1.5).mul(T.mix(0.12, 1, u.y.mul(0.5).add(0.5))).mul(T.smoothstep(1, 0.8, T.abs(u.y)))
      const g1 = het.mul(streckform).mul(slut.mul(0.75).add(0.25))
      const v = T.atan(u.y, u.x).mul(3).add(vf.mul(9)), stralar = T.smoothstep(0.17, 0.0, v.sin().abs().mul(r)).mul(T.smoothstep(1, 0.15, r)), g2 = T.vec3(1, 0.74, 0.4).mul(stralar.add(T.smoothstep(0.25, 0, r))).mul(slut)
      const g3 = T.vec3(1, 0.86, 0.62).mul(T.smoothstep(1, 0.1, r)), g4 = T.vec3(1, 0.62, 0.3).mul(T.float(1).sub(r).max(0).pow(3)), g5 = T.vec3(1, 0.62, 0.26).mul(kant.pow(1.2)).mul(slut.pow(1.6))
      const lyser = g1.mul(is(BIT.gnista)).add(g2.mul(is(BIT.stjarna))).add(g3.mul(is(BIT.glod))).add(g4.mul(is(BIT.halo))).add(g5.mul(is(BIT.spar))).mul(vt).mul(uNatt)
      const brus = kval === 'lag' ? u.x.mul(5).add(vf.mul(60)).sin().mul(u.y.mul(4.3).add(vf.mul(31)).sin()).mul(0.5) : T.mx_noise_float(T.vec3(u.mul(1.9), vf.mul(90).add(vl.mul(1.3))))
      const al = T.smoothstep(1, 0.15, r.add(brus.mul(0.45))).mul(vt).mul(T.smoothstep(0, 0.12, vl)).mul(T.float(1).sub(vl).pow(1.3)).mul(is(BIT.rok))
      const natt = T.vec3(0.115, 0.155, 0.265).mul(T.mix(1, 0.42, uMidnatt)).mul(u.y.mul(0.2).add(0.9))
      return T.vec4(lyser.add(natt.add(varm.mul(0.5)).mul(al)), al)
    })()
    m.blending = CustomBlending; m.blendSrc = OneFactor; m.blendDst = OneMinusSrcAlphaFactor
    if (kval === 'hog') { const a = T.step(0.5, is(BIT.gnista).add(is(BIT.stjarna)).add(is(BIT.spar)).add(is(BIT.glod))).mul(T.step(0.02, vt)); m.mrtNode = T.mrt({ velocity: T.vec4(a.mul(9), a.mul(9), 0, a) }) } // tidsfiltret suddar annars bort dem
    return m
  }
  kasta() { this.geo.dispose(); this.mat.dispose() }
}
