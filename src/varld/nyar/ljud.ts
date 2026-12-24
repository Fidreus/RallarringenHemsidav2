/**
 * Ljudet från fyrverkerierna, gjort i webbläsaren utan ljudfiler. Används av sidans ljudknapp (app/nyar) och av gokarten, var och en med sin egen AudioContext.
 *
 *   const ljud = new Nyarsljud(ctx, ctx.destination)   när någon slår på ljudet
 *   ljud.stega(tabla, ora)                             varje bild, efter att tablån stegats
 *   ljud.tysta()                                       när fliken göms eller ljudet slås av. Går att fortsätta efteråt
 *   ljud.kasta()
 *
 * De tunga ljuden räknas fram en gång till korta band. En smäll är sedan bara ett band genom ett filter, så att även en telefon orkar med slutet på tolvslaget.
 */
import { slump } from '../slump'
import type { Tabla } from './tabla'
import type { Igang, Small } from './typer'

/** Örat: var kameran är, och riktningen åt höger i bilden (hx, hz). Samma som `oron` i gokartens kamera. */
export interface Ora { x: number; y: number; z: number; hx: number; hz: number }

/** Meter per sekund. */
export const LJUDFART = 343
/** Så många röster som mest. Då tonas den äldsta smällen ut, och det som bara fyller ut hoppas över. */
export const ROSTER = 26
/** Sekunder mellan klockslagen. */
const KLOCKTAKT = 2.15
/** Äldre än så låter inte i efterhand, till exempel när fliken kommer fram igen. */
const FARSKT = 0.35

const klamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
type Prov = (t: number, i: number) => number
type Slagljud = 'small' | 'liten' | 'duns' | 'upp' | 'vissla' | 'sprak' | 'fras' | 'klocka'
interface Rost { slag: Slagljud; g: GainNode; noder: AudioNode[]; kallor: AudioScheduledSourceNode[]; kvar: number; slutar: boolean }

/** Ett lågpassfilter som räknas prov för prov. `f` = brytfrekvens delad med provtakten. */
const lag = () => { let y = 0; return (x: number, f: number) => (y += (x - y) * Math.min(1, 6.283 * f)) }

function band(c: BaseAudioContext, sek: number, takt: number, gor: (r: () => number, takt: number) => Prov, fro: number, topp = 0.95) {
  const n = Math.round(sek * takt), b = c.createBuffer(1, n, takt), d = b.getChannelData(0), p = gor(slump(fro), takt)
  let hogst = 1e-6
  for (let i = 0; i < n; i++) { d[i] = p(i / takt, i); hogst = Math.max(hogst, Math.abs(d[i])) }
  // Slutet når ända ner till noll, annars hörs ett klick
  for (let i = 0; i < n; i++) d[i] *= (topp / hogst) * Math.min(1, (n - i) / (takt * Math.min(0.25, sek * 0.2)))
  return b
}

/** En bomb i luften: knallen, trycket i bröstet, mullret som rullar bort och svaret från husväggarna. */
function smallband(c: BaseAudioContext, fro: number) {
  const takt = 24000, r0 = slump(fro + 9), vaggar = Array.from({ length: 5 }, (_, k) => ({ d: Math.round((0.07 + k * 0.085 + r0() * 0.06) * takt), g: 0.42 * 0.68 ** k })), sist = new Float32Array(takt)
  const muller = Array.from({ length: 6 }, (_, k) => ({ t: 0.1 + k * 0.26 + r0() * 0.18, g: (0.55 + r0() * 0.45) * 0.72 ** k }))
  return band(c, 3.4, takt, (r, f) => {
    const kropp = lag(), dov = lag(), dov2 = lag(), eko = lag(), ton0 = 36 + r0() * 8
    let fas = 0
    return (t, i) => {
      const n = r() * 2 - 1
      const knall = n * (1.15 * Math.exp(-t / 0.005) + 0.4 * Math.exp(-t / 0.028))
      const tryck = kropp(r() * 2 - 1, (260 + 2600 * Math.exp(-t / 0.05)) / f) * 2.2 * Math.exp(-t / 0.13)
      fas += (ton0 + 62 * Math.exp(-t / 0.055)) / f
      const botten = Math.sin(6.2832 * fas) * 0.8 * Math.exp(-t / 0.3) * Math.min(1, t / 0.004)
      let rull = 0
      for (const m of muller) if (t > m.t) rull += m.g * Math.min(1, (t - m.t) / 0.05) * Math.exp(-(t - m.t) / 0.42)
      const mull = dov2(dov(r() * 2 - 1, 130 / f), 170 / f) * 9 * rull
      const direkt = knall + tryck + botten
      let svar = 0
      for (const v of vaggar) if (i >= v.d) svar += v.g * sist[(i - v.d) % takt]
      sist[i % takt] = direkt
      return direkt + eko(svar, 900 / f) + mull * 0.27
    }
  }, fro)
}

