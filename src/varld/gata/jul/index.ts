/**
 * Julen på resten av gatan. Egen sammansättning för varje hus (plan.ts), platser i trädgårdarna (platser.ts) och en stor gran mitt på triangeln.
 *   hus.ts       husens fästen i samma form för alla typer
 *   fonster.ts   ljusstakar och stjärnor bakom rutorna
 *   slingor.ts   slingor på gavlar, takfötter, stolpar och häckar
 *   granar.ts    granar och granris, lampor.ts glöd och glas, former.ts renar, tomtar, snölyktor med mera
 *   grov.ts      figurerna som de ritas på håll
 *   urval.ts     det som är nära nog och framför kameran, ur några få stora nät
 * Lamporna är självlysande: inga riktiga ljuskällor. Det som är litet ritas bara nära kameran.
 */
import { Group, Matrix4, Mesh, MeshStandardNodeMaterial, Sphere, Vector3, type Material, type Texture } from 'three/webgpu'
import { attribute, float, positionLocal, step, vec3 } from 'three/tsl'
import { SNO, kuddMesh, snoMaterial, type Kort } from '../../jul/barr'
import { Bygge, instanser, kortnat, v3 } from '../../jul/bygge'
import { halmbock, krans, lykta, marschall, snogubbe, spark, type Laga, type Samling } from '../../jul/figurer'
import { stjarnor } from '../../jul/fonster'
import { SKEN } from '../../jul/lampor'
import { lagor, rok } from '../../jul/luft'
import { Skenytor, SKYMNING } from '../../jul/sken'
import { brusCpu } from '../../mark/brus'
import { nivaVarld as hojd } from '../../mark/hojd'
import { uNatt, uNissar, uSno } from '../../miljo'
import { slump } from '../../slump'
import type { Del, Lage, Sammanhang } from '../../typer'
import { HUSA, TOMTER } from '../data'
import { punkt } from '../husA/fasten'
import { formerna } from '../husA/form'
import { tillRam } from '../mark/former'
import { motGatan, STAKET } from '../prylar/lista'
import { brevlada, enkelkrans, ljusren, ljustrad, nisse, snolykta } from './former'
import { Fonsterpynt } from './fonster'
import { Barr, skapaGran } from './granar'
import { Grov } from './grov'
import { allaHus, type Hus } from './hus'
import { glodkort, lampglas, type Ljus } from './lampor'
import { PLAN, type Husplan } from './plan'
import { PLATSER, STAMMAR } from './platser'
import { paDorren, Slingor } from './slingor'
import { Blick, Urval, type Bidrag } from './urval'

const RUTA = 44, FINRUTA = 24
/** Det som ligger inom samma ruta på kartan ritas ihop. fin = sladdar och kransar, grov = figurer och stammar. */
interface Kvarter { fin: Bygge; grov: Bygge; sno: Bygge; kuddar: Matrix4[]; pynt: Fonsterpynt }
/** Snöns yta på öppen gräsmark, som gata/mark/sno.ts räknar den i husramen för nr 66. */
const snoyta = (x: number, z: number) => { const [X, Z] = tillRam(x, z); return hojd(x, z) + 0.135 + 0.07 * (brusCpu(0, X, Z, 21) - 0.5) + 0.022 * (brusCpu(1, X, Z, 6.3) - 0.5) }

