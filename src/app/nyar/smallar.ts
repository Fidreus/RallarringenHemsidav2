/** Ljudet från fyrverkerierna på sidan. Vaknar med knappen, och somnar med den, med fliken och när gokarten öppnas (den har sitt eget ljud). */
import { Nyarsljud, type Ora } from '../../varld/nyar/ljud'
import { AVFYRNING } from '../../varld/nyar/platser'
import { FARG, tabla } from '../../varld/nyar/tabla'
import { satt } from '../lager'
import { kameran, ljudkallan } from '../styr'

/** iPhone och iPad: webbljud hörs annars inte när telefonen står på ljudlöst, och då ser knappen trasig ut. Den som trycker på Ljud vill höra, som när man startar en film. */
const session = (type: 'playback' | 'auto') => { const s = (navigator as { audioSession?: { type: string } }).audioSession; if (s && s.type !== type) try { s.type = type } catch { /* äldre variant */ } }
/** Det som räknas som ett tryck när ljud ska få starta. `pointerdown` gör det inte på en pekskärm. */
const TRYCK = ['pointerup', 'touchend', 'keydown'] as const

/** Insomningen är gemensam: den som byter från nyår och tillbaka igen direkt får inte ljudet avstängt av det förra. */
let somnar = 0

export class Smallar {
  #ljud: Nyarsljud | null = null
  #pa = false
  #ora: Ora = { x: 0, y: 0, z: 0, hx: 1, hz: 0 }

  constructor() {
    document.addEventListener('visibilitychange', this.#vakna)
    // En telefon som ringt eller legat i fickan släpper fram ljudet igen först vid nästa tryck
    for (const t of TRYCK) addEventListener(t, this.#vakna, true)
  }
  get pa() { return this.#pa }
  set pa(v: boolean) { if (v !== this.#pa) { this.#pa = v; this.#vakna() } }

  #vakna = () => {
    const c = ljudkallan()
    if (!c || c.state === 'closed') return
    clearTimeout(somnar)
    if (this.#pa && !document.hidden) {
      session('playback')
      try {
        if (!this.#ljud) { this.#ljud = new Nyarsljud(c, c.destination); this.#ljud.redo.catch((e) => this.#trasigt(e)) }
      } catch (e) { return this.#trasigt(e) }
      if (c.state !== 'running') void c.resume().catch(() => {})
      return
    }
    session('auto')
    if (c.state !== 'running') return
    this.#ljud?.tysta()
    somnar = window.setTimeout(() => void c.suspend().catch(() => {}), 300) // först när det tonat ut
  }
  /** Kan webbläsaren inte spela upp det ska nedräkningen gå vidare ändå, och knappen visa att det är tyst. */
  #trasigt(e: unknown) { console.warn('Ljudet från fyrverkerierna gick inte att spela upp', e); this.pa = false; this.#ljud?.kasta(); this.#ljud = null; satt({ ljud: false, besked: 'Den här webbläsaren kan inte spela upp ljudet' }) }
  /** Den som slår på ljudet ska höra att det fungerar: är himlen tom går en raket upp från gräset, så fort ljudet vaknat. */
  async halsa() {
    try { await ljudkallan()?.resume(); await this.#ljud?.redo } catch { return }
    if (!this.#pa || document.hidden || tabla.igang.some((q) => q.nr && q.slag !== 'fontan') || (tabla.skede !== 'vanlig' && tabla.skede !== 'efter')) return
    tabla.skjut({ slag: 'krysantemum', x: AVFYRNING.x, z: AVFYRNING.z, farg: FARG.guld, farg2: FARG.vit, fro: 21 }, 0.15)
  }
  /** Varje bild. Kamerans högra sida är örats. */
  stega() {
    const k = this.#pa && this.#ljud ? kameran() : null
    if (!k) return
    const e = k.matrixWorld.elements, o = this.#ora, l = Math.hypot(e[0], e[2]) || 1
    o.x = k.position.x; o.y = k.position.y; o.z = k.position.z; o.hx = e[0] / l; o.hz = e[2] / l
    try { this.#ljud!.stega(tabla, o) } catch (e) { this.#trasigt(e) }
  }
  kasta() {
    this.pa = false
    document.removeEventListener('visibilitychange', this.#vakna)
    for (const t of TRYCK) removeEventListener(t, this.#vakna, true)
    const l = this.#ljud
    this.#ljud = null
    if (l) window.setTimeout(() => l.kasta(), 280)
  }
}