/** Smällaren: torr och kort, med ett litet svar från närmaste vägg. */
const litetband = (c: BaseAudioContext) => band(c, 0.6, 32000, (r, f) => {
  const a = lag(), e = lag(), sist = new Float32Array(3200), d = Math.round(0.082 * f)
  return (t, i) => {
    const k = (r() * 2 - 1) * (Math.exp(-t / 0.0022) + 0.28 * Math.exp(-t / 0.014)) + a(r() * 2 - 1, 1100 / f) * 1.5 * Math.exp(-t / 0.022), s = i >= d ? e(sist[(i - d) % 3200], 1400 / f) : 0
    sist[i % 3200] = k
    return k + s * 0.3
  }
}, 41)

/** Smällaren nere i en driva: dunsen, och snön som far upp. */
const dunsband = (c: BaseAudioContext) => band(c, 0.7, 24000, (r, f) => {
  const a = lag(), b = lag()
  let fas = 0
  return (t) => { fas += (44 + 52 * Math.exp(-t / 0.03)) / f; return Math.sin(6.2832 * fas) * Math.exp(-t / 0.075) * Math.min(1, t / 0.003) + a(r() * 2 - 1, 380 / f) * 1.7 * Math.exp(-t / 0.05) + b(r() * 2 - 1, 1500 / f) * 0.2 * Math.min(1, t / 0.03) * Math.exp(-t / 0.13) }
}, 52)

/** Hundratals små knäppar, tätast i början. */
const sprakband = (c: BaseAudioContext) => band(c, 2.6, 32000, (r, f) => {
  let kraft = 0, slut = 0, forra = 0
  return (t) => {
    if (r() < (210 * Math.min(1, t / 0.12) * Math.exp(-t / 0.9)) / f) { kraft = (0.15 + 0.85 * r() ** 2.5) * Math.exp(-t / 1.6); slut = 1 / ((0.0006 + r() * 0.0022) * f) }
    const n = kraft * (r() * 2 - 1), ut = n - forra * 0.6
    forra = n; kraft *= 1 - slut
    return ut
  }
}, 63)

/** Vitt brus som går runt. */
function brusband(c: BaseAudioContext) { const r = slump(96), b = c.createBuffer(1, 64000, 32000), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (r() * 2 - 1) * 0.9; return b }

/** Fontänen: ett jämnt fräs med gnistor i. Går runt utan skarv. */
function frasband(c: BaseAudioContext) {
  const takt = 32000, L = 2 * takt, extra = 6400, r = slump(74), l = lag(), b = c.createBuffer(1, L, takt), d = b.getChannelData(0), ra = new Float32Array(L + extra)
  let kraft = 0
  for (let i = 0; i < ra.length; i++) { if (r() < 70 / takt) kraft = 0.4 + r(); kraft *= 0.992; const n = r() * 2 - 1; ra[i] = (n - l(n, 0.05)) * (0.3 + kraft * 0.55) }
  for (let i = 0; i < L; i++) { const u = Math.min(1, i / extra); d[i] = ra[i] * Math.sqrt(u) + (i < extra ? ra[L + i] * Math.sqrt(1 - u) : 0) }
  return b
}

/** En kyrkklocka långt bort: deltonerna dör ut var för sig, de höga först. */
const DELTONER = [[0.5, 0.55, 3.6], [1, 0.8, 2.3], [1.19, 0.5, 1.9], [1.5, 0.3, 1.3], [2, 0.7, 1.2], [2.51, 0.2, 0.7], [2.66, 0.16, 0.65], [3.01, 0.2, 0.5], [4.17, 0.08, 0.3]] as const
const klockband = (c: BaseAudioContext) => band(c, 5.5, 16000, (r, f) => {
  const l = lag()
  return (t) => {
    let s = 0
    for (const [k, g, d] of DELTONER) { const w = 6.2832 * 172 * k * t; s += g * Math.exp(-t / d) * (Math.sin(w) + 0.5 * Math.sin(w * 1.0022)) }
    return (s + (r() * 2 - 1) * Math.exp(-t / 0.012)) * Math.min(1, t / 0.004) * 0.3 + l(r() * 2 - 1, 500 / f) * 0.3 * Math.exp(-t / 0.05)
  }
}, 85)