/** egna = golvnivån på de grannhus som byggs i varld/grannar men ändå ska ha slingor härifrån. */
export async function skapaGatujul(ctx: Sammanhang, egna: Record<number, number> = Object.fromEntries(HUSA.filter((h) => h.nr === 64 || h.nr === 68).map((h) => [h.nr, h.niva]))): Promise<Del> {
  const kval = ctx.kvalitet, lag = kval === 'lag', hog = kval === 'hog', fin = { lag: 0.4, mellan: 0.61, hog: 0.8 }[kval], grupp = new Group(), rnd = slump(2413)
  let t0 = performance.now(), summa = 0, langst = 0
  const paus = async (ms = 14) => { const d = performance.now() - t0; if (d > ms) { summa += d; langst = Math.max(langst, d); await new Promise((r) => setTimeout(r)); t0 = performance.now() } }

  const lampor: Ljus[] = [], sken = new Skenytor(), barr = new Barr(kval, rnd), slingor = new Slingor(lampor, sken, rnd, lag), alaga: Laga[] = [], snoljus: Vector3[] = [], kvarter = new Map<string, Kvarter>(), finare = new Map<string, Bygge>()
  const har = (x: number, z: number): Kvarter => {
    const id = `${Math.floor(x / RUTA)},${Math.floor(z / RUTA)}`; let k = kvarter.get(id)
    const fid = `${Math.floor(x / FINRUTA)},${Math.floor(z / FINRUTA)}`, f = finare.get(fid) ?? new Bygge(rnd, fin)
    finare.set(fid, f)
    if (!k) kvarter.set(id, (k = { fin: f, grov: new Bygge(rnd, fin), sno: new Bygge(rnd, fin), kuddar: [], pynt: new Fonsterpynt(lampor, rnd, fin) }))
    k.fin = f // den finaste rutan byts för varje plats
    return { ...k }
  }
  const samling = (k: Kvarter): Samling => ({ saker: k.grov, sno: k.sno, kuddar: k.kuddar, lagor: alaga, rnd })
  /** Ljuspöl på snön: ligger längs marken, så att den aldrig får en rak kant. h = lampans höjd över ytan. Lyft så mycket som markens grova nät kan sticka upp över snöns form, annars klipps pölen av snön. */
  const lyft = { lag: 0.085, mellan: 0.065, hog: 0.045 }[kval]
  const pol = (x: number, z: number, R: number, e: number, h: number, yta: (x: number, z: number) => number = snoyta, inre = 0) => sken.yta(hog ? 6 : 4, hog ? 18 : 12, (u, v) => {
    const r = inre + u ** 1.4 * (R - inre), a = v * Math.PI * 2, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r
    return { p: v3(X, yta(X, Z) + lyft, Z), e: (e * h * h * h) / (r * r + h * h) ** 1.5 * (1 - u * u) ** 2 * (inre && !u ? 0 : 1) }
  })

  // --- Husen ---
  for (const hus of allaHus(egna).values()) {
    const plan = PLAN[hus.nr]; if (!plan) continue
    smyckaHus(hus, plan, slump(hus.nr * 977 + 24)); await paus()
  }
  function smyckaHus(hus: Hus, plan: Husplan, r: () => number) {
    const mitt = hus.dorr?.p ?? hus.gavlar[0].t, k = har(mitt.x, mitt.z), s = samling(k)
    if (plan.gavel) for (const g of hus.gavlar) if (g.fram) slingor.gavel(k.fin, g, plan.gavel)
    for (const t of hus.takfot) if (t.fram && t.a.distanceTo(t.b) > 1.2) {
      const f = t.garage ? plan.garage : plan.istappar ?? plan.takfot
      if (f) (plan.istappar && !t.garage ? slingor.istappar(k.fin, t, f) : slingor.takfot(k.fin, t, f))
    }
    if (plan.stolpe) for (const st of hus.stolpar) { const n0 = lampor.length, kort = slingor.stolpe(k.fin, st); barr.lagg(kort, lampor.slice(n0), 0.35, 0.004, 0.05, st.fot.clone().setY(st.fot.y + 1.2)) }
    fonster(hus, plan, k, r)
    const d = hus.dorr; if (!d) return
    // Kransen är tjock nog att sticka ut framför vägglampans sken, som ligger 4,5 cm utanför väggen. En mörk stomme fyller ut bakåt mot dörrbladet.
    const M = paDorren(d.p, d.n, d.hoger, 1.42, d.blad + 0.058)
    if (plan.krans) {
      k.fin.ror(Array.from({ length: 19 }, (_, i) => v3(Math.cos(i * 0.349) * 0.165, Math.sin(i * 0.349) * 0.165, -0.028).applyMatrix4(M)), 0.03, 5, { farg: 0x1a2415, grov: 1 })
      const kort: Kort[] = (lag ? enkelkrans : krans)({ ...s, saker: k.fin }, M, 0.165)
      barr.lagg(kort, [], 1, 0, 1, v3(M.elements[12], M.elements[13], M.elements[14]))
    }
    // Lyktor och tomte på trappan, på den sida där det finns plats. Trappan på nr 46 slutar 0,26 m utanför dörren.
    const vid = (u: number, ut: number) => d.p.clone().addScaledVector(d.hoger, u).addScaledVector(d.n, ut).setY(d.p.y - 0.005), v = Math.atan2(d.n.x, d.n.z)
    for (let i = 0; i < (plan.lyktor ?? 0); i++) { const p = i && plan.nisse ? vid(-d.b / 2 - 0.12, 0.3) : vid(d.b / 2 + (i ? 0.02 : 0.14), i ? 0.62 : 0.3), h = i ? 0.3 : 0.44; lykta(s, p.x, p.y, p.z, v + 0.2 - i * 0.5, h); if (!i) pol(p.x, p.z, 1.3, 3.2, 0.28, () => d.p.y - lyft + 0.035) }
    if (plan.nisse) { const p = vid(d.b / 2 + 0.1, 0.68); nisse(s, p.x, p.y, p.z, v - 0.2, 0.52, r() < 0.5 ? 0x9c1512 : 0x7d1a1a, lag) }
  }
  function fonster(hus: Hus, plan: Husplan, k: Kvarter, r: () => number) {
    let i = 0
    for (const o of hus.rutor) {
      const slumpen = r(), ruta = o.b / o.luft, bak = o.vagg === 'bak'
      if (slumpen > (bak ? 0.45 : o.vagg === 'gavel' ? plan.andel * 0.85 : plan.andel) || ruta < 0.52 || o.h < 0.5) continue
      const mitten = (n: number) => (n - (o.luft - 1) / 2) * ruta, stj = plan.stjarna, R = Math.min(stj.R, ruta * 0.4, o.h * 0.42), stjarna = (n: number) => k.pynt.stjarna(o, { ...stj, R }, mitten(n), o.form ? o.h * 0.5 : Math.max(o.h * 0.56, o.h - 0.75))
      if (o.form || o.slag === 'dorr') { if (o.form || r() < 0.5) stjarna(o.luft > 1 ? 1 : 0); continue }
      const stake = (n: number) => k.pynt.stake(o, plan.stake, mitten(n), Math.min(0.42, ruta * 0.72)), udda = i++ % 3 === 1
      if (o.luft > 2 && !bak) { stake(1); stjarna(r() < 0.5 ? 0 : 2); if (plan.gardin) k.pynt.gardin(o) }
      else if (o.luft === 2) { const v = r() < 0.5 ? 0 : 1; if (udda) stjarna(v); else stake(v); if (ruta > 0.75 && !bak) { if (udda) stake(1 - v); else stjarna(1 - v) } }
      else if (udda) stjarna(0); else stake(0)
    }
  }

  // --- Trädgårdarna och triangeln ---
  const toppar: Matrix4[] = []
  // Så långt bort ritas sladdar och kransar, figurer och stammar, och ljusstakar och stjärnor. Skenet på snö och väggar syns längre. FORM = där en figur byter till den förenklade formen
  const LANGT = { lag: [14, 45, 68, 75], mellan: [17, 52, 80, 100], hog: [18, 65, 85, 130] }[kval], FORM = { lag: 9, mellan: 12, hog: 16 }[kval]
  const del: Record<'ms' | 'sno' | 'pynt', Bidrag[]> = { ms: [], sno: [], pynt: [] }, snobyggen: { b: Bygge; till: number; plats: Vector3 }[] = []
  for (const [nr, slag, x, z, matt, grader, sno] of PLATSER) {
    const y = hojd(x, z) + sno, v = (grader * Math.PI) / 180
    if (slag === 'gran') {
      const k = har(x, z), b = k.grov, stor = nr === 0, topp = await skapaGran({ x, y: hojd(x, z), z, hojd: matt, radie: stor ? 2.45 : matt * (0.32 + rnd() * 0.04), brokig: nr === 36 || nr === 44 }, { barr, ved: b, fin: k.fin, kuddar: k.kuddar, lampor, sken }, snoyta, rnd, kval, paus)
      if (stor) { toppar.push(new Matrix4().makeRotationY(1.1).setPosition(topp.x, topp.y + 0.3, topp.z)); b.ror([topp.clone().setY(topp.y - 0.35), topp.clone().setY(topp.y + 0.2)], 0.014, 5, { farg: 0x101312, grov: 0.6 }); lampor.push({ p: topp.clone().setY(topp.y + 0.3), d: v3(0, 1, 0), r: 0, l: 0, styrka: 0.8, glod: 0.9 }) }
      await paus(); continue
    }
    const plats = v3(x, y + 0.5, z), fro = Math.round(x * 97 + z * 31)
    for (const grov of [false, true]) {
      const bygge = (n: number) => (grov || (lag && slag === 'bock') ? new Grov(slump(fro + n)) : new Bygge(slump(fro + n), fin)), b = bygge(1), sb = bygge(2), L = grov ? [] : lampor, enkelt = lag || grov
      const s: Samling = { saker: b, sno: sb, kuddar: grov ? [] : har(x, z).kuddar, lagor: grov ? [] : alaga, rnd: slump(fro + 3) }
      b.paSno = true
      if (slag === 'ren' || slag === 'renbetar') ljusren(s, L, x, y - 0.02, z, v, matt, slag === 'renbetar', lag ? 1.9 : 1)
      else if (slag === 'snogubbe') snogubbe(s, x, y - 0.03, z, v)
      else if (slag === 'spark') spark(s, x, Math.max(...[-0.9, -0.4, 0.1, 0.5, 0.8].map((d) => snoyta(x + Math.sin(v) * d, z + Math.cos(v) * d))) + (lag ? 0.03 : 0.012), z, v) // medarna ligger på snön, inte i den
      else if (slag === 'bock') { if (b instanceof Grov) b.glesa = 7; halmbock(s, x, y - 0.01, z, v, matt) } // halmen är 8 000 trianglar, så på håll och på låg är den gles
      else if (slag === 'ljustrad') ljustrad(s, L, x, y, z, matt, lag)
      else if (slag === 'snolykta') snolykta(s, x, y - 0.02, z, 1, enkelt)
      else if (slag === 'nisse') nisse(s, x, y - 0.015, z, v, matt, undefined, enkelt)
      else if (slag === 'brevlada') { brevlada(s, x, y, z, v); const kM = new Matrix4().makeRotationY(v).setPosition(x + Math.sin(v) * 0.09, y + 0.72, z + Math.cos(v) * 0.09), kort = (enkelt ? enkelkrans : krans)(s, kM, 0.13); if (!grov) barr.lagg(kort, [], 1, 0, 1, v3(x, y + 0.7, z)) }
      else marschall(s, x, y - 0.018, z)
      if (b.trianglar) del.ms.push({ g: b.geometri(), plats, ...(grov ? { fran: FORM, langt: LANGT[1] } : { langt: FORM }) })
      if (sb.trianglar) snobyggen.push({ b: sb, till: grov ? LANGT[1] : FORM, plats })
      await paus()
    }
    if (slag === 'ren' || slag === 'renbetar') pol(x, z, 1.9 * matt, 1.6, 0.42 * matt)
    else if (slag === 'ljustrad') pol(x, z, 1.8, 0.8, 0.8)
    else if (slag === 'snolykta') { snoljus.push(v3(x, y + 0.13, z)); pol(x, z, 1.9, 4.2, 0.3) }
    else if (slag === 'marschall') pol(x, z, 1.5, 5, 0.17, (a, c) => hojd(a, c) + sno)
  }
  for (const st of STAMMAR) { const [, x, z] = st[0]; slingor.stam(har(x, z).fin, st, hojd(x, z)); pol(x, z, 2.4, 1.7, 0.7, snoyta, st[0][3] + 0.05) } // ljuset tonar in utanför stammen, annars ligger det som ett band över foten
  await paus()
  // Slingor över häckarna mot gatan
  for (const t of TOMTER) for (const [i, fran, till, farg] of PLAN[t.nr]?.hack ?? []) {
    const h = t.hackar[i], [x, z] = h.linje[0]
    slingor.hack(har(x, z).fin, h, hojd, (a, b) => motGatan(a, b, true).n, { fran, till, farg, hojd: h.hojd, halv: (Math.max(0.55, h.bredd ?? 1.2) - 0.06) / 2 }); await paus()
  }

  for (const t of TOMTER) for (const [i, farg] of PLAN[t.nr]?.staket ?? []) { const q = STAKET.filter((x) => x.nr === t.nr)[i]; if (q) slingor.racke(har(...q.linje[0]).fin, q, q.stil === 'ranch' ? q.hojd - 0.1 : q.hojd - 0.17, 0.02, hojd, farg) }
  await paus()

  // --- Material och nät ---
  const ms = new MeshStandardNodeMaterial(), yta = attribute('yta', 'vec3'), fg = attribute('color', 'vec3'), arNisse = step(3.5, yta.y), metall = yta.y.sub(arNisse.mul(4)), paSno = step(1.5, metall)
  // I vintervyn finns inga tomtenissar: de sjunker ner under gatan
  ms.positionNode = positionLocal.sub(vec3(0, paSno.mul(float(1).sub(uSno)).mul(SNO).add(arNisse.mul(float(1).sub(uNissar)).mul(60)), 0))
  ms.colorNode = fg; ms.roughnessNode = yta.x; ms.metalnessNode = metall.sub(paSno.mul(2)); ms.emissiveNode = fg.mul(vec3(...SKEN).mul(attribute('sken', 'float')).add(yta.z)).mul(uNatt)
  const rullad = snoMaterial(null, 0.02, true), los = snoMaterial(null, 0.013), bitar: { o: Mesh; mitt: Vector3; r: number; langt: number }[] = []
  // Ljuset i en snölykta silar genom bollarna: starkast på insidan och där de möts
  const inifran = (p: Vector3, n: Vector3) => { let e = 0; for (const l of snoljus) { const d = l.distanceTo(p); if (d < 0.6) e += (0.02 / (d * d + 0.012)) * (0.3 + 0.7 * Math.max(0, n.dot(l.clone().sub(p)) / (d + 1e-4))) } return Math.min(e, 1.4) * SKYMNING * 22 }
  let fonstermaterial: Material | undefined
  for (const k of kvarter.values()) {
    if (k.pynt.trianglar) { const o = k.pynt.mesh(fonstermaterial); fonstermaterial = o.material as Material; del.pynt.push({ g: o.geometry, langt: LANGT[2] }) }
    if (k.grov.trianglar) del.ms.push({ g: k.grov.geometri(), langt: LANGT[1] })
    if (k.sno.trianglar) del.sno.push({ g: k.sno.geometri(inifran), langt: LANGT[1] })
    if (k.kuddar.length) { const o = kuddMesh(k.kuddar, los, lag), q = (o as Mesh & { boundingSphere: Sphere }).boundingSphere; bitar.push({ o, mitt: q.center.clone(), r: q.radius, langt: LANGT[0] + 6 }); grupp.add(o) }
    await paus()
  }
  for (const { b, till, plats } of snobyggen) { del.sno.push({ g: b.geometri(inifran), langt: till, fran: till > FORM ? FORM : undefined, plats }); await paus() }
  for (const f of finare.values()) if (f.trianglar) { del.ms.push({ g: f.geometri(), langt: LANGT[0] }); await paus() }
  const urval: Urval[] = []
  for (const [d, m, ut] of [[del.ms, ms, 0], [del.sno, rullad, 0], [del.pynt, fonstermaterial, 1]] as const) if (d.length) urval.push(await Urval.skapa(d, m!, paus, ut))
  for (const l of alaga) lampor.push({ p: l.p.clone().setY(l.p.y + l.h * 0.3), d: v3(0, 1, 0), r: l.h * 0.12, l: 0, styrka: 0.75 * l.styrka, glod: l.h * 2.4, takt: 1 })
  const glas = lampglas(lampor, rnd, lag), narmast = [...barr.nat(), glas, glodkort(lampor, rnd)]; await paus()
  const skenet = sken.mesh(), skenurval = await Urval.skapa([{ g: skenet.geometry, langt: LANGT[3] }], skenet.material as Material, paus, 0.7); skenurval.mesh.renderOrder = skenet.renderOrder; skenurval.mesh.receiveShadow = false; urval.push(skenurval); await paus()
  const slang: Texture[] = [], stj = stjarnor(toppar.map((m) => ({ m, n: 5, R: 0.46, inre: 0.2, djup: 0.15, slag: 1 }))); slang.push(stj.textur)
  grupp.add(...[...narmast, ...urval].map((n) => n.mesh), lagor(alaga, rnd), stj.mesh); await paus()
  // Rök ur några av skorstenarna, i ett nät
  const ror = formerna().filter((f) => [7, 18, 42, 62].includes(f.nr)).flatMap((f) => f.skorsten.slice(0, 1).map((q) => punkt(f.h, [q.x, q.topp + 0.02, q.z]))).map((p) => rok(v3(p[0], p[1], p[2]), kval, rnd))
  if (ror.length) {
    const rader = ror.flatMap((m) => { const a = m.geometry.attributes.iA.array, b = m.geometry.attributes.iB.array; return Array.from({ length: a.length / 4 }, (_, i) => [...a.slice(i * 4, i * 4 + 4), ...b.slice(i * 4, i * 4 + 4)]) }), o = new Mesh(instanser(kortnat(1, 1), ['iA', 'iB'], rader, new Sphere(new Vector3(), 1e4)), ror[0].material)
    o.frustumCulled = false; o.renderOrder = 5; grupp.add(o)
    ror.forEach((m, i) => { m.geometry.dispose(); if (i) (m.material as Material).dispose() })
  }
  summa += performance.now() - t0; langst = Math.max(langst, performance.now() - t0)
  if (import.meta.env.DEV) console.warn(`gata/jul: ${Math.round(summa)} ms, längsta steget ${Math.round(langst)} ms, ${lampor.length} lampor, ${barr.antal} kvistar, ${Math.round(urval.reduce((n, u) => n + u.trianglar, 0) / 1000)}k trianglar`)

  let jul = false
  const satt = (lage: Lage) => { jul = lage === 'jul'; grupp.visible = jul || uNatt.value > 0.01 }
  satt(ctx.lage)
  const blick = new Blick()
  return {
    grupp, sattLage: satt,
    uppdatera(_dt, _tid, kamera) {
      // Tonas in och ut med mörkret. På dagen ritas och räknas ingenting.
      grupp.visible = jul || uNatt.value > 0.01
      if (!grupp.visible) return
      if (!blick.flyttad(kamera)) return
      for (const n of narmast) n.uppdatera(blick)
      for (const u of urval) u.uppdatera(blick)
      for (const b of bitar) b.o.visible = b.mitt.distanceTo(blick.oga) - b.r < b.langt
    },
    kasta() { slang.forEach((t) => t.dispose()); grupp.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); (m.material as Material | undefined)?.dispose() }) }
  }
}
