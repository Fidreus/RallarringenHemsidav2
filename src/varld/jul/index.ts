// Julpyntet på nr 66 och gatan: ljusslingor, stjärna, ljusstakar, granar, figurer, rök och snöfall.
import { Group, Matrix4, Mesh, MeshStandardNodeMaterial, PointLight, Vector3, type Material, type Object3D } from 'three/webgpu'
import { attribute, float, positionLocal, step, vec3 } from 'three/tsl'
import { MATT, OPPNINGAR, SKORSTEN, fasten, oppningsMatris } from '../hus/matt'
import { brusCpu } from '../mark/brus'
import { lyft } from '../gata/lyft'
import { GRANPLATS, markhojd, niva } from '../mark/hojd'
import { uNatt, uSno } from '../miljo'
import { placera66, tillVarld } from '../plats'
import { slump } from '../slump'
import { KLOTBUSKE, TRADGARDSLAMPA } from '../tomt'
import { HALL, Pahall } from '../fjarran'
import type { Del, Lage, Sammanhang } from '../typer'
import { brus } from '../vaxter/nat'
import { barrMaterial, kortMeshar, kuddMesh, SNO, snoMaterial } from './barr'
import { Bygge, mjuk, v3, type Yta } from './bygge'
import { halmbock, krans, lykta, marschall, snogubbe, spark, type Samling } from './figurer'
import { ljusstake, stjarnor } from './fonster'
import { byggGran, spiral, type GranVal } from './gran'
import { ljusvolym, skapaGlod, skapaLampor, SKEN, sladd, type Lampa } from './lampor'
import { lagor, rok, snofall } from './luft'
import { granbotten, infall, Skenytor, SKYMNING } from './sken'

const TRADGARDSGRAN: GranVal = { x: 8.3, z: 4.6, hojd: 2.6, radie: 0.86, varv: 0.2, grenar: 9, tathet: 0.085, flik: 0.4, lampavstand: 0.2, golv: 0.12, gallra: 0.12 }
const STOR_GRAN: GranVal = { x: GRANPLATS[0], z: GRANPLATS[1], hojd: 7, radie: 1.95, varv: 0.4, grenar: 10, tathet: 0.15, flik: 0.6, lampavstand: 0.43, golv: 0.15, gallra: 0.16 }
/** Rökröret på den bakre tillbyggnadens tak, mätt i drönarfotot. */
const MARSCHALLER = [[4.5, 6.5], [5.56, 6.5], [4.48, 4.7], [5.58, 4.7]] as const
/** Snöns yta på öppen gräsmark i jul, som mark/sno.ts räknar den. */
const snoyta = (x: number, z: number) => markhojd(x, z) + 0.135 + 0.07 * (brusCpu(0, x, z, 21) - 0.5) + 0.022 * (brusCpu(1, x, z, 6.3) - 0.5) + 0.007 * (brusCpu(2, x, z, 5.2) - 0.5)
const SNOGUBBE = { x: 10.25, z: 3.45 }
const SLADD: Yta = { farg: 0x101312, grov: 0.55 }

