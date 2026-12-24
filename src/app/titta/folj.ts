/**
 * Kameran som följer någon på gatan. Den håller sig på samma sida och på samma avstånd, och besökaren vrider och zoomar som vanligt (OrbitControls).
 * Kommer ett hus eller en häck emellan går den runt till en fri sida, eller närmare om det inte finns någon.
 */
import { MathUtils, Spherical, Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { hojd } from '../../varld/gata/hojd'
import type { Foljbar } from '../../varld/liv/typer'
import type { Lage } from '../../varld/typer'
import type { Gang } from './ga'

/** Avstånd i meter och vinkel över marken i radianer när man börjar följa. */
const AVSTAND: Record<Foljbar['id'], [avstand: number, over: number]> = {
  sigge: [2.7, 0.24], katt12: [2.7, 0.24], vegas: [3.4, 0.24], nisse: [3.8, 0.2], tomte: [17, 0.16], skottare: [6.5, 0.24], lastare: [14.5, 0.25], v70: [8.5, 0.22], ladcykel: [6, 0.22], firare: [8, 1.2], himlen: [40, 0]
}
/** Så lugnt vrider sig kameran när ingen rör den. Radianer per sekund. */
const DRIV = 0.035
const RIKTNINGAR = 16

export class Foljare {
  #mot = new Vector3()
  #nu = new Vector3()
  #sf = new Spherical()
  #tmp = new Vector3()
  /** Avståndet som besökaren valt. Kameran kan stå närmare när något är i vägen. */
  #avstand: number
  #fritt = 1
  #vrid = 0
  #letat = 0
  #orord = 9
  /** Dit kameran ska från den som följs, om väggarna kom först när åkningen börjat. */
  #om: Vector3 | null = null
  #sag = false

  constructor(public vem: Foljbar, private k: PerspectiveCamera, private s: OrbitControls, private gang: Gang, private lage: Lage) {
    this.#avstand = AVSTAND[vem.id][0]
    s.enablePan = false
    s.maxDistance = vem.id === 'tomte' ? 90 : 45
    void gang.laddaVaggar(lage)
    this.#punkt(this.#mot)
  }

  #punkt = (ut: Vector3) => ut.set(this.vem.plats.x, this.vem.plats.y + this.vem.hojd * 0.12, this.vem.plats.z)

  /** Var kameran ska landa: snett bakom, på en sida där ingenting skymmer. */
  start() {
    const [r, over] = AVSTAND[this.vem.id], m = this.#punkt(this.#mot), bak = this.vem.plats.yaw + Math.PI - 0.7
    this.#avstand = r
    this.#sag = this.gang.redo
    const v = this.#basta(bak, r, over)
    this.#sf.set(r * Math.max(0.35, this.#frihet(v, r, over)), Math.PI / 2 - over, v)
    return { fran: this.#ovan(new Vector3().setFromSpherical(this.#sf).add(m)), mot: m.clone() }
  }
  /** Medan kameran är på väg dit: samma plats runt den som rör sig. Kom väggarna först nu väljs platsen om, annars kan den ligga inne i ett hus. */
  landning(fran: Vector3, mot: Vector3, dt: number) {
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
    const { k, s } = this, t = s.target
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
    const over = Math.PI / 2 - this.#sf.phi
    this.#letat -= dt
    if (this.#letat <= 0) {
      this.#letat = 0.3
      const b = this.#basta(this.#sf.theta, this.#avstand, over), d = Math.atan2(Math.sin(b - this.#sf.theta), Math.cos(b - this.#sf.theta))
      this.#vrid = Math.abs(d) > 0.05 && this.#orord > 1.5 ? MathUtils.clamp(d * 0.9, -0.8, 0.8) : this.#orord > 6 ? DRIV : 0
    }
    if (this.#vrid && !drar) this.#sf.theta += this.#vrid * dt
    const vill = this.#frihet(this.#sf.theta, this.#avstand, over)
    this.#fritt += (vill - this.#fritt) * (1 - Math.exp(-dt * (vill < this.#fritt ? 9 : 1.6)))
    this.#sf.radius = this.#avstand * this.#fritt
    this.#ovan(k.position.setFromSpherical(this.#sf).add(t))
    k.lookAt(t)
  }

  /** Hur stor del av vägen ut till kameran som är fri, 0,2 till 1. */
  #frihet(v: number, r: number, over: number) {
    const m = this.#mot, vag = r * Math.cos(over)
    if (this.vem.id === 'tomte' || m.y - hojd(m.x, m.z) > 6) return 1
    const l = this.gang.fri(m.x, m.y, m.z, m.x + Math.sin(v) * vag, m.y + Math.sin(over) * r, m.z + Math.cos(v) * vag)
    return Math.max(0.2, l < 1 ? l - 0.25 / vag : 1)
  }
  /** Den fria riktning som ligger närmast v. */
  #basta(v: number, r: number, over: number) {
    if (this.#frihet(v, r, over) > 0.95) return v
    let bast = v, poang = -Infinity
    for (let i = 0; i < RIKTNINGAR; i++) {
      const d = ((i + 1) >> 1) * (i % 2 ? 1 : -1) * ((2 * Math.PI) / RIKTNINGAR), p = this.#frihet(v + d, r, over) - Math.abs(d) * 0.09
      if (p > poang) { poang = p; bast = v + d }
    }
    return bast
  }
  #ovan(p: Vector3) {
    p.y = Math.max(p.y, hojd(p.x, p.z) + (this.lage === 'jul' ? 0.45 : 0.35))
    return p
  }
}