/** I den ordning de räknas fram. De hör inte till någon viss ljudkälla, så gokarten kan låna dem som sidan redan gjort. */
const RECEPT = [brusband, ...[11, 23, 37, 58].map((fro) => (c: BaseAudioContext) => smallband(c, fro)), dunsband, sprakband, litetband, frasband, klockband], gjorda: AudioBuffer[] = []
const nasta = (c: BaseAudioContext) => { if (gjorda.length < RECEPT.length) gjorda.push(RECEPT[gjorda.length](c)); return gjorda.length < RECEPT.length }
const allaBand = () => { const [brus, a, b, d, e, duns, sprak, liten, fras, klocka] = gjorda; return { brus, small: [a, b, d, e], duns, sprak, liten, fras, klocka } }
/** Ett i taget, med tid för en bild emellan. Alla på en gång tar ett par tiondelar, och på en långsam telefon stod gatan still i över en sekund. */
let framme: Promise<void> | null = null
const raknaFram = async (c: BaseAudioContext) => { while (nasta(c)) await new Promise((r) => setTimeout(r, 20)) }

export class Nyarsljud {
  #in: GainNode
  #rum: GainNode
  #fasta: AudioNode[]
  #band!: ReturnType<typeof allaBand>
  #klar = false
  /** När ljuden är framräknade. Innan dess är det tyst. */
  readonly redo: Promise<void>
  #roster: Rost[] = []
  #tid = -1
  #nr = 0
  #slag = -1 // nästa klockslag, -1 = inget tolvslag just nu

  constructor(readonly c: BaseAudioContext, readonly ut: AudioNode) {
    const ing = (this.#in = c.createGain()), rum = (this.#rum = c.createGain()), eko = c.createConvolver(), press = c.createDynamicsCompressor(), tak = c.createWaveShaper(), hog = c.createBiquadFilter()
    // Kompressorn tar hand om topparna, och den mjuka kurvan efter den gör att det aldrig kan slå i taket
    press.threshold.value = -11; press.knee.value = 8; press.ratio.value = 4; press.attack.value = 0.007; press.release.value = 0.22
    const kurva = new Float32Array(2049)
    for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x); kurva[i] = Math.sign(x) * (a < 0.55 ? a : 0.55 + 0.33 * Math.tanh((a - 0.55) / 0.33)) }
    tak.curve = kurva
    hog.type = 'highpass'; hog.frequency.value = 28 // under det hörs inget, men högtalaren får slita
    ing.gain.value = rum.gain.value = 0.72 // kompressorn höjer själv allt med fem decibel, så en ensam smäll når nästan ända upp till den
    eko.normalize = false
    eko.buffer = this.#rumsklang()
    ing.connect(hog)
    rum.connect(eko).connect(hog)
    hog.connect(press).connect(tak).connect(ut)
    this.#fasta = [ing, rum, eko, hog, press, tak]
    const klar = () => { this.#band = allaBand(); this.#klar = true }
    // Den som räknar fram en ljudfil väntar inte
    if ('startRendering' in c || gjorda.length === RECEPT.length) { while (nasta(c)); klar(); this.redo = Promise.resolve() } else { this.redo = (framme ??= raknaFram(c)).then(klar); this.redo.catch(() => { framme = null }) }
  }

