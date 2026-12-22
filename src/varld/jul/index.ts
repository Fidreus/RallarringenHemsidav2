// Julpyntet på nr 66 och gatan: ljusslingor, stjärna, ljusstakar, granar, figurer, rök och snöfall.
import { Group, Matrix4, Mesh, MeshStandardNodeMaterial, PointLight, type Material, type Vector3 } from 'three/webgpu'
import { attribute } from 'three/tsl'
import { MATT, OPPNINGAR, fasten, oppningsMatris } from '../hus/matt'
import { uNatt } from '../miljo'
import { placera66 } from '../plats'
import { slump } from '../slump'
import { KLOTBUSKE } from '../tomt'
import type { Del, Lage, Sammanhang } from '../typer'
import { barrMaterial, kortMeshar, kuddMesh, snoMaterial } from './barr'
import { Bygge, v3, type Yta } from './bygge'
import { halmbock, krans, lykta, marschall, snogubbe, spark, type Samling } from './figurer'
import { ljusstake, stjarnor } from './fonster'
import { byggGran, spiral, type GranVal } from './gran'
import { ljusvolym, skapaGlod, skapaLampor, sladd, type Lampa } from './lampor'
import { lagor, rok, skenPaMark, snofall } from './luft'

const TRADGARDSGRAN: GranVal = { x: 8.3, z: 4.6, hojd: 2.6, radie: 0.86, varv: 0.2, grenar: 9, tathet: 0.085, flik: 0.4, lampavstand: 0.2 }
const STOR_GRAN: GranVal = { x: 9, z: 19, hojd: 7, radie: 1.95, varv: 0.4, grenar: 10, tathet: 0.15, flik: 0.6, lampavstand: 0.43 }
/** Rökröret på den bakre tillbyggnadens tak, mätt i drönarfotot. */
const SKORSTEN = v3(0.22, 3.98, -13.41)
const MARSCHALLER = [[4.5, 6.5], [5.56, 6.5], [4.48, 4.7], [5.58, 4.7]] as const
/** Snön på gräset är 10-18 cm djup när uSno = 1. */
const SNO = 0.13
const SLADD: Yta = { farg: 0x101312, grov: 0.55 }

