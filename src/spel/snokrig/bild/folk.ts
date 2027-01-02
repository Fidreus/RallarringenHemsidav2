/**
 * De åtta som krigar: röda mot blå, i vinterkläder eller på sommaren i kortbyxor och keps. Gatans människor med krigets kläder och rörelser.
 *   folk-klader.ts    snitten, delarna och färgerna      folk-rorelse.ts  sikta, kasta, huka, krama, frysa, jubla
 *   folk-yta.ts       materialet: snön eller vattnet som sitter kvar
 *
 *   const folk = await skapaFolk(ctx, v.kamera, m.spelare); scen.add(folk.grupp)
 *   folk.uppdatera(m, handelser, dt, alfa)     varje bild, före kast och kamera. dt = 0 i paus
 *   folk.handen(0, ut)                         bollens plats i världen när den hålls
 * Bollen i handen och flaggan som bärs ritas här, och fältets lampor lyser redan på dem (faltljus.ts): lägg inte på skenet en gång till.
 * Ett nät per figur, och ett ritanrop var för bollarna, flaggorna, skuggorna under fötterna och andedräkten.
 * Sätt `rorelse.skuggor = true` (varld/miljo) medan de rör sig, annars ritas deras skuggor på sommaren bara om var tredje bild.
 */
import {
  BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, LatheGeometry, Matrix4, MeshBasicNodeMaterial, MeshStandardNodeMaterial, PlaneGeometry, Quaternion,
  SkinnedMesh, Sphere, Vector2, Vector3, type PerspectiveCamera
} from 'three/webgpu'
import * as TSL from 'three/tsl'
import { B } from '../../../varld/liv/manniska/kropp'
import { brus, klamp, lin, mjuk } from '../../../varld/liv/manniska/form'
import { FOT, I, Skelett } from '../../../varld/liv/manniska/pose'
import { Rorelser } from '../../../varld/liv/manniska/rorelse'
import { Svav } from '../../../varld/liv/manniska/svav'
import { BIT, svavmaterial } from '../../../varld/liv/manniska/yta'
import type { Rorelse } from '../../../varld/liv/typer'
import { uNatt } from '../../../varld/miljo'
import { slump } from '../../../varld/slump'
import type { Kvalitet, Sammanhang } from '../../../varld/typer'
import { MATT, MEST_SNO, STEG, type Bilddel, type Bit, type Falt, type FigurId, type Handelse, type LagId, type Match, type Spelare } from '../typer'
import { LAGFARG } from './bord'
import { lanaFaltsken, medFaltsken } from './faltljus'
import { KROPP, kladd, nyGarderob } from './folk-klader'
import { gangart, Krigare, vinkel } from './folk-rorelse'
import { folkmaterial, nyaFlackar, type Flackar } from './folk-yta'
import { ballongfarg } from './kast'
import { bollform, bollmaterial } from './snoyta'
import { yta } from './yta'

const T = TSL as any // eslint-disable-line -- som i varld/liv/manniska/yta.ts

type Vem = { figur: FigurId; lag: LagId }
export interface Folk extends Bilddel {
  grupp: Group
  /** Var bollen är i världen, när spelaren håller eller spänner en. */
  handen(id: number, ut: Vector3): boolean
  /** Ställer om samma figurer till en ny match. false = någon saknas, bygg nya. */
  byt(spelare: readonly Vem[]): boolean
}

/** Meter där den glesa formen tar över. */
const GLES: Record<Kvalitet, number> = { lag: 9, mellan: 20, hog: 30 }, ANDAS: Record<Kvalitet, number> = { lag: 60, mellan: 150, hog: 220 }
/** Så djupt står de i snön. */
const NERE = { jul: 0.03, dag: 0.004 } as const
/** Kameran närmare än så: figuren rastras bort, och till sist ritas den inte alls. */
const TONA = [0.42, 0.95] as const
/**
 * Medspelarna rastras bort tidigare, annars fyller en ryggtavla bilden: intill kameran, och i linjen mellan kameran och den man spelar (meter åt sidan).
 * En aning är kvar, så att man vet att någon står där. Motståndarna syns alltid.
 */
