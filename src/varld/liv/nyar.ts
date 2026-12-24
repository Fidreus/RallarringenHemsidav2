/**
 * Nyår på gatan, ovanpå den vanliga regin (regi.ts): nissarna busar med raketer och smällare, katterna är inne och tittar ut, Sigge springer hem vid första smällen,
 * Johnny har ställt hjullastaren och dricker kaffe, och nästan ingen kör. Vid tolvslaget stannar alla upp. Ren räkning utan three (verktyg/livprov.mjs nyar).
 * Läses in först när nyår visas. Allt som smäller går genom tablån (nyar/tabla.ts). Grannarnas plats på gräset är deras: dit går ingen härifrån.
 */
import { hojd } from '../gata/hojd'
import type { Stolpe } from '../gata/vaggar'
import { AVFYRNING, FEST } from '../nyar/platser'
import { FARG, lage, type Tabla } from '../nyar/tabla'
import type { Slag, Small, V3 } from '../nyar/typer'
import { slump } from '../slump'
import { DORR12, KATT12FONSTER, SIGGEFONSTER, VEGASFONSTER, type Kattfonster } from './djur/fonster'
import { Busmark, GANGBREDD, GANGEN, LEK, mark, pryl, PRYLAR, RAD, RAKET, SMALLARE, type Bana, type Bussort, type Fredad, type Pryl } from './nissar/bus'
import { HANGER } from './nissar/hang'
import type { Inre, Lag, Manus, Punkt, Regi, Varelse } from './regi'
import { klamp, langd, mot, ur12, UTE12, vinkel } from './vagar'

type Slump = () => number
const TVA = Math.PI * 2, UTE66 = 1.647
const val = <T>(r: Slump, l: readonly T[]): T => l[Math.min(l.length - 1, Math.floor(r() * l.length))]
const mellan = (r: Slump, a: number, b: number) => a + (b - a) * r()

/** Så många raketer och smällare kan synas på en gång. */
export const ANTAL = PRYLAR
/** Hinder i fältet: hit går varken nissar, djur eller Johnny. Vägen dit grannen går för att tända hör till: han väjer inte för någon. */
export const GILLET: Stolpe[] = [...[FEST, AVFYRNING].map(({ x, z, r }) => ({ x, z, r, slag: 'annat' as const })), ...GANGEN.map(({ x, z }) => ({ x, z, r: GANGBREDD, slag: 'lykta' as const }))] // en lykta gömmer sig ingen bakom

/** På väg dit, sätter ner den, tänder, stubinen brinner, den far iväg (eller smattrar), och så jublet. */
export type Fas = 'dit' | 'satter' | 'tander' | 'stubin' | 'flyger' | 'jubel' | 'avbrutet'
export interface Bus {
  sort: Bussort; lag: Lag
  /** Den som tänder, och den som inget anar när drivan bredvid smäller. */
  vem: Varelse; offer: Varelse | null
  /** Där den ställs, och där den som tänder står medan den gör det. */
  x: number; z: number; sta: Punkt
  /** Dit högerhanden sträcker sig: raketens pinne, och sedan stubinen. */
  hand: [number, number, number]
  fas: Fas; t: number; nar: number
  /** Sekunder som stubinen brinner. */
  stubin: number; extra: number
  prylar: Pryl[]
  undan: Map<Varelse, Punkt>
  /** Åt vilket håll raden ligger, eller raketen välter. */
  rikt: number
  bana: Bana | null; rak: boolean
  /** Dit alla tittar: raketen, och sedan smällen. */
  syn: { x: number; y: number; z: number }
}
/** Så nära får den som väntar stå, och så långt bort springer den som längst. */
const UNDAN: Record<Bussort, [number, number]> = { raket: [4.2, 7], hjarta: [4.2, 6.5], sned: [4.6, 7.5], rad: [3.8, 6.5], snopuff: [3.6, 6] }
/** Så långt från raketen sitter den som tänder på huk. */
const NARA = 0.37
const RAKETER: readonly Slag[] = ['pion', 'krysantemum', 'palm', 'ring', 'knaster', 'pion']
const RAKETFARG: readonly [V3, V3][] = [[FARG.rod, FARG.guld], [FARG.bla, FARG.silver], [FARG.gron, FARG.vit], [FARG.lila, FARG.guld], [FARG.guld, FARG.rod], [FARG.turkos, FARG.rosa]]

const vaglangd = (w: Float32Array, x: number, z: number) => { let l = 0; for (let i = 0; i < w.length; i += 2) { l += langd(w[i] - x, w[i + 1] - z); x = w[i]; z = w[i + 1] } return l }

export class Nyarsregi {
  /** Det som pågår, högst två åt gången. */
  readonly bus: Bus[] = []
  /** Raketerna och smällarna, för den som ritar. */
  readonly prylar: Pryl[] = Array.from({ length: PRYLAR }, pryl)
  readonly mark: Busmark
  /** Den senaste smällen på himlen, dit katter och folk tittar. */
  small: Small | null = null
  #r = slump(3112)
  #lek: Bussort[] = [...LEK]
  #nasta = 0
  #plan: { b: Bus; langt: number } | null = null //  det som ska börja så snart vägen dit är räknad
  #omvag: { lag: Lag; x: number; z: number; till: number }[] = [] //  platser som såg nära ut men låg en lång väg bort: utan minnet väljs samma trädgård gång på gång
  #letar: { varv: Generator<void, boolean, void>; bara: Lag | null } | null = null //  en plats söks, några försök per bild så att ingen bild blir lång
  #sist = 0 //  när det senast gick iväg något
  #foljt: Lag | null = null //  laget som kameran följer, och när det senast busade
  #egen = 0
  #forsok = 0
  #extra = 0
  #hort = 0 //  tablåns tid när någon lyssnade senast. Numren duger inte: en raket med lång väg upp smäller efter den som sköts senare
  #dt = 0
  #lopp = false
  #firar = false
  constructor(readonly R: Regi, private I: Inre, readonly T: Tabla) { this.mark = new Busmark(R.falt) }

  /** Är det lugnt så här många sekunder framåt? Då får någon köra, eller gå upp på taket. */
  lugnt(sek: number) { const { kvar } = this.T; return !this.still && (kvar === null || kvar < 0 || kvar > sek) }
  /** Nedräkning och tolvslag: då står alla stilla och tittar upp. */
  get still() { return this.T.skede === 'nedrakning' || this.T.skede === 'tolvslag' }

