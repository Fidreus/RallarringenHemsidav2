/**
 * Livet på gatan, hopsatt till en del av världen. Regin (regi.ts) vet var alla är och vad de vill, figurerna (djur, nissar, fordon, manniska) hur de ser ut.
 * Här ställs figurerna på marken och snön, föraren sätts i hytten och på sadeln, och det som är långt bort göms.
 * Varje mapp läses in för sig: går en av dem sönder försvinner bara den.
 */
import { Group, MathUtils, Vector3, type Camera, type Object3D } from 'three/webgpu'
import { andrum } from '../andrum'
import { fordonsmatt } from '../bilar/matt'
import { KORANDE, type Grannbil } from '../bilar/platser'
import { hojd } from '../gata/hojd'
import { former, tillRam } from '../gata/husB/form'
import { lasSnodjup, snodjup } from '../../spel/gokart/bild/snodjup'
import { skapaHimlen } from '../nyar/himlen'
import { tabla } from '../nyar/tabla'
import { ytterdorr } from '../oppningar'
import type { Kvalitet, Lage, Sammanhang } from '../typer'
import { uNatt, uSno } from '../miljo'
import { HANGER, HOPPAR } from './nissar/hang'
import { NISSAR, Regi, SNOAT, STEGE7, TAK7, takhojd7, type Varelse } from './regi'
import type { Djur } from './djur'
import type { Lucka } from './djur/lucka'
import type { Firare } from './firare'
import type { Prylar } from './nissar/prylar'
import type { Bil } from './trafik'
import type { Figur, Foljbar, Fordon, Liv, Rorelse, Tomte } from './typer'
import type { Faglar, Omgivning, Vild, Viltfigur, Viltregi } from './vilt'
import { husram, husut, sattKorridor, skapaFalt, type Korridor } from './vagar'

/** Så många meter bort ritas de: djur, människor, bilar. */
const SYNS: Record<Kvalitet, [number, number, number]> = { lag: [30, 55, 170], mellan: [90, 140, 260], hog: [130, 170, 320] }
/** Rutor och lyktglas är ett eget ritanrop per bil: på håll klarar sig svaga telefoner utan. */
const GLAS: Record<Kvalitet, number> = { lag: 26, mellan: 400, hog: 400 }
/** Längre bort än så syns ingen nisse (NIVA i nissar/nissar.ts, och lite till). */
const NISSE: Record<Kvalitet, number> = { lag: 90, mellan: 120, hog: 140 }
/** Hur många olika besöksbilar som byggs. */
const BESOK: Record<Kvalitet, number> = { lag: 2, mellan: 3, hog: 4 }

const mark = (x: number, z: number, sno = 9) => hojd(x, z) + Math.min(sno, snodjup(x, z))
/** Betonggolven i de indragna entréerna ligger en bit över marken (samma mått som i husB/bygg.ts). Den som ligger på trappan ska ligga på dem. */
const golven = () => (golv_ ??= former().flatMap((f) => f.fack.filter((k) => k.slag === 'entre').map(({ r }) => ({ ram: f.ram, x0: r.x0 - 0.12, x1: r.x1 + 0.12, z0: r.z0, z1: r.z1 + 0.14, y: f.hus.niva + 0.045 }))))
let golv_: { ram: Parameters<typeof tillRam>[0]; x0: number; x1: number; z0: number; z1: number; y: number }[] | null = null
const under = (x: number, z: number) => {
  let y = mark(x, z)
  for (const g of golven()) if (Math.abs(x - g.ram.o[0]) < 20 && Math.abs(z - g.ram.o[1]) < 20) { const [X, Z] = tillRam(g.ram, [x, z]); if (X > g.x0 && X < g.x1 && Z > g.z0 && Z < g.z1) y = Math.max(y, g.y) }
  return y
}
/** Sexton ton trycker ihop snön: båda hjulen på axeln står ungefär lika djupt, också när det ena går i plogvallen. */
const pressad = (x: number, z: number, dx: number, dz: number) => Math.min(snodjup(x + dx, z - dz), snodjup(x - dx, z + dz)) + 0.03
type Nissflock = ReturnType<typeof import('./nissar').skapaNissar>
const ned = (namn: string) => (e: unknown) => { console.error(`Livet på gatan: ${namn} gick inte att bygga`, e); return null }