  /** Hur många ljud som är igång eller väntar på att nå fram. */
  get antal() { return this.#roster.length }

  /** Kvarteret som svarar: väggarna runt ringen efter en tiondel, och sedan skogen som mullrar vidare. Olika i vänster och höger öra. */
  #rumsklang() {
    const { c } = this, takt = c.sampleRate, n = Math.round(2.4 * takt), b = c.createBuffer(2, n, takt)
    for (let k = 0; k < 2; k++) {
      const d = b.getChannelData(k), r = slump(500 + k * 31), l = lag(), l2 = lag(), bas = lag()
      let kraft = 0
      for (let i = 0; i < n; i++) {
        const t = i / takt, x = l2(l(r() * 2 - 1, (420 + 2600 * Math.exp(-t / 0.3)) / takt), 2200 / takt)
        d[i] = (x - bas(x, 90 / takt)) * Math.min(1, t / 0.04) * Math.exp(-t / 0.5) * Math.min(1, (n - i) / (0.2 * takt)) // utan den djupaste basen, annars blir allt ett enda muller
        kraft += d[i] ** 2
      }
      const jamn = 0.42 / Math.sqrt(kraft)
      for (let i = 0; i < n; i++) d[i] *= jamn
      // Väggarna: korta, tydliga svar
      for (let v = 0; v < 6; v++) { const i0 = Math.round((0.065 + v * 0.06 + r() * 0.05) * takt), m = Math.round(0.0016 * takt), g = (0.34 * 0.72 ** v) / m; for (let i = 0; i < m; i++) d[i0 + i] += g * 1.57 * Math.sin((3.1416 * i) / m) }
    }
    return b
  }