const KOMPIS = [1.2, 2.3] as const, SKYMMER = [0.3, 0.62] as const, ANING = 0.1
const MEST = 8

interface Gestalt {
  vem: Vem; id: number; skala: number
  grupp: Group; inre: Group; nara: SkinnedMesh; fjarran: SkinnedMesh; sk: Skelett; ror: Rorelser; kr: Krigare; r: Rorelse; mark: [number, number]; flackar: Flackar
  /** Kroppens riktning, var den stod förra bilden, och markens höjd. */
  gir: number; x: number; y: number; z: number; fart: number; springer: boolean; ny: boolean; antal: number; ande: number; andfadd: number
}

export async function skapaFolk(ctx: Sammanhang, kamera: PerspectiveCamera, spelare: readonly Vem[]): Promise<Folk> {
  const kval = ctx.kvalitet, arstid = ctx.lage, jul = arstid === 'jul', grupp = new Group(), lan = lanaFaltsken(ctx), sken = lan?.sken ?? null, mat = medFaltsken(folkmaterial(kval, arstid), sken), garderob = nyGarderob(), rnd = slump(1866), alla: Gestalt[] = []
  grupp.name = 'snökrigare'
  const vila = () => new Promise<void>((r) => setTimeout(r)) // näten räknas ett i taget, så att bilden inte hänger sig
  const nat = (g: Gestalt, niva: Kvalitet | 'fjarran') => {
    const m = new SkinnedMesh(kladd(g.vem.figur, g.vem.lag, arstid, niva, garderob), mat)
    m.name = `snökrigare ${g.vem.figur} ${g.vem.lag}`; m.bindMode = 'detached'; m.skeleton = g.sk.skelett; m.boundingSphere = new Sphere(new Vector3(0, 0.95, 0.1), 1.5)
    m.receiveShadow = true; m.castShadow = kval !== 'lag'; m.userData.liv = { x: 0, y: 0, z: 0, w: g.flackar.snoad.w }; m.userData.flackar = g.flackar
    g.inre.add(m)
    return m
  }
  for (const [id, s] of spelare.entries()) {
    const K = KROPP[s.figur], skala = K.skala * (s.lag ? 0.99 : 1), sk = new Skelett(), vem = { figur: s.figur, lag: s.lag }
    const g = { vem, id, skala, grupp: new Group(), inre: new Group(), sk, ror: new Rorelser(sk, false, 900 + id * 23, skala), kr: new Krigare(id, MATT.boll[arstid] / skala, { tofsen: jul ? 0.135 : 0.06, luvan: 0.02, flatan: 0.05, rutan: 0.1 }[s.figur]), r: { fart: 0, svang: 0, hallning: 'ga', blick: [0, 0] }, mark: [0, 0], flackar: nyaFlackar(3 + id * 4.7), gir: 0, x: 0, y: 0, z: 0, fart: 0, springer: false, ny: true, antal: 0, ande: id / 8, andfadd: 0 } as unknown as Gestalt
    sk.bal.huvudet.set(...K.huvud); g.ror.tillagg = g.kr; g.inre.scale.set(skala * K.bred, skala, skala * K.bred)
    g.grupp.add(g.inre); grupp.add(g.grupp)
    g.nara = nat(g, kval); await vila(); g.fjarran = nat(g, 'fjarran'); g.fjarran.visible = false; await vila()
    alla.push(g)
  }
  garderob.clear()
  /** Vem som spelar vilket id just nu. */
  const plats: (Gestalt | undefined)[] = [...alla]

  // Bollarna i händerna, en per spelare ------------------------------------------------------------------------
  const bollmat = jul ? bollmaterial(sken, kval) : new MeshStandardNodeMaterial({ roughness: 0.16 })
  const bollar = new InstancedMesh(jul ? bollform(kval) : ballong(kval === 'lag' ? 10 : 16), bollmat, MEST), noll = new Matrix4().makeScale(0, 0, 0), farg = new Color()
  for (let i = 0; i < MEST; i++) { bollar.setMatrixAt(i, noll); if (!jul) bollar.setColorAt(i, farg.setRGB(...ballongfarg(i, 0))) }
  bollar.name = 'bollar i handen'; bollar.frustumCulled = false; bollar.castShadow = kval !== 'lag'; bollar.receiveShadow = true; bollar.instanceMatrix.setUsage(DynamicDrawUsage)
  const bollnr = new Int32Array(MEST).fill(-1), bollplats = new Float32Array(MEST * 3), har = new Uint8Array(MEST)

  // Flaggorna på ryggen ---------------------------------------------------------------------------------------------
  const duk = flagga(), flaggmat = new MeshStandardNodeMaterial({ roughness: 0.7, side: 2 }), lagton = LAGFARG.flatMap((c) => new Color(c).toArray())
  // Samma duk som på stången (flaggor.ts): en vit boll mitt på och en vit kant ytterst, bara mindre
  const q3 = T.varying(T.attribute('duk', 'vec3')), ton = T.varying(T.instancedBufferAttribute(new InstancedBufferAttribute(Float32Array.from(lagton), 3))), vit = T.smoothstep(0.158, 0.15, q3.xy.sub(T.vec2(DUK[0] / 2, DUK[1] / 2)).length()).max(T.smoothstep(DUK[0] - 0.047, DUK[0] - 0.042, q3.x)), flaggfarg = T.mix(T.vec3(0.38, 0.2, 0.08), T.mix(ton, T.vec3(0.86, 0.85, 0.81), vit), q3.z)
  flaggmat.colorNode = flaggfarg; flaggmat.emissiveNode = flaggfarg.mul(q3.z).mul(T.mix(0.07, 0.085, uNatt))
  medFaltsken(flaggmat, sken)
  const flaggor = new InstancedMesh(duk.geo, flaggmat, 2)
  flaggor.name = 'flaggor som bärs'; flaggor.frustumCulled = false; flaggor.castShadow = kval !== 'lag'; flaggor.instanceMatrix.setUsage(DynamicDrawUsage)
  for (let i = 0; i < 2; i++) flaggor.setMatrixAt(i, noll)

  // Skuggan under fötterna och kroppen ------------------------------------------------------------------------------
  const platta = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), styrka = new InstancedBufferAttribute(new Float32Array(MEST * 3), 1).setUsage(DynamicDrawUsage)
  platta.setAttribute('styrka', styrka)
  const skuggmat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -14 }), rund = T.varying(T.positionGeometry.xz), st = T.varying(T.attribute('styrka', 'float'))
  skuggmat.colorNode = T.vec3(0.008, 0.012, 0.026); skuggmat.opacityNode = T.smoothstep(1, 0.05, rund.length()).pow(1.3).mul(st)
  const skuggor = new InstancedMesh(platta, skuggmat, MEST * 3)
  skuggor.name = 'skuggor under krigarna'; skuggor.frustumCulled = false; skuggor.renderOrder = 4; skuggor.instanceMatrix.setUsage(DynamicDrawUsage)
  for (let i = 0; i < MEST * 3; i++) skuggor.setMatrixAt(i, noll)

  const svavmat = jul ? svavmaterial(kval) : null, svav = svavmat ? new Svav(ANDAS[kval], svavmat) : null
  grupp.add(bollar, flaggor, skuggor)
  if (svav) { svav.mesh.name = 'krigarnas andedräkt'; grupp.add(svav.mesh) }

  const v = new Vector3(), p = new Vector3(), q = new Quaternion(), e = new Vector3(), M = new Matrix4(), N = new Matrix4(), UPP = new Vector3(0, 1, 0)
  let forra: Match | null = null, tid = 0, klocka = 0

  // Nedersta raden i en mur stoppar ingen när det ovanpå är borta (fysik.ts): där lyfts fötterna över ------------------
  interface Lada { b: Bit; S: number; C: number; over: Lada[] }
  let falt: Falt | null = null, laga: Lada[] = []
  const lasMurar = (f: Falt) => {
    const lada = f.bitar.map((b): Lada => ({ b, S: Math.sin(b.rikt), C: Math.cos(b.rikt), over: [] }))
    for (const l of lada) for (const id of l.b.under) lada[id].over.push(l)
    falt = f; laga = lada.filter((l) => l.b.rad === 0)
  }
  /** Meter från bitens kant, under noll inne i den. */
  const fran = ({ b, S, C }: Lada, x: number, z: number) => { const dx = x - b.x, dz = z - b.z; return Math.max(Math.abs(dx * C - dz * S) - b.b / 2, Math.abs(dx * S + dz * C) - b.d / 2) }
  const hogt = (liv: Float32Array, x: number, z: number) => {
    let h = 0
    for (let i = 0; i < laga.length; i++) {
      const l = laga[i], b = l.b
      if (liv[b.id] <= 0 || Math.abs(x - b.x) + Math.abs(z - b.z) > 2.2) continue
      let k = b.slag === 'driva' ? mjuk(0.28, -0.25, fran(l, x, z)) : mjuk(0.12, 0, fran(l, x, z))
      for (let j = 0; k > 0 && j < l.over.length; j++) if (liv[l.over[j].b.id] > 0) k *= mjuk(0.1, 0.25, fran(l.over[j], x, z)) // tätt intill en hel mur står man på marken
      h = Math.max(h, (b.y + b.h / 2) * k)
    }
    return h
  }
  for (const g of alla) g.kr.under = (a, b) => { const S = Math.sin(g.gir) * g.skala, C = Math.cos(g.gir) * g.skala; return forra ? hogt(forra.liv, g.x + a * C + b * S, g.z + b * C - a * S) / g.skala : 0 }

  /** Var på kläderna bollen tog, i vilohållningen. */
  const fastna = (g: Gestalt, s: Spelare, h: Extract<Handelse, { typ: 'traff' }> | null) => {
    const f = g.flackar.traff[Math.min(g.antal, MEST_SNO - 1)], a = vinkel(s.traffVinkel + (rnd() - 0.5) * 0.9 - g.gir - g.kr.brost), y = h ? h.y / g.skala + s.huk * 0.55 : lin(1.1, 1.4, rnd())
    if (y > 1.56) f.set(Math.sin(a) * 0.1, 1.68, Math.cos(a) * 0.11, 0); else if (y < 0.85) f.set(a > 0 ? 0.13 : -0.13, klamp(y, 0.4, 0.85), Math.cos(a) * 0.09, 0); else f.set(Math.sin(a) * 0.2, klamp(y, 0.95, 1.42), Math.cos(a) * 0.155, 0)
    g.antal++
  }
  const nollstall = (g: Gestalt) => { g.ny = true; g.antal = 0; g.ror.borjaOm(); g.kr.borjaOm(); g.flackar.snoad.x = g.flackar.snoad.y = 0; for (const t of g.flackar.traff) t.w = 0 }

  /** Snön på kläderna: en fläck till för varje träff, och den smälter vid bordet. */
  const snoa = (g: Gestalt, s: Spelare, hande: readonly Handelse[], dt: number) => {
    while (g.antal < s.sno) { let h: Extract<Handelse, { typ: 'traff' }> | null = null; for (const x of hande) if (x.typ === 'traff' && x.pa === s.id) h = x; fastna(g, s, h) }
    const kvar = 1 - s.varm, S = g.flackar.snoad
    for (let i = 0; i < MEST_SNO; i++) { const t = g.flackar.traff[i], mal = i < s.sno ? (0.115 + 0.025 * ((i * 7 + s.id) % 3)) * lin(0.25, 1, kvar) : 0; t.w += (mal - t.w) * (1 - Math.exp(-dt * (mal > t.w ? 30 : 2.5))) }
    if (s.sno < g.antal && g.flackar.traff[Math.min(g.antal, MEST_SNO) - 1].w < 0.01) g.antal = s.sno
    S.x += ((s.sno / MEST_SNO) * kvar - S.x) * (1 - Math.exp(-dt * 6)); S.y += ((s.nersnoad ? kvar : 0) - S.y) * (1 - Math.exp(-dt * 4))
  }

  /** 0 = mitt i linjen mellan kameran och den man spelar, 1 = vid sidan av den. */
  const vidSidan = (m: Match, bak: number, x: number, z: number) => {
    const jag = m.spelare[0], kx = kamera.position.x, kz = kamera.position.z, dx = jag.x - jag.vx * bak - kx, dz = jag.z - jag.vz * bak - kz, l = Math.hypot(dx, dz) || 1, t = ((x - kx) * dx + (z - kz) * dz) / l, sida = Math.abs((x - kx) * dz - (z - kz) * dx) / l
    return Math.max(mjuk(SKYMMER[0], SKYMMER[1], sida), mjuk(l - 0.6, l - 0.2, t), +(l > 7))
  }

  function figuren(m: Match, s: Spelare, g: Gestalt, hande: readonly Handelse[], dt: number, alfa: number) {
    const bak = (1 - alfa) * STEG, x = s.x - s.vx * bak, z = s.z - s.vz * bak, mark = yta(x, z, arstid) - NERE[arstid]
    if (g.ny) { g.gir = s.rikt; g.x = x; g.z = z; g.y = mark; g.fart = 0; g.antal = 0 }
    g.y = g.ny ? mark : g.y + (mark - g.y) * (1 - Math.exp(-dt * 16))
    if (dt > 0) {
      // Farten över marken är den figuren verkligen flyttas med: då står fötterna stilla
      let dx = (x - g.x) / dt, dz = (z - g.z) / dt
      const l = Math.hypot(dx, dz)
      if (l > 9) { dx = dz = 0 } // flyttad, inte sprungen
      g.fart += (Math.min(l, 9) * +(l <= 9) - g.fart) * (1 - Math.exp(-dt * 14))
      const gang = l > 0.05 ? vinkel(Math.atan2(dx, dz) - s.rikt) : 0, forut = g.gir
      g.gir = vinkel(s.rikt + g.kr.hofter(gang, g.fart, dt))
      // Vrider man siktet fort hinner fötterna inte med på en gång: höfterna kommer efter bröstet
      const skillnad = vinkel(g.gir - forut), mest = (5 + 3 * g.fart) * dt, tagen = g.ny ? skillnad : klamp(skillnad, -mest, mest) * (Math.abs(skillnad) < mest ? 1 - Math.exp(-dt * 18) : 1)
      g.gir = vinkel(forut + tagen)
      const efter = vinkel(s.rikt - g.gir)
      if (Math.abs(efter) > 1.35) g.gir = vinkel(s.rikt - Math.sign(efter) * 1.35) // längre än så går ryggen inte
      const S = Math.sin(g.gir), C = Math.cos(g.gir), r = g.r, dricker = s.nersnoad && s.varm > 0 && g.fart < 0.4
      g.mark[0] = dx * S + dz * C; g.mark[1] = dx * C - dz * S
      g.ror.mark = g.mark; r.fart = g.mark[0]; r.svang = g.ny ? 0 : klamp(vinkel(g.gir - forut) / dt, -12, 12)
      g.springer = g.fart > (g.springer ? 1.9 : 2.2); r.hallning = dricker ? 'fika' : gangart(g.ror, g.springer)
      g.kr.las(m, s, g.gir, g.fart, dt); snoa(g, s, hande, dt)
      g.x = x; g.z = z
    } else if (g.ny) { g.ror.mark = null; g.r.fart = g.r.svang = 0; g.kr.las(m, s, g.gir, 0, 0.001) }

    const d = Math.hypot(kamera.position.x - x, kamera.position.y - g.y - 1, kamera.position.z - z), gles = d > GLES[kval] - (g.fjarran.visible ? 1 : 0)
    if (dt > 0 || g.ny) { g.ror.uppdatera(Math.max(dt, g.ny ? 1 / 60 : 0), g.r); g.ny = false }
    g.grupp.position.set(x, g.y + (g.kr.hopp + g.kr.lyft) * g.skala, z); g.grupp.rotation.y = g.gir
    g.grupp.updateMatrixWorld(true)
    // Kameran inne i figuren: avståndet till en linje från fötterna till hjässan
    const hojd = lin(MATT.hojd, MATT.hukad, s.huk), ky = klamp(kamera.position.y - g.y, 0.2, hojd - 0.15), nara = Math.hypot(kamera.position.x - x, kamera.position.y - g.y - ky, kamera.position.z - z), syns = mjuk(TONA[0], TONA[1], nara) * (s.id && s.lag === m.spelare[0].lag && m.fas !== 'slut' ? lin(ANING, 1, Math.min(mjuk(KOMPIS[0], KOMPIS[1], nara), vidSidan(m, bak, x, z))) : 1)
    g.flackar.snoad.z = syns; g.nara.visible = syns > 0.02 && !gles; g.fjarran.visible = syns > 0.02 && gles
    const u = (gles ? g.fjarran : g.nara).userData.liv; u.x = g.ror.liv[0]; u.y = g.ror.liv[1]; u.z = g.ror.liv[2]
    saker(s, g, syns > 0.3)
    if (svav && dt > 0 && d < (kval === 'lag' ? 12 : 30) && syns > 0.9) andas(s, g, dt)
  }

  /** Bollen i handen, flaggan på ryggen och skuggorna på marken. */
  function saker(s: Spelare, g: Gestalt, syns: boolean) {
    const i = s.id, W = g.inre.matrixWorld, b = g.kr.boll, P = g.ror.ut, skugg = s.id * 3
    har[i] = +(b.r > 0 && !b.kramas)
    if (b.r > 0) {
      v.copy(b.p).applyMatrix4(W); v.toArray(bollplats, i * 3)
      const R = b.r * g.skala
      q.setFromAxisAngle(UPP, g.gir + i)
      bollar.setMatrixAt(i, syns ? M.compose(v, q, e.set(R, R, R)) : noll)
      if (!jul && bollnr[i] !== s.kast) { bollnr[i] = s.kast; bollar.setColorAt(i, farg.setRGB(...ballongfarg(i, s.kast))); bollar.instanceColor!.needsUpdate = true }
    } else bollar.setMatrixAt(i, noll)
    if (s.bar !== null) {
      // Stången är instucken i ryggen och lutar åt vänster, så att den egna flaggan inte skymmer siktet
      const gung = 0.05 * Math.sin(tid * 7 + i) * klamp(g.fart / 2)
      M.makeRotationFromQuaternion(q.setFromAxisAngle(e.set(0, 0, 1), -0.3 + gung)).setPosition(0.03, 1.02, -0.2); N.copy(g.sk.skelett.bones[B.brost].matrixWorld).multiply(g.sk.skelett.boneInverses[B.brost]).multiply(M).premultiply(W)
      flaggor.setMatrixAt(s.bar, syns ? N : noll); buren[s.bar] = 1
    }
    const natt = uNatt.value as number, ljus = jul ? 1 : 0.55
    for (let f = 0; f < 2; f++) {
      const o = I.fot + f * FOT
      const under = g.kr.steg[f] // det foten står på: skuggan ligger där
      v.set(P[o], 0, P[o + 2] + 0.04).applyMatrix4(W); v.y = g.y + NERE[arstid] + 0.014 + under * g.skala
      skuggor.setMatrixAt(skugg + f, M.compose(v, q.setFromAxisAngle(UPP, g.gir + P[o + 3]), e.set(0.13, 1, 0.22)))
      styrka.array[skugg + f] = +syns * klamp(1 - (P[o + 1] + g.kr.lyft - under) * 6 - g.kr.hopp * 4) * 0.62 * ljus
    }
    v.set(P[0], 0, P[2] + 0.03).applyMatrix4(W); v.y = g.y + NERE[arstid] + 0.016
    const bred = lin(0.5, 0.62, klamp(-P[1] * 2)); skuggor.setMatrixAt(skugg + 2, M.compose(v, q.identity(), e.set(bred, 1, bred)))
    styrka.array[skugg + 2] = +syns * lin(0.3, 0.42, natt) * ljus * klamp(1 - g.kr.hopp * 2 - g.kr.lyft * 4)
  }

  /** Andedräkten, tätare när man sprungit, och ångan ur muggen. */
  function andas(s: Spelare, g: Gestalt, dt: number) {
    g.andfadd += (klamp(g.fart / 3.5) - g.andfadd) * (1 - Math.exp(-dt * 0.5)); g.ande += dt * lin(0.28, 0.75, g.andfadd)
    const W = g.inre.matrixWorld, f = g.ande - Math.floor(g.ande), y0 = g.y
    if (f < 0.38 && rnd() < dt * (kval === 'lag' ? 8 : 20)) { p.copy(g.sk.mun).applyMatrix4(W); v.copy(g.sk.framat).transformDirection(W); const k = 0.45 + 0.4 * rnd(); svav!.fod(BIT.puff, p.x, p.y, p.z, v.x * k + (rnd() - 0.5) * 0.12 + s.vx * 0.75, v.y * k - 0.05 + rnd() * 0.12, v.z * k + (rnd() - 0.5) * 0.12 + s.vz * 0.75, 0.9 + rnd() * 0.6, 0.02, 0.09 + 0.07 * rnd(), rnd(), y0, 0.07 + 0.05 * g.andfadd) }
    if (g.ror.h.rok && rnd() < dt * 9) { p.copy(g.sk.kopp).applyMatrix4(W); svav!.fod(BIT.puff, p.x + (rnd() - 0.5) * 0.03, p.y + 0.01, p.z + (rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.08, 0.24 + rnd() * 0.14, (rnd() - 0.5) * 0.08, 1.2 + rnd() * 0.8, 0.016, 0.07 + 0.05 * rnd(), rnd(), y0, 0.14) }
  }

  const buren = [0, 0]
  return {
    grupp,
    handen(id, ut) { if (!har[id]) return false; ut.fromArray(bollplats, id * 3); return true },
    byt(ny) {
      if (ny.length > alla.length) return false
      const lediga = [...alla], nya: Gestalt[] = []
      for (const s of ny) { const i = lediga.findIndex((g) => g.vem.figur === s.figur && g.vem.lag === s.lag); if (i < 0) return false; nya.push(lediga.splice(i, 1)[0]) }
      plats.length = 0; plats.push(...nya)
      for (const g of lediga) g.grupp.visible = false
      for (const g of nya) { g.grupp.visible = true; nollstall(g) }
      return true
    },
    uppdatera(m, handelser, dt, alfa) {
      dt = Math.min(dt, 0.25)
      if (m !== forra || m.tid < klocka - 0.5) { for (const g of alla) nollstall(g); forra = m }
      if (m.falt !== falt) lasMurar(m.falt)
      klocka = m.tid; tid += dt; buren[0] = buren[1] = 0
      for (let i = 0; i < m.spelare.length; i++) { const g = plats[i]; if (g) figuren(m, m.spelare[i], g, handelser, dt, alfa) }
      for (let i = 0; i < 2; i++) if (!buren[i]) flaggor.setMatrixAt(i, noll)
      if (buren[0] || buren[1]) duk.vaja(tid)
      bollar.instanceMatrix.needsUpdate = flaggor.instanceMatrix.needsUpdate = skuggor.instanceMatrix.needsUpdate = styrka.needsUpdate = true
      if (dt > 0) svav?.uppdatera(dt)
    },
    kasta() {
      grupp.removeFromParent()
      for (const g of alla) { g.nara.geometry.dispose(); g.fjarran.geometry.dispose(); g.sk.skelett.dispose() }
      for (const o of [bollar, flaggor, skuggor]) { o.geometry.dispose(); o.dispose() }
      for (const x of [mat, bollmat, flaggmat, skuggmat, svavmat]) x?.dispose()
      svav?.kasta(); lan?.kasta()
    }
  }
}

