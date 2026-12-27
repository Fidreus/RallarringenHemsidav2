// Fönster, dörr, garageport, takfönster och rummen innanför.
import { positionLocal, smoothstep, uniform, varying } from 'three/tsl'
import { Color, Group, Matrix4, Mesh, MeshStandardNodeMaterial, SpotLight, Vector3, type BufferGeometry, type Texture } from 'three/webgpu'
import { OPPNINGAR66, TAKFONSTER, oppningsMatris, type Oppning } from '../hus/matt'
import { SKUGGLAGER, uNatt, uSno } from '../miljo'
import { placera66 } from '../plats'
import { slump } from '../slump'
import type { Del, Sammanhang } from '../typer'
import { HALL, Pahall } from '../fjarran'
import { Samling } from './geo'
import { altandorr, dorr, foder, fonster, fonstermatt, garageport, takfonster, type Delar } from './karm'
import { glasMaterial, rumsMaterial, snoMaterial, speglingsnod, takglasMaterial, uteMaterial } from './material'
import { byggRum, RUM, type RumNamn } from './rum'
import { byggPanorama, panoramasteg } from './spegling'
import { byggUterum, type UterumsVal } from './uterum'

export interface OppningsSpec {
  /** Färger. Utelämnade tas från nr 66. */
  foder?: number
  foderTopp?: number
  karm?: number
  dorr?: number
  port?: number
  /** Smygens färg, och vilka öppningar som har den (övriga får karmens färg). */
  smyg?: number
  morkSmyg?: string[]
  /** Frostat glas utan synligt rum. */
  frostade?: string[]
  /** Öppningar i lä under tak: ingen lös snö på blecket. */
  ila?: string[]
  /** Rum som ska synas, och hur starkt de lyser på kvällen (0 = släckt). Rummen är ritade efter hustyp A. */
  rum?: Partial<Record<RumNamn, number>>
  takfonster?: { x: number; z: number; b: number; l: number }[]
  /** Strålkastare som släpper ut fönsterljuset på marken. */
  ljusUt?: boolean
  /** Uterummet på baksidan. Kräver `bak` i husets egen spec. */
  uterum?: UterumsVal
  /** Dörren som går att öppna, och hur öppen den är just nu: 0 = stängd, 1 = öppen. */
  oppnas?: { id: string; hur: { readonly oppen: number } }
  /** Hus som aldrig ses på nära håll: enklare rum som inte kastar skugga. */
  fjarr?: boolean
}

/** Färgerna är avlästa ur fotona: vita foder, mörk smyg på utbyggnaden och porten, gråvit dörr. */
export const SPEC66: Required<Omit<OppningsSpec, 'uterum' | 'oppnas'>> = {
  foder: 0xe6e6e2, foderTopp: 0xe6e6e2, karm: 0xe9e9e6, dorr: 0xdfd8c8, port: 0xe8eaec, smyg: 0x15182a,
  morkSmyg: ['kok', 'kok-syd', 'kok-nord', 'garage'], frostade: ['garage-syd', 'gavel-n-3', 'kupa'], ila: ['entre', 'entre-sida', 'kok-nord', 'gavel-n-3', 'kupa'],
  rum: { kok: 1, hall: 0.25, kontor: 1, sov: 0.5, vardagsrum: 0.8 }, takfonster: TAKFONSTER, ljusUt: true, fjarr: false
}

/** Väggar som aldrig ses på riktigt nära håll: där räcker det glesare nätet. */
const BAKOM = new Set<Oppning['vagg']>(['bak', 'kupa', 'gavel-nord', 'garage-syd'])
const RUM_FOR: Record<string, RumNamn | undefined> = { kok: 'kok', hall: 'hall', kontor: 'kontor', sov: 'sov', vardagsrum: 'vardagsrum' }

/** Var man ställer något i ett fönster (ljusstake, stjärna): bänkens höjd och djup i öppningens egen ram. */
export const fonsterplats = (op: Oppning) => ({ y: 0.034, z: -0.25, lufter: fonstermatt(op).lufter })

/** Panoramat delas av alla hus. Det andra lägets bild räknas fram i små steg medan världen visas, så att bytet inte hackar. */
const panoraman = new Map<string, Texture>()
const pagar = new Map<string, ReturnType<typeof panoramasteg>>()
const namn = (jul: boolean, fin: boolean) => `${jul}${fin}`, bredd = (fin: boolean) => (fin ? 2048 : 1024)
function panorama(fin: boolean) {
  const jul = uNatt.value > 0.5, n = namn(jul, fin)
  let t = panoraman.get(n)
  if (!t) panoraman.set(n, (t = byggPanorama(jul, bredd(fin))))
  return t
}
function forbered(fin: boolean) {
  const jul = uNatt.value <= 0.5, n = namn(jul, fin)
  if (panoraman.has(n)) return
  const g = pagar.get(n) ?? panoramasteg(jul, bredd(fin)), s = g.next()
  if (s.done) { panoraman.set(n, s.value); pagar.delete(n) } else pagar.set(n, g)
}