type Gar = Pick<Varelse, 'x' | 'z' | 'yaw' | 'syns' | 'ror'> & { y?: number | null }
/** En som går: figuren, var regin har den, och höjden utjämnad så att den inte hoppar i snökanten. */
class Gangare<V extends Gar = Varelse> {
  y = NaN
  avstand = 0
  #gomd = true
  constructor(readonly v: V, readonly f: Figur, readonly syns: number) {}
  /** `i` = sitter i det här (hytten eller sadeln). */
  stall(dt: number, k: Vector3, varld: Object3D, i: Object3D | null, sitt: Readonly<Rorelse>) {
    const { v, f } = this, g = f.grupp
    if (i) {
      if (g.parent !== i) { i.add(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); this.y = NaN }
      g.visible = this.avstand < this.syns
      if (g.visible) f.uppdatera(dt, sitt, this.avstand)
      return
    }
    if (g.parent !== varld) varld.add(g)
    if (!v.syns) { g.visible = false; this.#gomd = true; this.y = NaN; return }
    const y = v.y ?? under(v.x, v.z)
    this.y = Number.isNaN(this.y) || Math.abs(y - this.y) > 1.5 ? y : this.y + (y - this.y) * (1 - Math.exp(-dt * ((v.y ?? null) === null ? 14 : 22)))
    g.position.set(v.x, this.y, v.z); g.rotation.set(0, v.yaw, 0)
    this.avstand = Math.hypot(k.x - v.x, k.y - this.y, k.z - v.z)
    // Den som är för långt bort varken ritas eller räknas
    g.visible = this.avstand < this.syns
    if (g.visible && this.#gomd) f.borjaOm?.()
    this.#gomd = !g.visible
    if (g.visible) f.uppdatera(dt, v.ror, this.avstand)
  }
}
/** En bil: lutar med marken under hjulen. Lådcykeln har två hjul fram och ett mitt bak. */
class Vagn {
  #y = 0; #lut = 0; #kant = 0
  #ny = true
  avstand = 0
  /** Vilken av besöksbilarna det är. */
  sort = 0
  readonly #glas: Object3D[] = []
  readonly #under: [number, number] = [0, 0]
  constructor(readonly b: Bil, readonly f: Fordon, readonly syns: number, readonly klart: number, readonly trehjuling = false) { f.grupp.rotation.order = 'YXZ'; f.grupp.traverse((o) => { if (o.name === 'glas') this.#glas.push(o) }); if (b.led) b.k.under = this.#under }
  gom() { this.f.grupp.visible = false; this.#ny = true }
  stall(dt: number, k: Vector3) {
    const { b, f } = this, g = f.grupp, S = Math.sin(b.yaw), C = Math.cos(b.yaw), m = b.matt, h = m.bredd * 0.42
    this.avstand = Math.hypot(k.x - b.x, k.y - hojd(b.x, b.z), k.z - b.z)
    if (!b.syns || this.avstand > this.syns) { this.gom(); return }
    // Lastarens framaxel följer med framvagnen när den är vikt
    const j = b.led ? b.led - b.bakaxel : m.fram, u = b.led ? m.hjulbas - b.led : 0, a = b.yaw + b.k.styr, fx = b.x + S * j + Math.sin(a) * u, fz = b.z + C * j + Math.cos(a) * u, ax = b.x - S * b.bakaxel, az = b.z - C * b.bakaxel
    const sf = b.led ? pressad(fx, fz, C * h, S * h) : 9, sa = b.led ? pressad(ax, az, C * h, S * h) : 9, fv = mark(fx + C * h, fz - S * h, sf), fh = mark(fx - C * h, fz + S * h, sf), av = this.trehjuling ? mark(ax, az) : mark(ax + C * h, az - S * h, sa), ah = this.trehjuling ? av : mark(ax - C * h, az + S * h, sa)
    const y0 = (av + ah) / 2, y1 = (fv + fh) / 2, y = y0 + ((y1 - y0) * b.bakaxel) / m.hjulbas, lut = -Math.atan((y1 - y0) / m.hjulbas), kant = Math.atan((fv + av - fh - ah) / ((this.trehjuling ? 2 : 4) * h)), s = this.#ny ? 1 : 1 - Math.exp(-dt * 9)
    this.#ny = false
    this.#y += (y - this.#y) * s; this.#lut += (lut - this.#lut) * s; this.#kant += (kant - this.#kant) * s
    g.visible = true
    g.position.set(b.x, this.#y, b.z); g.rotation.set(this.#lut, b.yaw, this.#kant)
    if (b.led) this.#flyt()
    f.uppdatera(dt, b.k, this.avstand)
    for (const o of this.#glas) o.visible = this.avstand < this.klart
  }
  /** Marken under redskapets mitt och ändar, mot det plan som maskinen står på. Snön är lika djup som i mitten: plogen skär in i vallen i kanten i stället för att klättra upp på den. */
  #flyt() {
    const { b } = this, D = b.delar, p = D[2], w = D[3], q = this.f.grupp.position, S = Math.sin(b.yaw), C = Math.cos(b.yaw), sk = Math.sin(this.#kant) * Math.cos(this.#lut), sl = Math.sin(this.#lut), a = b.yaw + b.k.styr, vx = Math.cos(a), vz = -Math.sin(a)
    // Mitten: vingarnas led, eller skopans framkant
    const mx = w ? p.x - p.s * p.l : p.x + p.s * p.l * 0.6, mz = w ? p.z - p.c * p.l : p.z + p.c * p.l * 0.6, sno = snodjup(mx, mz)
    const over = (x: number, z: number) => { const dx = x - q.x, dz = z - q.z; return hojd(x, z) + sno - q.y - (dx * C - dz * S) * sk + (dx * S + dz * C) * sl }
    const v = w ? over(p.x + p.s * p.l, p.z + p.c * p.l) : over(mx + vx * p.b, mz + vz * p.b), h = w ? over(w.x + w.s * w.l, w.z + w.c * w.l) : over(mx - vx * p.b, mz - vz * p.b), bv = w ? (p.x + p.s * p.l - mx) * vx + (p.z + p.c * p.l - mz) * vz : p.b, bh = w ? (w.x + w.s * w.l - mx) * vx + (w.z + w.c * w.l - mz) * vz : -p.b, m = over(mx, mz), lut = (v - h) / (bv - bh)
    // Så högt att varken mitten eller ändarna går ner mer än någon centimeter
    this.#under[0] = Math.max(m, (m + v - lut * bv + h - lut * bh) / 3 + 0.004); this.#under[1] = lut
  }
}

export async function skapaLiv(ctx: Sammanhang): Promise<Liv> {
  const kval = ctx.kvalitet, grupp = new Group(), N = NISSAR[kval], [sDjur, sFolk, sBil] = SYNS[kval]
  grupp.name = 'liv'
  const [djur, nissmapp, fordon, manniska, lovmapp, klippmapp, viltmapp] = await Promise.all([
    import('./djur').catch(ned('djuren')), import('./nissar').catch(ned('nissarna')), import('./fordon').catch(ned('bilarna')), import('./manniska').catch(ned('människorna')), import('./lov').catch(ned('löven')), import('./klippning').catch(ned('gräsklippningen')), import('./vilt').catch(ned('hararna, rådjuren och fåglarna'))
  ])
  // Grannarna är också ute och kör. Deras bilar är filer, så de hämtas medan resten byggs
  const grannar = KORANDE[kval].length ? await import('../bilar/grannbilar').catch(ned('grannarnas bilar')) : null, korande = new Map<number, Grannbil>()
  const hamtas = grannar ? KORANDE[kval].map((g) => grannar.laddaGrannbil(g.modell, ctx, g.lack).catch(ned(`bilen på ${g.nr}`))) : []
  // En i taget, med ett andetag emellan, så att bilden inte står still medan de byggs
  const bygg = async <T>(namn: string, f: () => T | Promise<T>): Promise<T | null> => { await new Promise((r) => setTimeout(r)); try { return await f() } catch (e) { return ned(namn)(e) } }
  const sigge = djur && (await bygg('Sigge', () => djur.skapaSigge(ctx))), katt12 = djur && (await bygg('katten på 12', () => djur.skapaKatt12(ctx))), vegas = djur && (await bygg('Vegas', () => djur.skapaVegas(ctx)))
  let flock: Nissflock | null = nissmapp && (await bygg('nissarna', () => nissmapp.skapaNissar(ctx, N))), tomte: Tomte | null = nissmapp && (await bygg('tomten', () => nissmapp.skapaTomte(ctx)))
  const v70 = fordon && (await bygg('V70:n', () => fordon.skapaV70(ctx))), lastare = fordon && (await bygg('hjullastaren', () => fordon.skapaLastare(ctx))), cykel = fordon && (await bygg('lådcykeln', () => fordon.skapaLadcykel(ctx)))
  const besok: Fordon[] = []
  if (fordon) for (let i = 0; i < BESOK[kval]; i++) { const f = await bygg('en besöksbil', () => fordon.skapaBesoksbil(ctx, i)); if (f) besok.push(f) }
  const skottare = manniska && (await bygg('han på 7', () => manniska.skapaManniska(ctx, 'skottare'))), forare = manniska && (await bygg('han med hjullastaren', () => manniska.skapaManniska(ctx, 'lastare'))), cyklist = manniska && (await bygg('cyklisten', () => manniska.skapaManniska(ctx, 'cyklist'))), njutare = manniska && (await bygg('han med kaffet på 66', () => manniska.skapaManniska(ctx, 'njutare')))
  const stege = manniska && (await bygg('stegen', () => manniska.skapaStege(ctx)))

  const takfalt = manniska && (await bygg('det skottade taket', () => manniska.skapaTakfalt(ctx, TAK7.falt.map(([a, b, c, d]) => [a, b, c / Math.cos(TAK7.lut), d / Math.cos(TAK7.lut)] as const), [0.4, 0.2, 0.15])))

  const barn = klippmapp && (await bygg('barnet på 12', () => klippmapp.skapaBarn(ctx, () => regi.klippning))), klippare = klippmapp && (await bygg('gräsklipparen', () => klippmapp.skapaKlippare(ctx))), klippgras = klippmapp && (await bygg('gräset på 12', () => klippmapp.skapaKlippgras(ctx)))
  const lov = lovmapp && (await bygg('löven på 7', () => lovmapp.skapaLov(ctx)))

  // Hararna och rådjuren byggs för sommaren, då de är flest. På vintern är bara de första ute
  const harar: Viltfigur[] = [], radjur: Viltfigur[] = []
  if (viltmapp) {
    for (let i = 0; i < viltmapp.HARAR.dag[kval]; i++) { const f = await bygg('en hare', () => viltmapp.skapaHare(ctx, i)); if (f) harar.push(f) }
    for (let i = 0; i < viltmapp.RADJUR.dag[kval]; i++) { const f = await bygg('ett rådjur', () => viltmapp.skapaRadjur(ctx, i)); if (f) radjur.push(f) }
  }
  const faglar: Faglar | null = viltmapp && (await bygg('fåglarna', () => viltmapp.skapaFaglar(ctx, mark)))

  const matt = { ...(v70 && { v70: v70.matt }), ...(lastare && { lastare: lastare.matt }), ...(cykel && { ladcykel: cykel.matt }), ...(besok.length && { besok: besok.map((f) => f.matt) }) }
  // Grannarnas bilar kommer när filerna är hämtade: livet väntar inte på dem, men regin behöver måtten redan nu
  const egna = besok.length, alltid = egna ? hamtas.length : 0
  matt.besok?.push(...KORANDE[kval].slice(0, alltid).map((g) => fordonsmatt(g.modell)))
  let kastad = false, lopp = false, triangeln = false, nyar = !!ctx.nyar && ctx.lage === 'jul', vinter = !!ctx.vinter && ctx.lage === 'jul', banans: Korridor | null = null, firare: Firare | null = null, prylar: Prylar | null = null, lucka: Lucka | null = null
  // Nyår har sin egen regi ovanpå julens (nyar.ts). Den läses in först när den behövs
  let busmapp = nyar ? await import('./nyar').catch(ned('nyårsregin')) : null
  const nyRegi = () => (nyar && busmapp ? new Regi('jul', kval, matt, skapaFalt('jul', busmapp.GILLET), (r, i) => new busmapp!.Nyarsregi(r, i, tabla)) : new Regi(lage, kval, matt, undefined, null, !vinter))
  let lage: Lage = ctx.lage, regi = nyRegi(), gangare: Gangare[] = [], vilda: Gangare<Vild>[] = [], vilt: Viltregi | null = null, vagnar: Vagn[] = [], besoksvagnar: Vagn[] = []
  const figurer: (Figur | Fordon)[] = [], lagg = <T extends Figur | Fordon>(f: T | null) => { if (f) { grupp.add(f.grupp); figurer.push(f) } }
  for (const f of [sigge, katt12, vegas, v70, lastare, cykel, ...besok, skottare, forare, cyklist, barn, njutare, ...harar, ...radjur]) lagg(f)
  if (flock) grupp.add(flock.grupp)
  if (tomte) grupp.add(tomte.grupp)
  if (lov) grupp.add(lov.grupp)
  if (faglar) grupp.add(faglar.grupp)
  /** En per regi, för den läser samma fält med hus, häckar och parkerade bilar. På nyår smäller det, och då är alla djur borta. */
  const viltregier = new WeakMap<Regi, Viltregi>()
  const slappUt = () => {
    try {
      const fanns = viltregier.get(regi)
      vilt = !viltmapp || nyar ? null : (fanns ?? new viltmapp.Viltregi(regi.falt, lage, kval))
      if (vilt) { if (fanns) vilt.borja(); else viltregier.set(regi, vilt) }
      for (const f of [...harar, ...radjur]) { f.grupp.visible = false; f.sattLage(lage) }
      vilda = vilt ? ([[vilt.harar, harar, sDjur], [vilt.radjur, radjur, sFolk]] as const).flatMap(([l, f, s]) => l.flatMap((v, i) => (f[i] ? [new Gangare(v, f[i], s)] : []))) : []
    } catch (e) { utanVilt(e) }
    slappFaglar((f) => { f.grupp.visible = !nyar; f.sattLage(lage); f.borta(nyar) })
  }
  /** Går något sönder hos djuren försvinner bara de, inte resten av livet. */
  const utanVilt = (e: unknown) => {
    ned('hararna och rådjuren')(e); viltregier.delete(regi); vilt = null; vilda = []
    for (const f of [...harar, ...radjur]) f.grupp.visible = false
  }
  const slappFaglar = (gor: (f: Faglar) => void) => { if (faglar) try { gor(faglar) } catch (e) { if (faglar.grupp.visible) ned('fåglarna')(e); faglar.grupp.visible = false } }
  for (const d of [klippare, klippgras]) if (d) grupp.add(d.grupp)
  if (stege) {
    const p = husram(7)!(STEGE7.X, STEGE7.fot)
    stege.rotation.order = 'YXZ'
    stege.position.set(p[0], hojd(p[0], p[1]), p[1]); stege.rotation.set(STEGE7.lut, husut(7) + Math.PI, 0)
    grupp.add(stege)
  }
  if (takfalt) {
    const p = husram(7)!(0, 0)
    takfalt.rotation.order = 'YXZ'
    takfalt.position.set(p[0], takhojd7(0), p[1]); takfalt.rotation.set(TAK7.lut, husut(7), 0)
    grupp.add(takfalt)
  }
  /** Knyter figurerna till en ny regi. */
  const knyt = () => {
    regi.farKora = (i) => { const g = korande.get(i); return i < egna || (!!g && grannar!.kanAka(g)) }
    const g = (v: Varelse, f: Figur | null, s: number) => (f ? [new Gangare(v, f, s)] : []), b = (q: Bil, f: Fordon | null) => (f ? [new Vagn(q, f, sBil, GLAS[kval], q === regi.ladcykel)] : [])
    gangare = [...g(regi.sigge, sigge, sDjur), ...g(regi.katt12, katt12, sDjur), ...g(regi.vegas, vegas, sDjur), ...g(regi.skottare, skottare, sFolk), ...g(regi.forare, forare, sFolk), ...g(regi.cyklist, cyklist, sFolk), ...g(regi.klippare, barn, sFolk), ...g(regi.njutare, njutare, sFolk)]
    vagnar = [...b(regi.v70, v70), ...b(regi.lastare, lastare), ...b(regi.ladcykel, cykel)]
    slappUt()
    knytBesok()
  }
  /** Varje besöksbil kan köras av båda besökarna, men aldrig samtidigt. */
  const knytBesok = () => { besoksvagnar = regi.besok.flatMap((q) => besok.flatMap((f, i) => Object.assign(new Vagn(q, f, sBil, GLAS[kval]), { sort: i }))) }
  knyt()
  for (let i = 0; i < alltid; i++) void hamtas[i].then((f) => {
    if (!f) return
    if (kastad) { f.kasta(); return }
    lagg(f); besok[egna + i] = f; korande.set(egna + i, KORANDE[kval][i]); knytBesok()
  })

  // --- Det kameran kan följa -------------------------------------------------------------------------------------------------------------
  const KORD: Rorelse = { fart: 0, svang: 0, hallning: 'kora', blick: [0, 0] }, CYKLAD: Rorelse = { fart: 0, svang: 0, hallning: 'cykla', blick: [0, 0] }
  /** Buset som nissen är med i, om det är nyår. */
  const bus = (v: Varelse | null) => (v && regi.nyar?.busMed(v)) || null
  /** Katten sitter i ett fönster och tittar ut: då ställer sig kameran framför rutan. */
  const utat = (v: () => Varelse) => () => (v().inne ? v().inne!.yaw : null)
  const smallde = (sek: number) => { const s = regi.nyar?.small; return !!s && tabla.tid - s.tid < sek }
  const iFonstret = (v: Varelse, namn: string) => (v.gor === 'smällen' ? `${namn} följer smällarna från fönstret` : v.ror.hallning === 'tvatta' ? `${namn} tvättar sig i fönstret` : `${namn} sitter inne och tittar ut`)
  const iFonster = (v: Varelse) => (v.gor === 'smällen' ? 0.72 : 0.4)
  type Plats = { x: number; y: number; z: number; yaw: number }
  const punkt = (): Plats => ({ x: 0, y: 0, z: 0, yaw: 0 }), jul = () => lage === 'jul'
  const pa = (p: Plats, o: { x: number; z: number; yaw: number }, y: number) => { p.x = o.x; p.y = y; p.z = o.z; p.yaw = o.yaw }
  const P = { sigge: punkt(), vegas: punkt(), katt12: punkt(), nisse: punkt(), skottare: punkt(), klippare: punkt(), lastare: punkt(), v70: punkt(), ladcykel: punkt(), hare: punkt(), radjur: punkt() }
  const vantar = (b: Bil) => b.igang && b.v < 0.3 && b.stoppadAv === regi.sigge
  const gar = (v: Varelse) => !v.framme && v.ror.fart > 0.2
  const foljbara: Foljbar[] = []
  const till = (f: unknown, d: Foljbar) => { if (f) foljbara.push(d) }
  till(sigge, {
    id: 'sigge', namn: 'Sigge', plats: P.sigge, hojd: 0.42, finns: () => regi.sigge.syns, utat: utat(() => regi.sigge), upptagen: () => regi.sigge.gor === 'springer hem',
    gor() {
      const v = regi.sigge
      if (v.inne) return iFonstret(v, 'Sigge')
      if (v.gor === 'springer hem') return 'Sigge springer hem'
      if (v.gor === 'blåst') return 'Sigge fick luften från lövblåsen på sig'
      if (v.gor.endsWith('klipparen')) return gar(v) ? 'Sigge går undan för gräsklipparen' : 'Sigge tittar på gräsklipparen'
      if (v.gor === 'bil') return gar(v) ? 'Sigge lämnar vägen när han själv vill' : 'Sigge har ingen brådska, så bilen får vänta'
      if (v.gor === 'hälsar') return 'Sigge och den andra katten hälsar på varandra'
      if (gar(v)) return regi.falt.gata(v.x, v.z) < 0 ? 'Sigge går över gatan' : 'Sigge är ute på en runda'
      if (v.gor === 'vagen') return v.ror.hallning === 'tvatta' ? 'Sigge tvättar sig mitt på vägen' : v.ror.hallning === 'ligg' ? 'Sigge har lagt sig mitt på vägen' : 'Sigge har satt sig mitt på vägen'
      if (v.gor.startsWith('hos')) return `Sigge hälsar på ${v.gor}`
      return 'Sigge är hemma på 12'
    },
    intresse() { const v = regi.sigge; return v.inne ? iFonster(v) : v.gor === 'springer hem' ? 1 : v.gor === 'bil' ? 1 : v.gor === 'hälsar' ? 0.8 : v.gor === 'vagen' ? (regi.bilar.some((b) => b.igang && v.avst(b) < 45) ? 0.85 : 0.6) : gar(v) ? 0.5 : 0.3 }
  })
  till(vegas, {
    id: 'vegas', namn: 'Vegas', plats: P.vegas, hojd: 0.4, finns: () => regi.vegas.syns, utat: utat(() => regi.vegas),
    gor() {
      const v = regi.vegas, g = v.gor
      if (v.inne) return iFonstret(v, 'Vegas')
      if (g.startsWith('till ')) { const nr = g.slice(5); return gar(v) && v.ror.fart > 2.5 ? `Vegas springer över till ${nr}:an` : `Vegas kollar läget på ${nr}:an` }
      return g === 'blåst' ? 'Vegas fick luften från lövblåsen på sig' : g.endsWith('klipparen') ? (gar(v) ? 'Vegas går undan för gräsklipparen' : 'Vegas tittar på gräsklipparen') : g === 'rundan' ? 'Vegas går ett varv runt 66:an' : g === 'hem' ? 'Vegas skyndar sig hem igen' : g === 'häcken' ? 'Vegas har hört hjullastaren' : g === 'fika' ? 'Vegas håller Johnny sällskap vid kaffet' : g === 'stirrar' ? 'Vegas har fått syn på något' : g === 'åskådare' ? 'Vegas tittar på loppet' : 'Vegas vaktar 66:an'
    },
    intresse() { const g = regi.vegas.gor; return regi.vegas.inne ? iFonster(regi.vegas) + 0.03 : g.startsWith('till ') ? 0.7 : g === 'häcken' || g === 'stirrar' ? 0.8 : g === 'fika' ? 0.75 : g === 'rundan' || g === 'hem' ? 0.55 : 0.35 }
  })
  till(katt12, {
    id: 'katt12', namn: 'Katten på 12', plats: P.katt12, hojd: 0.36, finns: () => regi.katt12.syns, utat: utat(() => regi.katt12),
    gor() {
      const v = regi.katt12, h = v.ror.hallning
      if (v.inne) return iFonstret(v, 'Katten på 12')
      if (v.gor === 'hälsar') return 'Katterna på 12 hälsar på varandra'
      if (v.gor === 'blåst') return 'Katten på 12 fick luften från lövblåsen på sig'
      if (v.gor.endsWith('klipparen')) return gar(v) ? 'Katten på 12 går undan för gräsklipparen' : 'Katten på 12 tittar på gräsklipparen'
      if (v.snurr) return 'Katten på 12 jagar sin egen svans'
      if (gar(v)) return h === 'smyg' ? 'Katten på 12 smyger längs huset' : h === 'spring' ? 'Katten på 12 jagar något' : 'Katten på 12 går en sväng på tomten'
      return h === 'ligg' ? 'Katten på 12 ligger och vilar' : h === 'tvatta' ? 'Katten på 12 tvättar sig' : 'Katten på 12 håller koll på tomten'
    },
    intresse() { const v = regi.katt12; return v.inne ? iFonster(v) - 0.02 : v.gor === 'hälsar' ? 0.75 : v.gor.endsWith('klipparen') ? 0.5 : v.snurr || v.ror.hallning === 'spring' ? 0.7 : v.ror.hallning === 'smyg' ? 0.5 : v.ror.hallning === 'ligg' ? 0.17 : 0.28 }
  })
  const bustext = (v: Varelse | null) => {
    const b = bus(v), r = b && (b.sort === 'rad' ? 'smällarna' : b.sort === 'snopuff' ? 'smällaren' : 'raketen')
    if (!v || (!b && v.gor !== 'firar' && v.gor !== 'räknar ner')) return null
    if (!b) return v.gor === 'firar' ? 'Nissarna firar det nya året' : 'Nissarna räknar ner till tolv'
    if (v === b.offer && b.fas !== 'jubel') return 'En nisse anar inget'
    return ({ smyger: `En nisse smyger fram med ${r}`, 'spanar runt': 'En nisse ser efter att ingen kommer', 'lägger smällare': 'En nisse lägger smällare på rad', 'tänder': `En nisse tänder ${r}`, 'springer undan': 'En nisse springer och gömmer sig', 'håller för öronen': 'En nisse håller för öronen', 'skuttar undan': 'En nisse skuttar undan för smällarna', 'tittar efter raketen': b.bana ? 'Oj, den for åt fel håll' : 'En nisse tittar efter raketen', jublar: 'En nisse hoppar av glädje', 'skakar av sig': 'En nisse skakar av sig snön', 'väntar på smällen': 'En nisse väntar på smällen' })[v.gor] ?? 'Nissarna har något på gång'
  }
  let nisse: Varelse | null = null, hos = 0 // så långt siktpunkten har gått från hjullastaren till han som kliver ur den
  const sist = { x: 0, y: 0, z: 0 }
  const uppe = { x: 0, y: 0, z: 0 }, upp = [0, 0] // så långt in mot väggen och upp siktpunkten har följt med en nisse i ett fönster
  till(flock, {
    id: 'nisse', namn: 'En nisse', plats: P.nisse, hojd: 0.75, finns: () => jul() && !!nisse?.syns,
    gor: () => bustext(nisse) ?? ({ springer: 'En nisse springer till nästa hus', spanar: 'En nisse kikar in och ser om barnen är snälla', siktar: 'En nisse spanar in ett fönster', 'hänger': 'En nisse hänger i fönsterblecket och kikar in', 'tittar på': 'En nisse hejar på en kompis i fönstret', antecknar: 'En nisse antecknar i sin bok', vinkar: 'En nisse vinkar till en annan', 'gömmer sig': 'En nisse gömmer sig', 'åskådare': 'En nisse tittar på loppet' })[nisse?.gor ?? ''] ?? 'En nisse väntar på de andra',
    // Språnget är det roligaste. Har den redan hängt ett tag är det mesta över när kameran kommer fram
    intresse: () => { const h = nisse?.hang; return nisse && regi.nyar?.mitti(nisse) ? 0.95 : nisse?.gor === 'firar' || nisse?.gor === 'räknar ner' ? 0.85 : h?.igang ? (h.fas < HOPPAR ? 0.95 : h.fas === HANGER && h.langd - h.t > 4 ? 0.8 : 0.6) : ({ springer: 0.6, spanar: 0.6, siktar: 0.95, 'tittar på': 0.7, antecknar: 0.65, vinkar: 0.7, 'gömmer sig': 0.75 })[nisse?.gor ?? ''] ?? 0.4 },
    upptagen: () => !!nisse?.hang?.igang || (!!nisse && !!regi.nyar?.mitti(nisse)),
    buset: () => bus(nisse),
    vidFonster() { const w = nisse && regi.fonstret(nisse); if (!w) return null; uppe.x = w.x + Math.sin(w.yaw) * 0.37; uppe.y = w.hang!.y; uppe.z = w.z + Math.cos(w.yaw) * 0.37; return uppe }
  })
  till(tomte, { id: 'tomte', namn: 'Tomten', plats: tomte?.plats ?? punkt(), hojd: 3, finns: () => jul() && !nyar && !vinter && !!tomte?.plats.flyger, gor: () => 'Tomten flyger över gatan och kollar läget', intresse: () => 1 })
  till(skottare, {
    id: 'skottare', get namn() { return jul() ? 'Skottaren på 7' : 'Lövblåsaren på 7' }, plats: P.skottare, hojd: 1.8, finns: () => regi.skottare.syns,
    gor() {
      if (!jul()) { const g = regi.skottare.gor; return g === 'taket' ? 'Han på 7 blåser löv från taket' : g === 'stegen' && regi.skottare.y !== null ? 'Han på 7 klättrar på stegen' : g === 'pustar' ? 'Han på 7 pustar ut en stund' : `Han på 7 blåser löv på ${({ 'gången': 'gången', 'gräsmattan': 'gräsmattan', baksidan: 'baksidan' } as Record<string, string>)[g] ?? 'uppfarten'}` }
      if (regi.skottare.paus > regi.tid) return 'Han på 7 har stannat upp och tittar på raketerna'; const g = regi.skottare.gor, u = gar(regi.skottare) && regi.skottare.gang === 'spring'; return g === 'taket' ? 'Han på 7 skottar taket' : g === 'stegen' && regi.skottare.y !== null ? 'Han på 7 klättrar på stegen' : u ? 'Han på 7 springer med skyffeln' : g === 'pustar' ? 'Han på 7 pustar ut en stund' : `Han på 7 skottar ${g === 'gången' || g === 'gräsmattan' ? g : 'uppfarten'}`
    },
    intresse: () => (regi.skottare.gor === 'taket' ? 0.75 : regi.skottare.gor === 'stegen' ? 0.7 : 0.45)
  })
  till(barn, {
    id: 'klippare', namn: 'Gräsklipparen på 12', plats: P.klippare, hojd: 1.1, finns: () => regi.klippare.syns,
    gor() {
      const g = ({ 'vänder': 'vänder', vinkar: 'vinkar', stolt: 'ser sig om över raderna', sitter: 'tar en paus i gräset', fast: 'har kört fast i en tuva', jublar: 'är klar och jublar', springer: 'springer ett segervarv', 'väntar': 'väntar på en katt', ga: 'går en sväng på gräset', loppet: 'tittar på loppet' } as Record<string, string>)[regi.klippare.gor]
      return g ? `Gräsklipparen på 12 ${g}` : 'Gräset framför 12 blir klippt'
    },
    intresse: () => ({ vinkar: 0.75, jublar: 0.8, springer: 0.8, fast: 0.75, 'väntar': 0.75, sitter: 0.52, stolt: 0.65 } as Record<string, number>)[regi.klippare.gor] ?? 0.5, blickfang: klippmapp?.klippvy(P.klippare, () => regi.bilar, () => regi.klippning.haller)
  })
  till(lastare, {
    id: 'lastare', namn: 'Johnny i hjullastaren', plats: P.lastare, get hojd() { return regi.forare.syns ? 1.9 : 3.7 }, finns: () => regi.lastare.syns,
    gor() {
      const b = regi.lastare, plogar = jul() && (b.k.blad ?? 0) > 0.5
      if (vantar(b)) return 'Johnny väntar på Sigge'
      if (!b.igang && nyar && regi.forare.syns) return smallde(4) ? 'Johnny tittar på raketerna' : 'Johnny tar en kopp kaffe bredvid hjullastaren'
      if (!b.igang) return regi.forare.syns ? 'Johnny tar kaffepaus på 64' : 'Hjullastaren står utanför 64'
      if (regi.lastarenVid64) return !jul() ? 'Johnny ställer sig utanför 64' : b.backar ? 'Johnny backar för ett tag till' : plogar ? 'Johnny plogar uppfarten på 64' : 'Johnny ställer sig utanför 64'
      return plogar && b.x > -112 ? 'Johnny plogar gatan' : 'Johnny är ute och kör'
    },
    intresse() { const b = regi.lastare; return vantar(b) ? 0.95 : b.igang ? (regi.lastarenVid64 ? 0.9 : b.x > -70 ? 0.8 : 0.3) : regi.forare.syns ? (nyar && smallde(3) ? 0.72 : 0.65) : 0.4 }
  })
  till(v70, {
    id: 'v70', namn: 'V70:n på 62', plats: P.v70, hojd: 1.5, finns: () => regi.v70.syns,
    gor() { const b = regi.v70; return vantar(b) ? 'V70:n väntar på Sigge' : !b.igang ? 'V70:n står på uppfarten på 62' : b.backar ? 'V70:n backar ut från 62' : 'V70:n är ute och kör' },
    intresse() { const b = regi.v70; return vantar(b) ? 0.95 : b.igang ? (b.x > -70 ? 0.55 : 0.2) : 0.05 }
  })
  till(cykel, { id: 'ladcykel', namn: 'Lådcykeln', plats: P.ladcykel, hojd: 1.5, finns: () => regi.ladcykel.syns, gor: () => (vantar(regi.ladcykel) ? 'Lådcykeln väntar på Sigge' : regi.ladcykel.igang ? 'Lådcykeln tar en runda på gatan' : 'Lådcykeln står på 62'), intresse: () => (regi.ladcykel.igang ? 0.6 : 0.05) })

  /** Den hare och det rådjur som kameran får följa: helst en som det händer något kring och som är nära husen. Byts aldrig medan någon tittar på den. */
  const foljda: Record<'hare' | 'radjur', { v: Vild | null; t: number }> = { hare: { v: null, t: 0 }, radjur: { v: null, t: 0 } }
  const nara = (v: Vild | null) => !!v && !!viltmapp?.iOmradet(v.x, v.z)
  const valjVild = (id: 'hare' | 'radjur', dt: number) => {
    const q = foljda[id], l: readonly Vild[] = !vilt ? [] : id === 'hare' ? vilt.harar : vilt.radjur
    q.t -= dt
    if (!q.v || !q.v.syns || !l.includes(q.v) || (regi.foljs !== id && q.t < 0)) {
      let b = -9; q.v = null; q.t = 3
      for (const v of l) if (v.syns) { const k = v.intresse + (nara(v) ? 0.6 : 0); if (k > b) { b = k; q.v = v } }
    }
    if (q.v) pa(P[id], q.v, mark(q.v.x, q.v.z) + (id === 'hare' ? 0.2 : 0.7))
  }
  for (const [id, namn, vem, f, hojd] of [['hare', 'En hare', 'Haren', harar, 0.42], ['radjur', 'Ett rådjur', 'Rådjuret', radjur, 1.08]] as const) till(f.length, {
    id, namn, plats: P[id], hojd, finns: () => !!foljda[id].v?.syns, gor: () => `${vem} ${foljda[id].v?.gor ?? 'är här någonstans'}`,
    intresse: () => (foljda[id].v?.intresse ?? 0) * (nara(foljda[id].v) ? 1 : 0.35)
  })

  // Nyår: himlen går att titta på, och grannarna är ute på gräset. De byggs första gången det behövs
  const himlen = skapaHimlen(() => nyar)
  foljbara.push(himlen)
  const byggFirare = async () => {
    if (firare) return
    const f = await import('./firare').then((m) => m.skapaFirare(ctx)).catch(ned('grannarna på gräset'))
    if (!f) return
    if (kastad || firare) return f.kasta()
    firare = f
    f.grupp.visible = nyar && !triangeln
    grupp.add(f.grupp)
    foljbara.splice(foljbara.indexOf(himlen), 0, { ...f.foljbar, get plats() { return f.foljbar.plats }, get hojd() { return f.foljbar.hojd }, finns: () => nyar && !triangeln && f.foljbar.finns() })
    f.borja()
    if (lopp) f.lopp(true)
  }
  /** Raketerna och smällarna som nissarna bär på, och det som får katterna på 12 att synas i fönstret. Ger det nya, så att världen bygger shaders i förväg. */
  const byggBus = async (): Promise<Object3D[]> => {
    busmapp ??= await import('./nyar').catch(ned('nyårsregin'))
    const nya: Object3D[] = []
    for (const f of [sigge, katt12] as (Djur | null)[]) if (f) { const o = f.iRutan(); if (!o.userData.klar) { o.userData.klar = true; nya.push(o) } }
    if (!lucka && sigge) {
      const l = await import('./djur/lucka').catch(ned('kattluckan'))
      if (l && !lucka && !kastad) { lucka = l.skapaLucka(); lucka.grupp.visible = false; grupp.add(lucka.grupp); nya.push(lucka.grupp) }
    }
    if (!prylar && flock) {
      const P = await import('./nissar/prylar').catch(ned('nissarnas raketer'))
      if (P && flock && !prylar && !kastad) { const f = flock as Nissflock; prylar = new P.Prylar(kval, f.material, busmapp?.ANTAL ?? 20); grupp.add(...prylar.objekt); nya.push(...prylar.objekt) }
    }
    return nya
  }
  if (nyar) await Promise.all([byggFirare(), byggBus()])

  // --- Lägesbyte och varje bild ------------------------------------------------------------------------------------------------------------
  const vem = new Vector3(), oga = { x: 0, y: 0, z: 0, sx: 0, sz: 0 }
  /** En regi per läge: att räkna fältet tar en tiondels sekund, så den som växlar fram och tillbaka får den gamla. */
  const regier = new Map<string, Regi>(), vilken = () => (lage === 'jul' && nyar ? 'nyar' : lage === 'jul' && vinter ? 'vinter' : lage)
  regier.set(vilken(), regi)
  let redo = false, oklippt = true, bygge = 0
  /** Läser hur djup snön är och släpper fram figurerna. Kan inte göras förrän delen ligger i världen, bredvid marken. */
  function las() {
    let rot: Object3D = grupp
    while (rot.parent) rot = rot.parent
    if (rot === grupp) return
    lasSnodjup(jul() ? rot : null)
    redo = grupp.visible = true
    if (tomte) tomte.grupp.visible = jul() && !nyar && !vinter // han har åkt hem
    if (stege) { stege.visible = true; stege.position.y = mark(stege.position.x, stege.position.z) - (jul() ? 0.05 : 0.02) }
  }
  /** Lyser någon bil på den? Samma kägla som ljuspölen på vägen (fordon/material.ts). */
  const belys = ({ v, f }: Gangare<Gar>) => {
    let bast = 0, x = 0, z = 0
    if (uNatt.value > 0.05) for (const b of regi.bilar) {
      if (!b.syns || b.k.ljus < 0.05) continue
      // Lastarens strålkastare följer framvagnen, från midjan
      const a = b.led ? b.yaw + b.k.styr : b.yaw, m = b.led ? b.led - b.bakaxel : 0, S = Math.sin(a), C = Math.cos(a), dx = v.x - b.x - Math.sin(b.yaw) * m, dz = v.z - b.z - Math.cos(b.yaw) * m, l = dx * S + dz * C + m - b.matt.langd / 2, t = Math.abs(dx * C - dz * S)
      if (l < 0.1 || l > 16 || t > 6) continue
      const s = b.k.ljus * MathUtils.smoothstep(l, 0, 1.5) * Math.exp(l * -0.11) * (1 - MathUtils.smoothstep(t, 0.9 + l * 0.2, 1.4 + l * 0.34)) * (1 - MathUtils.smoothstep(l, 9, 16))
      if (s > bast) { bast = s; x = -S; z = -C }
    }
    f.lys!(bast * uNatt.value, x, 0.2, z)
  }
  /** I fönstret lyser ljusstaken på 12 och lampan på 66 på katten, och en smäll ute lyser upp ansiktet en kort stund. */
  const iRummet = ({ v, f }: Gangare) => {
    const s = regi.nyar?.small, t = s ? tabla.tid - s.tid : 9, blixt = s ? s.styrka * MathUtils.smoothstep(t, 0, 0.12) * Math.exp(-Math.max(0, t - 0.12) * 2.4) : 0, { yaw } = v, ljus = v === regi.vegas ? 0.04 : 0.3
    f.lys!((ljus + blixt * 0.75) * uNatt.value, Math.sin(yaw), 0.45, Math.cos(yaw))
  }
  const buller = { x: 0, z: 0 }, omgivning: Omgivning & { buller: { x: number; z: number } | null } = { alla: [], bilar: [], buller: null, kamera: { x: 0, y: 0, z: 0, foljd: false } }
  /** Viltet och fåglarna får veta vad som händer runt om. */
  function slappFram(dt: number, tid: number) {
    const O = omgivning, K = O.kamera, b = regi.blas.styrka > 0.1 ? regi.blas : regi.klippning.syns && regi.klippning.gar > 0.3 ? regi.klippning : null
    O.alla = regi.alla; O.bilar = regi.bilar; O.buller = b && buller
    if (b) { buller.x = b.x; buller.z = b.z }
    K.x = oga.x; K.y = oga.y; K.z = oga.z; K.foljd = regi.foljs === 'hare' || regi.foljs === 'radjur'
    if (vilt) try { vilt.stega(dt, O) } catch (e) { utanVilt(e) }
    if (faglar?.grupp.visible) slappFaglar((f) => f.uppdatera(dt, tid, O))
  }
  let nastaTomte = 0
  function rita(dt: number, tid: number, k: Vector3) {
    for (const g of gangare) {
      const { v } = g, sate = v === regi.forare && regi.sitter.lastare ? lastare?.sate : v === regi.cyklist && regi.sitter.ladcykel ? cykel?.sate : null
      if (sate) { const c = v === regi.forare, b = c ? regi.lastare : regi.ladcykel; g.avstand = Math.hypot(k.x - b.x, k.y - hojd(b.x, b.z), k.z - b.z); KORD.fart = CYKLAD.fart = b.k.fart; KORD.blick[0] = CYKLAD.blick[0] = b.stoppadAv === regi.sigge ? 0 : MathUtils.clamp(b.k.styr * 0.7, -0.5, 0.5); g.stall(dt, k, grupp, sate, c ? KORD : CYKLAD) } else g.stall(dt, k, grupp, null, KORD)
      if (g.f.lys && g.f.grupp.visible) (v.inne ? iRummet : belys)(g)
    }
    if (regi.nyar) { (sigge as Djur | null)?.fonster(regi.sigge.inne?.ruta ?? null); (katt12 as Djur | null)?.fonster(regi.katt12.inne?.ruta ?? null) }
    if (lucka && (lucka.grupp.visible = !!regi.nyar && Math.hypot(k.x - lucka.grupp.position.x, k.z - lucka.grupp.position.z) < sDjur * 0.6)) {
      const s = regi.sigge, p = lucka.grupp.position, a = lucka.grupp.rotation.y, d = (s.x - p.x) * Math.sin(a) + (s.z - p.z) * Math.cos(a)
      lucka.stega(dt, s.syns && !s.inne && Math.hypot(s.x - p.x, s.z - p.z) < 0.7 ? (0.24 - d) / 0.6 : null)
    }
    for (const g of vilda) { g.stall(dt, k, grupp, null, g.v.ror); if (g.f.lys && g.f.grupp.visible) belys(g) }
    valjVild('hare', dt); valjVild('radjur', dt)
    for (const w of vagnar) w.stall(dt, k)
    lov?.uppdatera(dt, regi.blas, k)
    { const q = regi.klippning; klippare?.uppdatera(dt, q, Math.hypot(k.x - q.x, k.y - q.y, k.z - q.z)); if ((uSno.value as number) > 0.5) oklippt = true; else if (oklippt && klippgras) { oklippt = false; klippgras.uppdatera(0, q, k, regi.klippregi?.klippt) } klippgras?.uppdatera(dt, q, k) }
    if (takfalt && (takfalt.visible = jul() && Math.hypot(k.x - takfalt.position.x, k.z - takfalt.position.z) < sFolk + 20)) regi.takfalt.forEach((f, i) => takfalt.visa(i, f.u, MathUtils.smoothstep(regi.tid - f.nar, SNOAT * 0.35, SNOAT)))
    if (stege) stege.visible = Math.hypot(k.x - stege.position.x, k.z - stege.position.z) < (kval === 'lag' ? 45 : sFolk + 30)
    for (const w of besoksvagnar) { const j = w.sort; if (w.b.sort === j && w.b.syns) w.stall(dt, k); else if (!regi.besok.some((b) => b.syns && b.sort === j)) w.gom() }
    for (const [i, g] of korande) grannar!.sattUte(g, regi.besok.some((b) => b.syns && b.sort === i))
    // Finns ingen nisse inom synhåll ritas inget av dem, inte ens skenet på snön
    let nagon = false
    if (flock && jul()) for (const v of regi.nissar) if (v.syns && Math.abs(v.x - k.x) < NISSE[kval] && Math.abs(v.z - k.z) < NISSE[kval]) { nagon = true; break }
    if (flock) flock.grupp.visible = nagon
    if (flock && jul()) {
      if (nagon) for (let i = 0; i < regi.nissar.length; i++) { const v = regi.nissar[i]; flock.satt(i, v.x, mark(v.x, v.z), v.z, v.yaw, v.ror, v.syns) }
      if (nagon) flock.uppdatera(dt, tid)
      if (prylar) { if (nagon && regi.nyar) prylar.uppdatera(dt, regi.nyar.prylar, flock.nissar, k); else prylar.gom() }
      const forra = nisse, h = (nisse = regi.foljdNisse())?.hang, a = nisse === forra ? 1 - Math.exp(-dt * 6) : 1
      // Siktpunkten följer med upp i fönstret, mjukt
      if (h) { upp[0] += (h.f - upp[0]) * a; upp[1] += (h.y - upp[1]) * a }
      if (nisse) { pa(P.nisse, nisse, mark(nisse.x, nisse.z) + 0.38 + upp[1]); P.nisse.x += Math.sin(nisse.yaw) * upp[0]; P.nisse.z += Math.cos(nisse.yaw) * upp[0] }
    }
    if (tomte && jul() && !nyar && !vinter) tomte.uppdatera(dt, tid, k, regi.foljs === 'tomte')
    const yta = (v: Varelse) => v.y ?? under(v.x, v.z)
    pa(P.sigge, regi.sigge, yta(regi.sigge) + 0.2); pa(P.katt12, regi.katt12, yta(regi.katt12) + 0.18); pa(P.vegas, regi.vegas, yta(regi.vegas) + 0.2); pa(P.skottare, regi.skottare, yta(regi.skottare) + 0.95); pa(P.klippare, regi.klippare, yta(regi.klippare) + 0.6)
    // Under kaffepausen följer man honom som kör hjullastaren, inte den tomma hytten
    {
      const a = regi.lastare, o = regi.forare, m = P.lastare
      pa(m, a, mark(a.x, a.z) + 1.6)
      if (!a.syns) hos = 0; else hos += MathUtils.clamp((o.syns ? 1 : 0) - hos, -dt / 1.6, dt / 1.6)
      if (o.syns) { sist.x = o.x; sist.y = yta(o) + 1; sist.z = o.z }
      const u = MathUtils.smootherstep(hos, 0, 1)
      m.x += (sist.x - m.x) * u; m.y += (sist.y - m.y) * u; m.z += (sist.z - m.z) * u
    }
    pa(P.v70, regi.v70, mark(regi.v70.x, regi.v70.z) + 0.7); pa(P.ladcykel, regi.ladcykel, mark(regi.ladcykel.x, regi.ladcykel.z) + 0.8)
  }
  // Första bilden ritas av världen innan klockan går: ställ dem på plats redan nu, så att allt som syns får sina shaders i förväg
  rita(1 / 60, 0, vem.set(-40, 6, 20))

  /** Byter regi. Marken byts samtidigt, och fältet tar en tiondels sekund att räkna, så det görs när bytet har ritats. */
  const byt = () => {
    redo = false; grupp.visible = false
    const nr = ++bygge
    setTimeout(() => {
      if (kastad || nr !== bygge) return
      const { foljs } = regi, fanns = regier.get(vilken()), gammal = fanns && (!nyar || fanns.nyar || !busmapp) ? fanns : undefined // gick nyårsregin inte att hämta sist görs ett nytt försök
      if (gammal) { regi = gammal; if (regi.lopp) regi.sattLopp(false); else regi.borja() } else regier.set(vilken(), (regi = nyRegi()))
      if (!regi.nyar) { (sigge as Djur | null)?.fonster(null); (katt12 as Djur | null)?.fonster(null); prylar?.gom() }
      regi.foljs = foljs // den man följde sist i det här läget är kanske inte den man följer nu
      knyt(); if (lopp) { regi.sattLopp(true); vilt?.lopp(true); slappFaglar((f) => f.lopp(true)) } las()
    }, 60)
  }

  return {
    grupp, foljbara, tomte,
    async forbered() { for (const f of figurer) if ('forbered' in f) await f.forbered?.(); await andrum(); await faglar?.forbered() },
    async forberedNyar() { const fanns = !!firare, nya = await byggBus(); await byggFirare(); return firare && !fanns ? [firare.grupp, ...nya] : nya },
    sattNyar(pa) { if (nyar === pa) return; nyar = pa; if (firare) { firare.grupp.visible = pa && !triangeln; if (pa) firare.borja() } byt() },
    sattVinter(pa) { if (vinter === pa) return; vinter = pa; byt() },
    lopp(pagar, korridor = null, o) {
      // En annan bana: alla går hem och söker sig nya platser vid sidan av den
      if (pagar && lopp && korridor !== banans) { regi.sattLopp(false); vilt?.lopp(false) }
      sattKorridor((banans = pagar ? korridor : null))
      // Är triangeln spelets göms festen på gräset med bord, eld och snö. Efteråt börjar den om, så att den slipper räkna ikapp tiden
      const slappt = triangeln && !(pagar && o?.triangeln)
      triangeln = pagar && !!o?.triangeln
      lopp = pagar; firare?.lopp(pagar)
      if (firare) { firare.grupp.visible = nyar && !triangeln; if (slappt && nyar) firare.borja() }
      regi.sattLopp(pagar); vilt?.lopp(pagar); slappFaglar((f) => f.lopp(pagar)); if (pagar) grannar?.allaHem()
    },
    foljer(id) { regi.foljs = id },
    sattLage(nytt) {
      if (nytt === lage) return
      lage = nytt; byt()
    },
    uppdatera(dt, tid, kamera: Camera) {
      if (!redo) { if (!bygge) las(); if (!redo) return }
      const e = kamera.matrixWorld.elements
      vem.set(e[12], e[13], e[14])
      oga.x = e[12]; oga.y = e[13]; oga.z = e[14]; oga.sx = -e[8]; oga.sz = -e[10]
      regi.stega(dt, oga)
      ytterdorr.oppen = regi.kaffe?.dorr ?? 0
      slappFram(dt, tid)
      // Den som åker runt i området ska få se tomten, och inte bara ha tur
      if (tomte && jul() && !nyar && !vinter && !lopp && regi.aker.t > 12 && tid > nastaTomte) { nastaTomte = tid + 100; tomte.kom() }
      rita(Math.min(dt, 0.25), tid, vem)
      if (nyar) { himlen.uppdatera(dt); if (!triangeln) firare?.uppdatera(dt, tid, vem) }
    },
    kasta() {
      kastad = true; ytterdorr.oppen = 0
      if (banans) sattKorridor(null)
      grannar?.allaHem()
      for (const f of figurer) f.kasta()
      firare?.kasta(); prylar?.kasta(); lucka?.kasta(); lov?.kasta(); faglar?.kasta(); klippare?.kasta(); klippgras?.kasta(); flock?.kasta(); tomte?.kasta(); stege?.kasta(); takfalt?.kasta()
      flock = tomte = null
      grupp.removeFromParent()
    }
  }
}
