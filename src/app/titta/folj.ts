/**
 * Kameran som följer någon på gatan. Den håller sig på samma sida och på samma avstånd, och besökaren vrider och zoomar som vanligt (OrbitControls).
 * Kommer ett hus eller en häck emellan går den runt till en fri sida, eller närmare om det inte finns någon.
 * Fyrverkerierna på nyår följs från marken: kameran står still, och besökaren vrider blicken i stället för att åka runt.
 */
import { MathUtils, Spherical, Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { hojd } from '../../varld/gata/hojd'
import type { Foljbar } from '../../varld/liv/typer'
import { AVFYRNING } from '../../varld/nyar/platser'
import type { Lage } from '../../varld/typer'
import type { Gang } from './ga'
import { iBuske, underTak, vaxtSkymmer } from './hinder'
import { Himmelsblick } from './himmel'

/** Avstånd i meter och vinkel över marken i radianer när man börjar följa. */
const AVSTAND: Record<Foljbar['id'], [avstand: number, over: number]> = {
  sigge: [2.7, 0.24], katt12: [2.7, 0.24], vegas: [3.4, 0.24], nisse: [3.8, 0.2], tomte: [17, 0.16], skottare: [6.5, 0.24], lastare: [14.5, 0.25], v70: [8.5, 0.22], ladcykel: [6, 0.22], firare: [8.4, 0.26], himlen: [6, 0]
}
/** Så lugnt vrider sig kameran när ingen rör den. Radianer per sekund. */
const DRIV = 0.035
const RIKTNINGAR = 16
/** En katt innanför ett fönster: avståndet, och så långt från riktningen ut från väggen kameran får stå, radianer. Står det en buske framför rutan tittar kameran brantare, över den. */
const FRAMFOR = 0.85, FONSTER = [[3.6, 0.1], [4.2, 0.1], [3.6, 0.24], [3.6, 0.36]] as const
/** En nisse som tänder något: kameran backar så mycket och tittar så många meter högre. */
const BUS = { bak: 0.9, upp: 2.4 }
/** Den som tittar på himlen: så långt fram ligger punkten som OrbitControls vrider runt, och så litet och stort får utsnittet bli, grader. */
const FRAM = 6, ZOOM = [28, 80] as const

const varv = (v: number) => Math.atan2(Math.sin(v), Math.cos(v))

export class Foljare {
  #mot = new Vector3()
  #nu = new Vector3()
  #sf = new Spherical()
  #tmp = new Vector3()
  /** Avståndet som besökaren valt. Kameran kan stå närmare när något är i vägen. */
  #avstand: number
  /** Så stor del av det avståndet som är fritt, gånger det som kameran har backat för en nisse som busar. */
  #fritt = 1
  #vrid = 0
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

  constructor(public vem: Foljbar, private k: PerspectiveCamera, private s: OrbitControls, private gang: Gang, private lage: Lage, private nyar = false, stilla = false) {
    this.#avstand = AVSTAND[vem.id][0]
    s.enablePan = false
    s.maxDistance = vem.id === 'tomte' ? 90 : 45
    if (vem.id === 'himlen') {
      this.#himmel = new Himmelsblick()
      this.#himmel.stilla = stilla
      s.minPolarAngle = Math.PI / 2 - 0.45
      s.maxPolarAngle = Math.PI / 2 + 1.15
      s.rotateSpeed = -0.24 // himlen man tar tag i följer med fingret, som när man går på gatan
    }
    void gang.laddaVaggar(lage)
    this.#punkt(this.#mot)
  }

  #punkt = (ut: Vector3) => ut.set(this.vem.plats.x, this.vem.plats.y + (this.#utat === null ? this.vem.hojd * 0.12 : 0) + BUS.upp * this.#bus, this.vem.plats.z)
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
    const m = this.#punkt(this.#mot), ut = this.#utat, [r, over] = ut === null ? AVSTAND[this.vem.id] : (FONSTER.find(([l, o]) => this.#frihet(ut, l, o) > 0.95) ?? FONSTER[0]), { x, z, yaw } = this.vem.plats
    // Grannarna på gräset ses från söder, med avfyrningen och himlen bakom dem och utan någon stam framför
    const bak = this.#utat ?? (this.vem.id === 'firare' ? Math.atan2(x - AVFYRNING.x, z - AVFYRNING.z) + 0.22 : yaw + Math.PI - 0.7)
    this.#avstand = r
    this.#fritt = 1
    this.#sag = this.gang.redo
    if (this.#utat !== null) this.#sidor = [-1, 1].map((at) => { let d = 0; while (d < FRAMFOR && this.#frihet(this.#utat! + at * (d + 0.1), r, over) > 0.5) d += 0.1; return at * d })
    const v = this.#basta(bak, r, over)
    this.#sf.set(r * Math.max(0.35, this.#frihet(v, r, over)), Math.PI / 2 - over, v)
    return { fran: this.#ovan(new Vector3().setFromSpherical(this.#sf).add(m)), mot: m.clone() }
  }
  /** Medan kameran är på väg dit: samma plats runt den som rör sig. Kom väggarna först nu väljs platsen om, annars kan den ligga inne i ett hus. */
  landning(fran: Vector3, mot: Vector3, dt: number) {
    if (this.#himmel) {
      this.#himmel.stega(dt, this.vem.plats, this.k)
      fran.copy(this.#himmel.fran)
      this.#himmel.mot(FRAM, mot)
      return
    }
    if (!this.#sag && this.gang.redo) { const p = this.start(); this.#om = p.fran.sub(p.mot) }
    this.#punkt(this.#nu)
    fran.add(this.#tmp.subVectors(this.#nu, mot))
    mot.copy(this.#nu)
    if (this.#om) fran.lerp(this.#tmp.copy(this.#nu).add(this.#om), 1 - Math.exp(-dt * 6))
    this.#ovan(fran)
    this.#mot.copy(this.#nu)
  }

  /** `zoom` = tangenterna + och -. `drar` = besökaren håller i bilden. */
  stega(dt: number, zoom: number, drar: boolean) {
    if (this.#himmel) return this.#upp(this.#himmel, dt, zoom, drar)
    const { k, s } = this, t = s.target
    // En nisse på väg att tända något syns lite längre ifrån, och det som far i väg får plats ovanför
    const bus = this.#busar ? 1 : 0
    if (bus || this.#bus) this.#bus += (bus - this.#bus) * (1 - Math.exp(-dt * 1.5))
    this.#punkt(this.#nu)
    // Höjden följer mjukt, så att kameran inte studsar med sprången
    const flytt = this.#tmp.subVectors(this.#nu, this.#mot)
    flytt.y *= 1 - Math.exp(-dt * 5)
    this.#mot.add(flytt)
    t.add(flytt); k.position.add(flytt)
    // Målet dras in mot den som följs, om åkningen landade en bit bredvid
    const fel = this.#tmp.subVectors(this.#mot, t).multiplyScalar(1 - Math.exp(-dt * 6))
    t.add(fel); k.position.add(fel)
    // Tillbaka till det valda avståndet innan OrbitControls räknar, så att zoomen gäller det och inte det förkortade
    k.position.sub(t).multiplyScalar(1 / this.#fritt).add(t)
    if (zoom) s.dollyIn(Math.exp(-zoom * dt * 1.1))
    s.dampingFactor = 1 - Math.exp(-dt * 6)
    if (dt > 0) s.update()
    this.#sf.setFromVector3(this.#tmp.subVectors(k.position, t))
    this.#avstand = this.#sf.radius
    this.#orord = drar ? 0 : this.#orord + dt
    const over = Math.PI / 2 - this.#sf.phi, bak = 1 + BUS.bak * this.#bus
    this.#letat -= dt
    if (this.#letat <= 0) {
      this.#letat = 0.3
      const b = this.#basta(this.#sf.theta, this.#avstand, over), d = varv(b - this.#sf.theta)
      this.#vrid = Math.abs(d) > 0.05 && this.#orord > 1.5 ? MathUtils.clamp(d * 0.9, -0.8, 0.8) : this.#orord > 6 && this.#utat === null ? DRIV : 0
    }
    if (this.#vrid && !drar) this.#sf.theta += this.#vrid * dt
    if (this.#utat !== null) this.#sf.theta = this.#framfor(this.#sf.theta)
    const vill = this.#frihet(this.#sf.theta, this.#avstand * bak, over) * bak
    this.#fritt += (vill - this.#fritt) * (1 - Math.exp(-dt * (vill < this.#fritt ? 9 : 1.6)))
    this.#sf.radius = this.#avstand * this.#fritt
    this.#ovan(k.position.setFromSpherical(this.#sf).add(t))
    k.lookAt(t)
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
    const l = this.gang.fri(m.x, m.y, m.z, m.x + Math.sin(v) * vag, m.y + Math.sin(over) * r, m.z + Math.cos(v) * vag)
    return Math.max(0.2, l < 1 ? l - 0.25 / vag : 1)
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