/** Ballongen i handen: samma päron som i luften, med knuten neråt. */
const ballong = (n: number) => new LatheGeometry([[0, -1.3], [0.11, -1.24], [0.07, -1.14], [0.2, -1.04], [0.45, -0.88], [0.72, -0.62], [0.9, -0.28], [0.95, 0.08], [0.87, 0.44], [0.64, 0.76], [0.33, 0.95], [0, 1.01]].map(([x, y]) => new Vector2(x, y)), n)

/** Duken på den flagga som bärs, meter. */
const DUK = [0.88, 0.57] as const
/** Stången med duken, i meter från fästet. Duken fladdrar åt vänster och bakåt. */
function flagga() {
  const L = 1.56, [BR, HO] = DUK, na = 14, nb = 4, st = 6, pos: number[] = [], duk: number[] = [], ix: number[] = []
  for (let j = 0; j < 2; j++) for (let i = 0; i < st; i++) { const a = (i / st) * Math.PI * 2; pos.push(Math.sin(a) * 0.012, j * L, Math.cos(a) * 0.012); duk.push(0, 0, 0) }
  for (let i = 0; i < st; i++) { const a = i, b = (i + 1) % st; ix.push(a, b, a + st, b, b + st, a + st) }
  const o = pos.length / 3
  for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) { pos.push((i / na) * BR, L - 0.03 - (j / nb) * HO, 0); duk.push((i / na) * BR, (j / nb) * HO, 1) }
  for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const a = o + j * (na + 1) + i; ix.push(a, a + na + 1, a + 1, a + 1, a + na + 1, a + na + 2) }
  const geo = new BufferGeometry(), P = new BufferAttribute(new Float32Array(pos), 3).setUsage(DynamicDrawUsage), NN = new BufferAttribute(new Float32Array(pos.length), 3).setUsage(DynamicDrawUsage)
  for (let i = 0; i < o; i++) NN.setXYZ(i, P.getX(i) / 0.012, 0, P.getZ(i) / 0.012)
  geo.setAttribute('position', P); geo.setAttribute('normal', NN); geo.setAttribute('duk', new BufferAttribute(new Float32Array(duk), 3)); geo.setIndex(ix)
  const vaja = (t: number) => {
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
      const u = i / na, w = j / nb, k = o + j * (na + 1) + i, f = u * 8 - t * 9 + w * 1.3, a = 0.055 * Math.min(1, u * 2.5), z = a * Math.sin(f) - 0.16 * u + 0.02 * brus(t * 1.3, 4) * u, lut = (a * 8 * Math.cos(f) - 0.16) / BR, l = Math.hypot(1, lut)
      P.setXYZ(k, u * BR * 0.95, L - 0.03 - w * HO - 0.06 * u * u, z); NN.setXYZ(k, -lut / l, 0.1, 1 / l)
    }
    P.needsUpdate = NN.needsUpdate = true
  }
  vaja(0)
  return { geo, vaja }
}
