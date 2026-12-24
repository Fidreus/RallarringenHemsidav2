/** Det som står på gräset: bordet med glas och flaskor, eldkorgen, marschallerna och lådorna med fyrverkerier. Ett ritanrop, samma material som kläderna. */
import { SkinnedMesh, Sphere, Vector3, type BufferGeometry, type MeshStandardNodeMaterial } from 'three/webgpu'
import type { Laga } from '../../jul/figurer'
import { FEST } from '../../nyar/platser'
import { slump } from '../../slump'
import type { Kvalitet } from '../../typer'
import { abs, Bygge, cos, fast, klamp, lin, mjuk, pow, sin, TAU, TYP, type P3, type Stil, type Vikt } from '../manniska/form'
import { slat, vav } from '../manniska/kropp'
import { Skelett } from '../manniska/pose'
import { BORD, ELD, MARSCHALLER, type Lada } from './festen'
import { glas, LADA, TATT, tartlada } from './garderob'
import { snohojd } from './snosken'

/** Var sak har sitt ben, så att den kan stå på snön hur djup den än är: lådorna ute i två skepnader (tårta och fontän), den översta i förrådet, bordet, elden, kälken och marschallerna. */
const TARTA = 1, FONTAN = 6, OVERST = 11, BORDET = 12, ELDEN = 13, KALKEN = 14, MARSCHALL = 15
const PA: readonly (readonly [number, number, number])[] = [[BORDET, BORD.x, BORD.z], [ELDEN, ELD.x, ELD.z], [KALKEN, BORD.x + 0.12, BORD.z - 0.78], ...MARSCHALLER.map(([x, z], i) => [MARSCHALL + i, x, z] as const)]

/** Lyktan på bordet: x, höjden till lågan och z i bordets mått. */
const LYKTA: P3 = [-0.17, 0.85, -0.12]
/** Var lågan i lyktan är i världen. Höjden räknas från snön. */
export const LYKTAN: P3 = [BORD.x + LYKTA[0] * Math.cos(BORD.yaw) + LYKTA[2] * Math.sin(BORD.yaw), LYKTA[1], BORD.z - LYKTA[0] * Math.sin(BORD.yaw) + LYKTA[2] * Math.cos(BORD.yaw)]

