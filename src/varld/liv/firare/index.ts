/**
 * Grannarna som firar nyår på gräset i triangeln: tomtebloss, skålar och någon som tänder en tårta. Byggs först när nyårstemat visas.
 *   festen.ts    vad var och en har för sig, utan three
 *   gester.ts    armar och kropp           garderob.ts  kläder, hattar, glas och bloss
 *   ljus.ts      eldens och blossens ljus  luft.ts      gnistor, rök och andedräkt
 *   snosken.ts   den trampade snön         prylar.ts    bordet, elden och lådorna
 */
import { Group, Mesh, SkinnedMesh, Sphere, Vector3, type InstancedBufferGeometry, type MeshStandardNodeMaterial, type Object3D } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { lagor } from '../../jul/luft'
import { tabla } from '../../nyar/tabla'
import { slump } from '../../slump'
import type { Kvalitet, Sammanhang } from '../../typer'
import { lin, mjuk, sin } from '../manniska/form'
import { FOT, I, Skelett } from '../manniska/pose'
import { Rorelser } from '../manniska/rorelse'
import { kroppsmaterial } from '../manniska/yta'
import type { Foljbar, Rorelse } from '../typer'
import { BORD, ELD, Fest, KON, NORRUT, RING, SNOAR, type Lada, type Person } from './festen'
import { type Grund, HUVUD, natFor, UTSEENDE } from './garderob'
import { Gester, LAGAN } from './gester'
import { Festljus } from './ljus'
import { BIT, FASTA, Luft } from './luft'
import { LYKTAN, Prylar } from './prylar'
import { ritaSnon, Snosken, snohojd } from './snosken'

export interface Firare {
  grupp: Object3D
  foljbar: Foljbar
  /** Ställer alla på plats som när nyåret börjar visas. */
  borja(): void
  /** I ett lopp stannar alla på gräset. */
  lopp(pagar: boolean): void
  uppdatera(dt: number, tid: number, kamera: Vector3): void
  kasta(): void
}

const ANTAL: Record<Kvalitet, number> = { lag: 4, mellan: 7, hog: 9 }
/** Gnistor i sekunden ur varje bloss, och meter där den glesa formen tar över. */
const GNISTOR: Record<Kvalitet, number> = { lag: 160, mellan: 420, hog: 700 }, GLES: Record<Kvalitet, number> = { lag: 12, mellan: 20, hog: 30 }
/** Så djupt står de i den trampade snön. */
const NERE = 0.02
/** Styrkan i ljuset från elden, ett bloss, en stubin, lyktan på bordet och tändaren. */
const ELDLJUS = 1.15, BLOSSLJUS = 0.4, STUBINLJUS = 0.1, LYKTLJUS = 0.36, TANDLJUS = 0.2
/** För verktygen: festen som visas just nu, och ett sätt att låta den gå utan att rita. */
export const prov: { fest: Fest | null; steg: ((dt: number) => void) | null } = { fest: null, steg: null }

interface Gast { p: Person; grupp: Group; inre: Group; nara: SkinnedMesh; fjarran: SkinnedMesh; sk: Skelett; ror: Rorelser; gest: Gester; r: Rorelse; spets: Vector3; forra: Vector3; brann: boolean; skuld: number; rok: number; ande: number; vantat: number }

/** Kläderna är samma material som de andra människornas, plus ljuset från elden och blossen. */
function festmaterial(k: Kvalitet, ljus: Festljus) {
  const T = TSL as any, m = kroppsmaterial(k) // eslint-disable-line -- som i manniska/yta.ts
  const N = T.normalWorld, P = T.positionWorld, V = T.cameraPosition.sub(P).normalize(), f = m.colorNode as any, ra = m.roughnessNode as any, me = m.metalnessNode as any // eslint-disable-line
  // Ljuset går en bit runt kanterna i tyg och hud. Metall och blankt papper speglar i stället
  const e = ljus.infall(P, N, 0.3).mul(f).mul(T.float(1).sub(me.mul(0.85))), b = ljus.blank(P, N, V, ra.max(0.12)).mul(T.mix(T.vec3(0.04), f, me)).mul(T.float(1).sub(ra).max(0.05))
  m.emissiveNode = (m.emissiveNode as any).add(e.add(b).mul(T.mix(0.55, 1, m.aoNode as any))) // eslint-disable-line
  return m
}

