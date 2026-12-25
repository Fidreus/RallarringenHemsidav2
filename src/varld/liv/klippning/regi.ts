/**
 * Regin för gräsklippningen på 12: barnet går bakom klipparen längs banan (bana.ts), stannar till och hittar på saker, väntar in katter och springer ett varv runt mattan när allt är klart.
 * Ren räkning utan three. Allt räknas i ramen för nr 12 och skrivs ut i världen en gång per steg: barnet i regins Varelse, klipparen i Klippning.
 * Så länge barnet håller i styret kommer dess plats ur klipparens. När det har släppt går det för sig, och klipparen står kvar med motorn av.
 */
import type { P2 } from '../../gata/data'
import { hojd } from '../../gata/hojd'
import type { Manus, Punkt, Regi, Varelse } from '../regi'
import type { Hallning } from '../typer'
import { klamp, langd, mjuk, mot, ur12, UTE12, vinkel } from '../vagar'
import { bakom, inom, KROPP, nyttProv, tillKlipparen, tillSkapen, type Fot, type Prov } from './bana'
import { hamtaBana } from './grasrunda'
import { tillMattan } from './grasrutor'
import { KLIPPARE, paKlipparen, type Klippning } from './matt'
import { ledigt, vagen, varvet, type Rum } from './vagval'

/** Det av regin som klippningen behöver men som ingen annan får röra. */
export interface Inre { notera(vad: string): void; /** Den fortsätter med sitt. */ omigen(v: Varelse): void }
/** Ett steg i taget: svarar true när det är klart. */
type Steg = (dt: number) => boolean
type Spel = Generator<Steg, void, void>
type Pahitt = 'vinka' | 'stolt' | 'sitt' | 'fast'

/** Där på banan sidan öppnas, som del av en runda: mitt i en rad. */
const START = 0.655
/** Så här många sekunder är motorn av mellan två rundor. Då hinner gräset växa. */
const VILA = 100
/** Meter från klipparen till en katt: så nära får det inte bli, och så långt i förväg flyttar den på sig. */
const STOPP = 1.3, UNDAN = 1.5
/** Sekunderna framåt på banan där katterna letas. Den sista tredjedelen är bara till för att de ska hinna resa sig i lugn och ro. */
const STRAX = [0, 0.35, 0.7, 1.2, 1.8, 2.5]
/** Under ett lopp: klipparen längs planket och barnet bredvid, långt från gatan. */
const PARKERAD: Prov = { X: 7.3, Z: 0.78, v: Math.PI / 2, tipp: 0, sne: 0, fart: 0, slag: 'fram' }, LAKTARE: Fot = { X: 5.2, Z: 1.7, v: 0 }
/** Meter per sekund genom ett hörn på vägen, gånger hur skarpt det är i radianer. */
const HORN = 0.6
/** Styret lutar med marken. Barnet följer med det så här mycket, resten tar armarna. */
const FOLJER = 0.6

const mellan = (r: () => number, a: number, b: number) => a + (b - a) * r()
const mot1 = (v: number, mal: number, steg: number) => v + klamp(mal - v, -steg, steg)
const blanda = <T>(l: T[], r: () => number) => { for (let i = l.length; i-- > 1;) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]] } return l }

/** Ställer klipparen på marken under hjulen. */
function stall(k: Klippning, p: Readonly<Prov>) {
  const K = KLIPPARE, [x, z] = ur12(p.X, p.Z), yaw = vinkel(UTE12 + p.v), s = Math.sin(yaw), c = Math.cos(yaw), h = (a: number, b: number) => hojd(x + a * c + b * s, z - a * s + b * c)
  const vf = h(K.spar, K.framhjul), hf = h(-K.spar, K.framhjul), vb = h(K.spar, K.bakhjul), hb = h(-K.spar, K.bakhjul), fram = (vf + hf) / 2, bak = (vb + hb) / 2, l = K.framhjul - K.bakhjul
  k.x = x; k.z = z; k.yaw = yaw; k.y = bak - ((fram - bak) * K.bakhjul) / l; k.nick = -Math.atan((fram - bak) / l); k.rull = Math.atan((vf + vb - hf - hb) / (4 * K.spar)); k.tipp = p.tipp; k.syns = true
}