function bygg(kval: Kvalitet): BufferGeometry {
  const b = new Bygge(), T = TATT[kval], r = slump(99)
  const svarv = (o: P3, prof: [number, number][], n: number, stil: Stil | ((q: Vector3, a: number, v: number) => Stil), vikt: Vikt, vand = false) => b.rut({ yta: (a, v, ut) => { const q = a * TAU, i = Math.min(prof.length - 2, Math.floor(v * (prof.length - 1) + 1e-6)), f = v * (prof.length - 1) - i, R = lin(prof[i][0], prof[i + 1][0], f); ut.set(o[0] + sin(q) * R, o[1] + lin(prof[i][1], prof[i + 1][1], f), o[2] + cos(q) * R) }, a: n, v: Array.from({ length: prof.length }, (_, i) => i / (prof.length - 1)), stil, vikt, matt: [0.4, 0.3], vand })

  // Bordet: hopfällbart med en duk som hänger i veck
  {
    const st = fast(BORDET, 1), pa = (x: number, y: number, z: number, ut: Vector3) => ut.set(x, y, z), L = 0.62, D = 0.34, DUK: Stil = vav(0.6, 0.57, 0.52, 0.5), H = 0.74
    // Kanten runt om är rundad i hörnen. Skivan och det som hänger delar punkter där, och vecken växer neråt. Hörnen hänger längst ner
    const runt = (a: number, ut: [number, number]) => { const o = a * TAU, x = sin(o), z = cos(o), m = pow(pow(abs(x), 9) + pow(abs(z), 9), 1 / 9); ut[0] = x / m * L; ut[1] = z / m * D; return ut }
    const u: [number, number] = [0, 0], n = T.fin ? 96 : 28, ROD: Stil = { ...DUK, farg: [0.4, 0.035, 0.05] }
    b.rut({ yta: (a, v, ut) => { runt(a, u); pa(u[0] * v, H, u[1] * v, ut) }, a: n, v: T.fin ? 3 : 1, stil: DUK, vikt: st, matt: [1.6, 0.4], vand: true })
    const hang = (a: number, v: number, ut: Vector3) => { runt(a, u); const o = a * TAU, horn = pow(abs(sin(o * 2)), 5), veck = (0.03 + (0.022 * sin(o * 13) + 0.013 * sin(o * 29 + 1) + 0.03 * horn) * mjuk(0, 0.6, v)) * pow(v, 0.7), l = Math.hypot(u[0] / L, u[1] / D); pa(u[0] + (u[0] / L / l) * veck, H - v * (0.4 + 0.11 * horn) - 0.006 * mjuk(0, 0.05, v), u[1] + (u[1] / D / l) * veck, ut) }
    // Banden i kanten är egna bitar, annars blir färgbytet en tunn strimma som glittrar
    for (const [fran, till, rader, rod] of [[0, 0.74, T.fin ? 4 : 1, 0], [0.74, 0.8, 1, 1], [0.8, 0.86, 1, 0], [0.86, 1, 1, 1]] as const) b.rut({ yta: (a, v, ut) => hang(a, lin(fran, till, v), ut), a: n, v: rader, stil: rod ? ROD : (_, a) => ({ ...DUK, farg: [0.6 - 0.05 * sin(a * TAU * 13), 0.57 - 0.05 * sin(a * TAU * 13), 0.52] }), vikt: st, matt: [3.4, 0.45 * (till - fran)], vand: true })
    if (T.smatt) for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.snore((v) => { const q = pa(x * (L - 0.06), lin(H - 0.02, -0.03, v), z * (D - 0.05), new Vector3()); return [q.x, q.y, q.z] }, () => 0.013, 6, 1, slat(0.3, 0.31, 0.33, 0.35, 0.9), st, { langd: 0.74, upp: [1, 0, 0] })
    const q = new Vector3(), at = (x: number, z: number): P3 => { pa(x, H, z, q); return [q.x, q.y, q.z] }
    for (const [x, z] of [[-0.42, -0.1], [-0.33, -0.17]] as const) { // flaskor: grönt glas med guldfolie
      const GRON: Stil = slat(0.012, 0.045, 0.02, 0.08), FOLIE: Stil = { farg: [0.72, 0.5, 0.16], ra: 0.3, typ: TYP.slat, metall: 1 }
      svarv(at(x, z), [[0, 0.002], [0.042, 0.004], [0.044, 0.02], [0.044, 0.17], [0.036, 0.205], [0.018, 0.24], [0.0155, 0.255]], T.liten + 6, GRON, st); svarv(at(x, z), [[0.0446, 0.055], [0.0446, 0.135]], T.liten + 6, slat(0.42, 0.37, 0.27, 0.75), st); svarv(at(x, z), [[0.0165, 0.235], [0.0165, 0.29], [0.019, 0.294], [0.019, 0.306], [0, 0.31]], T.liten + 4, FOLIE, st)
    }
    for (const [x, z] of [[-0.1, 0.12], [0.02, 0.17], [0.1, 0.05], [-0.02, -0.02]]) { const o = at(x, z); glas(b, T, [o[0], o[1] + 0.117, o[2]], st) }
    { // en lykta i svart plåt, där lågan kommer ur lagor
      const [x, , z] = LYKTA, o = at(x, z), SVART: Stil = slat(0.02, 0.02, 0.022, 0.45, 0.6)
      svarv(o, [[0, 0.004], [0.06, 0.004], [0.062, 0.014], [0.05, 0.022], [0, 0.024]], T.liten + 6, SVART, st); svarv(o, [[0.022, 0.022], [0.021, 0.066], [0, 0.068]], T.liten + 4, slat(0.7, 0.6, 0.42, 0.5), st)
      svarv(o, [[0.066, 0.172], [0.06, 0.182], [0.03, 0.215], [0.012, 0.222], [0, 0.224]], T.liten + 6, SVART, st)
      for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; b.snore((v) => [o[0] + sin(a) * 0.053, o[1] + lin(0.015, 0.178, v), o[2] + cos(a) * 0.053], () => 0.0032, 4, 1, SVART, st, { langd: 0.17, upp: [1, 0, 0] }) }
      if (T.smatt) b.snore((v) => { const a = lin(-1.75, 1.75, v); return [o[0] + sin(a) * 0.05, o[1] + 0.215 + cos(a) * 0.05, o[2]] }, () => 0.0022, 4, 9, SVART, st, { langd: 0.18, upp: [0, 0, 1] })
    }
    if (T.smatt) { // ett fat med bakverk, och buntar med tomtebloss
      svarv(at(0.38, 0.04), [[0, 0.006], [0.1, 0.007], [0.14, 0.02], [0.142, 0.017], [0.1, 0.0]], 16, slat(0.6, 0.6, 0.58, 0.25), st)
      for (let i = 0; i < (T.fin ? 9 : 4); i++) { const a = r() * TAU, d = 0.02 + r() * 0.07, o = at(0.38 + sin(a) * d, 0.04 + cos(a) * d); svarv([o[0], o[1] + 0.012 + (i > 5 ? 0.028 : 0), o[2]], [[0.026, 0], [0.034, 0.014], [0.024, 0.03], [0, 0.034]], 7, slat(0.5, 0.29, 0.1, 0.8), st) }
      for (let i = 0; i < (T.fin ? 9 : 3); i++) { const k = r() * 0.3 - 0.15, o = pa(0.12 + i * 0.007, H + 0.006 + 0.003 * (i % 3), -0.24, new Vector3()).clone(), e = pa(0.12 + i * 0.007 + 0.3 * Math.cos(k), H + 0.006, -0.24 + 0.3 * Math.sin(k), new Vector3()).clone(); b.snore((v) => [lin(o.x, e.x, v), lin(o.y, e.y, v), lin(o.z, e.z, v)], (v) => (v < 0.3 ? 0.0012 : 0.0024), 3, 3, slat(0.16, 0.155, 0.15, 0.8), st, { langd: 0.3 }) }
    }
  }
  // Eldkorgen: smidda stänger, en botten, ben och björkved
  {
    const st = fast(ELDEN, 1), g = 0, JARN: Stil = slat(0.02, 0.018, 0.017, 0.6, 0.6), n = kval === 'lag' ? 9 : 14, o: P3 = [0, 0, 0], R = (y: number) => lin(0.17, 0.27, klamp((y - 0.26) / 0.44))
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, x = sin(a), z = cos(a); b.snore((v) => { const y = lin(0.26, 0.74, v), q = R(y) + 0.02 * mjuk(0.85, 1, v); return [o[0] + x * q, g + y, o[2] + z * q] }, () => 0.0075, 4, 4, JARN, st, { langd: 0.5 }) }
    for (const y of [0.27, 0.5, 0.7]) b.snore((v) => { const a = v * TAU; return [o[0] + sin(a) * R(y), g + y, o[2] + cos(a) * R(y)] }, () => 0.009, 4, kval === 'lag' ? 12 : 24, JARN, st, { langd: 1.2, upp: [0, 1, 0] })
    svarv(o, [[0, 0.255], [0.17, 0.262], [0.18, 0.285]], 12, JARN, st)
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; b.snore((v) => [o[0] + sin(a) * lin(0.15, 0.24, v), g + lin(0.27, -0.03, v), o[2] + cos(a) * lin(0.15, 0.24, v)], () => 0.011, 5, 2, JARN, st, { langd: 0.3 }) }
    for (let i = 0; i < (kval === 'lag' ? 4 : 7); i++) { // veden: björk, svedd och kolnad mot mitten
      const a = i * 2.3 + 0.3, lut = 0.5 + 0.5 * r(), x = sin(a), z = cos(a), hx = cos(a) * 0.05 * (r() - 0.5), h = 0.3 + i * 0.035
      b.snore((v) => { const t = v * 2 - 1; return [o[0] + x * t * 0.15 + hx, g + h + t * 0.1 * lut, o[2] + z * t * 0.15] }, () => 0.037 + 0.006 * (i % 3), T.liten + 3, 4, (_, u, v) => { const kol = mjuk(0.12, 0.42, v) * mjuk(1.0, 0.7, v), prick = sin(u * 19 + i) * sin(v * 23) > 0.75 ? 0.3 : 1; return slat(lin(0.55, 0.022, kol) * prick, lin(0.5, 0.017, kol) * prick, lin(0.44, 0.014, kol) * prick, 0.9) }, st, { langd: 0.3 })
      for (const e of [0, 1]) { const t = e * 2 - 1, c: P3 = [o[0] + x * t * 0.15 + hx, g + h + t * 0.1 * lut, o[2] + z * t * 0.15], R0 = 0.037 + 0.006 * (i % 3), nx = x * t, nz = z * t; b.rut({ yta: (q, v, ut) => { const w = q * TAU; ut.set(c[0] + nz * sin(w) * R0 * (1 - v), c[1] + cos(w) * R0 * (1 - v), c[2] - nx * sin(w) * R0 * (1 - v)) }, a: T.liten + 3, v: 1, stil: slat(0.4, 0.26, 0.13, 0.85), vikt: st, matt: [0.2, 0.04], vand: true }) }
    }
  }
  // Marschallerna: en plåtburk var
  MARSCHALLER.forEach((_, i) => svarv([0, 0.004, 0], [[0.058, 0], [0.068, 0.006], [0.07, 0.052], [0.064, 0.056], [0.062, 0.044], [0.03, 0.041], [0, 0.041]], T.liten + 6, (_, __, v) => (v > 0.7 ? slat(0.7, 0.42, 0.14, 0.4) : slat(0.4, 0.38, 0.34, 0.5, 0.75)), fast(MARSCHALL + i, 1)))
  // Förrådet: en kälke med lådor. Den översta försvinner när han tar den
  {
    const st = fast(KALKEN, 1), x = 0, z = 0, g = 0, y = 0.2, TRA: Stil = slat(0.34, 0.2, 0.09, 0.7)
    for (const s of [-1, 1]) { b.snore((v) => [x - 0.42 + v * 0.9, g + 0.02 + 0.16 * Math.pow(klamp((v - 0.78) / 0.22), 2), z + s * 0.17], () => 0.014, 5, 10, TRA, st, { langd: 0.9, platt: 0.6 }); if (T.smatt) for (const q of [-0.28, 0.22]) b.snore((v) => [x + q, g + lin(0.02, 0.1, v), z + s * 0.17], () => 0.012, 4, 1, TRA, st, { langd: 0.1 }) }
    for (let i = 0; i < 4; i++) b.rut({ yta: (a, v, ut) => { const w = a * TAU, m = Math.max(abs(sin(w)), abs(cos(w))); ut.set(x - 0.4 + v * 0.75, y - 0.095 + (cos(w) / m) * 0.009, z - 0.16 + i * 0.107 + (sin(w) / m) * 0.045) }, a: 8, v: 1, stil: TRA, vikt: st, matt: [0.2, 0.8] })
    tartlada(b, [x - 0.22, y, z], st); tartlada(b, [x + 0.12, y, z - 0.01], st); tartlada(b, [0, 0, 0], fast(OVERST, 1)); tartlada(b, [x + 0.3, y - 0.02, z + 0.02], st, true)
  }
  for (let i = 0; i < 5; i++) { tartlada(b, [0, LADA.h / 2, 0], fast(TARTA + i, 1)); tartlada(b, [0, LADA.h / 2, 0], fast(FONTAN + i, 1), true) }
  return b.geometri()
}