export async function skapaJul(ctx: Sammanhang): Promise<Del> {
  const paus = () => new Promise<void>((r) => setTimeout(r)) // sidan får rita mellan stegen
  const grupp = new Group(), g = placera66(new Group()), rnd = slump(2412), lag = ctx.kvalitet === 'lag', fin = { lag: 0.45, mellan: 0.75, hog: 1 }[ctx.kvalitet], glest = { lag: 1.68, mellan: 1.2, hog: 1 }[ctx.kvalitet]
  grupp.add(g)
  const saker = new Bygge(rnd, fin), granved = new Bygge(rnd, fin), sno = new Bygge(rnd), sken = new Skenytor(), nara: Lampa[] = [], fjarran: Lampa[] = [], bort: Lampa[] = []
  const s: Samling = { saker, sno, kuddar: [], lagor: [], rnd }

  // Granarna: egna ljusvolymer så att barr och snö lyses av alla lampor.
  const toppar: Vector3[] = [], slang: { dispose(): void }[] = []
  const bortom: Object3D[] = [] // ritas inte bortom 130 meter
  for (const val0 of [TRADGARDSGRAN, STOR_GRAN]) {
    const stor = val0 === STOR_GRAN, val = { ...val0, grenar: val0.grenar - (lag ? 3 : 0), tathet: val0.tathet * glest }, ved = stor ? granved : saker
    const gran = byggGran(val, rnd, ved), r = stor ? 0.017 : 0.0085
    const lampor: Lampa[] = spiral(gran.lampor, gran.topp, val.hojd / 14).map((a) => ({ p: a.p, d: a.ut.clone().multiplyScalar(0.5).add(v3((rnd() - 0.5) * 0.7, rnd() * 1.2 - 0.25, (rnd() - 0.5) * 0.7)).normalize(), r, l: r * 2.7, styrka: 0.8 + rnd() * 0.4, sockel: stor ? 'ingen' : 'gron', glod: stor ? 0.2 : 0.085 }))
    ;(stor ? bort : fjarran).push(...lampor)
    for (let k = 1; k < lampor.length; k++) if (lampor[k].p.distanceTo(lampor[k - 1].p) < val.lampavstand * 3.2) ved.ror(sladd(lampor[k - 1].p, lampor[k].p, 0.03, stor ? 2 : 3), stor ? 0.004 : 0.0022, 3, SLADD)
    // Toppstjärnan lyser på de översta grenarna
    const kallor = stor ? [...lampor, { p: gran.topp.clone().add(v3(0, 0.22, 0)), styrka: 9 }] : lampor
    granbotten(sken, kallor, val.x, val.z, val.radie, snoyta, stor ? 5.6 : 2.1, stor ? 4.6 : 1.5, lag ? [10, 28] : stor ? [18, 46] : [13, 32])
    await paus()
    const volym = ljusvolym(kallor, { cell: stor ? 0.12 : 0.055, racker: stor ? 1.3 : 0.75, nara: stor ? 0.1 : 0.05, styrka: stor ? 0.022 : 0.0048 })
    await paus()
    const trad = [...kortMeshar(gran.kort, barrMaterial(volym), 2), kuddMesh(gran.kuddar, snoMaterial(volym, stor ? 0.03 : 0.018), stor || lag)]
    g.add(...trad)
    bortom.push(...(stor ? [trad[1]] : trad)) // av den stora granen bara de finaste kvistarna
    toppar.push(gran.topp); slang.push(volym.textur)
    await paus()
  }

  // Slinga längs frontespisens vindskivor och högra takfoten. Lamporna hänger rakt ner.
  const f = fasten(), hang = (a: Vector3, b: Vector3, n: number, ned: number) => {
    let forra: Vector3 | null = null
    for (let k = 0; k <= n; k++) {
      const p = a.clone().lerp(b, k / n); p.y += (rnd() - 0.5) * 0.008
      if (forra) saker.ror(sladd(forra, p, 0.014 + rnd() * 0.012, 6), 0.0034, 5, SLADD)
      const d = v3((rnd() - 0.5) * 0.16, -1, (rnd() - 0.5) * 0.16).normalize()
      nara.push({ p: p.clone().addScaledVector(d, ned), d, r: 0.0155, l: 0.04, styrka: 0.88 + rnd() * 0.24, sockel: 'svart', glod: 0.13 })
      forra = p
    }
  }
  const [fv, fn, fh] = f.frontespis, ner = 0.225, sl = (MATT.lutning * Math.PI) / 180, zf = fv.z + 0.034
  const t0 = v3(fn.x, fn.y - ner / Math.cos(sl), zf), kant = (p: Vector3, e: number) => v3(p.x - e * Math.sin(sl) * ner, p.y - Math.cos(sl) * ner, zf)
  hang(kant(fv, -1), t0, 14, 0.026); hang(t0, kant(fh, 1), 14, 0.026)
  const [ta, tb] = f.takfot[0]
  hang(v3(ta.x + 0.12, ta.y - 0.075, ta.z + 0.14), v3(tb.x - 0.05, tb.y - 0.075, tb.z + 0.14), 9, 0.026)
  // Skenet på gaveln innanför vindskivorna, och på det som är närmast varje lampa
  {
    const slinga = [...nara], ut = v3(0, 0, 1), lagst = MATT.skarmtakHojd - 0.02, b = MATT.frontespis.bredd
    sken.yta(56, 8, (u, w) => {
      const x = -0.55 + u * (b + 1.1), y = Math.max(lagst, fn.y - Math.abs(x - fn.x) * Math.tan(sl) - 0.24 - w * w * 1.5), p = v3(x, y, MATT.utbygg.djup + 0.055)
      return { p, e: infall(slinga, p, ut) * 1.9 * (1 - w) }
    })
    for (const l of slinga) sken.kort(l.p, 0.17, 0.12, 1.3)
  }

  await paus()
  // Klotbusken: slingan ringlar ner längs bladen under snötäcket. Formen är buskens egen kupol: rund upptill, nästan lodrät nertill.
  {
    const x0 = KLOTBUSKE.x + 0.08, z0 = KLOTBUSKE.z + 0.38, R0 = KLOTBUSKE.r - 0.1, H0 = KLOTBUSKE.h - 0.04, kna = 0.62, n = lag ? 70 : 118
    const p = Array.from({ length: n }, (_, k) => {
      const t = 0.46 + 0.47 * (k + 0.5) / n + (rnd() - 0.5) * 0.05, a = k * 0.4 + rnd() * 0.16; let R: number, y: number
      if (t < 0.6) { const q = (t / 0.6) * Math.PI / 2; R = R0 * Math.sin(q) ** 0.86; y = kna + (H0 - kna) * Math.cos(q) ** 0.92 } else { const u = (t - 0.6) / 0.4; R = R0 * (1 - 0.1 * u ** 1.6 + 0.16 * u * Math.max(0, Math.sin(a))); y = kna * (1 - u) + 0.03 }
      // Samma bulor som buskens blad har (vaxter/buskar.ts). Lamporna ligger en aning innanför de yttersta bladen.
      const c = Math.cos(a), w = Math.sin(a), l = brus(c * 2.4 + 5, y * 2.2, w * 2.4 + 3, 1) * 0.075 + brus(c * 5.5, y * 4.5, w * 5.5, 2) * 0.045
      R = R * (1 + l) + 0.012 + rnd() * 0.02
      return v3(x0 + c * R, y + 0.01, z0 + w * R)
    })
    p.forEach((q, k) => {
      const ut = v3(q.x - x0, (q.y - 0.45) * 0.8, q.z - z0).normalize(), d = ut.clone().add(v3((rnd() - 0.5) * 0.8, rnd() * 0.5 - 0.15, (rnd() - 0.5) * 0.8)).normalize()
      fjarran.push({ p: q, d, r: 0.0085, l: 0.023, styrka: 0.8 + rnd() * 0.35, sockel: 'gron', glod: 0.045 })
      sken.kort(q, 0.17, 0.12, 1.7 + rnd() * 0.8, ut)
      if (k) saker.ror(sladd(p[k - 1], q, 0.012, 2), 0.0022, 3, SLADD)
    })
  }

  await paus()
  // Fönstren: stjärna i kontoret, elljusstakar i de andra.
  const op = (id: string) => OPPNINGAR.find((o) => o.id === id)!, kontor = op('kontor'), R = 0.27
  const lista = [
    { m: oppningsMatris(kontor).multiply(new Matrix4().makeTranslation(0, 0.67, -0.178)), n: 7, R, inre: R * 0.42, djup: 0.052, slag: 0 },
    { m: new Matrix4().makeRotationY(-0.72).setPosition(toppar[1].x, toppar[1].y + 0.26, toppar[1].z), n: 5, R: 0.34, inre: 0.145, djup: 0.12, slag: 1 }
  ]
  const stj = stjarnor(lista); g.add(stj.mesh); slang.push(stj.textur)
  const kr = oppningsMatris(kontor)
  saker.ror([v3(0, 0.67 + R * 0.4, -0.178).applyMatrix4(kr), v3(0, kontor.h - 0.04, -0.18).applyMatrix4(kr)], 0.0022, 5, SLADD)
  bort.push({ p: toppar[1].clone().add(v3(0, 0.26, 0)), d: v3(0, 1, 0), r: 0.02, l: 0, styrka: 0.8, sockel: 'ingen', glod: 0.75 })
  granved.ror([toppar[1].clone().add(v3(0, -0.3, 0)), toppar[1].clone().add(v3(0, 0.16, 0))], 0.012, 6, SLADD)
  const tra: Yta = { farg: 0xb88a56, grov: 0.5, ton: 0.05, glod: 0.3 }, rod: Yta = { farg: 0x8f1a16, grov: 0.4, glod: 0.3 }
  ljusstake(op('kok'), 0.78, saker, nara, rnd, { bredd: 0.4 })
  ljusstake(op('kok-syd'), 0, saker, nara, rnd, { z: -0.2 }); ljusstake(op('kok-nord'), -0.02, saker, nara, rnd, { z: -0.2 })
  ljusstake(op('gavel-n-1'), 0, saker, nara, rnd, { trad: tra }); ljusstake(op('gavel-n-2'), 0, saker, nara, rnd, { trad: rod })
  ljusstake(op('bak-1'), 0, saker, nara, rnd, { trad: tra })

  // Dörren, gången och trädgården
  const kransM = oppningsMatris(f.dorr).multiply(new Matrix4().makeTranslation(0, 1.235, -0.022))
  const kransen = kortMeshar(krans(s, kransM, 0.158), barrMaterial(null)); g.add(...kransen)
  lykta(s, 5.93, 0.082, 0.7, 0.12, 0.46); lykta(s, 5.66, 0.082, 1.0, -0.3, 0.3) // på avsatsen, 8 cm hög
  halmbock(s, 4.56, 0.005, 2.2, 0.95, 0.56)
  for (const [x, z] of MARSCHALLER) { marschall(s, x + (rnd() - 0.5) * 0.06, 0.004, z + (rnd() - 0.5) * 0.08); sken.kort(v3(x, 0.14, z), 0.75, 0.5, 3) }
  saker.paSno = true
  snogubbe(s, SNOGUBBE.x, SNO - 0.03, SNOGUBBE.z, -0.1)
  spark(s, 12.2, SNO + 0.025, 3.2, 0.42)
  saker.paSno = false

  // Trädgårdslampan lyser på snön runt foten, snögubben och sparken. Bakom snögubben ligger hans skugga.
  const lampa = [{ p: v3(TRADGARDSLAMPA.x + 0.03, TRADGARDSLAMPA.h - 0.08, TRADGARDSLAMPA.z + 0.03), styrka: 60 }], upp = v3(0, 1, 0)
  const lampljus = (p: Vector3, n: Vector3) => (p.x > 9 && p.z < 7 ? infall(lampa, p, n) * SKYMNING : 0)
  sken.yta(16, 32, (u, v) => {
    const r = 0.03 + u ** 1.4 * 3.2, a = v * Math.PI * 2, X = lampa[0].p.x + Math.cos(a) * r, Z = lampa[0].p.z + Math.sin(a) * r, p = v3(X, snoyta(X, Z) + 0.03, Z)
    const gx = SNOGUBBE.x - lampa[0].p.x, gz = SNOGUBBE.z - lampa[0].p.z, g = Math.hypot(gx, gz), langs = (Math.cos(a) * gx + Math.sin(a) * gz) / g, bred = Math.abs(Math.cos(a) * gz - Math.sin(a) * gx) / g * r
    const skugga = langs > 0 ? mjuk(g - 0.35, g + 0.1, r) * (1 - mjuk(0.2, 0.5, bred * g / Math.max(g, r))) : 0
    return { p, e: infall(lampa, p, upp, undefined, 0.05) * (1 - u * u) ** 2 * (1 - skugga * 0.85) }
  })

  await paus()
  const ms = new MeshStandardNodeMaterial(), yta = attribute('yta', 'vec3'), fg = attribute('color', 'vec3')
  const paSno = step(1.5, yta.y)
  ms.positionNode = positionLocal.sub(vec3(0, paSno.mul(float(1).sub(uSno)).mul(SNO), 0))
  ms.colorNode = fg; ms.roughnessNode = yta.x; ms.metalnessNode = yta.y.sub(paSno.mul(2)); ms.emissiveNode = fg.mul(vec3(...SKEN).mul(attribute('sken', 'float')).add(yta.z)).mul(uNatt)
  const meshar = [new Mesh(saker.geometri(lampljus), ms), new Mesh(granved.geometri(), ms), new Mesh(sno.geometri(lampljus), snoMaterial(null, 0.026, true)), kuddMesh(s.kuddar, snoMaterial(null, 0.011))]
  meshar[0].castShadow = true // husets lampor kastar skuggor av det som står vid dörren
  for (const m of meshar) { m.receiveShadow = true; g.add(m) }

  await paus()
  // Allt ovan står plant (se GRANPLATS i mark/hojd.ts). Bara skenet på snön når ut dit marken lutar.
  const skenet = sken.mesh([0.048, 0.032, 0.0165]) // l1 och l2 nedan lyser på samma snö
  lyft(new Group().add(skenet), niva, { lutning: false })
  const lamplista = [...nara, ...fjarran, ...bort]
  const glasen = skapaLampor({ nara, fjarran, bort: bort.filter((l) => l.l) }, rnd, ctx.kvalitet)
  g.add(...glasen, skenet)
  g.add(skapaGlod([...lamplista, { p: lampa[0].p, d: v3(0, 1, 0), r: 0.05, l: 0, styrka: 1.1, sockel: 'ingen', glod: 0.55 }, ...s.lagor.map((l): Lampa => ({ p: l.p.clone().add(v3(0, l.h * 0.3, 0)), d: v3(0, 1, 0), r: l.h * 0.12, l: l.h * 0.3, styrka: 0.75 * l.styrka, sockel: 'ingen', glod: l.h * 2.4, lever: true }))], rnd))
  await paus()
  const eld = lagor(s.lagor, rnd), roken = rok(v3(...SKORSTEN), ctx.kvalitet, rnd); g.add(eld, roken)
  roken.userData.alltid = true // syns över taken långt bort (gata/skymd.ts)
  // Det som bara är någon bildpunkt långt bortifrån ritas inte. Ljusen och den stora granen syns alltid: från Stora varvet (fjarran.ts) bara som glödkorten,
  // som aldrig blir mindre än några bildpunkter, medan lampglasen själva är mindre än en.
  const sma = [meshar[0], meshar[2], meshar[3], ...kransen], har = tillVarld(6, 1, 4), oga = new Vector3(), pahall = new Pahall(har.x, har.z, HALL)
  g.add(snofall(ctx.kvalitet, rnd, [
    [TRADGARDSGRAN.x, 1.2, TRADGARDSGRAN.z, 0.75], [STOR_GRAN.x, 2.6, STOR_GRAN.z, 4], [5.9, 1.75, 0.5, 0.6], [2.2, 1.5, 3.1, 0.8], [KLOTBUSKE.x, 0.9, KLOTBUSKE.z + 0.3, 0.5], [5.03, 0.3, 5.6, 0.5], [3.2, 4.2, 3.4, 0.7], [17.2, 5.6, 7.6, 2.2]
  ]))

  bortom.push(meshar[1]) // sladdarna i den stora granen

  // Två riktiga ljus, utan skuggor: inne i trädgårdsgranen och vid marschallerna.
  const l1 = new PointLight(0xffb469, 0, 10, 2), l2 = new PointLight(0xff9f4a, 0, 9, 2), ljus = placera66(new Group())
  l1.position.set(TRADGARDSGRAN.x, 1.0, TRADGARDSGRAN.z); l2.position.set(5.03, 0.8, 5.7)
  ljus.add(l1, l2); grupp.add(ljus)
  let jul = false
  const satt = (lage: Lage) => { jul = lage === 'jul'; g.visible = jul; l1.intensity = jul ? 1.9 : 0; l2.intensity = jul ? 1.3 : 0 }
  satt(ctx.lage)
  return {
    grupp, sattLage: satt,
    uppdatera(_dt, tid, kamera) {
      const d = kamera.getWorldPosition(oga).distanceTo(har)
      for (const m of sma) m.visible = d < 65
      eld.visible = d < 45 // glöden runt lågorna ritas för sig och syns ändå
      for (const m of bortom) m.visible = d < 130
      const slat = pahall.ny(kamera)
      for (const m of glasen) m.visible = !slat
      if (jul) l2.intensity = 1.3 * (0.94 + 0.07 * Math.sin(tid * 9.1) + 0.05 * Math.sin(tid * 14.7 + 1) + 0.07 * Math.sin(tid * 3.3))
    },
    kasta() { slang.forEach((t) => t.dispose()); grupp.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); (m.material as Material | undefined)?.dispose() }); l1.dispose(); l2.dispose() }
  }
}