export class Klippregi {
  /** Samma bana som gräset läser: den tar en tiondel att räkna, och är redan räknad när årstiden byts. */
  readonly bana = hamtaBana()
  /** Mitt på klipparen just nu, för den som följer den med blicken. */
  readonly blick = { x: 0, y: 0, z: 0 }
  #spel: Spel | null = null
  #steg: Steg | null = null
  #tid = 0
  /** Sekunder in på banan, farten där (1 = som banan) och farten den är på väg mot. */
  #t = 0; #takt = 0; #vill = 0
  /** Motorn ska gå, händerna ska hålla, och så mycket av den lyfta nosen som gäller: står den still sänks den. */
  #gas = 0; #hall = 0; #lyft = 1
  /** Knyck i nosen när den sitter fast. */
  #knyck = 0
  #klipper = false
  #parkerad = false
  /** Barnet har släppt styret, och är då här. */
  #fri = false
  readonly #b: Fot = { X: 0, Z: 0, v: 0 }
  #fart = 0
  /** Katten som är för nära, och när de letades sist. */
  #katt: Varelse | null = null
  #letat = 0
  readonly #flyr = new Map<Varelse, Manus>()
  /** Det barnet tittar på, hur högt upp och hur länge. */
  #ser: { o: Punkt; h: number; till: number } | null = null
  #sag = 0
  readonly #mal = { x: 0, y: 0, z: 0 }
  /** Där rundan var när loppet började. */
  #kvar: number | null = null
  readonly #fore = { x: 0, z: 0, yaw: NaN }
  readonly #p = nyttProv(); readonly #q = nyttProv(); readonly #f: Fot = { X: 0, Z: 0, v: 0 }; readonly #g = { x: 0, y: 0, z: 0 }
  constructor(readonly R: Regi, readonly v: Varelse, readonly k: Klippning, readonly inre: Inre) {}