export class Prylar {
  readonly mesh: SkinnedMesh
  readonly lagor: Laga[] = []
  private sk = new Skelett()
  constructor(private kval: Kvalitet, mat: MeshStandardNodeMaterial) {
    for (const b of this.sk.skelett.bones) b.matrixWorld.identity()
    for (const m of this.sk.skelett.boneInverses) m.identity()
    this.mesh = new SkinnedMesh(bygg(kval), mat)
    this.mesh.name = 'firare prylar'; this.mesh.bindMode = 'detached'; this.mesh.skeleton = this.sk.skelett
    this.mesh.boundingSphere = new Sphere(new Vector3(FEST.x + 1, 0, FEST.z - 9), 17); this.mesh.receiveShadow = true
    this.mesh.userData.liv = { x: 0, y: 0, z: 0, w: 3 }
    this.lagg()
  }
  /** Ställer allt på snön, och räknar ut var lågorna i korgen och i marschallerna brinner (för jul/luft.ts). */
  lagg() {
    const r = slump(31), g = snohojd(ELD.x, ELD.z), v = (x: number, y: number, z: number) => new Vector3(x, y, z), B = this.sk.skelett.bones
    for (const [ben, x, z] of PA) B[ben].matrixWorld.makeRotationY(ben === BORDET ? BORD.yaw : 0).setPosition(x, snohojd(x, z), z)
    this.lagor.length = 0
    for (const [x, z, h, y] of [[0, 0, 0.62, 0.34], [0.07, 0.05, 0.46, 0.36], [-0.08, 0.04, 0.5, 0.35], [0.02, -0.08, 0.42, 0.37], [-0.05, -0.06, 0.34, 0.4], [0.1, -0.03, 0.3, 0.38]].slice(0, this.kval === 'lag' ? 3 : 6)) this.lagor.push({ p: v(ELD.x + x, g + y, ELD.z + z), h, styrka: 0.42 })
    for (const [x, z] of MARSCHALLER) this.lagor.push({ p: v(x + (r() - 0.5) * 0.01, snohojd(x, z) + 0.05, z), h: 0.15 + r() * 0.03, styrka: 1 })
    this.lagor.push({ p: v(LYKTAN[0], snohojd(BORD.x, BORD.z) + LYKTAN[1] - 0.04, LYKTAN[2]), h: 0.075, styrka: 0.9 })
  }
  /** Lådorna i snön: vilka som syns, hur långt de har snöat över (0..1), och om den översta i förrådet är på väg ut. */
  uppdatera(lador: readonly Lada[], over: (l: Lada) => number, burensak: boolean) {
    const B = this.sk.skelett.bones
    lador.forEach((l, i) => {
      for (const [bas, slag] of [[TARTA, 'tarta'], [FONTAN, 'fontan']] as const) {
        const e = B[bas + i].matrixWorld
        if (!l.syns || l.slag !== slag) e.makeScale(0, 0, 0); else e.makeRotationY(l.yaw).setPosition(l.x, snohojd(l.x, l.z) - 0.02 - over(l) * 0.2, l.z)
      }
    })
    const f = B[OVERST].matrixWorld, x = BORD.x - 0.05, z = BORD.z - 0.78
    if (burensak) f.makeScale(0, 0, 0); else f.makeRotationY(0.35).setPosition(x, snohojd(x, z) + 0.2 + LADA.h, z)
  }
  kasta() { this.mesh.geometry.dispose(); this.sk.skelett.dispose() }
}
