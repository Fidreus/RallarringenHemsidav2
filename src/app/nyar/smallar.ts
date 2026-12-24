/** Ljudet från fyrverkerierna på sidan. Vaknar med knappen, och somnar med den, med fliken och när gokarten öppnas (den har sitt eget ljud). */
import { Nyarsljud, type Ora } from '../../varld/nyar/ljud'
import { AVFYRNING } from '../../varld/nyar/platser'
import { FARG, tabla } from '../../varld/nyar/tabla'
import { kameran, ljudkallan } from '../styr'

export class Smallar {
  #ljud: Nyarsljud | null = null
  #pa = false
  #somnar = 0
  #ora: Ora = { x: 0, y: 0, z: 0, hx: 1, hz: 0 }

  constructor() {
    document.addEventListener('visibilitychange', this.#vakna)
    // En telefon som ringt eller legat i fickan släpper fram ljudet igen först vid nästa tryck
    addEventListener('pointerdown', this.#vakna)
  }
  get pa() { return this.#pa }
  set pa(v: boolean) { if (v !== this.#pa) { this.#pa = v; this.#vakna() } }

  #vakna = () => {
    const c = ljudkallan()
    if (!c || c.state === 'closed') return
    clearTimeout(this.#somnar)
    if (this.#pa && !document.hidden) {
      this.#ljud ??= new Nyarsljud(c, c.destination)
      if (c.state !== 'running') void c.resume().catch(() => {})
    } else if (c.state === 'running') {
      this.#ljud?.tysta()
      this.#somnar = window.setTimeout(() => void c.suspend().catch(() => {}), 300) // först när det tonat ut
    }
  }
  /** Den som slår på ljudet ska höra att det fungerar: är himlen tom går en raket upp från gräset, så fort ljudet vaknat. */
  async halsa() {
    try { await ljudkallan()?.resume() } catch { return }
    if (!this.#pa || document.hidden || tabla.igang.some((q) => q.nr && q.slag !== 'fontan') || (tabla.skede !== 'vanlig' && tabla.skede !== 'efter')) return
    tabla.skjut({ slag: 'krysantemum', x: AVFYRNING.x, z: AVFYRNING.z, farg: FARG.guld, farg2: FARG.vit, fro: 21 }, 0.15)
  }
  /** Varje bild. Kamerans högra sida är örats. */
  stega() {
    const k = this.#pa && this.#ljud ? kameran() : null
    if (!k) return
    const e = k.matrixWorld.elements, o = this.#ora, l = Math.hypot(e[0], e[2]) || 1
    o.x = k.position.x; o.y = k.position.y; o.z = k.position.z; o.hx = e[0] / l; o.hz = e[2] / l
    this.#ljud!.stega(tabla, o)
  }
  kasta() {
    this.pa = false
    document.removeEventListener('visibilitychange', this.#vakna)
    removeEventListener('pointerdown', this.#vakna)
    const l = this.#ljud
    this.#ljud = null
    if (l) window.setTimeout(() => l.kasta(), 280)
  }
}