  /** Som när sidan öppnas, eller efter ett lopp: barnet är mitt uppe i en rad. */
  borja() {
    this.#t = this.#kvar ?? this.bana.tid * START; this.#kvar = null; this.#parkerad = false
    this.#takt = this.#vill = this.#gas = this.#hall = this.#lyft = 1; this.#fri = false; this.#knyck = 0
    this.k.gar = this.k.haller = 1
    this.#stall(this.#dagen())
  }
  /** Gatan är kartarnas: barnet ställer klipparen vid planket och tittar på. */
  lopp() {
    if (!this.#parkerad) this.#kvar = this.#klipper ? this.#t : 0
    this.#parkerad = this.#fri = true; Object.assign(this.#b, LAKTARE)
    this.#takt = this.#vill = this.#gas = this.#hall = this.k.gar = this.k.haller = this.#knyck = 0; this.#lyft = 1
    this.#stall(this.#laktare())
  }
  /** Så många sekunder av rundan är redan klippta: när barnet kommer in mitt i den, och så länge ett lopp pågår. */
  get klippt() { return this.#kvar ?? (this.#klipper ? this.#t : 0) }
  #stall(s: Spel) {
    const { v } = this
    this.#spel = s; this.#steg = null; this.#katt = null; this.#ser = null; this.#sag = this.#tid + 5; this.#fart = 0; this.#flyr.clear(); this.#klipper = !this.#parkerad
    this.#hallning('klipp'); v.syns = true; v.gor = this.#parkerad ? 'loppet' : 'klipper'
    // Regin flyttar inte på det här barnet, och ingen annan heller
    v.vikt = 3; v.framme = true; v.rakt = true; v.fard = () => false
    this.#fore.yaw = NaN; this.#skriv(0)
  }
  /** Regins eget manus gör ingenting: allt händer i stega, som räknas i varje steg hur långt bort kameran än är. */
  *manus(): Manus { for (;;) yield 5 }

  stega(dt: number) {
    const { k } = this
    this.#tid += dt
    if (!this.#spel) return
    this.#takt = mot1(this.#takt, this.#vill, dt * (this.#vill > this.#takt ? 2.2 : 2.8))
    k.gar = mot1(k.gar, this.#gas, dt / 0.35); k.haller = mot1(k.haller, this.#hall, dt / 0.5)
    this.#lyft = mot1(this.#lyft, this.#fri || !this.#hall ? 0 : 1, dt / 0.6)
    if (!this.#steg || this.#steg(dt)) { const n = this.#spel.next(); this.#steg = n.done ? null : n.value }
    if (!this.R.lopp && (this.#letat -= dt) <= 0) { this.#letat = 0.1; this.#katterna() }
    this.#seBil()
    this.#skriv(dt)
  }

  // --- Dagen ------------------------------------------------------------------------------------------------------------------------------
  *#dagen(): Spel { for (;;) { yield* this.#runda(); yield* this.#klart(); this.#t = 0; yield* this.#tar() } }

  *#runda(): Spel {
    const hander = this.#program(this.#t)
    this.#klipper = true; this.inre.notera('klipparen en runda')
    for (;;) {
      const nasta = hander[0]?.t ?? this.bana.tid
      yield (dt) => { this.#vill = 1; this.#framat(dt); this.v.gor = this.#p.slag === 'vand' ? 'vänder' : 'klipper'; return !!this.#katt || this.#t >= nasta }
      if (this.#katt) yield* this.#vantar()
      else if (hander.length) yield* this.#hittaPa(hander.shift()!.vad)
      else return
    }
  }
  /** Vad som ska hända under rundan, och var: mitt på långa raka sträckor med lite tid emellan. */
  #program(fran: number) {
    const r = this.v.slump, t: number[] = []
    for (const b of blanda(this.bana.bitar.filter((q) => q.slag === 'fram' && q.till - q.fran > 4 && q.fran > fran - 2), r)) { const s = mellan(r, b.fran + 1.2, b.till - 1.6); if (s > fran + 4 && t.every((q) => Math.abs(q - s) > 20)) t.push(s) }
    const vad = blanda<Pahitt>(['sitt', 'fast', 'vinka', 'stolt'], r).concat(blanda<Pahitt>(['vinka', 'fast', 'stolt'], r))
    return t.slice(0, vad.length).map((s, i) => ({ t: s, vad: vad[i] })).sort((a, b) => a.t - b.t)
  }
  /** Framåt på banan. Ivern går upp och ner lite. */
  #framat(dt: number) {
    const T = this.#tid
    this.#t = Math.min(this.bana.tid, this.#t + dt * this.#takt * (1 + 0.035 * Math.sin(T * 0.43) + 0.03 * Math.sin(T * 1.13 + 2)))
  }
  /** Saktar in, stänger av och släpper styret. */
  *#slapper(): Spel {
    this.#vill = 0
    yield (dt) => { this.#framat(dt); return this.#takt <= 0 }
    this.#gas = 0; yield () => this.k.gar <= 0
    this.#hall = 0; yield () => this.k.haller <= 0 && this.#lyft <= 0
    this.#bakom(this.#b); this.#fri = true; this.#hallning('sta')
  }
  /** Går tillbaka till styret, ställer sig rätt, tar tag och startar. */
  *#tar(): Spel {
    if (this.#fri) {
      const m: Fot = { X: 0, Z: 0, v: 0 }
      this.#skriv(0); this.#bakom(m)
      yield* this.#gar(m.X, m.Z, 1.15, m.v)
      this.#fri = false
    }
    this.v.gor = 'klipper'; this.#ser = null; this.#hallning('klipp')
    this.#hall = 1; yield () => this.k.haller >= 1 && this.#lyft >= 1
    this.#gas = 1; yield () => this.k.gar >= 1
  }
  *#hittaPa(vad: Pahitt): Spel {
    const { v } = this, r = v.slump
    if (vad === 'fast') { yield* this.#fast(); return }
    yield* this.#slapper()
    if (vad === 'sitt') { const p = this.#sittplats(); if (p) { yield* this.#gar(p.X, p.Z, 0.95, p.v); yield* this.#sitter(mellan(r, 10, 17)) } else vad = 'stolt' }
    if (vad === 'vinka') yield* this.#vinkar()
    if (vad === 'stolt') yield* this.#serSigOm()
    yield* this.#tar()
  }
  /** Tuvan är för seg: han tar i så att det rycker, tre gånger, och så släpper det. */
  *#fast(): Spel {
    const { v } = this
    this.#vill = 0
    yield (dt) => { this.#framat(dt); return this.#takt <= 0 }
    v.gor = 'fast'; this.inre.notera('klipparen sitter fast')
    const t0 = this.#t; let s = 0
    yield (dt) => {
      s += dt
      const u = s / 0.72, n = Math.floor(u), f = u - n, tar = mjuk(f / 0.4) * mjuk((1 - f) / 0.45)
      this.#t = t0 + (0.05 + 0.025 * n) * tar; this.#knyck = 0.035 * mjuk((f - 0.12) / 0.3) * mjuk((0.95 - f) / 0.4)
      if (u < 3) return false
      this.#t = t0; this.#knyck = 0; return true
    }
    this.#takt = 0; this.#vill = 1
  }
  *#vinkar(): Spel {
    const { v, R } = this, r = v.slump, [x, z] = ur12(this.#b.X, this.#b.Z), K = R.kamera, dit = vinkel(mot(x, z, K.x, K.z) - UTE12), sedd = langd(K.x - x, K.z - z) < 45 && Math.abs(dit) < 1.4
    yield* this.#vrider(sedd ? dit : mellan(r, -0.5, 0.5))
    if (sedd) this.#ser = { o: K, h: NaN, till: this.#tid + 6 }
    v.gor = 'vinkar'; this.inre.notera('klipparen vinkar')
    yield* this.#gor('vinka', mellan(r, 2.6, 4)); yield* this.#gor('sta', 0.6)
    this.#ser = null
  }
  /** Ser sig om över raderna, stolt. */
  *#serSigOm(): Spel {
    const { v } = this, r = v.slump, s = r() < 0.5 ? 1 : -1
    v.gor = 'stolt'; this.inre.notera('klipparen ser sig om')
    for (const a of [1.5 * s, 2.7 * s]) {
      yield* this.#vrider(this.#p.v + a + mellan(r, -0.2, 0.2))
      const d = this.#b.v, [x, z] = ur12(this.#b.X + Math.sin(d) * 3, this.#b.Z + Math.cos(d) * 3)
      this.#ser = { o: { x, z }, h: 0, till: this.#tid + 9 }
      yield* this.#gor('sta', mellan(r, 1.4, 2.6))
    }
    this.#ser = null
    if (r() < 0.6) { this.inre.notera('klipparen jublar'); yield* this.#gor('jubla', 1.24) }
  }
  *#sitter(sek: number): Spel {
    const { v, R } = this, r = v.slump, slut = this.#tid + sek
    v.gor = 'sitter'; this.inre.notera('klipparen sitter i gräset')
    while (this.#tid < slut) {
      // Tittar på en katt, på sin klippare, eller vart som helst
      const katt = [R.katt12, R.sigge].find((q) => q.syns && langd(q.x - v.x, q.z - v.z) < 14), u = r(), a = v.yaw + mellan(r, -1.1, 1.1), sek = mellan(r, 2.2, 4.5)
      this.#ser = { o: u < 0.35 && katt ? katt : u < 0.6 ? this.k : { x: v.x + Math.sin(a) * 8, z: v.z + Math.cos(a) * 8 }, h: u < 0.6 ? 0.3 : mellan(r, 0, 3), till: this.#tid + sek }
      yield* this.#gor('sitt', Math.min(sek, Math.max(0.3, slut - this.#tid)))
    }
    this.#ser = null
    yield* this.#gor('sta', 1)
  }
  /** Allt är klippt: hoppar, springer ett varv runt mattan, sätter sig i gräset och vilar tills det har växt. */
  *#klart(): Spel {
    const { v, inre } = this, r = v.slump
    this.#klipper = false
    yield* this.#slapper()
    const fran = this.#tid
    v.gor = 'jublar'; inre.notera('klipparen klar'); inre.notera('klipparen jublar')
    yield* this.#gor('jubla', 2.48)
    v.gor = 'springer'; inre.notera('klipparen springer ett varv')
    const varv = varvet(this.#rum(), this.#b.X, this.#b.Z, r() < 0.5 ? 1 : -1), in_ = vagen(this.#rum(), [this.#b.X, this.#b.Z], varv[0])
    yield* this.#foljer([...(in_ ?? []), ...varv.slice(1)], 2.3, 'spring')
    v.gor = 'jublar'; yield* this.#gor('jubla', 1.24)
    for (let varv = 0; this.#tid < fran + VILA - 12; varv++) {
      const p = this.#sittplats(mellan(r, 3.6, 7.2), mellan(r, 2.6, 4)), kvar = fran + VILA - 6 - this.#tid
      v.gor = 'ga'
      if (p) { yield* this.#gar(p.X, p.Z, varv ? 1 : 0.8, p.v); yield* this.#sitter(Math.min(kvar, mellan(r, 24, 34))) }
      yield* varv % 2 ? this.#serSigOm() : this.#vinkar()
    }
    v.gor = 'ga'
  }
  /** En katt är för nära: stannar, släpper och väntar tills den har gått. */
  *#vantar(): Spel {
    const { v } = this
    v.gor = 'väntar'; this.inre.notera('klipparen väntar på en katt')
    this.#ser = { o: this.#katt!, h: 0.2, till: this.#tid + 4 }
    yield* this.#slapper()
    let fritt = 0
    v.gor = 'väntar'
    yield (dt) => { fritt = this.#katt ? 0 : fritt + dt; if (this.#katt) this.#ser = { o: this.#katt, h: 0.2, till: this.#tid + 1 }; return fritt > 0.8 }
    yield* this.#tar()
  }
  *#laktare(): Spel {
    const { v } = this, r = v.slump
    for (;;) {
      const a = UTE12 + mellan(r, -1, 1)
      this.#ser = { o: { x: v.x + Math.sin(a) * 9, z: v.z + Math.cos(a) * 9 }, h: 0.6, till: this.#tid + 9 }
      yield* this.#gor(r() < 0.45 ? 'vinka' : r() < 0.25 ? 'jubla' : 'sta', mellan(r, 1.9, 4.5))
    }
  }

  // --- Det barnet kan när det har släppt styret ----------------------------------------------------------------------------------------------
  #hallning(h: Hallning) { this.v.stilla = this.v.ror.hallning = h }
  *#gor(h: Hallning, sek: number): Spel { let s = 0; this.#hallning(h); yield (dt) => (s += dt) >= sek }
  #rum(): Rum { return { klippare: this.#p, katter: this.#katterNara() } }
  #katterNara(): P2[] { const { R, v } = this; return [R.sigge, R.katt12, R.vegas].filter((q) => q.syns && q.y === null && langd(q.x - v.x, q.z - v.z) < 9 && q.ror.fart < 0.3).map((q) => tillMattan(q.x, q.z)) }
  /** Vrider sig på stället. */
  *#vrider(till: number): Spel {
    let w = 0
    this.#hallning('sta')
    yield (dt) => {
      const d = vinkel(till - this.#b.v)
      w = mot1(w, klamp(d * 5, -3, 3), dt * 16)
      if (Math.abs(d) < 0.015 && Math.abs(w) < 0.3) return true
      this.#b.v += Math.abs(w * dt) > Math.abs(d) ? d : w * dt
      return false
    }
  }
  *#gar(X: number, Z: number, fart: number, v: number): Spel {
    // Står en katt mitt i vägen väntar han, och letar igen
    for (let n = 0; ; n++) {
      const p = vagen(this.#rum(), [this.#b.X, this.#b.Z], [X, Z]) ?? vagen({ klippare: this.#p, katter: [] }, [this.#b.X, this.#b.Z], [X, Z]) ?? [[X, Z] as P2]
      yield* this.#foljer(p, fart, 'ga')
      if (Math.hypot(X - this.#b.X, Z - this.#b.Z) < 0.002 || n > 20) break
    }
    yield* this.#vrider(v)
    this.#b.v = v
  }
  /** Följer hörnen exakt, så att ingenting kommer i vägen. Kroppen vrider sig mjukt dit den är på väg, och går sakta tills den har gjort det. */
  *#foljer(p: P2[], fart: number, gang: 'ga' | 'spring'): Spel {
    const b = this.#b; let i = 0, w = 0, stod = 0
    this.#hallning(gang)
    yield (dt) => {
      while (i < p.length && Math.hypot(p[i][0] - b.X, p[i][1] - b.Z) < 1e-4) i++
      if (i >= p.length) { this.#fart = 0; return true }
      const horn = Math.hypot(p[i][0] - b.X, p[i][1] - b.Z); let kvar = horn
      // Blicken en bit längre fram på vägen
      let j = i, fram = 0.3 + this.#fart * 0.12, ax = b.X, az = b.Z
      for (;;) { const l = Math.hypot(p[j][0] - ax, p[j][1] - az); if (l > fram) { ax += ((p[j][0] - ax) * fram) / l; az += ((p[j][1] - az) * fram) / l; break } fram -= l; ax = p[j][0]; az = p[j][1]; if (++j >= p.length) break }
      for (let n = i + 1; n < p.length; n++) kvar += Math.hypot(p[n][0] - p[n - 1][0], p[n][1] - p[n - 1][1])
      const d = Math.hypot(ax - b.X, az - b.Z) > 0.02 ? vinkel(Math.atan2(ax - b.X, az - b.Z) - b.v) : 0
      w = mot1(w, klamp(d * 7, -4.5, 4.5), dt * 30); b.v += w * dt
      let vill = Math.min(fart * mjuk((1.7 - Math.abs(d)) / 1.2), Math.sqrt(3.4 * kvar) + 0.03)
      // Bromsar in före ett skarpt hörn, i stället för att byta riktning i full fart
      if (i + 1 < p.length && horn > 0.01) vill = Math.min(vill, Math.hypot(HORN / Math.max(0.05, Math.abs(vinkel(mot(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]) - mot(b.X, b.Z, p[i][0], p[i][1])))), Math.sqrt(3.4 * horn)))
      // Springer inte på en katt
      const S = Math.sin(b.v), C = Math.cos(b.v), katt = this.#forNara(b, S, C)
      if (katt) { vill = 0; if ((stod += dt) > 1.2) { stod = 0; this.#flytta(katt) } }
      this.#fart = mot1(this.#fart, vill, dt * (vill > this.#fart ? 2.4 : 5))
      for (let l = this.#fart * dt; l > 0 && i < p.length;) { const e = Math.hypot(p[i][0] - b.X, p[i][1] - b.Z); if (e <= l) { b.X = p[i][0]; b.Z = p[i][1]; l -= e; i++ } else { b.X += ((p[i][0] - b.X) * l) / e; b.Z += ((p[i][1] - b.Z) * l) / e; l = 0 } }
      this.#hallning(gang === 'spring' && this.#fart > 0.9 ? 'spring' : this.#fart > 0.05 ? 'ga' : 'sta')
      return false
    }
    this.#fart = 0; this.#hallning('sta')
  }
  #forNara(b: Fot, S: number, C: number): Varelse | null {
    const { R } = this
    for (const q of [R.sigge, R.katt12, R.vegas]) {
      if (!q.syns || q.y !== null || langd(q.x - this.v.x, q.z - this.v.z) > 2) continue
      const [X, Z] = tillMattan(q.x, q.z), l = (X - b.X) * S + (Z - b.Z) * C, t = Math.abs((X - b.X) * C - (Z - b.Z) * S)
      if (l > 0 && l < 0.6 + this.#fart * 0.35 && t < 0.45) return q
    }
    return null
  }
  /** En plats att sitta på med benen rakt fram: bredvid klipparen, eller nära (X, Z). Helst med ansiktet mot gatan. */
  #sittplats(X?: number, Z?: number): Fot | null {
    const r = this.v.slump, R = this.#rum(), p = this.#p, s = Math.sin(p.v), c = Math.cos(p.v), at = r() < 0.5 ? 1 : -1
    for (const ut of [0.95, 1.2, 1.5, 1.9]) for (const h of [at, -at]) for (const bak of [-0.7, -0.2, -1.1]) {
      const x = X === undefined ? p.X + c * ut * h + s * bak : X + (ut - 0.95) * h, z = Z === undefined ? p.Z - s * ut * h + c * bak : Z + bak + 0.7
      if (ledigt(R, x, z) < 0.12) continue
      for (const a of [mellan(r, -0.5, 0.5), 0.9 * at, -0.9 * at]) {
        const fx = x + Math.sin(a) * 0.6, fz = z + Math.cos(a) * 0.6
        if (Math.min(inom(fx, fz), tillSkapen(fx, fz), tillKlipparen(p, fx, fz)) > 0.15 && vagen(R, [this.#b.X, this.#b.Z], [x, z])) return { X: x, Z: z, v: a }
      }
    }
    return null
  }
  /** Tittar upp när en bil kör förbi. */
  #seBil() {
    const { v } = this, T = this.#tid
    if (this.#ser && T > this.#ser.till) this.#ser = null
    if (this.#ser || T < this.#sag || v.ror.hallning === 'jubla' || v.ror.hallning === 'spring') return
    this.#sag = T + 0.5
    for (const b of this.R.bilar) if (b.syns && b.igang && b.v > 1 && langd(b.x - v.x, b.z - v.z) < 17 && Math.abs(vinkel(mot(v.x, v.z, b.x, b.z) - v.yaw)) < 1.5) {
      this.#ser = { o: b, h: 1, till: T + mellan(v.slump, 1.6, 3) }; this.#sag = T + mellan(v.slump, 9, 20); this.inre.notera('klipparen ser en bil')
      return
    }
  }

  // --- Katterna ------------------------------------------------------------------------------------------------------------------------------
  /** Letar katter längs banan en liten bit fram i tiden: de går undan i god tid, och är någon ändå för nära får barnet stanna. */
  #katterna() {
    const { R, k, v } = this, igang = this.#klipper && (this.#hall > 0 || v.gor === 'väntar')
    this.#katt = null
    for (const q of [R.sigge, R.katt12, R.vegas]) {
      if (!q.syns || q.y !== null || langd(q.x - k.x, q.z - k.z) > 8) continue
      const [X, Z] = tillMattan(q.x, q.z), a = q.yaw - UTE12, f = q.framme ? 0 : q.ror.fart
      if (!igang) { if (this.#fart > 1 && langd(q.x - v.x, q.z - v.z) < 1.7) this.#flytta(q); continue }
      let nara = 9, strax = 9
      for (let i = 0; i < STRAX.length; i++) {
        const u = STRAX[i], w = Math.min(u, 1) * f, d = this.#dit(u, X + Math.sin(a) * w, Z + Math.cos(a) * w)
        strax = Math.min(strax, d); if (u < 1) nara = Math.min(nara, d)
      }
      if (strax < UNDAN) this.#flytta(q)
      if (nara < STOPP) this.#katt = q
    }
  }
  /** Meter från en punkt till klipparen eller barnet om u sekunder. */
  #dit(u: number, X: number, Z: number) { const q = this.bana.vid(this.#t + u, this.#q); bakom(q, this.#f); return Math.min(tillKlipparen(q, X, Z), Math.hypot(X - this.#f.X, Z - this.#f.Z) - KROPP) }
  #flytta(q: Varelse) {
    if (q.vikt && this.#flyr.get(q) !== q.manus) return // har något viktigare för sig
    if (q.vikt && (!q.framme || q.gor === 'undan klipparen')) return // är redan på väg
    const m = this.#undan(q)
    this.#flyr.set(q, m); this.R.satt(q, m, 1)
  }
  /** Reser sig och går, eller springer om det är bråttom, sätter sig en bit bort och följer klipparen med blicken. */
  *#undan(q: Varelse): Manus {
    const { R, k } = this, r = q.slump, [X, Z] = tillMattan(q.x, q.z), brattom = this.#dit(0, X, Z) < 2.1, p = this.#tillflykt(q, X, Z)
    q.gor = 'undan klipparen'; q.stilla = 'sta'; q.mal = null; this.inre.notera('katt undan klipparen')
    if (p) yield* R.ga(q, p.x, p.z, brattom ? 3.4 : 1.3, brattom ? 'spring' : 'ga', mot(p.x, p.z, k.x, k.z))
    q.gor = 'tittar på klipparen'
    yield* R.gor(q, 'sitt', mellan(r, 7, 16), this.blick)
    if (r() < 0.5) yield* R.gor(q, 'tvatta', mellan(r, 3, 6))
    this.inre.omigen(q)
  }
  /** Dit katten går: inte ut på gatan, inte i klipparens väg den närmaste stunden, och inte tätt förbi den på vägen dit. Katten på 12 tar gärna trappan. */
  #tillflykt(q: Varelse, X: number, Z: number): Punkt | null {
    const F = this.R.falt, nu = this.#dit(0, X, Z), a0 = q.slump() * 6
    let bast: Punkt | null = null, mest = -99
    const prova = (x: number, z: number, extra: number) => {
      const p = F.plats(x, z, 0.34, 0.7, 1)
      if (!p || F.gata(p.x, p.z) < 1) return
      const [A, B] = tillMattan(p.x, p.z), l = Math.hypot(A - X, B - Z)
      let fri = 9
      for (let u = 0; u <= 24; u += 1.5) fri = Math.min(fri, this.#dit(u, A, B))
      if (fri < UNDAN + 0.1 || l < 0.8) return
      let tatt = 9
      for (let i = 1; i < 6; i++) tatt = Math.min(tatt, this.#dit(0, X + ((A - X) * i) / 6, Z + ((B - Z) * i) / 6))
      const varde = Math.min(fri, 3) - l * 0.22 + extra + (F.rakt(q.x, q.z, p.x, p.z, 0.25) ? 0.8 : 0) - Math.max(0, Math.min(nu, 1.3) - tatt) * 3
      if (varde > mest) { mest = varde; bast = p }
    }
    for (const l of [2.4, 3.8, 5.4, 7.5]) for (let i = 0; i < 12; i++) { const a = a0 + (i * Math.PI) / 6; prova(q.x + Math.sin(a) * l, q.z + Math.cos(a) * l, 0) }
    { const [x, z] = ur12(0.1, 0.75); prova(x, z, q === this.R.katt12 ? 1.4 : -0.5) }
    return bast
  }

  // --- Ut i världen ----------------------------------------------------------------------------------------------------------------------------
  /** Barnets plats bakom styret i ramen, med markens lutning: styret lutar med klipparen, och barnet följer efter en bit. Kräver att klipparen är skriven. */
  #bakom(ut: Fot) {
    const { k } = this, p = this.#p, g = paKlipparen(k, 0, KLIPPARE.styre.y, KLIPPARE.styre.z, this.#g), [X, Z] = tillMattan(g.x, g.z), b = KLIPPARE.bakhjul, z = b + (KLIPPARE.styre.z - b) * Math.cos(p.tipp) - KLIPPARE.styre.y * Math.sin(p.tipp)
    bakom(p, ut)
    ut.X += (X - p.X - Math.sin(p.v) * z) * FOLJER; ut.Z += (Z - p.Z - Math.cos(p.v) * z) * FOLJER
  }
  #skriv(dt: number) {
    const { k, v } = this, p = this.#p, fx = k.x, fz = k.z, F = this.#fore, hopp = !dt || F.yaw !== F.yaw
    if (this.#parkerad) Object.assign(p, PARKERAD); else { this.bana.vid(this.#t, p); p.tipp = p.tipp * mjuk(this.#lyft) + this.#knyck }
    stall(k, p); const { x, z } = k, s = Math.sin(k.yaw), c = Math.cos(k.yaw)
    k.fart = hopp ? 0 : ((x - fx) * s + (z - fz) * c) / dt
    this.blick.x = x; this.blick.y = k.y + 0.5; this.blick.z = z
    // Barnet
    const f = this.#f
    if (this.#fri) Object.assign(f, this.#b); else this.#bakom(f)
    const [bx, bz] = ur12(f.X, f.Z), by = vinkel(UTE12 + f.v), R = v.ror
    R.fart = hopp ? 0 : (langd(bx - F.x, bz - F.z) / dt) * (this.#fri || k.fart >= -0.02 ? 1 : -1); R.svang = hopp ? 0 : vinkel(by - F.yaw) / dt
    F.x = v.x = bx; F.z = v.z = bz; F.yaw = v.yaw = by; v.y = null; R.hallning = v.stilla
    const o = this.#ser
    if (o) { this.#mal.x = o.o.x; this.#mal.z = o.o.z; this.#mal.y = o.h === o.h ? hojd(o.o.x, o.o.z) + o.h : this.R.kamera.y; v.mal = this.#mal } else v.mal = null
  }
}