  /** Ska bilen stå still? Alla gör det vid tolvslaget, och annars den som har en raket farande längs marken framför sig. Den som kör fort bromsar tidigare. */
  haller(b: Punkt & { v: number }) { return this.still || this.bus.some((q) => !!q.bana && (q.fas === 'flyger' || q.fas === 'stubin') && this.#vidBanan(q.bana, b) < 11 + Math.max(0, b.v - 4) * 2) }

  borja() {
    const { R, I, T } = this, { sigge, katt12, vegas } = R, kord = this.#lopp // ett lopp är just slut
    this.#rensa(); this.#nasta = 7; this.#sist = this.#egen = this.#forsok = this.#extra = 0; this.#firar = false; this.small = null; this.#hort = T.tid; this.#r = slump(3112); this.#lek = [...LEK]; this.#lopp = R.lopp
    for (const v of R.nissar) { v.ror.bar = v.ror.sno = undefined; v.stilla = 'sta'; v.gor = '' }
    for (const v of R.alla) v.hoger = v.vantVid = 0 // regins klocka börjar om på noll, och det här är tider på den
    // Sigge sitter kvar på vägen tills det smäller, men efter ett lopp med fyrverkerier är han hemma. De andra två är redan inne
    if (kord) { this.#inne(sigge, SIGGEFONSTER); R.satt(sigge, this.#iFonstret(sigge), 0) } else { sigge.stilla = sigge.ror.hallning = 'sitt'; R.satt(sigge, this.#siggeUte(), 0) }
    this.#inne(katt12, KATT12FONSTER); R.satt(katt12, this.#iFonstret(katt12), 0)
    this.#inne(vegas, VEGASFONSTER); R.satt(vegas, this.#iFonstret(vegas), 0)
    I.trafik([I.lastaren(), I.besokarna()], 150)
  }
  /** Börjar om för den som blev avbruten. Svarar om det var någon som nyåret sköter. */
  omigen(v: Varelse) {
    if (v === this.R.sigge) this.R.satt(v, this.#siggeUte(), 0)
    else if (v.hang) this.#hem(v)
    else return false
    return true
  }
  /** Den som busar just nu, för kameran. */
  busar(): Varelse | null {
    let bast: Bus | null = null
    for (const b of this.bus) if (this.#pagar(b) && (!bast || b.nar > bast.nar)) bast = b
    return bast && (bast.fas === 'jubel' && bast.offer ? bast.offer : bast.vem)
  }
  /** Laget som kameran följer ska strax busa: då hoppar ingen upp i ett nytt fönster, annars hänger det alltid någon där och de blir aldrig samlade. */
  samlas(l: Lag) { return l === this.#foljt && this.#brattom(l) }
  /** Är just den mitt i något som man vill se slutet på? */
  mitti(v: Varelse) { return this.bus.some((b) => v.bus === b && this.#pagar(b)) }
  busMed(v: Varelse) { return this.bus.find((b) => v.bus === b) ?? null }
  #pagar(b: Bus) { return b.fas !== 'avbrutet' && (b.fas !== 'jubel' || b.t < 2.4) }

  stega(dt: number) {
    const { R, T, I } = this
    this.#dt = dt
    if (R.lopp !== this.#lopp) { this.#lopp = R.lopp; this.#rensa(); this.#nasta = R.tid + 12 }
    this.#lyssna()
    if (this.still) {
      const s = R.skottare
      if (s.syns && !s.fard) this.#stanna(s, 0.5)
      if (!this.#firar) { this.#firar = true; if (!R.lopp) for (const v of R.nissar) if (!v.bus && v.vikt < 2) R.satt(v, this.#tolvslaget(v), 1) }
    } else this.#firar = false
    for (let i = this.bus.length; i--;) this.#busa(this.bus[i], dt)
    for (const v of R.nissar) if (v.ror.sno) v.ror.sno = Math.max(0, v.ror.sno - dt / (v.ror.hallning === 'skaka' ? 2.6 : 12))
    // Den som följer en nisse ska få se något: är det länge sedan sist samlas just det laget, även den som hänger i ett fönster
    const f = R.foljs === 'nisse' && !R.lopp && !this.still ? (R.lag.find((l) => l.medlemmar.includes(R.foljdNisse()!)) ?? null) : null, egna = !!f && this.bus.some((b) => b.lag === f)
    if (f !== this.#foljt || (egna && !this.bus.some((b) => b.lag === f && b.fas === 'avbrutet'))) { this.#foljt = f; this.#egen = R.tid }
    const dags = !!f && !this.#plan && R.tid - this.#egen > 12 && T.mangd > 0 && this.lugnt(18)
    if (dags) for (const v of f!.medlemmar) if (v.hang?.igang && v.hang.fas === HANGER && v.hang.t > (this.#brattom(f!) ? 0.8 : 2.5)) v.hang.slapp()
    // Drog det ut på tiden får någon annan börja under tiden
    if (R.tid - this.#sist > 25 && this.#nasta > R.tid + 1 && R.tid > this.#extra) { this.#nasta = R.tid; this.#extra = R.tid + 22 }
    if (this.#plan) {
      if (this.#plan.langt < 0) return
      const { b, langt } = this.#plan
      this.#plan = null
      // En stängd trädgård kan göra tio meter till femtio: då väljer de något närmare
      if (langt > (this.#sent(b.lag) ? 58 : this.#brattom(b.lag) && b.lag !== f ? 24 : b.lag === f || langd(b.x - R.kamera.x, b.z - R.kamera.z) < 24 ? 42 : 32) || !this.lugnt(18) || !this.#redo(b.lag) || !this.#borjar(b)) { this.#nasta = R.tid + 0.1; I.notera('bus valt om'); if (langt > 24) { this.#omvag.push({ lag: b.lag, x: b.x, z: b.z, till: R.tid + 40 }); if (this.#omvag.length > 12) this.#omvag.shift() } return }
      this.#nasta = R.tid + mellan(this.#r, 19, 36) / Math.min(1, T.mangd)
      return
    }
    if (this.#letar) {
      const { varv, bara } = this.#letar, sent = bara ? this.#brattom(bara) : R.tid - this.#sist > 20 // var det länge sedan letar den fortare
      for (let n = Math.max(1, Math.round(dt * 60)) * (sent ? 4 : 1); n--;) {
        const s = varv.next()
        if (!s.done) continue
        this.#letar = null
        if (!s.value) { if (bara) this.#forsok = R.tid + 0.3; else this.#nasta = R.tid + (sent ? 0.2 : 0.9) }
        break
      }
      return
    }
    if (dags && this.bus.length < 2 && R.tid > this.#forsok) { this.#letar = { varv: this.#nytt(f), bara: f }; return }
    if (R.tid < this.#nasta || this.bus.length > (f && !egna ? 0 : 1) || T.mangd <= 0 || !this.lugnt(18)) return
    this.#letar = { varv: this.#nytt(), bara: null }
  }

  // --- Smällarna runt om ----------------------------------------------------------------------------------------------------------------
  /** Läser vad som har smällt sedan sist, och de som bryr sig stannar upp. */
  #lyssna() {
    const { R, T, I } = this
    for (const s of T.smallar) {
      if (s.tid <= this.#hort) continue
      if (s.styrka > 0.3) this.small = s
      if (R.sigge.gor === 'vagen' && R.sigge.syns && !R.lopp && R.tid > 2.5 && (s.styrka > 0.3 || R.sigge.avst(s) < 45)) R.satt(R.sigge, this.#siggeHem(s), 2)
      if (s.styrka < 0.3 || this.still) continue
      const k = R.skottare
      if (k.syns && !k.vikt && !k.fard && k.y === null && R.tid > k.omkring && k.slump() < 0.55) { k.omkring = R.tid + 9; this.#stanna(k, mellan(k.slump, 1.6, 3.6)); I.notera('7 tittar upp') }
      for (const v of R.nissar) {
        if (v.vikt || v.fard || v.hang?.igang || !v.framme || R.tid < v.omkring || v.ror.hopp || (v.gor !== 'spanar' && v.gor !== 'antecknar' && v.gor !== 'väntar')) continue
        if (v.slump() < 0.3) { v.omkring = R.tid + 14; this.#stanna(v, mellan(v.slump, 1.4, 3)); I.notera('nisse tittar upp') }
      }
    }
    this.#hort = T.tid
  }
  /** Stannar upp och ser mot den senaste smällen. Manuset väntar så länge. */
  #stanna(v: Varelse, sek: number) {
    const s = this.small, u = v.upp
    if (v.framme && v.slutyaw === null && this.R.tid >= v.paus) v.slutyaw = v.yaw // och vänder sig tillbaka sedan
    v.paus = this.R.tid + sek
    if (s) { u.x = s.x; u.y = s.y; u.z = s.z } else { u.x = AVFYRNING.x; u.y = 40; u.z = AVFYRNING.z }
  }
  /** En bild för den som har stannat upp (regi.ts, #lev). */
  stannarUpp(v: Varelse, dt: number) {
    const r = v.ror, d = vinkel(mot(v.x, v.z, v.upp.x, v.upp.z) - v.yaw), w = Math.abs(d) > 0.8 ? klamp(d * 2.4, -2.6, 2.6) : 0
    v.pausat += dt
    r.fart = Math.max(0, r.fart - v.k.acc * 1.8 * dt)
    r.svang += klamp(w - r.svang, -dt * 20, dt * 20); v.yaw = vinkel(v.yaw + r.svang * dt)
    if (r.fart > 0.01 && v.y === null) this.I.fram(v, dt)
    r.hallning = r.fart > 0.25 ? v.gang : 'sta'
    this.I.blick(v, dt)
  }

  // --- Katterna -------------------------------------------------------------------------------------------------------------------------
  #inne(v: Varelse, f: Kattfonster) { v.stall(f.x, f.z, f.yaw); v.y = f.y; v.rakt = true; v.syns = true; v.inne = f; v.slutyaw = null; v.stilla = v.ror.hallning = 'sitt'; v.gor = 'fönstret' }
  /** På fönsterbänken: följer smällarna med blicken, och tittar på gatan däremellan. */
  *#iFonstret(v: Varelse): Manus {
    const { R, I } = this, r = v.slump, f = v.inne!
    let sett = this.small?.nr ?? 0
    const ny = () => (this.small?.nr ?? 0) !== sett, se = (d: number, y: number, langt = 12) => ({ x: f.x + Math.sin(f.yaw + d) * langt, y: f.y + y, z: f.z + Math.cos(f.yaw + d) * langt })
    v.gor = 'fönstret'
    for (;;) {
      if (ny()) {
        const s = this.small!, d = vinkel(mot(f.x, f.z, s.x, s.z) - f.yaw)
        sett = s.nr
        yield mellan(r, 0.08, 0.35)
        // Smällde det bakom huset ser den bara skenet
        v.gor = 'smällen'; I.notera(`${v.namn} följer en smäll`)
        v.mal = Math.abs(d) < 1.3 ? { x: s.x, y: s.y, z: s.z } : se(Math.sign(d) * 0.7, 6)
        v.stilla = 'spana' // sitter rak, med svansspetsen som slår
        // Smäller det hela tiden, som vid tolvslaget, hinner den ändå följa en i taget
        const slut = R.tid + mellan(r, 1.6, 3.4), minst = R.tid + mellan(r, 0.6, 1.2)
        yield () => R.tid > slut || (R.tid > minst && ny())
        continue
      }
      v.gor = 'fönstret'
      const vad = r(), slut = R.tid + (vad < 0.85 ? mellan(r, 1.8, 5) : mellan(r, 4, 8)), o = this.#utsikt(v, f)
      if (vad < 0.85) { v.stilla = vad < 0.3 ? 'spana' : 'sitt'; v.mal = o ?? se(mellan(r, -0.8, 0.8), mellan(r, -0.8, 2.5)) }
      else { v.stilla = vad < 0.94 ? 'tvatta' : 'ligg'; v.mal = null }
      yield () => R.tid > slut || ny()
    }
  }
  /** Någon som rör sig utanför rutan. */
  #utsikt(v: Varelse, f: Kattfonster) {
    let bast: Varelse | null = null, d = 32
    for (const o of this.R.alla) if (o !== v && o.syns && !o.inne && Math.abs(vinkel(mot(f.x, f.z, o.x, o.z) - f.yaw)) < 1.1) { const l = v.avst(o) * (o.bus ? 0.4 : o.ror.fart > 0.5 ? 0.7 : 1.3); if (l < d) { d = l; bast = o } }
    return bast && v.slump() < 0.75 ? { x: bast.x, y: hojd(bast.x, bast.z) + bast.k.ogon, z: bast.z } : null
  }
  *#siggeUte(): Manus {
    const { R } = this, v = R.sigge, r = v.slump
    v.gor = 'vagen'
    for (;;) yield* R.gor(v, val(r, ['sitt', 'sitt', 'tvatta', 'ligg'] as const), mellan(r, 3, 7), this.I.nyfiken(v))
  }
  /** Rakt hem, in genom luckan i dörren, och strax efteråt upp i fönstret. */
  *#siggeHem(s: Small): Manus {
    const { R, I } = this, v = R.sigge, r = v.slump, [dx, dz] = ur12(DORR12.X, DORR12.ute + 0.12), p = R.falt.plats(dx, dz, 0.3, 2) ?? { x: dx, z: dz }
    v.gor = 'springer hem'; v.stilla = 'spana'; v.mal = { x: s.x, y: s.y, z: s.z }
    I.notera('sigge springer hem')
    yield 0.45
    v.mal = null; v.stilla = 'sta'
    for (let n = 0; n < 6; n++) { yield* R.ga(v, p.x, p.z, 5.4, 'spring', UTE12 + Math.PI); if (v.avst(p) < 0.6) break; yield 0.4 }
    v.slutyaw = UTE12 + Math.PI
    yield 0.35
    const x = v.x, z = v.z, [ix, iz] = ur12(DORR12.X, DORR12.inne)
    let t = 0
    v.rakt = true; v.vag = null; v.stilla = 'ga'; v.slutyaw = mot(x, z, ix, iz)
    v.fard = () => { t += this.#dt / 1.15; const u = klamp(t); v.x = x + (ix - x) * u; v.z = z + (iz - z) * u; v.y = Math.max(hojd(v.x, v.z), DORR12.golv); v.ror.fart = 1; return t >= 1 }
    yield () => !v.fard
    v.syns = false; v.ror.fart = 0
    I.notera('sigge inne')
    yield mellan(r, 1.8, 3)
    // Hoppar upp på bänken
    this.#inne(v, SIGGEFONSTER); v.y = SIGGEFONSTER.y - 0.45
    t = 0
    v.fard = () => { t += this.#dt / 0.42; const u = klamp(t); v.y = SIGGEFONSTER.y - 0.45 * (1 - u) * (1 - u) + 0.05 * Math.sin(u * Math.PI); return t >= 1 }
    yield () => !v.fard
    v.y = SIGGEFONSTER.y
    I.notera('sigge i fönstret')
    R.satt(v, this.#iFonstret(v), 0)
  }

  // --- Johnny ---------------------------------------------------------------------------------------------------------------------------
  /** Kaffe bredvid hjullastaren, med näsan i vädret. När det är lugnt en lång stund framöver kör han en sväng. */
  *johnny(tillbaka: Punkt): Manus {
    const { R, I } = this, o = R.forare, r = o.slump, p = I.hus(64, 21.6, 4.1, 0.42), hem = UTE66 + 0.25, slut = R.tid + mellan(r, 260, 420)
    let sett = 0
    if (o.avst(p) > 0.4) { yield 0.9; yield* R.ga(o, p.x, p.z, 1.35, 'ga', hem) }
    o.gor = 'fika'; o.stilla = 'fika'
    while (R.tid < slut || !this.lugnt(620)) {
      const s = this.small
      if (s && s.nr !== sett && this.T.tid - s.tid < 3) {
        sett = s.nr
        yield mellan(r, 0.1, 0.4)
        const a = mot(o.x, o.z, s.x, s.z), d = vinkel(a - o.yaw)
        if (Math.abs(d) > 0.75) o.slutyaw = o.yaw + d * 0.75
        o.mal = { x: s.x, y: s.y, z: s.z }; I.notera('johnny tittar upp')
        const till = R.tid + mellan(r, 1.8, 3.4)
        yield () => R.tid > till || (R.tid > till - 1 && this.small !== s)
      } else {
        if (Math.abs(vinkel(hem - o.yaw)) > 0.5 && r() < 0.4) o.slutyaw = hem
        o.mal = r() < 0.5 ? { x: o.x + Math.sin(o.yaw) * 30, y: 26, z: o.z + Math.cos(o.yaw) * 30 } : I.nyfiken(o)
        const till = R.tid + mellan(r, 2.5, 6)
        yield () => R.tid > till || (this.small?.nr ?? sett) !== sett
      }
    }
    o.mal = null; o.stilla = 'sta'; o.gor = 'går tillbaka'
    yield 0.6
    yield* R.ga(o, tillbaka.x, tillbaka.z, 1.4, 'ga', R.lastare.yaw - Math.PI / 2)
    for (let n = 0; n < 5 && o.avst(tillbaka) > 0.5; n++) { yield 0.7; yield* R.ga(o, tillbaka.x, tillbaka.z, 1.4) }
    yield 0.8
    o.gor = 'klar'
  }

  // --- Nissarna vid tolvslaget ------------------------------------------------------------------------------------------------------------
  *#tolvslaget(v: Varelse): Manus {
    const { R, T, I } = this, r = v.slump, upp = () => { const s = this.small; return s ? { x: s.x, y: s.y, z: s.z } : { x: AVFYRNING.x, y: 40, z: AVFYRNING.z } }
    v.stilla = 'sta' // höll den för öronen när det började räcker det nu
    yield mellan(r, 0, 1)
    // En bit ut från väggen, så att himlen syns
    let p: Punkt | null = null
    for (let n = 0; n < 24 && !p; n++) { const a = r() * TVA, d = mellan(r, 1.5, 6), x = v.x + Math.sin(a) * d, z = v.z + Math.cos(a) * d; if (R.falt.fritt(x, z) > 0.6 && R.falt.gata(x, z) > 0.8 && this.mark.hus(x, z) > 2 && !I.parkering(x, z) && R.sokare.nar(v.x, v.z, x, z, v.k.vana.r) && ![...I.upptagna.values()].some((q) => langd(q.x - x, q.z - z) < 0.8)) p = { x, z } }
    v.gor = 'räknar ner'
    if (p) { I.upptagna.set(v, p); yield* R.ga(v, p.x, p.z, 2.6, 'spring', mot(p.x, p.z, AVFYRNING.x, AVFYRNING.z)) }
    v.slutyaw = mot(v.x, v.z, AVFYRNING.x, AVFYRNING.z); v.mal = upp()
    if (T.skede === 'nedrakning') { v.stilla = 'sta'; yield () => T.skede !== 'nedrakning' || (T.kvar ?? 0) < 3.4; v.stilla = 'jubla'; yield () => T.skede !== 'nedrakning' }
    if (T.skede === 'tolvslag') {
      I.notera('nisse firar tolvslaget'); v.gor = 'firar'; v.stilla = 'jubla'
      yield mellan(r, 5, 9)
      for (const slut = R.tid + mellan(r, 60, 185); T.skede === 'tolvslag' && R.tid < slut;) {
        const vad = r(), l = R.lag.find((q) => q.medlemmar.includes(v))!, o = l.medlemmar[(l.medlemmar.indexOf(v) + 1) % l.medlemmar.length]
        if (vad < 0.62) yield* R.gor(v, 'sta', mellan(r, 1.6, 3.4), upp())
        else if (vad < 0.85) yield* R.gor(v, 'jubla', mellan(r, 1.6, 3), upp())
        else { const a = v.yaw; v.slutyaw = mot(v.x, v.z, o.x, o.z); yield 0.4; yield* R.gor(v, 'vinka', mellan(r, 1.4, 2.4), { x: o.x, y: hojd(o.x, o.z) + 0.6, z: o.z }); v.slutyaw = a }
      }
    }
    v.mal = null; v.stilla = 'sta'
    this.#hem(v)
  }
  /** Tillbaka till det vanliga: spana i fönster, titta på loppet, eller fira om det är dags för det. */
  #hem(v: Varelse) {
    const { R, I } = this, l = R.lag.find((q) => q.medlemmar.includes(v))!
    v.ror.bar = undefined; v.mal = null; v.stilla = 'sta'
    if (R.lopp) R.satt(v, I.askadare(v), 1)
    else if (this.still) R.satt(v, this.#tolvslaget(v), 1)
    else R.satt(v, I.nissen(l, l.medlemmar.indexOf(v)), 0)
  }

  // --- Buset ----------------------------------------------------------------------------------------------------------------------------
  #redo(l: Lag) { const nu = l === this.#foljt && this.#brattom(l); return l.medlemmar.every((v) => v.syns && !v.bus && v.vikt === (this.R.lopp ? 1 : 0) && !v.fard && !v.hang?.igang && (nu || v.gor !== 'siktar')) }
  /** Väljer ett lag, en sort och en plats. Helst där kameran är, så att någon ser det. */
  *#nytt(bara: Lag | null = null): Generator<void, boolean, void> {
    const { R } = this, k = R.kamera, r = this.#r, sl = langd(k.sx ?? 0, k.sz ?? 0), h = k.y - hojd(k.x, k.z), fram = sl > 0.05 ? klamp(h * 1.3, 8, 60) / sl : 0, sx = k.x + (k.sx ?? 0) * fram, sz = k.z + (k.sz ?? 0) * fram
    const lediga = R.lag.filter((l) => (!bara || l === bara) && l.medlemmar.length > 1 && this.#redo(l))
    if (!lediga.length) return false
    const foljd = R.foljs === 'nisse' ? R.foljdNisse() : null, langt = new Map(lediga.map((l) => [l, foljd && l.medlemmar.includes(foljd) ? -1 : Math.min(...l.medlemmar.map((v) => langd(v.x - sx, v.z - sz)))]))
    // Var femte gång någon helt annanstans på gatan
    if (foljd ? langt.get(lediga[0]) !== -1 || lediga.length : r() < 0.8) lediga.sort((a, b) => langt.get(a)! - langt.get(b)!)
    else lediga.reverse()
    for (const l of lediga.slice(0, 2)) for (let n = 0; n < 2; n++) {
      const i = R.lopp ? this.#lek.findIndex((s) => s === 'raket' || s === 'hjarta') : 0, [sort] = this.#lek.splice(Math.max(0, i), 1), b = yield* this.#ordna(l, sort, foljd)
      this.#lek.push(sort)
      if (!b) { if (!R.lopp && !bara) { this.#lek.pop(); this.#lek.splice(3, 0, sort) } continue } // det som inte fick plats här kommer snart igen, men de andra får försöka först
      const plan = (this.#plan = { b, langt: -1 }), { x: ax, z: az } = b.vem
      const { vana } = b.vem.k
      R.sokare.fraga({ ax, az, bx: b.sta.x, bz: b.sta.z, vana: R.lopp ? { ...vana, hinder: 2 } : vana, svar: (w) => { plan.langt = w ? vaglangd(w, ax, az) : 99 } })
      return true
    }
    return false
  }
  #borjar(b: Bus): boolean {
    const { R, I } = this
    if (!this.#packar(b)) return false
    this.bus.push(b); b.nar = R.tid
    I.notera('bus'); I.notera(`bus ${b.sort}`)
    for (const v of b.lag.medlemmar) { v.ror.hopp = 0; v.mal = null; v.stilla = 'sta'; v.paus = 0; R.satt(v, v === b.vem ? this.#tander(b) : v === b.offer ? this.#offret(b, v) : this.#kompis(b, v), 2); v.bus = b; I.upptagna.set(v, b.undan.get(v)!) }
    return true
  }
  /** Är alla andra långt nog härifrån? Laget som busar håller reda på sig själv. */
  #langt(x: number, z: number, m: number, utom: Lag | null) {
    const { R } = this, k = R.kamera
    for (const v of R.alla) if (v.syns && !v.inne && !utom?.medlemmar.includes(v) && langd(v.x - x, v.z - z) < (v.hang ? 3.4 : m) + v.ror.fart * 0.4) return false
    for (const b of R.bilar) if (b.syns && langd(b.x - x, b.z - z) < (b.igang ? (m > 6 ? 24 : m > 5 ? 16 : 11) + Math.max(0, b.v - 4) * 2 : b.matt.langd / 2 + 3)) return false // den ska hinna stanna
    // Kameran som följer en nisse ligger knappt fyra meter bort (app/titta/folj.ts): den får se på nära håll, men inte stå över raketen. Den som har gått fram för att titta ska inte stoppa buset
    return k.y - hojd(x, z) > 9 || langd(k.x - x, k.z - z) > (R.foljs === 'nisse' ? 2.9 : m > 6 ? 5 : 3.3)
  }
  /** Kan kameran se den punkten? Bara när den är nere på gatan. */
  #ses(x: number, z: number) { const k = this.R.kamera, d = langd(k.x - x, k.z - z); return d < 40 && k.y - hojd(k.x, k.z) < 7 && this.R.falt.rakt(k.x, k.z, x, z, 0) }
  /** Var det länge sedan något hände? Då duger det som ligger nära, så att det inte går åt en halv minut till att gå dit. */
  #brattom(l: Lag) { return l === this.#foljt ? this.R.tid - this.#egen > 20 : this.R.tid - this.#sist > 26 }
  /** Laget som kameran följer har letat i tio sekunder utan att hitta något: då får det gå längre. */
  #sent(l: Lag) { return l === this.#foljt && this.R.tid - this.#egen > 30 }
  *#ordna(l: Lag, sort: Bussort, foljd: Varelse | null): Generator<void, Bus | null, void> {
    const { R, I, mark: M } = this, r = this.#r, k = R.kamera, v0 = l.medlemmar[0], F = R.falt, kant = R.lopp ? 3.2 : 0, lag = k.y - hojd(k.x, k.z) < 25 && v0.avst(k) < 48, sent = this.#sent(l), langst = sent ? 40 : this.#brattom(l) && r() < 0.6 ? 13 : 30, syn = langd(k.sx ?? 0, k.sz ?? 0) > 0.05 ? Math.atan2(k.sx!, k.sz!) : null
    let bast: Punkt | null = null, b0 = -1e9
    const omvag = this.#omvag.filter((q) => q.lag === l && q.till > R.tid && v0.avst(q) < 45)
    for (let n = 0; n < (foljd ? 130 : 70); n++) {
      if (n % 10 === 9) yield
      // Framför kameran om den är i närheten, annars där de redan är
      const vidKam = lag && n < 42, a = vidKam && syn !== null ? syn + mellan(r, -0.5, 0.5) : r() * TVA, d = vidKam ? mellan(r, 7, 20) : mellan(r, 2.5, sent ? 38 : foljd ? 24 : 13), x = (vidKam ? k.x : v0.x) + Math.sin(a) * d, z = (vidKam ? k.z : v0.z) + Math.cos(a) * d, bort = v0.avst({ x, z })
      if (bort > (sent ? langst : Math.min(langst, vidKam || foljd ? 30 : 20)) || omvag.some((q) => langd(q.x - x, q.z - z) < 5) || this.bus.some((q) => langd(q.x - x, q.z - z) < 14) || !M.duger(x, z, sort, kant) || I.parkering(x, z) || !I.far(v0, { x, z }) || !this.#langt(x, z, 7, l)) continue
      const p = -bort / 9 + (this.#ses(x, z) ? 2.2 : 0) + (sort === 'snopuff' ? 0 : klamp(F.fritt(x, z) - 1, 0, 0.8)) + klamp((mark(x, z) - hojd(x, z)) / 0.3) * 2.8 + r() * 0.8 // helst där snön är djup, och inte på en skottad gång
      if (p > b0 && R.sokare.nar(v0.x, v0.z, x, z, v0.k.vana.r)) { b0 = p; bast = { x, z } }
    }
    if (!bast) return null
    const { x, z } = bast, andra = l.medlemmar.filter((v) => v !== foljd), n = l.medlemmar.length
    let vem = foljd && l.medlemmar.includes(foljd) ? foljd : l.medlemmar[Math.floor(r() * n)], offer: Varelse | null = null
    if (sort === 'snopuff') { if (vem === foljd && r() < 0.5) { offer = vem; vem = val(r, andra) } else offer = val(r, l.medlemmar.filter((v) => v !== vem)) }
    const b: Bus = { sort, lag: l, vem, offer, x, z, sta: { x, z }, hand: [x, 0, z], fas: 'dit', t: 0, nar: R.tid, stubin: mellan(r, 3, 3.9) + (sort === 'sned' ? 0.9 : 0), extra: 0, prylar: [], undan: new Map(), rikt: r() * TVA, bana: null, rak: false, syn: { x, y: mark(x, z) + 0.2, z } }
    // Raden ligger tvärs över bilden om det går, och raketen som välter måste ha någonstans att ta vägen
    if (sort === 'rad' || sort === 'sned') {
      const a0 = sort === 'rad' ? mot(k.x, k.z, x, z) + (r() < 0.5 ? 1 : -1) * Math.PI / 2 : r() * TVA, fredade = this.#fredade(l)
      let ok = false
      for (let i = 0; i < 12 && !ok; i++) { yield; b.rikt = a0 + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * 0.5; ok = sort === 'rad' ? M.rad(x, z, Math.sin(b.rikt), Math.cos(b.rikt), Math.max(0.7, kant)) : !!M.sned(x, z, b.rikt, fredade, r, 2) }
      if (!ok) return null
    }
    if (offer) {
      yield
      let q: Punkt | null = null, s = -9
      for (let i = 0; i < 20; i++) { const a = (i / 20) * TVA, d = mellan(r, 1.65, 1.95), X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d, w = (this.#ses(X, Z) ? 1 : 0) + r(); if (w > s && F.fritt(X, Z) > 0.4 && F.gata(X, Z) > 0.75 && R.sokare.nar(offer.x, offer.z, X, Z, offer.k.vana.r)) { s = w; q = { x: X, z: Z } } }
      if (!q) return null
      b.undan.set(offer, q)
    }
    for (const v of [vem, ...l.medlemmar.filter((q) => q !== vem && q !== offer)]) { yield; const q = this.#gomstalle(b, v); if (!q) return null; b.undan.set(v, q) }
    // Den som tänder står på den sida dit den ska springa. Smyger den på en kompis kommer den bakifrån
    const u = offer ? b.undan.get(offer)! : b.undan.get(vem)!, a = mot(x, z, u.x, u.z) + (offer ? Math.PI : 0)
    b.sta = { x: x + Math.sin(a) * NARA, z: z + Math.cos(a) * NARA }
    if (sort === 'rad') { const s = Math.sign(Math.cos(b.rikt) * (u.x - x) - Math.sin(b.rikt) * (u.z - z)) || 1; b.sta = { x: x + Math.cos(b.rikt) * s * NARA * 0.9, z: z - Math.sin(b.rikt) * s * NARA * 0.9 } }
    { const q = b.undan.get(vem)!; if (F.fritt(b.sta.x, b.sta.z) < 0.34 || !R.sokare.nar(b.sta.x, b.sta.z, q.x, q.z, vem.k.vana.r)) return null } // den måste kunna springa därifrån också
    return b
  }
  /** Raketen, eller hela raden, upp ur säcken. */
  #packar(b: Bus): boolean {
    const { R } = this, { sort, vem, x, z } = b, r = this.#r
    const farg = sort === 'hjarta' ? ([FARG.rod, FARG.rosa] as const) : val(r, RAKETFARG), i = R.nissar.indexOf(vem)
    for (const p of this.prylar) {
      if (p.syns || p.bar >= 0 || p.nr) continue
      Object.assign(p, pryl(), { slag: sort === 'rad' || sort === 'snopuff' ? 'smallare' : 'raket', x, y: mark(x, z), z, bar: i, syns: !b.prylar.length, yaw: b.rikt, lut: sort === 'rad' || sort === 'snopuff' ? 1.35 : 0.04, farg: farg[0], farg2: farg[1] })
      if (sort === 'rad') { const j = b.prylar.length; p.x += Math.sin(b.rikt) * RAD.glugg * j; p.z += Math.cos(b.rikt) * RAD.glugg * j; p.y = mark(p.x, p.z); p.yaw = r() * TVA }
      b.prylar.push(p)
      if (b.prylar.length === (sort === 'rad' ? RAD.antal : 1)) return true
    }
    this.#slappPrylar(b)
    return false
  }
  /** Meter från det som smäller: en punkt, eller hela raden. */
  #fran(b: Bus, x: number, z: number) {
    if (b.sort !== 'rad') return langd(x - b.x, z - b.z)
    const s = Math.sin(b.rikt), c = Math.cos(b.rikt), u = klamp((x - b.x) * s + (z - b.z) * c, 0, (RAD.antal - 1) * RAD.glugg)
    return langd(x - b.x - s * u, z - b.z - c * u)
  }
  /** Bakom en häck, ett träd eller en snögubbe om det finns någon, annars bara långt nog bort. Var och en på sin plats. */
  #gomstalle(b: Bus, v: Varelse): Punkt | null {
    const { R, I } = this, r = this.#r, F = R.falt, [minst, mest] = UNDAN[b.sort], k = R.kamera, kant = R.lopp ? 1.7 : 0.8, foljd = R.foljs === 'nisse' && R.foljdNisse() === v
    let bast: Punkt | null = null, b0 = -1e9
    const prova = (x: number, z: number, p: number) => {
      const d = this.#fran(b, x, z)
      if (d < minst || d > mest + 2 || F.fritt(x, z) < 0.35 || F.gata(x, z) < kant || this.mark.gillet(x, z, 0.8) || I.parkering(x, z) || !I.far(v, { x, z })) return
      if (langd(k.x - x, k.z - z) < 2.4 && k.y - hojd(x, z) < 4) return
      for (const q of b.undan.values()) if (langd(q.x - x, q.z - z) < 1.15) return
      for (const [o, q] of I.upptagna) if (!b.lag.medlemmar.includes(o) && langd(q.x - x, q.z - z) < 0.8) return
      const s = p - d / 9 - langd(v.x - x, v.z - z) / 16 + r() * 0.9 + (this.#ses(x, z) ? 0.7 : 0) - (b.sort === 'sned' && Math.cos(mot(b.x, b.z, x, z) - b.rikt) > 0.1 ? 5 : 0) - (foljd && this.#kameran(b, v, { x, z }) ? 4 : 0)
      if (s > b0 && R.sokare.nar(v.x, v.z, x, z, v.k.vana.r)) { b0 = s; bast = { x, z } }
    }
    // Går det att springa runt med ett par raka bitar? Annars står den bakom staketet i en annan trädgård, och dit är det långt
    const fritt = (...l: number[]) => { for (let i = 2; i < l.length; i += 2) if (!F.rakt(l[i - 2], l[i - 1], l[i], l[i + 1], 0.2)) return false; return true }
    for (const g of I.gommor) {
      const hack = g.x !== g.bx || g.z !== g.bz
      if (hack && v === b.vem) continue // runt en häck är det för långt när stubinen brinner
      if (Math.min(Math.abs(g.x - b.x), Math.abs(g.bx - b.x)) > 14 || g.r > 1.6) continue
      const ex = g.bx - g.x, ez = g.bz - g.z, l2 = ex * ex + ez * ez, u = hack ? klamp(((b.x - g.x) * ex + (b.z - g.z) * ez) / l2 + mellan(r, -0.1, 0.1), 0.08, 0.92) : 0, cx = g.x + ex * u, cz = g.z + ez * u, a = mot(b.x, b.z, cx, cz), s = Math.sin(a), c = Math.cos(a), R1 = g.r + 0.38, x = cx + s * R1, z = cz + c * R1
      if (langd(cx - b.x, cz - b.z) >= mest) continue
      if (hack ? !fritt(v.x, v.z, x, z) : ![1, -1].some((q) => fritt(b.x, b.z, cx + c * q * R1, cz - s * q * R1, x + c * q * R1, z - s * q * R1, x, z))) continue
      prova(x, z, 1.1)
    }
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TVA + r() * 0.2, d = mellan(r, minst + 0.1, mest), x = b.x + Math.sin(a) * d, z = b.z + Math.cos(a) * d; if (F.rakt(b.x, b.z, x, z, 0.2)) prova(x, z, 0) }
    return bast
  }
  /** Alla som en raket på sned måste hålla sig ifrån, där de är just nu. */
  #fredade(utom: Lag | null): Fredad[] {
    const { R } = this, k = R.kamera, l: Fredad[] = []
    for (const v of R.alla) if (v.syns && !v.inne && !utom?.medlemmar.includes(v)) {
      const m = v.hang ? 1.9 + Math.min(1.6, v.ror.fart) : 3.6
      l.push({ x: v.x, z: v.z, r: m })
      if (v.ror.fart > 0.3 && v.y === null) for (const t of [1.2, 2.4]) l.push({ x: v.x + Math.sin(v.yaw) * v.ror.fart * t, z: v.z + Math.cos(v.yaw) * v.ror.fart * t, r: m }) // och dit den hinner gå medan raketen far
    }
    for (const b of R.bilar) if (b.syns) l.push({ x: b.x, z: b.z, r: b.igang ? 10 + b.v * 2.6 : b.matt.langd / 2 + 1 }) // en bil hinner långt medan raketen far
    if (k.y - hojd(k.x, k.z) < 6) l.push({ x: k.x, z: k.z, r: 3.4 })
    return l
  }
  /** Får den tändas, eller gå iväg, nu? */
  #sakert(b: Bus, vid = false) {
    const m = vid ? 4 : 5.5, l = b.sort === 'rad' ? (RAD.antal - 1) * RAD.glugg : 0
    if (!this.#langt(b.x, b.z, m, b.lag) || (l && !this.#langt(b.x + Math.sin(b.rikt) * l, b.z + Math.cos(b.rikt) * l, m, b.lag))) return false
    if (vid && b.offer && this.#fran(b, b.offer.x, b.offer.z) < 1.3 + b.offer.ror.fart * 0.35) return false
    for (const v of b.lag.medlemmar) if (v !== b.offer && (vid || v !== b.vem) && this.#fran(b, v.x, v.z) < 2.8 + v.ror.fart * 0.35) return false
    return true
  }
  #fas(b: Bus, f: Fas) { b.fas = f; b.t = 0 }
  #slappPrylar(b: Bus) { for (const p of b.prylar) Object.assign(p, pryl()); b.prylar.length = 0; if (b.vem.ror.hand === b.hand) b.vem.ror.bar = b.vem.ror.hand = undefined }
  #rensa() { this.#plan = this.#letar = null; this.#omvag.length = 0; for (const b of this.bus) this.#slappPrylar(b); this.bus.length = 0 }
  /** Det blev inget: den stoppar ner allt i säcken igen. */
  #avbryt(b: Bus, skal: string) {
    if (b.fas === 'avbrutet') return
    this.#nasta = Math.min(this.#nasta, this.R.tid + 2.5) // någon annan får försöka
    if (b.lag === this.#foljt) this.#egen = this.R.tid - 30 // och den som följs har redan väntat länge nog
    this.#fas(b, 'avbrutet'); this.I.notera('bus avbrutet'); this.I.notera(`avbrutet: ${skal}`, b.vem); this.#slappPrylar(b)
    for (const v of b.lag.medlemmar) if (v.bus === b) this.#hem(v)
  }

  /** Den som tänder: springer nästan fram, smyger sista biten, spanar åt båda hållen, sätter ner den, tänder och springer undan. */
  *#tander(b: Bus): Manus {
    const { R, I } = this, v = b.vem, r = v.slump, s = b.sta, dit = mot(s.x, s.z, b.x, b.z), stav = b.sort === 'rad' ? b.rikt : dit
    v.gor = 'smyger'
    R.sand(v, s.x, s.z, mellan(r, 2.4, 3), v.avst(s) > 4 ? 'spring' : 'smyg', stav)
    yield () => v.framme || v.avst(s) < 3.2
    if (!v.framme) { v.vill = 1.15; v.gang = 'smyg' }
    yield 'framme'
    if (v.avst(s) > 0.6) return this.#avbryt(b, 'kom inte fram')
    v.slutyaw = stav; v.gor = 'spanar runt'
    yield 0.2
    const titta = (d: number) => ({ x: v.x + Math.sin(stav + d) * 8, y: hojd(v.x, v.z) + 0.75, z: v.z + Math.cos(stav + d) * 8 })
    for (const d of r() < 0.5 ? [1.2, -1.2] : [-1.2, 1.2]) yield* R.gor(v, 'spana', mellan(r, 0.75, 1.15), titta(d))
    if (b.sort === 'rad' && !this.#sakert(b) && this.#vandRaden(b)) { v.slutyaw = b.rikt; yield 0.3 }
    if (!this.#sakert(b)) { const slut = R.tid + (b.lag === this.#foljt || R.tid - this.#sist > 25 ? 6 : 12); yield () => this.#sakert(b) || R.tid > slut; if (!this.#sakert(b)) return this.#avbryt(b, 'någon för nära') }
    if (b.sort === 'rad') {
      // En smällare i taget längs raden
      const l = (RAD.antal - 1) * RAD.glugg
      v.gor = 'lägger smällare'; this.#fas(b, 'satter')
      yield* R.ga(v, b.sta.x + Math.sin(b.rikt) * l, b.sta.z + Math.cos(b.rikt) * l, 0.8, 'smyg', b.rikt)
    }
    const sist = b.prylar.at(-1)!
    v.gor = 'tänder'; v.stilla = 'tanda'; v.mal = { x: sist.x, y: sist.y + 0.12, z: sist.z }; v.slutyaw = mot(v.x, v.z, sist.x, sist.z)
    yield 0.5
    if (b.sort !== 'rad') { this.#fas(b, 'satter'); yield 0.85 }
    this.#fas(b, 'tander')
    // Kameran följer med när den springer undan: då ska den inte hamna över det som smäller
    if (R.foljs === 'nisse' && R.foljdNisse() === v && this.#kameran(b, v, b.undan.get(v)!)) { const q = this.#gomstalle(b, v); if (q) { b.undan.set(v, q); I.upptagna.set(v, q) } }
    yield mellan(r, 0.9, 1.4)
    this.#fas(b, 'stubin'); I.notera('nisse tänder')
    yield 0.22
    const u = b.undan.get(v)!
    v.gor = 'springer undan'; v.mal = null; v.stilla = 'sta'
    yield* R.ga(v, u.x, u.z, 3.6, 'spring', mot(u.x, u.z, b.x, b.z))
    if (v.missade && b.fas === 'stubin' && this.#fran(b, v.x, v.z) < 2.8) return this.#avbryt(b, 'kom inte undan')
    yield* this.#vantar(b, v)
  }
  /** Raden låg fritt när den valdes, men sedan har någon ställt sig där, oftast kameran. Nissen står kvar och lägger den åt ett annat håll. */
  #vandRaden(b: Bus): boolean {
    const { R, mark: M } = this, { x, z, rikt, sta, vem: v } = b, k = R.kamera, a = mot(k.x, k.z, v.x, v.z), l = (RAD.antal - 1) * RAD.glugg, kant = R.lopp ? 3.2 : 0
    for (const d of [0.5, -0.5, 0.35, -0.35, 0.2, -0.2, 0, 0.65, -0.65]) for (const at of [1, -1]) {
      b.rikt = a + d * Math.PI
      const s = Math.sin(b.rikt), c = Math.cos(b.rikt)
      b.x = v.x - c * at * NARA * 0.9; b.z = v.z + s * at * NARA * 0.9; b.sta = { x: v.x, z: v.z }
      const u = b.undan.get(v)!
      if (!M.duger(b.x, b.z, 'rad', kant) || !M.rad(b.x, b.z, s, c, Math.max(0.7, kant)) || !R.falt.rakt(v.x, v.z, v.x + s * l, v.z + c * l, 0.3) || this.#fran(b, u.x, u.z) < 3.2 || !this.#sakert(b)) continue
      b.prylar.forEach((p, i) => { p.x = b.x + s * RAD.glugg * i; p.z = b.z + c * RAD.glugg * i; p.y = mark(p.x, p.z) })
      b.syn.x = b.x; b.syn.z = b.z; b.syn.y = mark(b.x, b.z) + 0.2
      return true
    }
    Object.assign(b, { x, z, rikt, sta })
    return false
  }
  /** Ligger det som smäller i vägen för kameran när nissen står på p? Den följer med på samma sida, fyra till sju meter bort. */
  #kameran(b: Bus, v: Varelse, p: Punkt) {
    const k = this.R.kamera, d = langd(k.x - v.x, k.z - v.z) || 1, cx = (k.x - v.x) / d, cz = (k.z - v.z) / d, t = klamp((b.x - p.x) * cx + (b.z - p.z) * cz, 3.4, 7.4)
    return this.#fran(b, p.x + cx * t, p.z + cz * t) < 3.6
  }
  /** De andra i laget ställer sig på behörigt avstånd och har svårt att hålla sig. */
  *#kompis(b: Bus, v: Varelse): Manus {
    const { R } = this, r = v.slump, u = b.undan.get(v)!
    v.gor = 'smyger'
    yield mellan(r, 0.1, 0.9)
    yield* R.ga(v, u.x, u.z, mellan(r, 2.3, 3), v.avst(u) > 4 ? 'spring' : 'smyg', mot(u.x, u.z, b.x, b.z))
    if (b.fas === 'dit' || b.fas === 'satter' || b.fas === 'tander') v.gor = 'väntar på smällen'
    while (b.fas === 'dit' || b.fas === 'satter' || b.fas === 'tander') { v.slutyaw = mot(v.x, v.z, b.vem.x, b.vem.z); yield* R.gor(v, r() < 0.55 ? 'spana' : r() < 0.4 ? 'vinka' : 'sta', mellan(r, 0.7, 1.5), { x: b.vem.x, y: hojd(b.vem.x, b.vem.z) + 0.5, z: b.vem.z }) }
    yield* this.#vantar(b, v)
  }
  /** Hukar sig med händerna för öronen tills den har gått iväg, följer den med blicken, och hoppar av glädje när det smäller. */
  *#vantar(b: Bus, v: Varelse): Manus {
    const { R, I } = this, r = v.slump, T = R.tid + 14
    // Den som inte hann fram förrän det var över har inget att huka sig för
    if (b.fas === 'jubel' && b.t > 3) return this.#hem(v)
    v.slutyaw = mot(v.x, v.z, b.x, b.z); v.mal = b.syn
    if (b.fas === 'stubin') { v.gor = 'håller för öronen'; v.stilla = 'huka'; yield () => b.fas !== 'stubin' || R.tid > T }
    if (b.fas !== 'avbrutet') {
      if (b.sort === 'rad') {
        // Det smattrar närmare och närmare: skutta undan lite till
        yield mellan(r, 0.15, 0.6)
        const a = mot(b.x, b.z, v.x, v.z), q = R.falt.plats(v.x + Math.sin(a) * 2, v.z + Math.cos(a) * 2, 0.36, 1.6, R.lopp ? 1.7 : 0.8)
        v.gor = 'skuttar undan'; v.stilla = 'jubla'
        if (q && this.#fran(b, q.x, q.z) > 3.6 && R.sokare.nar(v.x, v.z, q.x, q.z, v.k.vana.r)) { I.upptagna.set(v, q); yield* R.ga(v, q.x, q.z, 3, 'spring', a + Math.PI) }
        v.slutyaw = mot(v.x, v.z, b.x, b.z); v.stilla = 'jubla'
      } else { yield b.sort === 'snopuff' ? 0.1 : mellan(r, 0.35, 0.8); v.stilla = 'sta'; v.gor = 'tittar efter raketen' }
      const slut = R.tid + 9
      yield () => b.fas === 'jubel' || b.fas === 'avbrutet' || R.tid > slut
      if ((b.fas as Fas) === 'jubel') {
        yield mellan(r, 0.05, 0.35)
        v.slutyaw = b.offer ? mot(v.x, v.z, b.offer.x, b.offer.z) : mot(v.x, v.z, b.syn.x, b.syn.z)
        v.gor = 'jublar'; v.stilla = 'jubla'; I.notera('nisse jublar')
        yield mellan(r, 2.4, 4.2)
        if (b.sort === 'hjarta') { const o = b.lag.medlemmar.find((q) => q !== v)!; v.slutyaw = mot(v.x, v.z, o.x, o.z); v.stilla = 'sta'; yield 0.4; yield* R.gor(v, 'vinka', mellan(r, 1.4, 2.2), { x: o.x, y: hojd(o.x, o.z) + 0.6, z: o.z }) }
      }
    }
    v.stilla = 'sta'; v.mal = null
    yield mellan(r, 0.2, 0.7)
    this.#hem(v)
  }
  /** Den som står bredvid drivan och skriver i sin bok. */
  *#offret(b: Bus, v: Varelse): Manus {
    const { R, I } = this, r = v.slump, u = b.undan.get(v)!, bort = mot(b.x, b.z, u.x, u.z) + mellan(r, -0.5, 0.5)
    v.gor = 'anar inget'
    yield* R.ga(v, u.x, u.z, 2.4, v.avst(u) > 4 ? 'spring' : 'ga', bort)
    while (b.fas !== 'jubel' && b.fas !== 'avbrutet') { v.slutyaw ??= bort; v.stilla = r() < 0.65 ? 'anteckna' : 'spana'; const slut = R.tid + mellan(r, 1.5, 3.5); yield () => R.tid > slut || b.fas === 'jubel' || b.fas === 'avbrutet' }
    if (b.fas === 'jubel') {
      v.gor = 'skakar av sig'; v.ror.sno = 1; v.stilla = 'skaka'; I.notera('nisse full av snö')
      yield mellan(r, 2.7, 3.4)
      v.stilla = 'sta'; v.slutyaw = mot(v.x, v.z, b.vem.x, b.vem.z)
      yield 0.6
      yield* R.gor(v, r() < 0.5 ? 'vinka' : 'jubla', mellan(r, 1.4, 2.4), { x: b.vem.x, y: hojd(b.vem.x, b.vem.z) + 0.6, z: b.vem.z })
      v.stilla = 'sta'
    }
    this.#hem(v)
  }

  /** Raketen själv, varje bild. */
  #busa(b: Bus, dt: number) {
    const { T, I } = this, p = b.prylar[0], r = this.#r, A = b.vem
    b.t += dt
    const tidig = b.fas === 'dit' || b.fas === 'satter' || b.fas === 'tander'
    if (tidig && (A.bus !== b || b.t > 45)) this.#avbryt(b, A.bus !== b ? 'fick annat att göra' : 'tog för lång tid')
    if (b.fas === 'avbrutet') { this.bus.splice(this.bus.indexOf(b), 1); return }
    A.ror.bar = b.fas === 'dit' || (b.fas === 'satter' && b.prylar.some((q) => q.ner < 0.6)) ? p.slag : undefined
    // Andra som är på väg förbi stannar på avstånd och ser på
    if (b.fas === 'tander' || b.fas === 'stubin') for (const v of this.R.nissar) if (!v.vikt && !v.bus && !v.fard && !v.hang?.igang) { const d = this.#fran(b, v.x, v.z); if (d > 4.6 && d < 8) { v.paus = this.R.tid + 0.6; v.upp.x = b.x; v.upp.y = b.syn.y; v.upp.z = b.z } }
    // Och ingen kliver ut framför en raket som far längs marken
    if (b.fas === 'flyger' && b.bana) for (const v of this.R.alla) if (v !== b.vem && v.y === null && !v.fard && !v.inne && v.syns && v.ror.fart > 0.1 && this.#vidBanan(b.bana, v) < 5.5) { v.paus = this.R.tid + 0.4; v.upp.x = p.x; v.upp.y = p.y; v.upp.z = p.z }
    A.ror.hand = tidig || (b.fas === 'stubin' && b.t < 0.3) ? b.hand : undefined
    if (tidig) {
      // Handen följer med ner, och sedan till stubinen
      const q = b.sort === 'rad' ? b.prylar.at(-1)! : p, ra = q.slag === 'raket', h = b.hand, u = b.fas === 'tander' ? klamp(b.t / 0.3) : 0, dx = A.x - q.x, dz = A.z - q.z, l = langd(dx, dz) || 1
      h[0] = q.x + (dx / l) * 0.03; h[2] = q.z + (dz / l) * 0.03; h[1] = q.y + (ra ? RAKET.grepp - RAKET.ner + (RAKET.kropp - RAKET.grepp - 0.06) * u : SMALLARE.radie + 0.05)
    }
    if (b.fas === 'satter') {
      if (b.sort === 'rad') { const s = Math.sin(b.rikt), c = Math.cos(b.rikt), u = ((A.x - b.x) * s + (A.z - b.z) * c) / RAD.glugg + 0.35; b.prylar.forEach((q, i) => { if (i <= u + 1) q.syns = true; if (i <= u) q.ner = Math.min(1, q.ner + dt / 0.35) }) } else p.ner = Math.min(1, p.ner + dt / 0.65)
    } else if (b.fas === 'tander') for (const q of b.prylar) { q.syns = true; q.ner = 1; q.bar = -1; q.tand = q === b.prylar.at(-1) && b.t > 0.25 }
    else if (b.fas === 'stubin') {
      const sist = b.prylar.at(-1)!, u = b.t / (b.stubin + b.extra)
      sist.stubin = Math.max(0.01, Math.min(1, u)); sist.tand = false
      if (b.sort === 'sned' && u > 0.52 && !b.rak) {
        if (!b.bana) { b.bana = this.mark.sned(b.x, b.z, b.rikt, this.#fredade(null), r); if (!b.bana) b.rak = true; else p.yaw = mot(b.x, b.z, b.bana.vag[9], b.bana.vag[11]) }
        // Den sjunker ner i snön på ena sidan, först sakta
        else p.lut += (1.32 - p.lut) * Math.min(1, dt * (0.6 + p.lut * 7))
      }
      if (u < 1) return
      // Har den ingenstans att ta vägen snurrar den på stället tills den är slut
      if (b.sort === 'sned' && !b.rak && (!b.bana || !this.#fritt(b.bana))) b.bana = this.mark.sned(b.x, b.z, p.yaw, this.#fredade(null), r) ?? this.mark.snurra(b.x, b.z, p.yaw, r)
      // Kom någon för nära får den vänta, och till slut slocknar den
      if (!this.#sakert(b, true)) { if ((b.extra += 0.35) > 6) { sist.stubin = 0; this.#avbryt(b, 'stubinen slocknade') } return }
      this.#fas(b, 'flyger'); this.#sist = this.R.tid
      if (b.sort === 'rad') { b.stubin = 0; return }
      const y = p.y + 0.3
      // Lite på sned blir det alltid, men inte in i kvistarna på väg upp
      let dx = 0, dz = 0
      for (let i = 0; i < 8; i++) { dx = mellan(r, -3, 3); dz = mellan(r, -3, 3); if (this.R.falt.fritt(p.x + dx * 0.24, p.z + dz * 0.24) > 1) break; dx = dz = 0 }
      if (b.sort === 'snopuff') p.nr = T.skjut({ slag: 'snopuff', fran: 'nisse', x: p.x, z: p.z, y: p.y + 0.05, stig: 0.03, storlek: 2.1 })
      else if (b.bana) p.nr = T.skjut({ slag: 'snopuff', fran: 'nisse', x: p.x, z: p.z, y: b.bana.vag[1], vag: b.bana.vag, stig: b.bana.sek, farg: p.farg, farg2: p.farg2, storlek: 1.7 })
      else p.nr = T.skjut({ slag: b.sort === 'hjarta' ? 'hjarta' : val(r, RAKETER), fran: 'nisse', x: p.x, z: p.z, y, mx: p.x + dx, mz: p.z + dz, my: y + mellan(r, 26, 37), farg: p.farg, farg2: p.farg2, storlek: b.sort === 'hjarta' ? 8.5 : mellan(r, 8, 11.5) })
      I.notera(b.bana ? 'raket på sned' : b.sort === 'snopuff' ? 'smällare i drivan' : b.sort === 'hjarta' ? 'hjärtraket' : 'raket rakt upp')
      if (!p.nr) this.#avbryt(b, 'himlen är full')
    } else if (b.fas === 'flyger') {
      if (b.sort === 'rad') { this.#smattra(b, dt); return }
      const q = T.igang.find((s) => s.nr === p.nr), t = q ? T.tid - q.start : 0
      if (!q || t >= q.stig) { if (q) { b.syn.x = q.mx; b.syn.y = q.my; b.syn.z = q.mz } this.#slappPrylar(b); this.#fas(b, 'jubel'); return }
      const { x, y, z } = b.syn
      lage(q, t, b.syn)
      const dx = b.syn.x - x, dy = b.syn.y - y, dz = b.syn.z - z, h = langd(dx, dz)
      if (b.bana || !p.snurr) { if (h + Math.abs(dy) > 1e-4 && t > dt * 1.5) { p.yaw = Math.atan2(dx, dz); p.lut = Math.atan2(h, dy) } } else p.lut *= 1 - Math.min(1, dt * 6)
      p.x = b.syn.x; p.y = b.syn.y; p.z = b.syn.z; p.snurr += dt * 11
      p.mitt = Math.min(1, p.mitt + dt / 0.18)
      if (!b.bana && b.syn.y - q.y > 16) p.syns = false
    } else if (b.fas === 'jubel' && (b.t > 11 || !b.lag.medlemmar.some((v) => v.bus === b))) this.bus.splice(this.bus.indexOf(b), 1)
  }
  /** Raden smattrar bakifrån: varje smällare hoppar till innan den går. */
  #smattra(b: Bus, dt: number) {
    const { T, I } = this, r = this.#r, p = b.prylar.at(-1), forra = b.stubin
    // Springer någon förbi väntar nästa tills det är fritt, och går det för lång tid var den blöt
    const vantar = !!p && !(forra > 0) && b.stubin + dt / 0.27 > 0 && !this.#sakert(b, true)
    if (!p || (vantar && b.t > 12)) { this.#slappPrylar(b); this.#fas(b, 'jubel'); I.notera('smällare i rad'); return }
    if (vantar) return
    b.stubin += dt / 0.27
    p.stubin = Math.max(0.5, Math.min(1, b.stubin))
    if (b.stubin <= 0) return
    // Hoppet: en halv meter upp och lite åt sidan, med en volt
    if (!(forra > 0)) { p.yaw = r() * TVA; b.extra = mellan(r, 0.25, 0.6) }
    const u = klamp(b.stubin), y0 = mark(p.x, p.z)
    p.y = y0 + Math.sin(u * 2.4) * b.extra; p.x += Math.sin(p.yaw) * dt * 0.9; p.z += Math.cos(p.yaw) * dt * 0.9; p.lut += dt * 17
    b.syn.x = p.x; b.syn.y = p.y; b.syn.z = p.z
    if (b.stubin < 1) return
    T.skjut({ slag: 'smallare', fran: 'nisse', x: p.x, z: p.z, y: p.y, stig: 0.02 })
    Object.assign(p, pryl()); b.prylar.pop(); b.stubin = -r() * 0.7
  }
  #vidBanan(b: Bana, v: Punkt) { let d = 99; for (let i = 0; i < b.vag.length; i += 6) d = Math.min(d, langd(b.vag[i] - v.x, b.vag[i + 2] - v.z)); return d }
  /** Är banan fortfarande fri, när den ska gå iväg? */
  #fritt(b: Bana) { const l = this.#fredade(null); for (let i = 3; i < b.vag.length; i += 3) for (const q of l) if (langd(q.x - b.vag[i], q.z - b.vag[i + 2]) < q.r - 0.4) return false; return true }
}