/**
 * Bygger öppningar i husramen (se hus/matt.ts). Gruppen är inte placerad i världen.
 * Speglade hus: sätt scale.x = -1 på en förälder.
 */
export function byggOppningar(oppningar: Oppning[], egen: OppningsSpec, ctx: Sammanhang): Del {
  const spec = { ...SPEC66, ...egen }, fin = ctx.kvalitet !== 'lag', grad = spec.fjarr ? 0 : ({ lag: 1, mellan: 2, hog: 3 } as const)[ctx.kvalitet], skugga = grad > 1 ? new Samling() : undefined, r = slump(6606)
  const c = (h: number) => new Color(h)
  const farger = { foder: c(spec.foder), foderTopp: c(egen.foderTopp ?? spec.foder), karm: c(spec.karm), smyg: c(spec.smyg), dorr: c(spec.dorr), port: c(spec.port), bleck: c(0xe4e6e6) }
  const d: Delar = { ute: new Samling(), inne: new Samling(), glas: new Samling(), takglas: new Samling(), sno: new Samling() }
  const blad = egen.oppnas ? { ute: new Samling(), glas: new Samling(), pivot: new Group() } : undefined
  const satt = (o: Oppning) => { const m = oppningsMatris(o); for (const s of [d.ute, d.inne, d.glas, d.sno]) s.ram(m) }

  const byggEn = (o: Oppning) => {
    satt(o)
    const dorren = o.slag === 'sidoljus' ? oppningar.find((q) => q.slag === 'dorr' && q.vagg === o.vagg && Math.abs(q.mitt - o.mitt) < 1.2) : undefined
    const ljusbredvid = o.slag === 'dorr' ? oppningar.find((q) => q.slag === 'sidoljus' && q.vagg === o.vagg && Math.abs(q.mitt - o.mitt) < 1.2) : undefined
    if (!dorren) foder(d.ute, o, farger, ljusbredvid && { op: ljusbredvid, dx: ljusbredvid.mitt - o.mitt, dy: ljusbredvid.y - o.y })
    if (o.slag === 'garageport') garageport(d, o, farger)
    else if (o.slag === 'altandorr') altandorr(d, o, farger, r)
    else if (o.slag === 'dorr') {
      const bladet = blad && o.id === egen.oppnas!.id ? blad : undefined
      if (bladet) { // bladet ritas runt gångjärnet
        const g = new Matrix4().makeTranslation(-o.b / 2 + 0.012, 0, -0.042)
        bladet.pivot.applyMatrix4(oppningsMatris(o).multiply(g)); g.invert(); bladet.ute.ram(g); bladet.glas.ram(g)
      }
      dorr(d, o, farger, { fin, blad: bladet }, r)
    }
    else fonster(d, o, farger, { mork: spec.morkSmyg.includes(o.id), frostad: spec.frostade.includes(o.id), grovt: grad < 2 || BAKOM.has(o.vagg), bank: o.rum === 'kok' ? 0.12 : o.rum === 'kontor' ? 0.14 : 0.03, plisse: o.rum === 'kok', glod: rumAv(o) ? (spec.rum[rumAv(o)!] ?? 0) : 0, sno: spec.ila.includes(o.id) ? 0 : 1, fin }, r)
  }
  const rumAv = (o: Oppning) => (o.rum && !spec.frostade.includes(o.id) && o.slag !== 'garageport' ? RUM_FOR[o.rum] : undefined)
  for (const rum of Object.keys(spec.rum) as RumNamn[]) {
    const egna = oppningar.filter((o) => rumAv(o) === rum)
    if (egna.length) byggRum(d.inne, rum, egna, spec.rum[rum] ?? 0, grad, () => egna.forEach(byggEn), skugga)
  }
  const start = d.inne.antal
  oppningar.filter((o) => { const n = rumAv(o); return !n || spec.rum[n] === undefined }).forEach(byggEn)
  d.inne.baka(start, (_p, _n, _e, ut) => { ut[0] = ut[1] = ut[2] = 0; ut[3] = 0.05 })
  const spar: [number, number][] = egen.uterum ? [byggUterum(d, egen.uterum, farger, grad)] : [], takstart = d.inne.antal
  spec.takfonster.forEach((t) => takfonster(d, t, fin))
  spar.push([takstart, d.inne.antal])

  const grupp = new Group(), geometrier: BufferGeometry[] = [], material: MeshStandardNodeMaterial[] = []
  const lagg = (s: Samling, namn: string, m: MeshStandardNodeMaterial, o: { kastar?: boolean; ordning?: number } = {}, till = grupp) => {
    if (!s.antal) { m.dispose(); return }
    const g = s.bygg(), mesh = new Mesh(g, m)
    mesh.name = `oppningar-${namn}`
    mesh.castShadow = o.kastar ?? false
    mesh.receiveShadow = true
    mesh.renderOrder = o.ordning ?? 0
    mesh.matrixAutoUpdate = false
    geometrier.push(g); material.push(m)
    till.add(mesh)
    return mesh
  }
  lagg(d.ute, 'ute', uteMaterial(ctx, d.ute.lyser), { kastar: true })
  // Står ytterdörren öppen når dagsljuset in i hallen, mest närmast tröskeln. Bara där: uterummet och rummen bredvid ligger i samma nät
  const uOppen = uniform(0), p = positionLocal, H = RUM.hall
  const hallen = blad && varying(smoothstep(H.x0 - 0.1, H.x0, p.x).mul(smoothstep(H.x1, H.x1 + 0.1, p.x).oneMinus()).mul(smoothstep(-0.04, 0.02, p.z).oneMinus()).mul(smoothstep(H.z0 - 0.1, H.z0, p.z)).mul(smoothstep(H.y1, H.y1 + 0.1, p.y).oneMinus()).mul(smoothstep(H.z0 - 1.5, 0, p.z).mul(0.5).add(0.12)).mul(uOppen))
  const rum = lagg(d.inne, 'rum', rumsMaterial(ctx, hallen))
  // På långt håll är en ruta är några få bildpunkter, och rummet bakom den en enda färg (fjarran.ts)
  let slatt: Mesh | undefined, pahall: Pahall | undefined
  if (rum) {
    const g = d.inne.platta(oppningar.map((o) => ({ m: oppningsMatris(o), b: o.b, h: o.h })), spar)
    slatt = new Mesh(g, rum.material)
    slatt.name = 'oppningar-rum-slatt'; slatt.receiveShadow = true; slatt.matrixAutoUpdate = false; slatt.visible = false
    geometrier.push(g); grupp.add(slatt)
  }
  // Inredningens skuggor kastas av väggar och några lådor
  if (skugga) lagg(skugga, 'skugga', new MeshStandardNodeMaterial(), { kastar: true })?.layers.set(SKUGGLAGER)
  const spegel = speglingsnod(panorama(fin))
  lagg(d.glas, 'glas', glasMaterial(spegel), { ordning: 2 })
  if (blad?.ute.antal) {
    grupp.add(blad.pivot)
    lagg(blad.ute, 'dörrblad', uteMaterial(ctx, blad.ute.lyser), { kastar: true }, blad.pivot)
    lagg(blad.glas, 'dörrglas', glasMaterial(spegel), { ordning: 2 }, blad.pivot)
  }
  lagg(d.takglas, 'takglas', takglasMaterial())
  const sno = lagg(d.sno, 'sno', snoMaterial())

  // Varmt ljus ut från köket och från kontoret. Lamporna sitter strax utanför glaset och pekar bort från väggen, så att inget läcker genom den.
  const lampor: [SpotLight, number][] = []
  if (spec.ljusUt) for (const [x, y, z, mx, mz, vinkel, styrka] of [[2.17, 1.55, 2.8, 2.35, 5.0, 0.94, 3.4], [7.2, 1.5, 0.07, 7.0, 2.2, 0.94, 1.5]]) {
    const l = new SpotLight(0xffb46a, 0, 12, vinkel, 1, 1.2)
    l.position.set(x, y, z)
    l.target.position.set(mx, 0, mz)
    grupp.add(l, l.target)
    lampor.push([l, styrka])
  }
  const mitt = new Vector3()
  return {
    grupp,
    uppdatera(_dt, _tid, kamera) {
      if (rum && slatt) {
        if (!pahall) { rum.updateWorldMatrix(true, false); mitt.copy(rum.geometry.boundingSphere!.center).applyMatrix4(rum.matrixWorld); pahall = new Pahall(mitt.x, mitt.z, HALL) }
        slatt.visible = pahall.ny(kamera); rum.visible = !slatt.visible
      }
      for (const [l, styrka] of lampor) l.intensity = styrka * uNatt.value
      const p = panorama(fin)
      if (spegel.value !== p) spegel.value = p
      forbered(fin)
      if (sno) sno.visible = uSno.value > 0.02
      if (blad) { const u = egen.oppnas!.hur.oppen; blad.pivot.rotation.y = -1.62 * (uOppen.value = u * u * (3 - 2 * u)) }
    },
    kasta() { geometrier.forEach((g) => g.dispose()); material.forEach((m) => m.dispose()); lampor.forEach(([l]) => l.dispose()) }
  }
}

/** Ytterdörren på 66. Livet på gatan öppnar den när någon går ut eller in (liv/kaffestund.ts). */
export const ytterdorr = { oppen: 0 }

export function skapaOppningar(ctx: Sammanhang): Del {
  const del = byggOppningar(OPPNINGAR66, { ...SPEC66, uterum: { ljus: 0.35 }, oppnas: { id: 'entre', hur: ytterdorr } }, ctx)
  placera66(del.grupp)
  return del
}