  /** Varje bild: låter det som har hänt i tablån sedan sist, med den fördröjning som avståndet ger. */
  stega(t: Tabla, ora: Readonly<Ora>) {
    const { c } = this
    // Klockan står still när ljudet sover. Då får inget läggas på kö, annars smäller allt på en gång när det vaknar
    if (!this.#klar || (c.state !== 'running' && !('startRendering' in c))) { this.#glom(t); return }
    if (t.tid < this.#tid) this.#glom(t)
    const fran = Math.max(this.#tid, t.tid - FARSKT)
    this.#tid = t.tid
    for (const s of t.smallar) if (s.tid > fran) this.#small(s, ora)
    let nr = this.#nr
    for (const q of t.igang) if (q.nr > this.#nr) { nr = Math.max(nr, q.nr); this.#ivag(q, t.tid - q.start, ora) }
    this.#nr = nr
    this.#klocka(t)
  }
  #glom(t: Tabla) { this.#tid = t.tid; this.#slag = -1; for (const q of t.igang) if (q.slag !== 'fontan') this.#nr = Math.max(this.#nr, q.nr) }

  /** Tonar ut allt på en gång. */
  tysta() { for (const r of this.#roster) this.#avsluta(r, 0.03); this.#slag = -1 }
  kasta() {
    for (const r of [...this.#roster]) { for (const s of r.kallor) { s.onended = null; try { s.stop() } catch { /* hann inte börja */ } } this.#stada(r) }
    for (const n of this.#fasta) n.disconnect()
  }

  // Röster ----------------------------------------------------------------------------------------

  /** En utgång på rätt håll och avstånd. `ljus` = hur högt upp i tonerna det hörs, `rum` = hur mycket som studsar mellan husen. */
  #rost(slag: Slagljud, niva: number, sida: number, ljus: number, rum: number): Rost | null {
    if (this.#roster.length >= ROSTER) {
      if (slag !== 'small' && slag !== 'klocka' && slag !== 'liten') return null
      const aldst = this.#roster.find((r) => r.slag === 'small' && !r.slutar) ?? this.#roster.find((r) => !r.slutar && r.slag !== 'klocka')
      if (!aldst || this.#roster.length >= ROSTER + 6) return null
      this.#avsluta(aldst, 0.05)
    }
    const { c } = this, f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), e = c.createGain()
    f.type = 'lowpass'; f.frequency.value = Math.min(ljus, c.sampleRate * 0.45); f.Q.value = 0.3
    g.gain.value = niva; p.pan.value = sida; e.gain.value = rum
    f.connect(g).connect(p)
    p.connect(this.#in)
    p.connect(e).connect(this.#rum)
    const r: Rost = { slag, g, noder: [f, g, p, e], kallor: [], kvar: 0, slutar: false }
    this.#roster.push(r)
    return r
  }
  /** Spelar upp en källa i rösten. När den sista tystnat plockas rösten ner. */
  #kor(r: Rost, s: AudioScheduledSourceNode, nar: number, slut: number, fran = 0) {
    r.kvar++
    r.kallor.push(s)
    s.onended = () => { s.onended = null; if (!--r.kvar) this.#stada(r) }
    if ('buffer' in s) (s as AudioBufferSourceNode).start(nar, fran); else s.start(nar)
    s.stop(slut)
  }
  #bandet(r: Rost, b: AudioBuffer, nar: number, o: { takt?: number; slinga?: boolean; fran?: number; langd?: number; till?: AudioNode } = {}) {
    const s = this.c.createBufferSource(), takt = o.takt ?? 1
    s.buffer = b; s.playbackRate.value = takt; s.loop = !!o.slinga
    s.connect(o.till ?? r.noder[0])
    this.#kor(r, s, nar, nar + (o.langd ?? b.duration / takt), o.fran)
    return s
  }
  #avsluta(r: Rost, trog: number) {
    if (r.slutar) return
    r.slutar = true
    const nu = this.c.currentTime
    r.g.gain.cancelScheduledValues(nu)
    r.g.gain.setTargetAtTime(0, nu, trog)
    for (const s of r.kallor) try { s.stop(nu + trog * 6) } catch { /* redan slut */ }
  }
  #stada(r: Rost) {
    for (const n of [...r.kallor, ...r.noder]) n.disconnect()
    const i = this.#roster.indexOf(r)
    if (i >= 0) this.#roster.splice(i, 1)
  }

  /** Avstånd, sida och hur dovt det är där. Ljudet från andra sidan kvarteret har bara botten kvar. */
  #hor(x: number, y: number, z: number, o: Readonly<Ora>) {
    const dx = x - o.x, dy = y - o.y, dz = z - o.z, d = Math.hypot(dx, dy, dz)
    return { d, sida: klamp(((dx * o.hx + dz * o.hz) / (d + 3)) * 0.85, -0.85, 0.85), ljus: klamp(12500 * Math.exp(-d / 70), 280, 12500), rum: klamp(0.22 + d / 330, 0.22, 0.95) }
  }
  /** När det som händer nu hörs. Det ljudkortet självt dröjer räknas av. */
  #nar(d: number) {
    const c = this.c as Partial<AudioContext>, trog = (c.baseLatency ?? 0) + (c.outputLatency || 0)
    return this.c.currentTime + Math.max(0.004, d / LJUDFART - trog)
  }

  // Det som låter ---------------------------------------------------------------------------------

  #small(s: Small, ora: Readonly<Ora>) {
    const h = this.#hor(s.x, s.y, s.z, ora), nar = this.#nar(h.d), v = (s.nr * 0.618) % 1, B = this.#band
    if (s.slag === 'smallare' || s.slag === 'snopuff') {
      const liten = s.slag === 'smallare', r = this.#rost(liten ? 'liten' : 'duns', (liten ? 0.62 : 0.6) * Math.min(1.1, 10 / Math.max(h.d, 5)) ** 0.85, h.sida, h.ljus, liten ? h.rum * 0.7 : 0.12)
      if (r) this.#bandet(r, liten ? B.liten : B.duns, nar, { takt: 0.9 + v * 0.25 })
      return
    }
    const niva = 0.95 * s.styrka * (55 / Math.max(h.d, 28)) ** 0.9, r = this.#rost('small', niva, h.sida, h.ljus, h.rum)
    // En stor bomb är både starkare och djupare
    if (r) this.#bandet(r, B.small[s.nr % B.small.length], nar, { takt: 1.22 - 0.34 * s.styrka + v * 0.1 })
    if ((s.slag !== 'knaster' && s.slag !== 'vide') || h.d > 220) return
    const guld = s.slag === 'vide', k = this.#rost('sprak', niva * (guld ? 0.16 : 0.62), h.sida, h.ljus * 2, h.rum * 0.5)
    if (k) this.#bandet(k, B.sprak, nar + (guld ? 0.9 : 0.55), { takt: guld ? 0.62 : 0.9 + v * 0.2 })
  }

  /** Något går iväg: raketen fräser eller visslar, de stora på gräset skjuts ur rör, och fontänen fräser så länge den brinner. */
  #ivag(q: Igang, gammal: number, ora: Readonly<Ora>) {
    const h = this.#hor(q.x, q.y, q.z, ora), { c } = this, B = this.#band
    if (q.slag === 'fontan') {
      const kvar = q.stig + q.langd - gammal
      if (kvar < 0.8 || h.d > 90) return
      const r = this.#rost('fras', 0, h.sida, h.ljus, 0.1), nar = this.#nar(h.d)
      if (!r) return
      r.g.gain.setValueAtTime(0, nar); r.g.gain.linearRampToValueAtTime(0.24 * Math.min(1, 9 / Math.max(h.d, 4)) ** 0.8, nar + 0.25)
      r.g.gain.setTargetAtTime(0, nar + kvar - 0.7, 0.18)
      this.#bandet(r, B.fras, nar, { slinga: true, langd: kvar + 0.3, fran: (q.fro % 17) / 10 })
      return
    }
    if (gammal > FARSKT || q.slag === 'smallare' || (q.slag === 'snopuff' && !q.vag)) return // den sneda raketen slutar i en snöpuff, men viner dit
    const nar = this.#nar(h.d), langd = Math.max(0.3, q.stig - gammal), sort = q.fro % 7
    // Ur rör: en dov puff från marken
    if (q.fran === 'tolvslag' || q.fran === 'malet' || q.slag === 'komet') {
      const r = h.d < 130 && this.#rost('upp', 0.4 * Math.min(1, 22 / Math.max(h.d, 10)) ** 0.8, h.sida, h.ljus * 0.5, h.rum * 0.5)
      if (r) this.#bandet(r, B.duns, nar, { takt: 0.8 + (sort % 3) * 0.08 })
    }
    if (h.d > 170 || (this.#roster.length > ROSTER * 0.6)) return
    const visslar = q.vag !== null || sort < 2, narhet = Math.min(1, 26 / Math.max(h.d, 9)) ** 0.8, r = this.#rost(visslar ? 'vissla' : 'upp', 1, h.sida, h.ljus * 1.2, h.rum * 0.4)
    if (!r) return
    // Fräset: starkast när den lämnar marken, tunnare ju högre upp den är
    const f = c.createBiquadFilter(), g = c.createGain()
    f.type = 'bandpass'; f.Q.value = 0.8
    f.frequency.setValueAtTime(900, nar); f.frequency.exponentialRampToValueAtTime(3400, nar + langd * 0.35); f.frequency.exponentialRampToValueAtTime(1700, nar + langd)
    g.gain.setValueAtTime(0, nar); g.gain.linearRampToValueAtTime(0.34 * narhet, nar + 0.05); g.gain.exponentialRampToValueAtTime(0.05 * narhet, nar + langd * 0.96); g.gain.linearRampToValueAtTime(0, nar + langd + 0.02)
    f.connect(g).connect(r.noder[0])
    r.noder.push(f, g)
    this.#bandet(r, B.brus, nar, { slinga: true, langd: langd + 0.05, fran: (q.fro % 19) / 10, till: f })
    if (!visslar) return
    // Visslan: stiger snabbt, sjunker medan raketen far bort, och darrar hela vägen
    const o = c.createOscillator(), darr = c.createOscillator(), hur = c.createGain(), v = c.createGain(), topp = 2300 + (q.fro % 9) * 130
    o.type = 'triangle'
    o.frequency.setValueAtTime(topp * 0.45, nar); o.frequency.exponentialRampToValueAtTime(topp, nar + langd * 0.3); o.frequency.exponentialRampToValueAtTime(topp * 0.68, nar + langd)
    darr.frequency.value = 11 + (q.fro % 5); hur.gain.value = topp * 0.022
    darr.connect(hur).connect(o.frequency)
    v.gain.setValueAtTime(0, nar); v.gain.linearRampToValueAtTime(0.15 * narhet, nar + langd * 0.12); v.gain.exponentialRampToValueAtTime(0.03 * narhet, nar + langd * 0.95); v.gain.linearRampToValueAtTime(0, nar + langd)
    o.connect(v).connect(r.noder[0])
    r.noder.push(hur, v)
    this.#kor(r, o, nar, nar + langd + 0.03)
    this.#kor(r, darr, nar, nar + langd + 0.03)
  }

  /** Tolv slag från kyrkan inne i stan. Räknas efter klockan, så att den som kommer mitt i får resten. */
  #klocka(t: Tabla) {
    const T = t.kvar === null ? -1 : -t.kvar
    if ((t.skede !== 'tolvslag' && t.skede !== 'nedrakning') || T < -0.3) { this.#slag = -1; return }
    if (this.#slag < 0) this.#slag = Math.max(0, Math.ceil(T / KLOCKTAKT - 0.2))
    const om = this.#slag * KLOCKTAKT - T
    if (this.#slag > 11 || om > 0.3) return
    this.#slag++
    const r = this.#rost('klocka', 0.17, 0, 1400, 0.9)
    if (r) this.#bandet(r, this.#band.klocka, this.c.currentTime + Math.max(0.004, om))
  }
}