export function skapaJul(ctx: Sammanhang): Del {
  const grupp = new Group(), g = placera66(new Group()), rnd = slump(2412), lag = ctx.kvalitet === 'lag'
  grupp.add(g)
  const saker = new Bygge(rnd), sno = new Bygge(rnd), nara: Lampa[] = [], fjarran: Lampa[] = []
  const s: Samling = { saker, sno, kuddar: [], lagor: [], rnd }

  // Granarna: egna ljusvolymer så att barr och snö lyses av alla lampor.
  const toppar: Vector3[] = [], slang: { dispose(): void }[] = []
  for (const val0 of [TRADGARDSGRAN, STOR_GRAN]) {
    const stor = val0 === STOR_GRAN, val = lag ? { ...val0, grenar: val0.grenar - 3, tathet: val0.tathet * 1.5 } : val0
    const gran = byggGran(val, rnd, saker), r = stor ? 0.017 : 0.0085
    const lampor: Lampa[] = spiral(gran.lampor, gran.topp, val.hojd / 14).map((a) => ({ p: a.p, d: a.ut.clone().multiplyScalar(0.5).add(v3((rnd() - 0.5) * 0.7, rnd() * 1.2 - 0.25, (rnd() - 0.5) * 0.7)).normalize(), r, l: r * 2.7, styrka: 0.8 + rnd() * 0.4, sockel: 'gron', glod: stor ? 0.2 : 0.085 }))
    fjarran.push(...lampor)
    for (let k = 1; k < lampor.length; k++) if (lampor[k].p.distanceTo(lampor[k - 1].p) < val.lampavstand * 3.2) saker.ror(sladd(lampor[k - 1].p, lampor[k].p, 0.03, 4), stor ? 0.004 : 0.0022, 3, SLADD)
    const volym = ljusvolym(lampor, { cell: stor ? 0.12 : 0.055, racker: stor ? 1.3 : 0.75, nara: stor ? 0.1 : 0.05, styrka: stor ? 0.022 : 0.0048 })
    g.add(...kortMeshar(gran.kort, barrMaterial(volym)), kuddMesh(gran.kuddar, snoMaterial(volym, stor ? 0.03 : 0.018)))
    toppar.push(gran.topp); slang.push(volym.textur)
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

  // Klotbusken: slingan ringlar ner längs bladen under snötäcket. Formen är buskens egen kupol: rund upptill, nästan lodrät nertill.
  {
    const x0 = KLOTBUSKE.x + 0.05, z0 = KLOTBUSKE.z + 0.35, R0 = KLOTBUSKE.r - 0.06, H0 = KLOTBUSKE.h - 0.04, kna = 0.62, n = lag ? 70 : 118
    const p = Array.from({ length: n }, (_, k) => {
      const t = 0.4 + 0.52 * (k + 0.5) / n + (rnd() - 0.5) * 0.05, a = k * 0.4 + rnd() * 0.16; let R: number, y: number
      if (t < 0.6) { const q = (t / 0.6) * Math.PI / 2; R = R0 * Math.sin(q) ** 0.86; y = kna + (H0 - kna) * Math.cos(q) ** 0.92 } else { const u = (t - 0.6) / 0.4; R = R0 * (1 - 0.1 * u ** 1.6 + 0.16 * u * Math.max(0, Math.sin(a))); y = kna * (1 - u) + 0.03 }
      R += 0.05 + rnd() * 0.035
      return v3(x0 + Math.cos(a) * R, y + 0.02, z0 + Math.sin(a) * R)
    })
    p.forEach((q, k) => {
      const ut = v3(q.x - x0, (q.y - 0.45) * 0.8, q.z - z0).normalize()
      fjarran.push({ p: q, d: ut.add(v3((rnd() - 0.5) * 0.8, rnd() * 0.5 - 0.15, (rnd() - 0.5) * 0.8)).normalize(), r: 0.0085, l: 0.023, styrka: 0.8 + rnd() * 0.35, sockel: 'gron', glod: 0.085 })
      if (k) saker.ror(sladd(p[k - 1], q, 0.016, 3), 0.0022, 3, SLADD)
    })
  }

  // Fönstren: stjärna i kontoret, elljusstakar i de andra.
  const op = (id: string) => OPPNINGAR.find((o) => o.id === id)!, kontor = op('kontor'), R = 0.27
  const lista = [
    { m: oppningsMatris(kontor).multiply(new Matrix4().makeTranslation(0, 0.67, -0.178)), n: 7, R, inre: R * 0.42, djup: 0.052, slag: 0 },
    { m: new Matrix4().makeRotationY(0.5).setPosition(toppar[1].x, toppar[1].y + 0.26, toppar[1].z), n: 5, R: 0.34, inre: 0.15, djup: 0.07, slag: 1 }
  ]
  const stj = stjarnor(lista); g.add(stj.mesh); slang.push(stj.textur)
  const kr = oppningsMatris(kontor)
  saker.ror([v3(0, 0.67 + R * 0.4, -0.178).applyMatrix4(kr), v3(0, kontor.h - 0.04, -0.18).applyMatrix4(kr)], 0.0022, 5, SLADD)
  saker.ror([toppar[1].clone().add(v3(0, -0.3, 0)), toppar[1].clone().add(v3(0, 0.16, 0))], 0.012, 6, SLADD)
  const tra: Yta = { farg: 0xb88a56, grov: 0.5, ton: 0.05, glod: 0.3 }, rod: Yta = { farg: 0x8f1a16, grov: 0.4, glod: 0.3 }
  ljusstake(op('kok'), 0.78, saker, nara, rnd, { bredd: 0.4 })
  ljusstake(op('kok-syd'), 0, saker, nara, rnd, { z: -0.2 }); ljusstake(op('kok-nord'), -0.02, saker, nara, rnd, { z: -0.2 })
  ljusstake(op('gavel-n-1'), 0, saker, nara, rnd, { trad: tra }); ljusstake(op('gavel-n-2'), 0, saker, nara, rnd, { trad: rod })
  ljusstake(op('bak-1'), 0.33, saker, nara, rnd, { trad: tra })

  // Dörren, gången och trädgården
  const kransM = oppningsMatris(f.dorr).multiply(new Matrix4().makeTranslation(0, 1.235, -0.022))
  g.add(...kortMeshar(krans(s, kransM, 0.158), barrMaterial(null)))
  lykta(s, 5.93, 0.082, 0.7, 0.12, 0.46); lykta(s, 5.66, 0.082, 1.0, -0.3, 0.3) // på avsatsen, 8 cm hög
  halmbock(s, 4.56, 0.005, 2.2, 0.95, 0.56)
  for (const [x, z] of MARSCHALLER) marschall(s, x + (rnd() - 0.5) * 0.06, 0.004, z + (rnd() - 0.5) * 0.08)
  snogubbe(s, 10.25, SNO - 0.03, 3.45, -0.1)
  spark(s, 12.2, SNO + 0.025, 3.2, 0.42)

  const ms = new MeshStandardNodeMaterial(), yta = attribute('yta', 'vec3'), fg = attribute('color', 'vec3')
  ms.colorNode = fg; ms.roughnessNode = yta.x; ms.metalnessNode = yta.y; ms.emissiveNode = fg.mul(yta.z).mul(uNatt)
  const meshar = [new Mesh(saker.geometri(), ms), new Mesh(sno.geometri(), snoMaterial(null, 0.026, true)), kuddMesh(s.kuddar, snoMaterial(null, 0.011))]
  for (const m of meshar) { m.castShadow = m.receiveShadow = true; g.add(m) }

  const lamplista = [...nara, ...fjarran]
  g.add(...skapaLampor({ nara, fjarran }, rnd))
  g.add(skapaGlod([...lamplista, ...s.lagor.map((l): Lampa => ({ p: l.p.clone().add(v3(0, l.h * 0.3, 0)), d: v3(0, 1, 0), r: l.h * 0.12, l: l.h * 0.3, styrka: 0.75 * l.styrka, sockel: 'ingen', glod: l.h * 2.4, lever: true }))], rnd))
  g.add(lagor(s.lagor, rnd), rok(SKORSTEN, ctx.kvalitet, rnd))
  g.add(skenPaMark([{ x: STOR_GRAN.x, y: 0.19, z: STOR_GRAN.z, r: 5.5, styrka: 0.5, lever: false }], rnd))
  g.add(...snofall(ctx.kvalitet, rnd, [
    [TRADGARDSGRAN.x, 1.2, TRADGARDSGRAN.z, 0.75], [STOR_GRAN.x, 2.6, STOR_GRAN.z, 4], [5.9, 1.75, 0.5, 0.6], [2.2, 1.5, 3.1, 0.8], [KLOTBUSKE.x, 0.9, KLOTBUSKE.z + 0.3, 0.5], [5.03, 0.3, 5.6, 0.5], [3.2, 4.2, 3.4, 0.7], [17.2, 5.6, 7.6, 2.2]
  ]))

  // Två riktiga ljus, utan skuggor: inne i trädgårdsgranen och vid marschallerna.
  const l1 = new PointLight(0xffb469, 0, 10, 2), l2 = new PointLight(0xff9f4a, 0, 9, 2), ljus = placera66(new Group())
  l1.position.set(TRADGARDSGRAN.x, 1.0, TRADGARDSGRAN.z); l2.position.set(5.03, 0.8, 5.7)
  ljus.add(l1, l2); grupp.add(ljus)
  let jul = false
  const satt = (lage: Lage) => { jul = lage === 'jul'; g.visible = jul; l1.intensity = jul ? 1.9 : 0; l2.intensity = jul ? 1.3 : 0 }
  satt(ctx.lage)
  return {
    grupp, sattLage: satt,
    uppdatera(_dt, tid) { if (jul) l2.intensity = 1.3 * (0.94 + 0.07 * Math.sin(tid * 9.1) + 0.05 * Math.sin(tid * 14.7 + 1) + 0.07 * Math.sin(tid * 3.3)) },
    kasta() { slang.forEach((t) => t.dispose()); grupp.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); (m.material as Material | undefined)?.dispose() }); l1.dispose(); l2.dispose() }
  }
}