export async function skapaFirare(ctx: Sammanhang): Promise<Firare> {
  const kval = ctx.kvalitet, grupp = new Group(), fest = new Fest(ANTAL[kval], tabla), ljus = new Festljus(kval), mat = festmaterial(kval, ljus), rnd = slump(815), snitt = new Map<string, Grund>()
  grupp.name = 'firare'
  const vila = () => new Promise<void>((r) => setTimeout(r)) // näten räknas ett i taget, så att bilden inte hänger sig
  const nat = (g: Gast, k: Kvalitet | 'fjarran') => {
    const m = new SkinnedMesh(natFor(UTSEENDE[g.p.nr], k, snitt), mat)
    m.name = `firare ${g.p.nr}`; m.bindMode = 'detached'; m.skeleton = g.sk.skelett; m.boundingSphere = new Sphere(new Vector3(0, 1, 0.1), 1.9); m.receiveShadow = true
    m.userData.liv = { x: 0, y: 0, z: 0, w: 3 + g.p.nr * 5 }
    g.inre.add(m)
    return m
  }
  const gaster: Gast[] = []
  for (const p of fest.folk) {
    const u = UTSEENDE[p.nr], sk = new Skelett(), g = { p, grupp: new Group(), inre: new Group(), sk, ror: new Rorelser(sk, false, 400 + p.nr * 17, p.skala), gest: new Gester(p, fest, tabla, u.bred), r: { fart: 0, svang: 0, hallning: 'sta', blick: [0, 0] }, spets: new Vector3(), forra: new Vector3(), brann: false, skuld: 0, rok: 0, ande: 0, vantat: 0 } as unknown as Gast
    g.ror.tillagg = g.gest; sk.bal.huvudet.set(...HUVUD[u.snitt])
    g.inre.scale.set(p.skala * u.bred, p.skala, p.skala * u.bred)
    g.grupp.add(g.inre); grupp.add(g.grupp)
    g.nara = nat(g, kval); await vila(); g.fjarran = nat(g, 'fjarran'); g.fjarran.visible = false; await vila()
    gaster.push(g)
  }
  snitt.clear()
  const prylar = new Prylar(kval, mat); await vila()
  const karta = ritaSnon(kval)
  let bild = karta.next()
  for (let t0 = performance.now(); !bild.done; bild = karta.next()) if (performance.now() - t0 > 14) { await vila(); t0 = performance.now() }
  await vila()
  const sno = new Snosken(kval, gaster.length, ljus, bild.value), luft = new Luft(kval, ljus)
  const eldar: Mesh = lagor(prylar.lagor, slump(12))
  eldar.name = 'firare lågor'
  grupp.add(prylar.mesh, sno.mesh, eldar, luft.mesh)

  const plats = { x: RING.x, y: 1, z: RING.z, yaw: NORRUT }, v = new Vector3(), over = (l: Lada) => (l.till ? mjuk(l.till + SNOAR, l.till + SNOAR + 40, fest.tid) : 0)
  let lagd = false, tid = 0, forraTabla = tabla.tid, glodskuld = 0, rokskuld = 0
  /** Marken är färdig: allt ställs på snön. */
  const lagg = () => {
    lagd = true; prylar.lagg(); sno.lagg(); fest.snohojd = snohojd
    const a = (eldar.geometry as InstancedBufferGeometry).getAttribute('iA')
    prylar.lagor.forEach((l, i) => a.setXYZ(i, l.p.x, l.p.y, l.p.z)); a.needsUpdate = true
  }

  /** Gnistorna ur ett bloss: ut åt alla håll, tvärt inbromsade, och ofta spricker de i en liten stjärna. */
  const gnistra = (g: Gast, dt: number, d: number) => {
    const { p } = g, S = g.spets, F = g.forra, flytt = S.distanceTo(F), lugn = tabla.mangd < 1 ? 0.6 : 1, tat = GNISTOR[kval] * lugn * (d > 60 ? 0.15 : d > 25 ? 0.5 : 1) * (0.75 + 0.5 * sin(tid * 31 + p.nr) ** 2)
    if (!g.brann) { g.brann = true; F.copy(S) }
    g.skuld = Math.min(g.skuld + dt * tat, tat * 0.1)
    while (g.skuld > 1) {
      g.skuld--
      const f = rnd(), x = lin(F.x, S.x, f), y = lin(F.y, S.y, f), z = lin(F.z, S.z, f), a = rnd() * 6.2832, c = rnd() * 2 - 1, s = Math.sqrt(1 - c * c), q = rnd()
      const lang = q > 0.93, fart = lang ? 1.3 + 1.2 * rnd() : 1.2 + 2.2 * rnd() * rnd() + rnd(), k = lang ? 2 : 11 + 6 * rnd(), liv = lang ? 0.35 + 0.45 * rnd() : 0.06 + 0.13 * rnd(), vx = s * Math.sin(a) * fart, vy = c * fart, vz = s * Math.cos(a) * fart
      luft.fod(BIT.gnista, x, y, z, vx, vy, vz, liv, 0.0013, 0.0007, rnd(), lang ? 9 : 16, k, lang ? 7 : 3)
      if (!lang && q < 0.5) { const n = (1 - Math.exp(-k * liv)) / k; luft.fod(BIT.stjarna, x + vx * n, y + vy * n, z + vz * n, vx * 0.1, vy * 0.1, vz * 0.1, 0.045 + 0.05 * rnd(), 0.004 + 0.007 * rnd() * rnd(), 0.007 + 0.011 * rnd(), rnd(), 7, 3, 0, liv * 0.95) }
    }
    // Ögat och kameran hinner inte med: spetsen lämnar ett streck efter sig när man vevar
    if (flytt > 0.004 && flytt < 0.6) luft.fod(BIT.spar, F.x, F.y, F.z, S.x - F.x, S.y - F.y, S.z - F.z, 0.34, 0.0045, 0.0015, 0, 5)
    g.rok += dt * (kval === 'lag' ? 2.5 : 6)
    while (g.rok > 1) { g.rok--; luft.fod(BIT.rok, S.x, S.y + 0.02, S.z, (rnd() - 0.5) * 0.2, 0.3 + 0.2 * rnd(), (rnd() - 0.5) * 0.2, 1.5 + rnd(), 0.02, 0.14 + 0.1 * rnd(), rnd(), 0.075, 1.4, -0.12, 0, true) }
    F.copy(S)
  }

  /** En bit av en bild: festen, kropparna och det som föds i luften. */
  const steg = (dt: number, kamera: Vector3 | null) => {
    tid += dt; fest.stega(dt)
    let ljusnr = 1, fastnr = 0
    const nl = ljus.lykta > 0 ? ljus.lykta : ljus.n // så många nummer har elden, blossen och stubinen
    const flam = 0.82 + 0.1 * sin(tid * 9.1) + 0.08 * sin(tid * 14.7 + 1) + 0.06 * sin(tid * 23.3 + 2), gy = snohojd(ELD.x, ELD.z)
    ljus.p[0].set(ELD.x + 0.03 * sin(tid * 7.7), gy + 0.78 + 0.05 * sin(tid * 11.3), ELD.z + 0.03 * sin(tid * 8.9), ELDLJUS * flam)
    for (let i = 1; i < nl; i++) ljus.p[i].w = 0
    if (ljus.lykta > 0) ljus.p[ljus.lykta].set(LYKTAN[0], snohojd(BORD.x, BORD.z) + LYKTAN[1], LYKTAN[2], LYKTLJUS * (0.93 + 0.05 * sin(tid * 7.1) + 0.04 * sin(tid * 12.7 + 1)))
    // Den som är ute och tänder får sitt ljus först, annars tar blossen alla platserna och man ser inte vad han gör där i mörkret
    const ute = fest.arende, tander = ute && ute.steg === 'tand' && !ute.av ? ute : null, eget = tander && ljusnr < nl ? ljusnr++ : 0
    for (const g of gaster) {
      const { p, r } = g, d = kamera ? Math.hypot(kamera.x - p.x, kamera.y - 1, kamera.z - p.z) : 5
      const gles = g.fjarran.visible ? d > GLES[kval] - 1.5 : d > GLES[kval]
      g.nara.visible = d < 220 && !gles; g.fjarran.visible = d < 220 && gles
      const y = snohojd(p.x, p.z) - NERE
      g.grupp.position.set(p.x, y, p.z); g.grupp.rotation.y = p.yaw; g.grupp.updateMatrix()
      // Långt bort räcker det att kroppen räknas ut varannan gång
      g.vantat += dt
      if (d < 50 || g.vantat > 0.05) {
        r.fart = p.fart; r.svang = p.svang; r.hallning = p.gang; r.blick[0] = p.blick[0]; r.blick[1] = p.blick[1]
        g.ror.uppdatera(g.vantat, r); g.vantat = 0
        const u = (gles ? g.fjarran : g.nara).userData.liv; u.x = g.ror.liv[0]; u.y = g.ror.liv[1]; u.z = g.ror.liv[2]
      }
      g.inre.updateWorldMatrix(true, false)
      const W = g.inre.matrixWorld, P = g.ror.ut, K = sno.kropp[p.nr], F = sno.fot[p.nr]
      v.set(P[0] * 0.8, 0, P[2] + P[3] * 0.4 + 0.02).applyMatrix4(W); K.set(v.x, v.z, p.oga + 0.12 + P[1] * 0.8, 1)
      v.set(P[I.fot], 0, P[I.fot + 2] + 0.05).applyMatrix4(W); F.x = v.x; F.y = v.z; v.set(P[I.fot + FOT], 0, P[I.fot + FOT + 2] + 0.05).applyMatrix4(W); F.z = v.x; F.w = v.z
      if (p.bloss > 0) {
        g.spets.copy(g.gest.spets).applyMatrix4(W)
        const S = g.spets, spraka = 0.8 + 0.25 * rnd(), tand = mjuk(0, 0.02, p.bloss) * mjuk(1, 0.985, p.bloss)
        if (d < 160) gnistra(g, dt, d)
        if (ljusnr < nl) ljus.p[ljusnr++].set(S.x, S.y, S.z, BLOSSLJUS * spraka * tand)
        luft.fasta(fastnr++, BIT.glod, S.x, S.y, S.z, 0.011, 30 * tand); luft.fasta(fastnr++, BIT.halo, S.x, S.y, S.z, 0.26, (kval === 'lag' ? 0.7 : 0.32) * spraka * tand)
      } else { g.brann = false; g.skuld = 0 }
      // Tändaren i handen: en liten låga som fladdrar och lyser upp händerna, ansiktet och lådan
      if (tander?.vem === p) {
        const k = mjuk(0.35, 0.55, tander.t) * mjuk(2.25, 2.1, tander.t) * (0.85 + 0.1 * sin(tid * 19) + 0.08 * sin(tid * 31 + 1))
        v.set(LAGAN[0], LAGAN[1], LAGAN[2]).applyMatrix4(W)
        if (eget) ljus.p[eget].set(v.x, v.y + 0.04, v.z, TANDLJUS * k)
        luft.fasta(fastnr++, BIT.glod, v.x, v.y, v.z, 0.009, 16 * k); luft.fasta(fastnr++, BIT.glod, v.x + 0.004 * sin(tid * 9), v.y + 0.016, v.z, 0.006, 12 * k); luft.fasta(fastnr++, BIT.halo, v.x, v.y + 0.01, v.z, 0.16, 0.4 * k)
      }
      // Andedräkten
      const h = g.ror.h.ande
      if (h > 0 && d < 40) {
        g.ande += dt * (kval === 'lag' ? 5 : 9) * h
        while (g.ande > 1) { g.ande--; v.copy(g.sk.framat).transformDirection(W); const fx = v.x, fy = v.y, fz = v.z, k = 0.5 + 0.35 * rnd(); v.copy(g.sk.mun).applyMatrix4(W); luft.fod(BIT.rok, v.x, v.y, v.z, fx * k + (rnd() - 0.5) * 0.12 + sin(p.yaw) * p.fart * 0.8, fy * k - 0.06 + rnd() * 0.12, fz * k + (rnd() - 0.5) * 0.12 + Math.cos(p.yaw) * p.fart * 0.8, 1 + rnd() * 0.7, 0.018, 0.09 + 0.07 * rnd(), rnd(), 0.1 + 0.05 * h, 2.4, -0.08, 0, true) }
      }
    }
    // Stubinen fräser på lådan tills den tar fyr
    fest.lador.forEach((l, i) => {
      const o = over(l), L = sno.lador[i]
      L.set(l.x, l.z, l.syns ? 1 - o : 0, l.syns && l.fran && fest.tid > l.fran ? mjuk(0, 6, fest.tid - l.fran) * (1 - o) : 0)
      if (l.tand < 0 || fest.tid > l.fran + 0.1) return
      const topp = l.slag === 'fontan', ut = topp ? 0.012 : 0.1, y = snohojd(l.x, l.z) + (topp ? KON + 0.01 : 0.17), x = l.x + ut * Math.sin(l.yaw + 2.4), z = l.z + ut * Math.cos(l.yaw + 2.4), n = Math.ceil(dt * GNISTOR[kval] * 0.5)
      for (let k = 0; k < n; k++) { const a = rnd() * 6.28, f = 0.5 + 1.3 * rnd(); luft.fod(BIT.gnista, x, y, z, Math.sin(a) * f, 0.6 + 1.2 * rnd(), Math.cos(a) * f, 0.08 + 0.14 * rnd(), 0.0013, 0.0008, rnd(), 13, 7, 6) }
      if (ljusnr < nl) ljus.p[ljusnr++].set(x, y + 0.05, z, STUBINLJUS * (0.7 + 0.5 * rnd()))
      luft.fasta(fastnr++, BIT.glod, x, y, z, 0.008, 20)
      if (rnd() < dt * 9) luft.fod(BIT.rok, x, y, z, 0.05, 0.4, 0.02, 2, 0.03, 0.25, rnd(), 0.12, 1.2, -0.1, 0, true)
    })
    // Glöd som far upp ur eldkorgen, och ett tunt stråk av rök
    glodskuld += dt * (kval === 'lag' ? 3 : 9); rokskuld += dt * (kval === 'lag' ? 0.8 : 2)
    while (glodskuld > 1) { glodskuld--; luft.fod(BIT.gnista, ELD.x + (rnd() - 0.5) * 0.24, gy + 0.6 + 0.2 * rnd(), ELD.z + (rnd() - 0.5) * 0.24, (rnd() - 0.35) * 0.7, 0.9 + rnd() * 1.1, (rnd() - 0.45) * 0.6, 0.9 + rnd() * 1.5, 0.0024, 0.0014, rnd(), 5, 0.9, -0.5, 0, true) }
    while (rokskuld > 1) { rokskuld--; luft.fod(BIT.rok, ELD.x + (rnd() - 0.5) * 0.1, gy + 1.05, ELD.z, 0.25 + 0.2 * rnd(), 0.75 + 0.3 * rnd(), 0.1 * rnd(), 2.4 + rnd(), 0.14, 0.6, rnd(), 0.05, 0.35, -0.05, 0, true) }
    luft.fasta(fastnr++, BIT.halo, ELD.x, gy + 0.72, ELD.z, 0.75, 0.16 * flam)
    while (fastnr < FASTA) luft.fasta(fastnr++, BIT.halo, 0, 0, 0, 0.1, 0)
    luft.uppdatera(dt)
  }
  const uppdatera = (dt: number, kamera: Vector3 | null) => {
    if (!lagd) lagg()
    // Har tablån gått längre än bilden (fotoverktyget spolar den) hinner festen ikapp i små steg
    let kvar = Math.min(120, Math.max(dt, tabla.tid - forraTabla))
    forraTabla = tabla.tid
    for (; kvar > 0.055; kvar -= 0.04) steg(0.04, kamera)
    steg(kvar, kamera)
    prylar.uppdatera(fest.lador, over, fest.bar)
    // Kameran: mitt i ringen, eller hos den som är ute och tänder
    const a = fest.arende, m = a && !a.av && fest.handelse === 'tander' ? a.vem : null, k = 1 - Math.exp(-dt * (m ? 1.6 : 1.1)), mx = m ? m.x : RING.x - 0.5, mz = m ? m.z : RING.z - 0.3
    plats.x += (mx - plats.x) * k; plats.z += (mz - plats.z) * k; plats.y = snohojd(plats.x, plats.z) + 0.95
  }
  prov.fest = fest; prov.steg = (dt) => uppdatera(dt, null)
  return {
    grupp,
    foljbar: { id: 'firare', namn: 'Grannarna på gräset', plats, hojd: 1.8, finns: () => grupp.visible, gor: () => fest.gor(), intresse: () => fest.intresse(), upptagen: () => fest.upptagen() },
    borja() { fest.borja(); for (const g of gaster) { g.gest.genast(); g.brann = false } luft.tom(); forraTabla = tabla.tid; plats.x = RING.x - 0.5; plats.z = RING.z - 0.3; lagd = false },
    lopp(pagar) { fest.lopp(pagar) },
    uppdatera(dt, _tid, kamera) { uppdatera(dt, kamera) },
    kasta() {
      grupp.removeFromParent()
      for (const g of gaster) { g.nara.geometry.dispose(); g.fjarran.geometry.dispose(); g.sk.skelett.dispose() }
      prylar.kasta(); sno.kasta(); luft.kasta(); eldar.geometry.dispose(); (eldar.material as MeshStandardNodeMaterial).dispose(); mat.dispose()
      if (prov.fest === fest) prov.fest = prov.steg = null
    }
  }
}
