/**
 * Kameran som följer någon på gatan. Den håller sig på samma sida och på samma avstånd, och besökaren vrider och zoomar som vanligt (OrbitControls).
 * Kommer ett hus eller en häck emellan går den runt till en fri sida, eller närmare om det inte finns någon.
 * Fyrverkerierna på nyår följs från marken: kameran står still, och besökaren vrider blicken i stället för att åka runt.
 */
import { MathUtils, Quaternion, Spherical, Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { hojd } from '../../varld/gata/hojd'
import type { Foljbar } from '../../varld/liv/typer'
import { AVFYRNING } from '../../varld/nyar/platser'
import type { Lage } from '../../varld/typer'
import { Busblick } from './bus'
import type { Gang } from './ga'
import { iBuske, iKrona, underTak, vaxtSkymmer } from './hinder'
import { Himmelsblick, lyftBlick } from './himmel'
import { fjader, Rundblick } from './rundblick'

/** Avstånd i meter och vinkel över marken i radianer när man börjar följa. */
const AVSTAND: Record<Foljbar['id'], [avstand: number, over: number]> = {
  sigge: [2.7, 0.24], katt12: [2.7, 0.24], vegas: [3.4, 0.24], nisse: [3.8, 0.2], tomte: [17, 0.16], skottare: [6.5, 0.24], klippare: [4.6, 0.26], lastare: [14.5, 0.25], v70: [8.5, 0.22], ladcykel: [6, 0.22], hare: [4.2, 0.2], radjur: [7.5, 0.18], firare: [8.4, 0.26], himlen: [6, 0]
}
/** Så lugnt vrider sig kameran när ingen rör den. Radianer per sekund. */
const DRIV = 0.035
const RIKTNINGAR = 16
/** En katt innanför ett fönster: avståndet, och så långt från riktningen ut från väggen kameran får stå, radianer. Står det en buske framför rutan tittar kameran brantare, över den. */
const FRAMFOR = 0.85, FONSTER = [[3.6, 0.1], [4.2, 0.1], [3.6, 0.24], [3.6, 0.36]] as const
/** På nyår sitter Vegas svart framför den svarta ugnen i köket: så långt åt sidan, radianer, syns han mot den ljusa dörren i stället. */
export const VEGAS = 0.24
/** På nyår har Johnny rast. Då är det han som visas och inte maskinen, framifrån och nära, utan den mörka gaveln han står vid. */
const RAST = [7.5, 0.45] as const
/** Barnet på 12 i en smal bild: så långt bort att också klipparen får plats. */
const SMAL = [5.4, 0.28] as const
/** Så många sekunder efter barnet på 12 kommer kameran. */
const LUGN = 0.35
/** En nisse som tänder något: kameran backar så mycket och tittar så många meter högre. */
const BUS = { bak: 0.75, upp: 1.1 }
/** Så långt i förväg ser kameran att det blir trångt, sekunder. */
const FORE = 0.45
/** Runt ett hushörn går kameran så långt utanför väggen, meter, och så fort kommer den ut, sekunder. */
const KNUFF = { luft: 0.5, tid: 0.24 }
/** Den som tittar på himlen: så långt fram ligger punkten som OrbitControls vrider runt, och så litet och stort får utsnittet bli, grader. */
const FRAM = 6, ZOOM = [28, 80] as const

const varv = (v: number) => Math.atan2(Math.sin(v), Math.cos(v))

export class Foljare {
  #mot = new Vector3()
  #nu = new Vector3()
  #sf = new Spherical()
  #tmp = new Vector3()
  /** Så långt den som följs hinner på FORE sekunder. */
  #fram = new Vector3()
  /** Blicken förra bilden, och om den är satt. */
  #vand = new Quaternion()
  #vant = false
  /** Så långt kameran just nu är knuffad ut från en vägg. */
  #knuff = { x: 0, z: 0, vx: 0, vz: 0 }
  /** Avståndet som besökaren valt. Kameran kan stå närmare när något är i vägen. */
  #avstand: number
  /** Så stor del av det avståndet som är fritt, gånger det som kameran har backat för en nisse som busar. */
  #fritt = 1
  #frittfart = 0
  #rast: boolean
  #vrid = 0
  #vridnu = 0
  #letat = 0
  #orord = 9
  /** Dit kameran ska från den som följs, om väggarna kom först när åkningen börjat. */
  #om: Vector3 | null = null
  #sag = false
  /** Riktningen ut från fönstret som den som följs sitter i, när kameran ställde sig, och hur långt åt sidorna det går att stå. */
  #utat: number | null = null
  #sidor = [0, 0]
  #bus = 0
  #himmel: Himmelsblick | null = null
  /** Nissarna på nyår: blicken på det de busar med. */
  #blick: Busblick | null = null
  /** Han på 7 när han blåser löv: runt huset, längs häcken och över taket. Då räcker det inte att hålla sig på samma sida. */
  #runt: Rundblick | null = null
  #gar = { x: 0, z: 0 }
  /** Har kameran landat hos honom? */
  #framme = false
  /** Barnet på 12 ses från gatan: så mycket brantare tittar kameran just nu för att se över elskåpen, och om besökaren har valt en egen sida. */
  #lyft = 0; #lyftfart = 0
  #valt = false; #hall = NaN
  /** Där kameran ställdes senast, från punkten den ser på. */
  #stod = new Spherical(); #hjul = new Spherical()

  constructor(public vem: Foljbar, private k: PerspectiveCamera, private s: OrbitControls, private gang: Gang, public lage: Lage, private nyar = false, stilla = false) {
    this.#rast = this.#harRast
    this.#avstand = AVSTAND[vem.id][0]
    s.enablePan = false
    s.maxDistance = vem.id === 'tomte' ? 90 : this.#blaser ? 26 : 45
    if (vem.id === 'himlen') {
      this.#himmel = new Himmelsblick()
      this.#himmel.stilla = stilla
      s.minPolarAngle = Math.PI / 2 - 0.45
      s.maxPolarAngle = Math.PI / 2 + 1.15
      s.rotateSpeed = -0.24 // himlen man tar tag i följer med fingret, som när man går på gatan
    }
    if (vem.id === 'nisse' && nyar) { this.#blick = new Busblick(); this.#blick.stilla = stilla; this.#blick.borja(vem, this.#busar) }
    void gang.laddaVaggar(lage)
    this.#punkt(this.#mot)
  }

  /** Hararna och rådjuren är mest inne bland stammarna, och springer fort in på tomterna. */
  get #vilt() { return this.vem.id === 'hare' || this.vem.id === 'radjur' }
  get #blaser() { return this.vem.id === 'skottare' && this.lage === 'dag' }
  get #harRast() { return this.nyar && this.vem.id === 'lastare' && this.vem.hojd < 2.5 }
  #punkt = (ut: Vector3) => { const p = this.#blick?.punkt ?? this.vem.plats; return ut.set(p.x, p.y + (this.#utat === null ? this.vem.hojd * 0.12 : 0) + BUS.upp * this.#bus, p.z) }
  /** Punkten just nu. Barnet på 12 drar, skjuter på och vänder tvärt: där följer den mjukt efter, så att bilden inte rycker med i varje steg. */
  #lugnt(dt: number) {
    const n = this.#punkt(this.#nu), m = this.#mot, g = this.#gar, b = this.vem.blickfang
    if (!b) return
    { const l = b.fram(), { yaw } = this.vem.plats; n.x += Math.sin(yaw) * l; n.z += Math.cos(yaw) * l }
    if (m.distanceToSquared(n) > 9) { g.x = g.z = 0; return } // flyttad i ett hopp
    ;[n.x, g.x] = fjader(m.x, n.x, g.x, LUGN, dt); [n.z, g.z] = fjader(m.z, n.z, g.z, LUGN, dt)
  }
  /** Nissens bus: kameran följer platsen där det tänds, och blicken det som far iväg. Den som själv drar i bilden får ha blicken i fred. */
  #busa(dt: number, mot: Vector3, far = this.#orord > 1.5) {
    const b = this.#blick, k = this.k, l = Math.hypot(mot.x - k.position.x, mot.z - k.position.z)
    b?.stega(dt, this.vem, k.position, Math.atan2(mot.y - k.position.y, l), MathUtils.degToRad(k.fov), far)
  }
  /** Hållet där man ser både den som tänder och dit den springer och gömmer sig: med ryggen från gömstället. null när ingen busar. */
  get #mittemot() {
    const b = this.#blick, q = b?.bus && b.vikt > 0.5 ? b.bus.undan.get(b.bus.vem) : null
    return b?.bus && q ? Math.atan2(b.bus.x - q.x, b.bus.z - q.z) : null
  }
  /** Lodrät bildvinkel när kameran landar. */
  get fov() { return this.#himmel?.fov ?? (this.k.aspect < 0.85 ? 58 : 42) + (this.vem.id === 'firare' ? 8 : 0) }
  /** Gick katten in, eller ut igen, sedan kameran ställde sig? Då ska den flytta sig mjukt till rätt sida av rutan. */
  get flyttad() { const ut = this.vem.utat?.() ?? null; return (ut === null) !== (this.#utat === null) || (ut !== null && Math.abs(varv(ut - this.#utat!)) > 0.5) }

  /** Var kameran ska landa: snett bakom, på en sida där ingenting skymmer. */
  start() {
    if (this.#himmel) {
      this.#himmel.valj(this.vem.plats, this.k)
      return { fran: this.#himmel.fran.clone(), mot: this.#himmel.mot(FRAM, new Vector3()) }
    }
    this.#utat = this.vem.utat?.() ?? null
    const tomt = this.#blaser ? this.gang.tomt7 : null
    this.#runt = null
    if (tomt) {
      const [r, over] = AVSTAND.skottare, m = this.#punkt(this.#mot), v = (this.#runt = new Rundblick(tomt)).borja(m, this.vem.plats.yaw + Math.PI - 0.7, r, over)
      this.#sag = true; this.#framme = false; this.#gar.x = this.#gar.z = 0
      this.#sf.set(r, Math.PI / 2 - over, v)
      return { fran: this.#runt.stall(m, v, r, over, new Vector3()), mot: m.clone() }
    }
    const m = this.#punkt(this.#mot), ut = this.#utat, [r, over] = ut === null ? (this.#rast ? RAST : this.vem.blickfang && this.k.aspect < 0.85 ? SMAL : AVSTAND[this.vem.id]) : (FONSTER.find(([l, o]) => this.#frihet(ut, l, o) > 0.95) ?? FONSTER[0]), { x, z, yaw } = this.vem.plats, avf = Math.atan2(AVFYRNING.x - x, AVFYRNING.z - z)
    // Grannarna på gräset ses från söder, med avfyrningen och himlen bakom dem och utan någon stam framför
    const bak = ut !== null ? ut + (this.nyar && this.vem.id === 'vegas' ? VEGAS : 0) : this.#rast ? avf : this.vem.id === 'firare' ? avf + Math.PI + 0.22 : (this.vem.blickfang?.ut() ?? this.#mittemot ?? yaw + Math.PI - 0.7)
    this.#avstand = r
    this.#fritt = 1
    this.#sag = this.gang.redo && !this.#blaser // hans egen karta kommer med väggarna
    if (this.#utat !== null) this.#sidor = [-1, 1].map((at) => { let d = 0; while (d < FRAMFOR && this.#frihet(this.#utat! + at * (d + 0.1), r, over) > 0.5) d += 0.1; return at * d })
    const v = this.#basta(bak, r, over)
    this.#lyft = this.#over(v, over); this.#lyftfart = 0
    this.#sf.set(r * Math.max(0.35, this.#frihet(v, r, over + this.#lyft)), Math.PI / 2 - over - this.#lyft, v)
    return { fran: this.#ovan(new Vector3().setFromSpherical(this.#sf).add(m)), mot: m.clone() }
  }
  /** Så mycket brantare än `over` det behövs från hållet v: över det som står i vägen, och över en bil som kör förbi där kameran är. */
  #over(v: number, over: number) {
    const b = this.vem.blickfang, m = this.#mot, r = this.#avstand
    if (!b) return 0
    const x = m.x + Math.sin(v) * Math.cos(over) * r, z = m.z + Math.cos(v) * Math.cos(over) * r, g = b.golv(x, z)
    return Math.max(0, b.over(v, r) - over, g ? Math.asin(MathUtils.clamp((hojd(x, z) + g - m.y) / r, 0, 0.95)) - over : 0)
  }
  /** Medan kameran är på väg dit: samma plats runt den som rör sig. Kom väggarna först nu väljs platsen om, annars kan den ligga inne i ett hus. */
  landning(fran: Vector3, mot: Vector3, dt: number) {
    if (this.#himmel) {
      this.#himmel.stega(dt, this.vem.plats, this.k)
      fran.copy(this.#himmel.fran)
      this.#himmel.mot(FRAM, mot)
      return
    }
    this.#busa(dt, mot, false) // blicken lyfts först när kameran är framme
    if (!this.#sag && this.gang.redo) { const p = this.start(); this.#om = p.fran.sub(p.mot) }
    if (this.#runt) {
      if (this.#om) { this.#runt.mjukt(this.#tmp.subVectors(fran, mot).sub(this.#om), this.#nu.subVectors(mot, this.#mot)); this.#om = null }
      this.#runda(dt, false)
      this.#runt.stall(this.#mot, this.#sf.theta, this.#sf.radius, Math.PI / 2 - this.#sf.phi, fran)
      mot.copy(this.#mot).add(this.#runt.bredvid)
      return
    }
    this.#lugnt(dt)
    fran.add(this.#tmp.subVectors(this.#nu, mot))
    mot.copy(this.#nu)
    if (this.#om) fran.lerp(this.#tmp.copy(this.#nu).add(this.#om), 1 - Math.exp(-dt * 6))
    this.#ovan(fran)
    this.#mot.copy(this.#nu)
  }

  /** `zoom` = tangenterna + och -. `drar` = besökaren håller i bilden. */
  stega(dt: number, zoom: number, drar: boolean) {
    if (this.#himmel) return this.#upp(this.#himmel, dt, zoom, drar)
    if (this.#runt) return this.#stegaRunt(dt, zoom, drar)
    const { k, s } = this, t = s.target
    k.position.x -= this.#knuff.x; k.position.z -= this.#knuff.z
    // En nisse på väg att tända något syns lite längre ifrån, och det som far i väg får plats ovanför
    const bus = this.#busar ? 1 : 0
    if (bus || this.#bus) this.#bus += (bus - this.#bus) * (1 - Math.exp(-dt * 1.5))
    this.#busa(dt, t)
    this.#lugnt(dt)
    // Höjden följer mjukt, så att kameran inte studsar med sprången
    const flytt = this.#tmp.subVectors(this.#nu, this.#mot)
    flytt.y *= 1 - Math.exp(-dt * 5)
    this.#mot.add(flytt)
    if ((this.#blick || this.#vilt) && dt > 0) this.#fram.lerp(this.#ute.copy(flytt).multiplyScalar(FORE / dt), 1 - Math.exp(-dt * 8))
    t.add(flytt); k.position.add(flytt)
    // Målet dras in mot den som följs, om åkningen landade en bit bredvid
    const fel = this.#tmp.subVectors(this.#mot, t).multiplyScalar(1 - Math.exp(-dt * 6))
    t.add(fel); k.position.add(fel)
    if (this.#lyft) { const f = this.#sf.setFromVector3(this.#tmp.subVectors(k.position, t)); f.phi += this.#lyft; k.position.setFromSpherical(f).add(t) }
    // Tillbaka till det valda avståndet innan OrbitControls räknar, så att zoomen gäller det och inte det förkortade
    k.position.sub(t).multiplyScalar(1 / this.#fritt).add(t)
    if (zoom) s.dollyIn(Math.exp(-zoom * dt * 1.1))
    s.dampingFactor = 1 - Math.exp(-dt * 6)
    if (dt > 0) s.update()
    this.#sf.setFromVector3(this.#tmp.subVectors(k.position, t))
    this.#avstand = this.#sf.radius
    // Kör Johnny i väg efter rasten behövs avståndet till hela maskinen igen
    if (this.#rast && !this.#harRast) { this.#avstand += (AVSTAND.lastare[0] - this.#avstand) * (1 - Math.exp(-dt * 1.2)); this.#rast = this.#avstand < AVSTAND.lastare[0] - 0.2 }
    this.#orord = drar ? 0 : this.#orord + dt
    const vy = this.vem.blickfang, vald = Math.PI / 2 - this.#sf.phi, bak = 1 + BUS.bak * this.#bus
    if (vy) {
      if (!drar) this.#hall = this.#sf.theta; else if (Math.abs(varv(this.#sf.theta - this.#hall)) > 0.06) this.#valt = true
      ;[this.#lyft, this.#lyftfart] = fjader(this.#lyft, Math.max(this.#over(this.#sf.theta - 0.15, vald), this.#over(this.#sf.theta, vald), this.#over(this.#sf.theta + 0.15, vald)), this.#lyftfart, 0.7, dt)
    }
    const over = vald + this.#lyft
    this.#letat -= dt
    if (this.#letat <= 0) {
      this.#letat = 0.3
      const MEST = this.#blick ? 1.5 : 0.8, b = this.#basta(this.#sf.theta, this.#avstand, over), d = varv(b - this.#sf.theta)
      this.#vrid = Math.abs(d) > 0.05 && this.#orord > 1.5 ? MathUtils.clamp(d * (this.#blick ? 1.6 : 0.9), -MEST, MEST) : this.#orord > 6 && this.#utat === null ? DRIV : 0
      // Står en stam mitt framför djuret går kameran runt den
      if (this.#vilt && this.#orord > 1.5 && Math.abs(d) <= 0.05) { const p = this.vem.plats, c = k.position; if (this.gang.fri(p.x, p.y, p.z, c.x, c.y, c.z) === 1 && this.gang.fri(p.x, p.y, p.z, c.x, c.y, c.z, true) < 1) this.#vrid = 0.3 }
      // Hos barnet på 12 går den sakta över till rätt sida när raden vänder, eller så nära det är fritt, om inte besökaren har valt en egen
      if (vy && (!this.#valt || Math.abs(d) <= 0.05)) { const fort = Math.abs(d) > 0.05 ? MEST : 0.24; this.#vrid = drar || this.#valt ? 0 : MathUtils.clamp(varv(this.#basta(vy.ut(), this.#avstand, over) - this.#sf.theta) * 0.5, -fort, fort) }
      const mitt = this.#orord > 4 ? this.#mittemot : null, e = mitt === null ? 0 : varv(mitt - this.#sf.theta)
      if (Math.abs(e) > 0.8 && Math.abs(d) <= 0.05) this.#vrid = Math.sign(e) * Math.min(0.4, (Math.abs(e) - 0.7) * 0.5)
      // Hänger nissen i ett fönsterbleck är det bara fritt ut från väggen: dit, runt den sida där det är friast
      const ut = this.#blick && this.#orord > 1.5 && this.vem.vidFonster?.() ? varv(this.vem.plats.yaw + Math.PI - this.#sf.theta) : 0
      if (Math.abs(ut) > 0.7) {
        const trangt = (v: number) => [0.2, 0.4, 0.6, 0.8].reduce((s, u) => s - this.#frihet(this.#sf.theta + v * u, this.#avstand, over), Math.abs(v) * 0.12)
        this.#vrid = Math.sign(trangt(ut) <= trangt(ut - Math.sign(ut) * 2 * Math.PI) ? ut : -ut) * MEST
      }
    }
    // En nisse springer tätt intill väggarna: då får kameran gå runt fortare, men den svänger mjukt in i det
    this.#vridnu = this.#blick || vy || this.#vilt ? (drar ? 0 : this.#vridnu + (this.#vrid - this.#vridnu) * (1 - Math.exp(-dt * (vy || this.#vilt ? 2.5 : 7)))) : this.#vrid
    if (this.#vridnu && !drar) this.#sf.theta += this.#vridnu * dt
    if (this.#utat !== null) this.#sf.theta = this.#framfor(this.#sf.theta)
    let vill = this.#frihet(this.#sf.theta, this.#avstand * bak, over) * bak
    // Nissarna och djuren springer runt hörn och in bland träd: är det trångt dit kameran är på väg börjar den dra sig in i tid
    if (this.#blick || this.#vilt) { this.#mot.add(this.#fram); vill = Math.min(vill, this.#frihet(this.#sf.theta + this.#vridnu * FORE, this.#avstand * bak, over) * bak); this.#mot.sub(this.#fram) }
    // Bakom en nisse som busar står kameran längre bort: då dras den in mjukare när något kommer emellan. Hos barnet på 12 snuddar bara hörnet på ett elskåp vid sikten en bild eller två, och dem ser den snart över
    if ((this.#blick || vy) && dt > 0) { const tid = vill < this.#fritt && !vy ? 0.3 : 1.1, w = 2 / tid, e = Math.exp(-w * dt), g = this.#fritt - vill, h = (this.#frittfart + w * g) * dt; this.#fritt = vill + (g + h) * e; this.#frittfart = (this.#frittfart - w * h) * e }
    else this.#fritt += (vill - this.#fritt) * (1 - Math.exp(-dt * (vill < this.#fritt ? 9 : 1.6)))
    this.#sf.radius = this.#avstand * this.#fritt
    this.#sf.phi -= this.#lyft
    k.position.setFromSpherical(this.#sf).add(t)
    // Springer den runt ett hörn hinner kameran inte alltid dra sig in: då går den utanför väggen i stället för genom den
    if (this.#blick) {
      const p = this.gang.utanfor(k.position.x, k.position.z, KNUFF.luft, this.#prov), w = 2 / KNUFF.tid, e = Math.exp(-w * dt), n = this.#knuff
      for (const a of ['x', 'z'] as const) { const v = `v${a}` as const, g = n[a] - p[a], h = (n[v] + w * g) * dt; n[a] = p[a] + (g + h) * e; n[v] = (n[v] - w * h) * e }
      k.position.x += this.#knuff.x; k.position.z += this.#knuff.z
      const q = this.gang.utanfor(k.position.x, k.position.z, 0.06, this.#prov) // hann den inte ut
      n.x += q.x; n.z += q.z; k.position.x += q.x; k.position.z += q.z
    }
    this.#ovan(k.position)
    const b = this.#blick
    k.lookAt(b && (b.upp || b.vikt) ? lyftBlick(k.position, this.#tmp.copy(t).add(b.ut), MathUtils.radToDeg(b.upp)) : t)
    // Tätt intill en nisse blir varje steg en stor vridning: blicken följer med en aning efter
    if (b) { this.#vand.slerp(k.quaternion, this.#vant ? 1 - Math.exp(-dt * (drar ? 60 : 9)) : 1); k.quaternion.copy(this.#vand); this.#vant = true }
  }
  /** Följer honom på 7, med hans ryck utjämnade, och går runt till en fri sida. */
  #runda(dt: number, drar: boolean) {
    const n = this.#punkt(this.#nu), m = this.#mot, g = this.#gar, f = this.#sf
    if (m.distanceToSquared(n) > 9) { m.copy(n); g.x = g.z = 0 }
    ;[m.x, g.x] = fjader(m.x, n.x, g.x, 0.4, dt); [m.z, g.z] = fjader(m.z, n.z, g.z, 0.4, dt); m.y += (n.y - m.y) * (1 - Math.exp(-dt * 5))
    this.#orord = drar ? 0 : this.#orord + dt
    f.theta += this.#runt!.stega(dt, m, f.theta, f.radius, Math.PI / 2 - f.phi, this.#orord > 1.5, this.#orord > 6 ? DRIV : 0)
  }
  #stegaRunt(dt: number, zoom: number, drar: boolean) {
    const { k, s } = this, t = s.target, f = this.#sf, r = this.#runt!, over = () => Math.PI / 2 - f.phi
    // Den som drar i bilden under åkningen avbryter den: resten av vägen går då mjukt
    if (!this.#framme) { this.#framme = true; r.mjukt(this.#tmp.copy(k.position).sub(r.stall(this.#mot, f.theta, f.radius, over(), this.#prov)), this.#nu.subVectors(t, this.#mot)) }
    // Hjulet och fingret flyttar kameran redan när de kommer, mellan bilderna: samma vridning och zoom gäller platsen som besökaren har valt
    else {
      const h = this.#hjul.setFromVector3(this.#tmp.subVectors(k.position, t)), p = this.#stod
      f.theta += varv(h.theta - p.theta); f.phi = MathUtils.clamp(f.phi + h.phi - p.phi, s.minPolarAngle, s.maxPolarAngle); f.radius = MathUtils.clamp((f.radius * h.radius) / p.radius, s.minDistance, s.maxDistance)
    }
    t.copy(this.#mot)
    // OrbitControls räknar från platsen som besökaren har valt, utan det som kameran själv lagt till
    k.position.setFromSpherical(f).add(t)
    if (zoom) s.dollyIn(Math.exp(-zoom * dt * 1.1))
    s.dampingFactor = 1 - Math.exp(-dt * 6)
    if (dt > 0) s.update()
    f.setFromVector3(this.#tmp.subVectors(k.position, t))
    this.#runda(dt, drar)
    r.stall(this.#mot, f.theta, f.radius, over(), k.position)
    k.lookAt(t.copy(this.#mot).add(r.bredvid))
    this.#stod.setFromVector3(this.#tmp.subVectors(k.position, t))
  }
  get #busar() { return this.vem.id === 'nisse' && this.nyar && !!this.vem.upptagen?.() && !this.vem.vidFonster?.() }

  /** Himlen: OrbitControls vrider runt en punkt strax framför, och sedan ställs kameran tillbaka. Då är det blicken som vrids, åt samma håll som man drar. */
  #upp(h: Himmelsblick, dt: number, zoom: number, drar: boolean) {
    const { k, s } = this, t = s.target, d = this.#tmp
    if (zoom) s.dollyIn(Math.exp(-zoom * dt * 1.1))
    s.dampingFactor = 1 - Math.exp(-dt * 6)
    if (dt > 0) s.update()
    d.subVectors(t, k.position)
    const l = d.length(), yaw = Math.atan2(d.x, d.z), lut = Math.asin(MathUtils.clamp(d.y / l, -1, 1))
    this.#orord = drar ? 0 : this.#orord + dt
    // Medan man drar, och tills bilden har stannat, gäller besökarens blick. Därifrån följer den sedan det som smäller
    if (this.#orord < 1.2) h.vand(yaw, lut)
    h.stega(this.#orord < 1.2 ? 0 : dt, this.vem.plats, k)
    // Närmare och längre bort: ett snävare eller vidare utsnitt, för man står kvar på marken
    if (Math.abs(l / FRAM - 1) > 1e-4) { k.fov = MathUtils.clamp(k.fov * (l / FRAM), ...ZOOM); k.updateProjectionMatrix() }
    k.position.copy(h.fran)
    k.lookAt(h.mot(FRAM, t))
  }

  /** Punkten där sikten börjar: den som följs, eller strax utanför rutan. */
  #oga() {
    const m = this.#mot, o = this.#ute, v = this.#utat
    let l = 0
    if (v !== null) for (l = 0.3; l < 3; l += 0.15) if (!underTak(o.set(m.x + Math.sin(v) * l, m.y, m.z + Math.cos(v) * l), 0.3)) break
    return l
  }
  #ute = new Vector3()
  #prov = new Vector3()
  #framfor = (v: number) => (this.#utat === null ? v : this.#utat + MathUtils.clamp(varv(v - this.#utat), this.#sidor[0], this.#sidor[1]))
  /** Hur stor del av vägen ut till kameran som är fri, 0,2 till 1. */
  #frihet(v: number, r: number, over: number) {
    const m = this.#mot, vag = r * Math.cos(over)
    if (this.vem.id === 'tomte' || m.y - hojd(m.x, m.z) > 6) return 1
    if (this.#utat !== null) {
      // Aldrig in genom rutan, och inte in i en vägg bredvid: det längsta avståndet där kameran står ute och ser rutan
      const l = this.#oga() + 0.4, o = this.#ute, p = this.#prov
      for (let d = vag; d > l; d -= 0.15) {
        p.set(m.x + Math.sin(v) * d, m.y + Math.tan(over) * d, m.z + Math.cos(v) * d)
        if (!underTak(p, 0.2) && !iBuske(p.x, p.y, p.z) && !vaxtSkymmer(o.x, o.y, o.z, p.x, p.y, p.z) && this.gang.fri(o.x, o.y, o.z, p.x, p.y, p.z) === 1) return d / vag
      }
      return Math.min(1, l / vag)
    }
    const o = this.vem.blickfang ? this.vem.plats : m // mitten av bilden ligger framför barnet på 12, och det är barnet som ska synas
    const l = this.gang.fri(o.x, m.y, o.z, m.x + Math.sin(v) * vag, m.y + Math.sin(over) * r, m.z + Math.cos(v) * vag)
    let fri = Math.max(this.#blick ? Math.min(0.2, 0.45 / vag) : 0.2, l < 1 ? l - 0.25 / vag : 1)
    // Nissarna busar gärna intill träd och husväggar
    if (this.#blick) for (const p = this.#prov; fri > 0.25; fri -= 0.06) { p.set(m.x + Math.sin(v) * vag * fri, m.y + Math.sin(over) * r * fri, m.z + Math.cos(v) * vag * fri); if (!iKrona(p.x, p.y, p.z) && !underTak(p, 0.2)) break }
    return fri
  }
  /** Den fria riktning som ligger närmast v. */
  #basta(v: number, r: number, over: number) {
    if (this.#frihet(v, r, over) > 0.95) return v
    let bast = v, poang = -Infinity
    for (let i = 0; i < RIKTNINGAR; i++) {
      const d = ((i + 1) >> 1) * (i % 2 ? 1 : -1) * ((2 * Math.PI) / RIKTNINGAR) * (this.#utat === null ? 1 : 0.3), p = this.#frihet(this.#framfor(v + d), r, over) - Math.abs(d) * 0.09
      if (p > poang) { poang = p; bast = this.#framfor(v + d) }
    }
    return bast
  }
  #ovan(p: Vector3) {
    p.y = Math.max(p.y, hojd(p.x, p.z) + (this.lage === 'jul' ? 0.45 : 0.35))
    return p
  }
}
