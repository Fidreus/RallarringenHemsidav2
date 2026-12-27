/**
 * Hela ljudbilden, skapad i webbläsaren med Web Audio. Inga filer.
 *
 *   const ljud = skapaLjud({ arstid, spelare: 0, pa: val.ljud })
 *   ljud.starta()                              i ett tryck eller en tangent. Innan dess är allt tyst och inget skapas
 *   ljud.meny(true)                            den glada slingan
 *   ljud.oron = kamera.oron                    var man hör ifrån
 *   ljud.gas = styrning.gas                    varje bild. Utelämnad gissas gasen ur farten
 *   ljud.uppdatera(lopp, handelser, dt, alfa)  varje bild medan loppet kör
 *   ljud.smallar(tabla, 1)                     på nyår, varje bild: fyrverkerierna runt om
 *   ljud.paus(true)  ljud.pa = false  ljud.kasta()
 *
 * Det som låter hela tiden (motorer, däck, vind) är noder som lever hela loppet och styrs med mjuka övergångar.
 * I en tunnel svarar väggarna kort och hårt, och en motor på en annan våning hörs dovt genom taket.
 * Det som låter en gång (smällar, plingar) byggs av korta toner och brus som städar efter sig själva.
 */
import type { Nyarsljud } from '../../varld/nyar/ljud'
import type { Tabla } from '../../varld/nyar/tabla'
import { slump } from '../../varld/slump'
import type { Lage } from '../../varld/typer'
import { STEG, TOPPFART, type Bana, type Bilddel, type Foremal, type ForarId, type Handelse, type Kart, type Lopp, type SakId } from './typer'

export interface LjudVal {
  arstid: Lage
  spelare?: number
  /** Ljudet på från början. Går att ändra med `pa`. */
  pa?: boolean
  /** 0..1. */
  styrka?: number
  /** Slingan i menyn. Går att ändra med `musik`. */
  musik?: boolean
  /** Eget sammanhang, för att räkna fram ljudet i förväg när det provas. */
  ctx?: BaseAudioContext
}
export interface Speljud extends Bilddel {
  /** Måste anropas i ett tryck eller en tangent, annars vägrar webbläsaren. Går att anropa flera gånger. */
  starta(): void
  readonly igang: boolean
  arstid: Lage
  spelare: number
  pa: boolean
  musik: boolean
  styrka: number
  oron: { x: number; y?: number; z: number; hx: number; hz: number } | null
  gas: number | null
  /** Slår på eller av slingan i menyn. Den tonar mjukt. */
  meny(pa: boolean): void
  /** Tystar motorer och däck. Knappljuden hörs fortfarande. */
  paus(pa: boolean): void
  /** Korta ljud till rutornas knappar. */
  klick(slag?: 'val' | 'kor' | 'tillbaka'): void
  /** Tystar det som låter hela tiden, när ett lopp rivs. */
  tyst(): void
  /** Nyår: smällarna i tablån, med samma knapp som resten av ljudet. `niva` = hur mycket de hörs just nu, 0 till 1. Går vid sidan om `paus`: de ska höras i resultatet. */
  smallar(t: Tabla, niva: number): void
}

const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const blanda = (a: number, b: number, t: number) => a + (b - a) * t
/** Tonhöjd ur nottalet (69 = A, 440 Hz). */
const not = (n: number) => 440 * 2 ** ((n - 69) / 12)

/** Varje förares motor har sin egen röst: tonhöjd och hur rå den är. */
const ROST: Record<ForarId, readonly [ton: number, ra: number]> = { rav: [1, 1], alg: [0.82, 1.25], igelkott: [1.1, 0.85], skata: [1.05, 1.1], ekorre: [1.2, 0.8], gravling: [0.88, 1.2] }
const MOTORER = 4 //    högst så många hörs samtidigt, spelarens egen inräknad
const HORS = 34 //      meter. Längre bort är de andra tysta
const SAMTIDIGA = 40 // korta toner som mest. Fler än så blir bara grötigt
const SMALLAR = 0.5 // fyrverkerierna på nyår: de närmaste smällarna hamnar ungefär fem decibel under den egna motorn
const BAKGRUND = 0.7 // motorer, däck och vind mot allt annat. Det som händer ska höras genom det som bara låter

// Byggstenar ------------------------------------------------------------------------------------------

/** Ett värde som glider mjukt mot sitt mål. Skriver bara när målet flyttat sig, så att köerna i webbläsaren hålls korta. */
class Reglage {
  #v: number
  constructor(readonly p: AudioParam, start: number) { this.#v = start; p.value = start }
  /** `trog` = tidskonstant i sekunder. Upp till 0,03 hörs direkt men aldrig som ett steg. */
  till(v: number, nu: number, trog = 0.03) {
    if (Math.abs(v - this.#v) <= Math.abs(this.#v) * 0.0015 + 1e-6) return
    this.#v = v
    this.p.setTargetAtTime(v, nu, trog)
  }
  hoppa(v: number, nu: number) { this.#v = v; this.p.cancelScheduledValues(nu); this.p.setValueAtTime(v, nu) }
}

function bruslada(ctx: BaseAudioContext, sek: number, prov: (r: () => number, i: number, n: number) => number, kanaler = 1, fro = 5) {
  const n = Math.round(sek * ctx.sampleRate), b = ctx.createBuffer(kanaler, n, ctx.sampleRate)
  for (let k = 0; k < kanaler; k++) { const d = b.getChannelData(k), r = slump(fro + k * 91); for (let i = 0; i < n; i++) d[i] = prov(r, i, n) }
  return b
}
/** Gör en slinga utan skarv: slutet tonas in i början. */
function skarvlos(b: AudioBuffer, sek: number) {
  const n = Math.round(sek * b.sampleRate)
  for (let k = 0; k < b.numberOfChannels; k++) { const d = b.getChannelData(k), L = d.length - n; for (let i = 0; i < n; i++) { const t = i / n; d[i] = d[i] * Math.sqrt(t) + d[L + i] * Math.sqrt(1 - t) } }
  return b.duration - sek
}

/** Hur mycket husen längs gatan svarar, och hur lite det är kvar av det på öppen väg och nere i en tunnel. */
const HUSEKO = 0.22, OPPET = 0.05, RORET = 0.95
/** Betongväggar några meter isär: en rad täta studsar, sedan ett kort surr. */
const roreko = (ctx: BaseAudioContext) => bruslada(ctx, 0.42, (r, i, n) => {
  const t = i / ctx.sampleRate, k = Math.round(t / 0.0094), traff = k > 0 && Math.abs(t - k * 0.0094 - (r() - 0.5) * 2e-5) < 0.5 / ctx.sampleRate ? (k % 2 ? 0.42 : -0.34) * 0.74 ** k : 0
  return (traff + (t < 0.006 ? 0 : (r() * 2 - 1) * 0.055 * Math.exp(-t * 13))) * (i > n - 400 ? (n - i) / 400 : 1)
}, 2, 31)

/** Avgaspulsen som övertoner: starka i botten, en puckel där ljuddämparen sjunger, sedan snabbt svagare. */
function avgasvag(ctx: BaseAudioContext, halv: boolean) {
  const n = 30, re = new Float32Array(n), im = new Float32Array(n)
  for (let k = 1; k < n; k++) {
    const a = halv ? (k % 2 ? 1 / k ** 0.9 : 0.12 / k) : (1 / k ** 0.85) * (1 + 1.1 * Math.exp(-(((k - 4) / 1.7) ** 2)) + 0.5 * Math.exp(-(((k - 9) / 2) ** 2)))
    re[k] = a * Math.cos(k * k * 0.33); im[k] = a * Math.sin(k * k * 0.33)
  }
  return ctx.createPeriodicWave(re, im)
}
const kurva = (n: number, f: (x: number) => number) => { const c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = f((i / (n - 1)) * 2 - 1); return c }

/** En gokartmotor: avgaspuls, en oktav under den som gör den knattrig, och insugsbrus i takt med pulsen. */
class Motor {
  readonly #o1: OscillatorNode; readonly #o2: OscillatorNode; readonly #brus: AudioBufferSourceNode
  readonly #noder: AudioNode[]
  readonly f1: Reglage; readonly f2: Reglage; readonly filter: Reglage; readonly niva: Reglage; readonly sida: Reglage; readonly insug: Reglage; readonly vobbel: Reglage; readonly under: Reglage
  kart = -1
  varv = 0.15
  last = 0
  tvaan = false // låtsasväxeln
  /** Sekunder kvar tills rösten får byta kart. */
  slapp = 0
  constructor(ctx: BaseAudioContext, vagor: readonly [PeriodicWave, PeriodicWave], brus: AudioBuffer, form: Float32Array<ArrayBuffer>, lfo: AudioNode, ut: AudioNode, fas: number) {
    const o1 = (this.#o1 = ctx.createOscillator()), o2 = (this.#o2 = ctx.createOscillator()), n = (this.#brus = ctx.createBufferSource())
    const in1 = ctx.createGain(), in2 = ctx.createGain(), sk = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), g = ctx.createGain(), pan = ctx.createStereoPanner()
    const nf = ctx.createBiquadFilter(), am = ctx.createGain(), ng = ctx.createGain(), am1 = ctx.createGain(), vob = ctx.createGain()
    o1.setPeriodicWave(vagor[0]); o2.setPeriodicWave(vagor[1])
    in1.gain.value = 0.85; sk.curve = form; hp.type = 'highpass'; hp.frequency.value = 45
    lp.type = 'lowpass'; lp.Q.value = 0.8
    n.buffer = brus; n.loop = true; nf.type = 'bandpass'; nf.frequency.value = 1500; nf.Q.value = 0.7
    am.gain.value = 0; am1.gain.value = 1
    lfo.connect(vob); vob.connect(o1.detune); vob.connect(o2.detune)
    o1.connect(in1).connect(sk); o2.connect(in2).connect(sk)
    o1.connect(am1).connect(am.gain) // bruset andas i takt med pulsen
    n.connect(nf).connect(am).connect(ng).connect(sk)
    sk.connect(hp).connect(lp).connect(g).connect(pan).connect(ut)
    this.#noder = [in1, in2, sk, lp, hp, g, pan, nf, am, ng, am1, vob]
    this.f1 = new Reglage(o1.frequency, 60); this.f2 = new Reglage(o2.frequency, 30); this.filter = new Reglage(lp.frequency, 600); this.niva = new Reglage(g.gain, 0)
    this.sida = new Reglage(pan.pan, 0); this.insug = new Reglage(ng.gain, 0.2); this.vobbel = new Reglage(vob.gain, 20); this.under = new Reglage(in2.gain, 0.5)
    o1.start(); o2.start(); n.start(0, fas)
  }
  /** varv och last 0..1, `ton` och `ra` ur förarens röst, `doppler` runt 1. */
  satt(varv: number, last: number, ton: number, ra: number, doppler: number, nu: number, direkt = false) {
    const f = (46 + 112 * varv) * ton * doppler, lp = (400 + 800 * varv + 1200 * last * (0.35 + 0.65 * varv)) * (0.85 + 0.15 * ra)
    if (direkt) { this.f1.hoppa(f, nu); this.f2.hoppa(f / 2, nu); this.filter.hoppa(lp, nu) } else { this.f1.till(f, nu); this.f2.till(f / 2, nu); this.filter.till(lp, nu, 0.05) }
    this.insug.till((0.1 + 0.5 * last) * ra, nu, 0.05)
    this.under.till((0.62 - 0.3 * varv) * ra, nu, 0.05)
    this.vobbel.till(70 * (1 - varv) ** 3 + 6, nu, 0.1)
  }
  kasta() { for (const o of [this.#o1, this.#o2, this.#brus]) { o.stop(); o.disconnect() } for (const n of this.#noder) n.disconnect() }
}

/** Brus genom ett filter, för däck, underlag, snö och vind. */
class Matta {
  readonly #kalla: AudioBufferSourceNode; readonly #f: BiquadFilterNode; readonly #g: GainNode
  readonly frekvens: Reglage; readonly niva: Reglage; readonly takt: Reglage
  constructor(ctx: BaseAudioContext, b: AudioBuffer, slut: number, typ: BiquadFilterType, f: number, q: number, ut: AudioNode, fas: number) {
    const k = (this.#kalla = ctx.createBufferSource()), fi = (this.#f = ctx.createBiquadFilter()), g = (this.#g = ctx.createGain())
    k.buffer = b; k.loop = true; k.loopEnd = slut
    fi.type = typ; fi.Q.value = q
    k.connect(fi).connect(g).connect(ut)
    this.frekvens = new Reglage(fi.frequency, f); this.niva = new Reglage(g.gain, 0); this.takt = new Reglage(k.playbackRate, 1)
    k.start(0, fas)
  }
  kasta() { this.#kalla.stop(); for (const n of [this.#kalla, this.#f, this.#g]) n.disconnect() }
}
/** En ton som låter hela tiden, med filter. */
class Bordun {
  readonly #o: OscillatorNode; readonly #noder: AudioNode[]
  readonly frekvens: Reglage; readonly niva: Reglage; readonly sida: Reglage
  constructor(ctx: BaseAudioContext, typ: OscillatorType, f: number, lp: number, ut: AudioNode) {
    const o = (this.#o = ctx.createOscillator()), fi = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner()
    o.type = typ; fi.type = 'lowpass'; fi.frequency.value = lp
    o.connect(fi).connect(g).connect(p).connect(ut)
    this.#noder = [o, fi, g, p]
    this.frekvens = new Reglage(o.frequency, f); this.niva = new Reglage(g.gain, 0); this.sida = new Reglage(p.pan, 0)
    o.start()
  }
  get detune() { return this.#o.detune }
  kasta() { this.#o.stop(); for (const n of this.#noder) n.disconnect() }
}

// Slingan i menyn ---------------------------------------------------------------------------------------

/** Åtta takter i G, som en liten gammaldans: bas på ettan, dragspel på tvåan, melodi på klockspel. Nottal, 0 = paus, ett steg = en åttondel. */
const MELODI = [
  71, 74, 79, 74, 76, 74, 71, 0, 72, 76, 79, 76, 81, 79, 76, 0, 78, 81, 78, 74, 72, 74, 76, 78, 79, 0, 74, 0, 71, 0, 0, 0,
  79, 78, 76, 0, 83, 0, 76, 0, 81, 79, 76, 0, 72, 0, 76, 0, 74, 76, 78, 81, 84, 83, 81, 78, 79, 0, 83, 79, 74, 0, 79, 0
]
const ACKORD = [[43, 59, 62, 67], [48, 60, 64, 67], [50, 60, 62, 66], [43, 59, 62, 67], [40, 59, 64, 67], [45, 60, 64, 69], [50, 60, 62, 66], [43, 59, 62, 67]]
const ATTONDEL = 60 / 126 / 2, SLINGA = 64 * ATTONDEL

/** Räknar fram slingan en gång. Det som klingar över slutet läggs i början, så att den går runt utan skarv. */
async function slingan(jul: boolean): Promise<AudioBuffer> {
  const takt = 32000, ctx = new OfflineAudioContext(1, Math.ceil((SLINGA + 1.4) * takt), takt), ut = ctx.createGain(), r = slump(8)
  ut.gain.value = 0.5
  ut.connect(ctx.destination)
  const brus = bruslada(ctx, 0.5, (q) => q() * 2 - 1)
  const slag = (t: number, d: number, g: number, a = 0.004) => { const e = ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(g * 0.001, t + d); e.gain.linearRampToValueAtTime(0, t + d + 0.01); e.connect(ut); return e }
  const ton = (t: number, f: number, d: number, g: number, typ: OscillatorType, a?: number, till?: AudioNode) => { const o = ctx.createOscillator(); o.type = typ; o.frequency.value = f; const e = slag(t, d, g, a); o.connect(till ?? e); if (till) till.connect(e); o.start(t); o.stop(t + d + 0.02) }
  const sus = (t: number, d: number, g: number, f: number) => { const b = ctx.createBufferSource(), h = ctx.createBiquadFilter(); b.buffer = brus; h.type = 'highpass'; h.frequency.value = f; b.connect(h).connect(slag(t, d, g, 0.002)); b.start(t, r() * 0.3); b.stop(t + d + 0.02) }
  for (let i = 0; i < 64; i++) {
    const t = (i + (i % 2 ? 0.14 : 0)) * ATTONDEL + 0.001 + r() * 0.004, m = MELODI[i], [bas, ...a] = ACKORD[i >> 3], lyft = 0.88 + r() * 0.2
    if (m) {
      const f = not(m)
      ton(t, f, jul ? 0.9 : 0.42, 0.2 * lyft, 'sine')
      ton(t, f * (jul ? 2.76 : 3.98), jul ? 0.35 : 0.09, (jul ? 0.045 : 0.06) * lyft, 'sine')
      if (!jul) ton(t, f * 2, 0.16, 0.035 * lyft, 'triangle')
    }
    if (i % 4 === 0) { const b = not(i % 8 ? bas + (bas > 47 ? -5 : 7) : bas); ton(t, b, 0.42, 0.26, 'triangle', 0.008); ton(t, b * 2, 0.2, 0.05, 'sine', 0.008) }
    if (i % 4 === 2) for (const n of a) for (const s of [0.997, 1.004]) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300; ton(t, not(n) * s, 0.2, 0.022, 'sawtooth', 0.018, lp) }
    if (jul) { sus(t, 0.07, i % 2 ? 0.022 : 0.04, 6500); ton(t, 5210, 0.09, 0.006, 'sine'); ton(t, 6830, 0.08, 0.005, 'sine') } else sus(t, 0.035, i % 4 === 2 ? 0.05 : 0.016, 5200)
  }
  const b = await ctx.startRendering(), d = b.getChannelData(0), n = Math.round(SLINGA * takt)
  for (let i = n; i < d.length; i++) d[i - n] += d[i]
  return b
}

// --------------------------------------------------------------------------------------------------------

type Skott = 'krock' | 'losdel' | 'landning' | 'gnista' | 'turbo' | 'pip'

export function skapaLjud(val: LjudVal): Speljud {
  let ctx: BaseAudioContext | null = null, eget = false, kastad = false
  let arstid = val.arstid, spelare = val.spelare ?? 0, pa = val.pa ?? true, musik = val.musik ?? true, styrka = val.styrka ?? 0.8
  let oron: Speljud['oron'] = null, gas: number | null = null, menyn = false, pausad = false, gissadGas = 0, forraFart = 0, lottrytm = 0, hordes = 0
  let ut!: GainNode, spel!: GainNode, korta!: GainNode, sang!: GainNode, rum!: GainNode, summa!: GainNode, ekot!: Reglage
  /** Tunnelns eko. Skapas av den första bana som har en, och är bara inkopplat medan det hörs. */
  let ror: { in: GainNode; niva: Reglage; pa: boolean } | null = null, tunnlar: Bana | null = null, inne = false, hustid = 0, husnara = 1, rorslut = 0
  let vitt!: AudioBuffer, knaster!: AudioBuffer
  let motorer: Motor[] = [], matta!: { skrik: Matta; skrik2: Matta; kras: Matta; rull: Matta; vind: Matta }, laddton!: Bordun, tjut!: Bordun, klippton!: Bordun
  let fasta: AudioNode[] = [], kallor: AudioScheduledSourceNode[] = [], ljudande = 0
  let slinga: { s: AudioBufferSourceNode; g: GainNode } | null = null, slingor: Partial<Record<Lage, Promise<AudioBuffer>>> = {}
  let nyar: { ljud: Nyarsljud; niva: Reglage; ut: GainNode } | null = null, nyarsklass: Promise<void> | null = null, gorNyar: typeof Nyarsljud | null = null
  const ora = { x: 0, y: 1.4, z: 0, hx: 1, hz: 0 }
  const senast: Record<Skott, number> = { krock: -9, losdel: -9, landning: -9, gnista: -9, turbo: -9, pip: -9 }

  // Grunden --------------------------------------------------------------------------------------------
  function bygg(c: BaseAudioContext) {
    const nod = <N extends AudioNode>(n: N) => { fasta.push(n); return n }
    summa = nod(c.createGain())
    const press = nod(c.createDynamicsCompressor()), tak = nod(c.createWaveShaper()), eko = nod(c.createConvolver())
    ut = nod(c.createGain()); spel = nod(c.createGain()); korta = nod(c.createGain()); sang = nod(c.createGain()); rum = nod(c.createGain())
    // Begränsaren tar hand om topparna, och kurvan efter den gör att det aldrig kan slå i taket.
    press.threshold.value = -15; press.knee.value = 10; press.ratio.value = 10; press.attack.value = 0.003; press.release.value = 0.18
    tak.curve = kurva(2049, (x) => { const a = Math.abs(x); return Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.25 * Math.tanh((a - 0.6) / 0.25)) })
    spel.connect(summa); korta.connect(summa); sang.connect(summa)
    summa.connect(press).connect(tak).connect(ut).connect(c.destination)
    ut.gain.value = pa ? styrka : 0
    spel.gain.value = pausad ? 0 : BAKGRUND
    korta.gain.value = 0.8
    sang.gain.value = 0.7
    ekot = new Reglage(rum.gain, HUSEKO)
    // Gatan svarar kort: husen står tjugo meter bort.
    const f = c.sampleRate
    let lag = 0
    eko.normalize = false
    eko.buffer = bruslada(c, 0.5, (r, i, n) => { const t = i / f; lag += (r() * 2 - 1 - lag) * 0.35; return t < 0.018 ? 0 : lag * Math.exp(-t * 11) * (i > n - 200 ? (n - i) / 200 : 1) * 0.16 }, 2, 77)
    rum.connect(eko).connect(summa)

    vitt = bruslada(c, 2.2, (r) => r() * 2 - 1)
    const vittSlut = skarvlos(vitt, 0.2)
    // Knaster: tusentals små korn som går sönder, för grus och snö.
    let korn = 0, dov = 0
    knaster = bruslada(c, 2.3, (r) => { if (r() < 260 / f) korn = 0.35 + r() ** 3 * 1.3; korn *= 1 - 520 / f; dov += (korn * (r() * 2 - 1) - dov) * 0.6; return dov }, 1, 9)
    const knasterSlut = skarvlos(knaster, 0.2)

    const lfo = nod(c.createOscillator()), lfo2 = nod(c.createOscillator()), darr = nod(c.createGain())
    lfo.frequency.value = 6.3; lfo2.frequency.value = 11.7; darr.gain.value = 0.6
    lfo2.connect(darr).connect(lfo.frequency)
    lfo.start(); lfo2.start()
    kallor.push(lfo, lfo2)
    const vagor = [avgasvag(c, false), avgasvag(c, true)] as const, form = kurva(1025, (x) => Math.tanh(x * 1.7) * 0.8)
    motorer = Array.from({ length: MOTORER }, (_, i) => new Motor(c, vagor, vitt, form, lfo, spel, i * 0.37))
    matta = {
      skrik: new Matta(c, vitt, vittSlut, 'bandpass', 900, 11, spel, 0.1), skrik2: new Matta(c, vitt, vittSlut, 'bandpass', 1380, 14, spel, 0.9),
      kras: new Matta(c, knaster, knasterSlut, 'bandpass', 1800, 0.6, spel, 0.4), rull: new Matta(c, vitt, vittSlut, 'lowpass', 240, 0.5, spel, 1.3), vind: new Matta(c, vitt, vittSlut, 'bandpass', 500, 0.5, spel, 1.7)
    }
    laddton = new Bordun(c, 'triangle', 300, 2400, spel)
    tjut = new Bordun(c, 'triangle', 820, 2600, spel)
    klippton = new Bordun(c, 'sawtooth', 118, 900, spel)
    // Däckens ton darrar av samma brus som väsandet, då låter det gummi och inte flöjt.
    const skak = nod(c.createBiquadFilter()), djup = nod(c.createGain()), k = nod(c.createBufferSource())
    k.buffer = vitt; k.loop = true; k.loopEnd = vittSlut
    skak.type = 'lowpass'; skak.frequency.value = 38; djup.gain.value = 1500
    k.connect(skak).connect(djup).connect(tjut.detune)
    k.start(0, 0.6)
    kallor.push(k)
  }

  // Allt nedanför utgår från att `ctx` finns.
  const nu = () => ctx!.currentTime

  // Korta ljud ------------------------------------------------------------------------------------------
  const rnd = slump(404)
  /** Utgången som de korta ljuden just nu går till: placerad i sidled och på avstånd. Kastar sig själv när det sista tystnat. */
  interface Kanal { g: GainNode; p: StereoPannerNode; eko: number; kvar: number }
  function kanal(niva: number, sida = 0, eko = 1): Kanal {
    const g = ctx!.createGain(), p = ctx!.createStereoPanner()
    g.gain.value = niva
    p.pan.value = sida
    return { g, p, eko, kvar: 0 }
  }
  /** Mjuk början och ett slut som når ända ner till noll. Annars hörs ett klick. */
  function hulla(p: AudioParam, t: number, a: number, d: number, g: number) {
    p.setValueAtTime(0, t)
    p.linearRampToValueAtTime(g, t + a)
    p.exponentialRampToValueAtTime(g * 0.002, t + a + d)
    p.linearRampToValueAtTime(0, t + a + d + 0.012)
  }
  function kor(k: Kanal, s: AudioScheduledSourceNode, noder: AudioNode[], t: number, slut: number, fran?: number) {
    ljudande++
    // Kopplas in av det första ljudet. När det redan låter för mycket kommer inget, och då ska inte kanalen heller ligga kvar
    if (!k.kvar++) { k.g.connect(k.p); k.p.connect(korta); if (k.eko) k.p.connect(rum) }
    kallor.push(s)
    s.onended = () => {
      ljudande--
      s.onended = null
      s.disconnect()
      for (const n of noder) n.disconnect()
      const i = kallor.indexOf(s)
      if (i >= 0) { kallor[i] = kallor[kallor.length - 1]; kallor.pop() }
      if (!--k.kvar) { k.g.disconnect(); k.p.disconnect() }
    }
    if (fran === undefined) s.start(t); else (s as AudioBufferSourceNode).start(t, fran)
    s.stop(slut)
  }
  /** Ton från f0 till f1. `sen` = sekunder tills den börjar, a = anslag, d = utklang. */
  function ton(k: Kanal, f0: number, f1: number, d: number, g: number, typ: OscillatorType = 'sine', sen = 0, a = 0.004, lp = 0) {
    if (ljudande > SAMTIDIGA) return
    const c = ctx!, t = nu() + 0.004 + sen, o = c.createOscillator(), e = c.createGain(), noder: AudioNode[] = [e]
    o.type = typ
    o.frequency.setValueAtTime(f0, t)
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d)
    hulla(e.gain, t, a, d, g)
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f).connect(e); noder.push(f) } else o.connect(e)
    e.connect(k.g)
    kor(k, o, noder, t, t + a + d + 0.03)
  }
  /** Brus genom ett filter som glider från f0 till f1. */
  function sus(k: Kanal, typ: BiquadFilterType, f0: number, f1: number, q: number, d: number, g: number, sen = 0, a = 0.003, b = vitt) {
    if (ljudande > SAMTIDIGA) return
    const c = ctx!, t = nu() + 0.004 + sen, s = c.createBufferSource(), f = c.createBiquadFilter(), e = c.createGain()
    s.buffer = b; s.loop = true
    f.type = typ; f.Q.value = q
    f.frequency.setValueAtTime(f0, t)
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + a + d)
    hulla(e.gain, t, a, d, g)
    s.connect(f).connect(e).connect(k.g)
    kor(k, s, [f, e], t, t + a + d + 0.03, rnd() * 1.6)
  }
  /** Klocka: grundton och två övertoner som inte passar ihop. */
  function klang(k: Kanal, f: number, d: number, g: number, sen = 0, metall = 2.76) { ton(k, f, f, d, g, 'sine', sen, 0.002); ton(k, f * metall, f * metall, d * 0.45, g * 0.35, 'sine', sen, 0.002); ton(k, f * metall * 1.93, f * metall * 1.93, d * 0.2, g * 0.16, 'sine', sen, 0.002) }
  /** Träklubba, som en marimba. */
  function klubba(k: Kanal, f: number, g: number, sen = 0, d = 0.3) { ton(k, f, f, d, g, 'sine', sen, 0.003); ton(k, f * 3.98, f * 3.98, d * 0.22, g * 0.3, 'sine', sen, 0.002) }
  /** Blåsorkester i miniatyr: två sågtänder som är lite osams. */
  function bleck(k: Kanal, n: number, d: number, g: number, sen: number) { const f = not(n); ton(k, f * 0.996, f, d, g * 0.5, 'sawtooth', sen, 0.018, 1900); ton(k, f * 1.004, f, d, g * 0.5, 'sawtooth', sen, 0.022, 1500); ton(k, f / 2, f / 2, d, g * 0.35, 'triangle', sen, 0.015) }

  /** Avstånd och sida för något i världen, sett från kameran. */
  const hor = { g: 1, sida: 0, d: 0 }
  function plats(x: number, z: number, y?: number) {
    if (!oron) { hor.g = 1; hor.sida = 0; hor.d = 0; return hor }
    const dx = x - oron.x, dz = z - oron.z, d = Math.hypot(dx, dz)
    hor.d = d
    hor.g = d > HORS ? 0 : (1 / (1 + (d / 7) ** 2)) * klamp((HORS - d) / 8)
    // Kameran är drygt en meter över sin egen väg. Skiljer det mer än så ligger det ett tak emellan
    if (tunnlar && y !== undefined && oron.y !== undefined && (inne || tunnlar.tak(x, z, y + 0.4) < Infinity)) hor.g *= 1 - 0.72 * klamp(Math.abs(y + 1.4 - oron.y) - 1.4)
    hor.sida = klamp(((dx * oron.hx + dz * oron.hz) / (d + 2.5)) * 0.85, -0.85, 0.85)
    return hor
  }
  /** Kanal för något som händer en kart. Den egna hörs rakt fram, de andra där de är. Null = för långt bort. */
  function vid(k: Kart, niva: number, eko = 1) {
    if (k.id === spelare) return kanal(niva, 0, eko)
    const h = plats(k.x, k.z, k.y)
    return h.g < 0.05 ? null : kanal(niva * h.g * 0.8, h.sida, eko)
  }
  /** Motorerna backar undan en stund, så att en fanfar hörs. */
  function undan(sek: number) {
    if (pausad) return
    const t = nu()
    spel.gain.cancelScheduledValues(t)
    spel.gain.setTargetAtTime(BAKGRUND * 0.45, t, 0.08)
    spel.gain.setTargetAtTime(BAKGRUND, t + sek, 0.3)
  }
  const fick = (s: Skott, minst: number) => { const t = nu(); if (t - senast[s] < minst) return false; senast[s] = t; return true }

  // Ett ljud för varje händelse ---------------------------------------------------------------------------
  function small(h: Extract<Handelse, { typ: 'krock' }>, k: Kart) {
    const s = klamp(h.styrka), egen = k.id === spelare
    if (s < 0.05 || (h.mot === 'kart' && !egen && hittaSpelare && h.styrka < 0.3)) return
    if (!fick(h.mot === 'losdel' ? 'losdel' : 'krock', egen ? 0.09 : 0.16)) return
    const p = egen ? null : plats(h.x, h.z, k.y)
    if (p && p.g < 0.06) return
    const c = kanal((h.mot === 'kart' ? 0.12 + 0.88 * s : 0.35 + 0.65 * s) * (p ? p.g * 0.8 : 1), p ? p.sida : 0), v = 0.92 + rnd() * 0.16
    const duns = (f: number, g: number, d = 0.16) => ton(c, f * v * 1.5, f * v * 0.7, d, g, 'sine', 0, 0.003)
    const prassel = (g: number, f: number) => { for (let i = 0; i < 4; i++) sus(c, 'bandpass', f * (0.8 + rnd() * 0.5), f * 0.7, 0.8, 0.1 + rnd() * 0.12, g * (1 - i * 0.18), i * 0.045 + rnd() * 0.02, 0.012) }
    if (h.mot === 'kart') { duns(120, 0.55, 0.14); ton(c, 330 * v, 210 * v, 0.09, 0.22, 'triangle', 0, 0.002, 1500); sus(c, 'bandpass', 1300, 700, 1.2, 0.07, 0.3); return } // plast mot plast
    switch (h.slag) {
      case 'hack': case 'buske': prassel(0.42, arstid === 'jul' ? 1700 : 3100); duns(80, 0.25); break
      case 'halm': prassel(0.36, 4300); duns(75, 0.5, 0.2); break
      case 'hus': case 'grans': duns(95, 0.7, 0.2); sus(c, 'lowpass', 900, 300, 0.7, 0.12, 0.5); break
      case 'mur': case 'sten': duns(130, 0.5, 0.1); sus(c, 'bandpass', 2400, 1200, 1.4, 0.06, 0.5); klubba(c, 610 * v, 0.12, 0, 0.06); break
      case 'staket': case 'ramp': for (let i = 0; i < 3; i++) klubba(c, (250 + i * 47) * v, 0.3 - i * 0.07, i * 0.055, 0.1); duns(100, 0.35); break
      case 'trad': duns(105, 0.55, 0.18); klubba(c, 190 * v, 0.4, 0, 0.14); if (arstid === 'jul') sus(c, 'lowpass', 900, 350, 0.6, 0.35, 0.22, 0.12, 0.05); else prassel(0.14, 3400); break
      case 'lykta': duns(120, 0.4, 0.1); klang(c, 287 * v, 0.9, 0.22, 0, 2.41); break
      case 'bil': duns(88, 0.6, 0.22); ton(c, 205 * v, 150 * v, 0.2, 0.24, 'triangle', 0, 0.003, 700); if (s > 0.55 && fick('pip', 4)) for (let i = 0; i < 2; i++) ton(c, 940, 940, 0.09, 0.07, 'triangle', 0.35 + i * 0.17, 0.006) ; break // larmet blinkar till
      case 'kon': ton(c, 520 * v, 300 * v, 0.07, 0.35, 'triangle', 0, 0.002, 1600); sus(c, 'bandpass', 1500, 800, 1, 0.05, 0.25); ton(c, 420 * v, 280 * v, 0.06, 0.14, 'triangle', 0.19, 0.002, 1400); break
      case 'kartong': ton(c, 190 * v, 95 * v, 0.12, 0.5, 'triangle', 0, 0.003, 700); sus(c, 'bandpass', 900, 500, 0.8, 0.12, 0.42); break
      case 'boll': for (let i = 0; i < 3; i++) ton(c, (230 + i * 30) * v, (370 + i * 40) * v, 0.13 - i * 0.02, 0.4 / (1 + i), 'sine', [0, 0.3, 0.52][i], 0.004); break
      case 'sopkarl': duns(72, 0.6, 0.26); for (let i = 0; i < 4; i++) ton(c, (148 + rnd() * 90) * v, 120, 0.14, 0.26 - i * 0.05, 'triangle', i * 0.08 + rnd() * 0.03, 0.003, 900); sus(c, 'bandpass', 1100, 600, 0.8, 0.2, 0.25); break
      case 'snogubbe': duns(70, 0.5, 0.2); sus(c, 'lowpass', 1600, 350, 0.6, 0.3, 0.6, 0, 0.006); sus(c, 'bandpass', 1900, 1300, 0.7, 0.3, 0.3, 0.04, 0.02, knaster); break
      default: duns(100, 0.55, 0.16); sus(c, 'bandpass', 1400, 700, 1, 0.09, 0.35)
    }
  }
  function anvande(sak: SakId, k: Kart) {
    const c = vid(k, 0.8)
    if (!c) return
    const jul = arstid === 'jul'
    switch (sak) {
      case 'bulle': case 'bullar': for (let i = 0; i < 2; i++) { sus(c, 'bandpass', 1500 - i * 300, 700, 1.1, 0.055, 0.4, i * 0.1, 0.008); ton(c, 210 - i * 25, 120, 0.06, 0.24, 'triangle', i * 0.1, 0.008, 800) } break // två tuggor
      case 'boll': sus(c, 'bandpass', 500, 2100, 1.2, 0.2, 0.4, 0, 0.03); ton(c, 260, 620, 0.12, 0.25, 'sine', 0, 0.01); break
      case 'pol':
        if (jul) { sus(c, 'highpass', 3200, 5200, 0.7, 0.3, 0.2, 0, 0.02); for (let i = 0; i < 5; i++) klang(c, 1900 + rnd() * 1700, 0.22, 0.06, i * 0.045) } else { for (let i = 0; i < 3; i++) sus(c, 'bandpass', 1500, 2700, 1.3, 0.12, 0.3, i * 0.09, 0.015); ton(c, 420, 230, 0.12, 0.2, 'sine', 0.27, 0.01) }
        break
      case 'klippare': for (let i = 0; i < 2; i++) ton(c, 1180, 1180, 0.07, 0.13, 'triangle', i * 0.13, 0.006); ton(c, 60, 170, 0.45, 0.2, 'sawtooth', 0.24, 0.05, 700); break
      case 'vast': sus(c, 'bandpass', 900, 3600, 2.4, 0.16, 0.26, 0, 0.02); [72, 76, 79, 84].forEach((n, i) => klang(c, not(n), 0.5, 0.13, 0.1 + i * 0.05)); break
      case 'fika': klang(c, 2090, 0.6, 0.2, 0, 1.52); klang(c, 1760, 0.5, 0.15, 0.13, 1.52); [79, 76, 72].forEach((n, i) => klubba(c, not(n), 0.24, 0.3 + i * 0.13))
    }
  }
  function traffad(med: Foremal['slag'], k: Kart) {
    const c = vid(k, 0.9), jul = arstid === 'jul'
    if (!c) return
    if (med === 'boll') { sus(c, 'lowpass', jul ? 1800 : 4200, jul ? 400 : 700, 0.7, 0.26, 0.6, 0, 0.004); ton(c, 170, 70, 0.14, 0.5, 'sine', 0, 0.003); if (!jul) for (let i = 0; i < 4; i++) ton(c, 500 + rnd() * 500, 900 + rnd() * 700, 0.05, 0.12, 'sine', 0.09 + i * 0.05, 0.005) } else if (med === 'klippare') { for (let i = 0; i < 5; i++) sus(c, 'bandpass', 1700, 1200, 2, 0.03, 0.42, i * 0.045, 0.002); ton(c, 150, 60, 0.2, 0.45, 'triangle', 0, 0.003, 900) }
    if (k.id !== spelare) return
    // Visselpipa som snurrar nedåt, och lite yrsel efteråt
    ton(c, 1150, 260, 0.75, 0.2, 'sine', 0.04, 0.03)
    ton(c, 1165, 268, 0.75, 0.1, 'triangle', 0.04, 0.03)
    for (let i = 0; i < 3; i++) klang(c, not(88 - i * 2), 0.25, 0.06, 0.7 + i * 0.12)
  }

  let hittaSpelare: Kart | null = null
  function handelse(h: Handelse, lopp: Lopp) {
    if (h.typ === 'rakna') {
      const c = kanal(0.9)
      if (h.n) { klubba(c, not(67), 0.5, 0, 0.35); ton(c, not(67), not(67), 0.16, 0.16, 'triangle', 0, 0.006, 1800) } else for (const [n, g] of [[79, 0.4], [83, 0.24], [86, 0.24], [67, 0.24]]) { klubba(c, not(n), g, 0, 0.6); ton(c, not(n), not(n), 0.5, g * 0.35, 'triangle', 0, 0.008, 2200) }
      return
    }
    let k: Kart | null = null
    for (const q of lopp.karts) if (q.id === h.kart) k = q
    if (!k) return
    const egen = k.id === spelare
    switch (h.typ) {
      case 'krock': return small(h, k)
      case 'anvande': return anvande(h.sak, k)
      case 'traff': return traffad(h.med, k)
      case 'rivstart': {
        const c = vid(k, 0.8)
        if (c && h.lyckad) { sus(c, 'bandpass', 500, 2600, 0.9, 0.5, 0.34, 0, 0.05); ton(c, 110, 330, 0.4, 0.2, 'sawtooth', 0, 0.04, 900) } else if (c) for (let i = 0; i < 4; i++) ton(c, 95 - i * 9, 55, 0.08, 0.34, 'triangle', i * 0.13, 0.006, 600) // motorn hostar
        return
      }
      case 'hopp': { const c = vid(k, 0.75, 0); if (c) { ton(c, 190, 360 + 160 * (h.styrka ?? 0.3), 0.11, 0.3, 'sine', 0, 0.012); if ((h.styrka ?? 0) > 0.9 && egen) klang(c, not(84), 0.3, 0.16, 0.02) } return }
      case 'landning': { const s = h.styrka ?? 0.5; if (!fick('landning', 0.12)) return; const c = vid(k, 0.4 + 0.6 * s); if (c) { ton(c, 120, 52, 0.17, 0.6, 'sine', 0, 0.004); sus(c, 'lowpass', arstid === 'jul' ? 1500 : 800, 260, 0.6, 0.16, 0.4); if (s > 0.4) ton(c, 310, 180, 0.07, 0.12, 'triangle', 0.05, 0.004, 1200) } return }
      case 'turbo': {
        const s = h.styrka ?? 0.6
        if (!egen && !fick('turbo', 0.4)) return
        const c = vid(k, 0.55 + 0.35 * s)
        // Vindsuget kommer ungefär varje sekund när man ligger i rygg på någon: bara ett mjukt sus
        if (c && s < 0.45) sus(c, 'bandpass', 620, 1700, 0.9, 0.3, 0.3, 0, 0.06)
        else if (c) { sus(c, 'bandpass', 380, 2300, 0.8, 0.32 + 0.3 * s, 0.5, 0, 0.03); sus(c, 'lowpass', 520, 130, 0.7, 0.45, 0.5, 0, 0.012); ton(c, 130, 390, 0.3, 0.17, 'sawtooth', 0, 0.03, 1100); if (egen) ton(c, 392, 784, 0.18, 0.1, 'triangle', 0, 0.015) }
        return
      }
      case 'sladdstart': { const c = vid(k, 0.6, 0); if (c) { if (arstid === 'jul') sus(c, 'bandpass', 1500, 800, 0.8, 0.14, 0.4, 0, 0.01); else { ton(c, 980, 760, 0.09, 0.14, 'triangle', 0, 0.01, 2200); sus(c, 'bandpass', 1500, 1000, 3, 0.1, 0.3, 0, 0.008) } } return }
      case 'gnista': if (egen) { const c = kanal(0.55), b = h.niva === 2 ? 81 : 76; klang(c, not(b), 0.28, 0.24); klang(c, not(b + (h.niva === 2 ? 7 : 5)), 0.32, 0.22, 0.055); if (h.niva === 2) klang(c, not(b + 12), 0.4, 0.18, 0.11); sus(c, 'highpass', 5200, 7600, 0.7, 0.14, 0.09, 0, 0.004) } else if (fick('gnista', 0.3)) { const c = vid(k, 0.2); if (c) klang(c, not(76), 0.2, 0.2) } return
      case 'tillbaka': if (egen) { const c = kanal(0.6); ton(c, 330, 880, 0.3, 0.22, 'sine', 0, 0.02); [79, 84, 88].forEach((n, i) => klang(c, not(n), 0.3, 0.1, 0.18 + i * 0.06)) } return
      case 'fikapaus': { const c = vid(k, 0.8); if (c) { klang(c, 2090, 0.5, 0.2, 0, 1.52); if (egen) { sus(c, 'bandpass', 900, 480, 3.5, 0.3, 0.3, 0.18, 0.08); ton(c, 330, 165, 0.7, 0.16, 'triangle', 0.1, 0.05, 900) } } return }
      case 'skyddad': { const c = vid(k, 0.7); if (c) { klang(c, 1320, 0.6, 0.28, 0, 2.2); ton(c, 660, 1320, 0.14, 0.12, 'triangle', 0, 0.006) } return }
      case 'paket': { const c = vid(k, egen ? 0.7 : 0.35); if (c) { sus(c, 'highpass', 2600, 4800, 0.7, 0.1, 0.3, 0, 0.006); [76, 81].forEach((n, i) => klubba(c, not(n), 0.3, i * 0.06, 0.18)) } return }
      case 'fick': if (egen) { const c = kanal(0.65); [79, 83, 86].forEach((n, i) => klang(c, not(n), 0.35, 0.2, i * 0.055)) } return
      case 'varv': if (egen) { const c = kanal(0.7); klang(c, not(83), 0.6, 0.26); klang(c, not(79), 0.8, 0.26, 0.16); if (h.rekord) [86, 91, 95].forEach((n, i) => klang(c, not(n), 0.6, 0.18, 0.34 + i * 0.07)) } return
      case 'sistaVarvet': if (egen) { undan(1.3); const c = kanal(1); [67, 67, 67, 72, 76].forEach((n, i) => bleck(c, n, i > 2 ? 0.34 : 0.09, 0.3, 0.3 + [0, 0.12, 0.24, 0.36, 0.56][i])) } return
      case 'mal': if (egen) fanfar(h.plats); else { const c = vid(k, 0.4); if (c) [72, 76].forEach((n, i) => klubba(c, not(n), 0.3, i * 0.1)) } return
      case 'sigge': {
        const c = vid(k, egen ? 0.75 : 0.3)
        if (!c) return
        // Nöjt spinnande, eller däcken som skriker och ett kort, förvånat mjau
        if (h.vad === 'spinner') { for (let i = 0; i < 14; i++) sus(c, 'lowpass', 420, 170, 1.4, 0.034, 0.5 * (i < 7 ? 0.8 : 1), i * 0.042 + (i > 6 ? 0.06 : 0), 0.006); if (egen) [79, 86].forEach((n, i) => klang(c, not(n), 0.35, 0.16, i * 0.07)) }
        else { sus(c, 'bandpass', arstid === 'jul' ? 1300 : 2100, 900, 2.2, 0.55, 0.4, 0, 0.01); ton(c, 540, 830, 0.12, 0.16, 'triangle', 0.62, 0.02, 2400); ton(c, 830, 470, 0.26, 0.18, 'triangle', 0.74, 0.01, 2000) }
        return
      }
      case 'hittade': { const c = kanal(0.75), b = 72 + (h.nr % 8); [0, 4, 7, 12].forEach((n, i) => klang(c, not(b + n), 0.4, 0.2, i * 0.06)); if (!h.kvar) fanfar(1) }
    }
  }
  /** Pallplats: stolt fanfar. Annars en kort och vänlig avslutning. */
  function fanfar(pl: number) {
    const c = kanal(0.85)
    undan(pl <= 3 ? 2.4 : 1.4)
    if (pl <= 3) {
      const takt = 0.13
      for (const [n, t, d] of [[67, 0, 0.1], [67, 1, 0.1], [67, 2, 0.1], [72, 3, 0.42], [67, 6, 0.2], [72, 7.5, 0.2], [76, 9, 1.3]]) bleck(c, n, d, 0.34, t * takt)
      for (const n of [60, 64, 67, 72]) bleck(c, n, 1.3, 0.13, 9 * takt)
      if (pl === 1) [84, 88, 91, 96, 91, 96].forEach((n, i) => klang(c, not(n), 0.5, 0.11, 9.5 * takt + i * 0.09))
      sus(c, 'highpass', 5000, 3000, 0.6, 0.9, 0.12, 9 * takt, 0.004)
    } else [[67, 0], [71, 1.5], [74, 3], [72, 4.5], [76, 6]].forEach(([n, t]) => { klubba(c, not(n), 0.36, t * 0.11, 0.45); if (t === 6) klubba(c, not(n - 4), 0.26, t * 0.11, 0.5) })
  }

  // Det som låter hela tiden -----------------------------------------------------------------------------
  /** Varvtalet: farten bestämmer, men motorn rusar i luften och när hjulen släpper. */
  function motorljud(m: Motor, k: Kart, last: number, niva: number, sida: number, doppler: number, dt: number, t: number, ny: boolean) {
    const f = klamp(Math.abs(k.fart) / TOPPFART, 0, 1.4), fri = (k.luft ? 0.14 : 0) + (k.sladd ? 0.05 : 0) + (k.snurr > 0 ? 0.12 : 0) + (k.turbo > 0 ? 0.1 : 0)
    // Två låtsasväxlar: tonen sjunker en bit när farten passerar halva, så att den inte bara stiger rakt upp och stannar där.
    m.tvaan = f > (m.tvaan ? 0.42 : 0.52)
    const vaxel = m.tvaan ? 0.6 + klamp((f - 0.45) / 0.55, 0, 1.6) * 0.4 : f / 0.52, tomgang = 0.1 + last * 0.16 * (1 - f)
    const mal = klamp(Math.max(tomgang, blanda(0.12, 1, vaxel * (0.55 + 0.45 * Math.min(1, f * 1.6)))) + fri * last, 0, 1.25)
    if (ny) { m.varv = mal; m.last = last } else { m.varv += (mal - m.varv) * (1 - Math.exp(-(mal > m.varv ? 9 : 6) * dt)); m.last += (last - m.last) * (1 - Math.exp(-10 * dt)) }
    const [ton_, ra] = ROST[k.forare]
    m.satt(m.varv, m.last, ton_, ra, doppler, t, ny)
    m.niva.till(niva * (0.5 + 0.22 * m.varv + 0.28 * m.last), t, 0.04)
    m.sida.till(sida, t, 0.05)
  }
  /** Gasen för den som ingen berättar om: full om den ökar eller håller hög fart. */
  const gissa = (k: Kart) => (k.fika > 0 || k.snurr > 0 ? 0.1 : klamp(Math.abs(k.fart) / 5) * (Math.abs(k.fart) > TOPPFART * 0.55 ? 1 : 0.8))

  function andra(lopp: Lopp, dt: number, t: number) {
    const karts = lopp.karts
    // Lediga röster går till de närmaste. En som redan låter får vara kvar tills någon annan är tydligt närmare.
    let samst: Motor | null = null, samstD = 0
    for (let i = 1; i < motorer.length; i++) {
      const m = motorer[i]
      if (m.slapp > 0) { m.slapp -= dt; if (m.slapp <= 0) m.kart = -1; continue }
      if (m.kart < 0) continue
      let k: Kart | null = null
      for (let j = 0; j < karts.length; j++) if (karts[j].id === m.kart) k = karts[j]
      const h = k ? plats(k.x, k.z, k.y) : hor
      if (!k || h.d > HORS) { m.niva.till(0, t, 0.03); m.slapp = 0.2; continue }
      if (h.d > samstD) { samstD = h.d; samst = m }
      let dop = 1
      if (oron && hittaSpelare && h.d > 0.5) dop = klamp(1 - (((k.vx - hittaSpelare.vx) * (k.x - oron.x) + (k.vz - hittaSpelare.vz) * (k.z - oron.z)) / h.d) / 170, 0.86, 1.16) // lite mer än på riktigt
      motorljud(m, k, gissa(k), 0.09 * h.g, h.sida, dop, dt, t, false)
    }
    let bast: Kart | null = null, bastD = HORS
    for (let j = 0; j < karts.length; j++) {
      const k = karts[j]
      if (k.id === spelare) continue
      let har = false
      for (let i = 1; i < motorer.length; i++) if (motorer[i].kart === k.id) har = true
      if (har) continue
      const d = plats(k.x, k.z).d
      if (d < bastD) { bastD = d; bast = k }
    }
    if (!bast) return
    for (let i = 1; i < motorer.length; i++) if (motorer[i].kart < 0) {
      const m = motorer[i], h = plats(bast.x, bast.z, bast.y)
      m.kart = bast.id
      return motorljud(m, bast, gissa(bast), 0.09 * h.g, h.sida, 1, dt, t, true)
    }
    if (samst && bastD < samstD * 0.72) { samst.niva.till(0, t, 0.03); samst.slapp = 0.2 }
  }

  function dack(k: Kart, dt: number, t: number) {
    const fart = Math.hypot(k.vx, k.vz), full = klamp(fart / TOPPFART), jul = arstid === 'jul', u = k.underlag, hart = u === 'asfalt' || u === 'sten'
    const glid = Math.abs(k.vx * Math.cos(k.rikt) - k.vz * Math.sin(k.rikt))
    const slir = k.luft ? 0 : klamp(Math.max(k.sladd ? 0.45 + klamp(glid / 9) * 0.4 : 0, (glid - 2.2) / 6, k.snurr > 0 ? klamp(fart / 6) * 0.8 : 0)), M = matta
    const skrik = !jul && hart ? slir : 0, trog = 0.035
    M.skrik.niva.till(skrik * 0.95, t, trog); M.skrik2.niva.till(skrik * 0.7, t, trog)
    M.skrik.frekvens.till(780 + 260 * full + 90 * slir, t, 0.06); M.skrik2.frekvens.till(1240 + 330 * full, t, 0.07)
    tjut.niva.till(skrik * skrik * 0.07, t, trog); tjut.frekvens.till(690 + 210 * full + 60 * slir, t, 0.06)
    // Snö och grus: kornen går sönder fortare ju fortare man kör
    const kras = k.luft ? 0 : jul ? klamp(full * 1.4) * 0.2 + slir * 0.62 : u === 'grus' ? klamp(full * 2) * 0.42 : u === 'gras' || u === 'rabatt' ? klamp(full * 2) * 0.16 : 0
    M.kras.niva.till(kras, t, 0.05); M.kras.takt.till(0.65 + 0.7 * full, t, 0.08); M.kras.frekvens.till(jul ? 1250 + 700 * slir : u === 'grus' ? 2300 : 900, t, 0.08)
    M.rull.niva.till(k.luft ? 0 : full * (hart ? 0.2 : 0.34), t, 0.04); M.rull.frekvens.till(hart ? 150 + 130 * full : 260 + 120 * full, t, 0.06)
    M.vind.niva.till(full * full * (0.075 + (k.turbo > 0 ? 0.13 : 0) + k.sug * 0.09), t, 0.08); M.vind.frekvens.till(420 + 520 * full + (k.turbo > 0 ? 500 : 0) + k.sug * 300, t, 0.1)
    // Sladden laddar: en svag ton som stiger mot nästa steg
    const ladd = k.sladd && !k.luft ? klamp(k.sladdtid / 1.5) : 0
    laddton.niva.till(ladd ? 0.014 + 0.036 * ladd * (0.75 + 0.25 * Math.sin(k.sladdtid * (k.gnista === 2 ? 75 : 44))) : 0, t, 0.025)
    if (ladd) laddton.frekvens.till(270 * 2 ** (ladd * 1.25), t, 0.03)
    // Lotteriet tickar allt långsammare tills det stannar
    if (k.lottar > 0) {
      lottrytm -= dt
      if (lottrytm <= 0) { lottrytm = 0.055 + 0.13 * klamp(1 - k.lottar / 1.2); const c = kanal(0.4, 0, 0); klubba(c, not([76, 79, 83, 86, 88][(rnd() * 5) | 0]), 0.3, 0, 0.07) }
    } else lottrytm = 0
  }

  function klipparen(lopp: Lopp, t: number) {
    let f: Foremal | null = null, d = 26
    for (let i = 0; i < lopp.foremal.length; i++) { const o = lopp.foremal[i]; if (o.slag !== 'klippare') continue; const e = plats(o.x, o.z).d; if (e < d) { d = e; f = o } }
    if (!f) { klippton.niva.till(0, t, 0.06); return }
    const h = plats(f.x, f.z, f.y)
    klippton.niva.till(0.07 * h.g, t, 0.05); klippton.sida.till(h.sida, t, 0.05)
    klippton.frekvens.till(126 + 9 * Math.sin(t * 21), t, 0.02)
    // Pipen kommer tätare ju närmare den är, om den inte är din egen
    if (f.agare !== spelare && fick('pip', 0.16 + d * 0.035)) ton(kanal(0.5 * h.g, h.sida), 1180, 1180, 0.05, 0.16, 'triangle', 0, 0.006)
  }

  /** Rummet man kör i: gatan mellan husen, öppen väg eller en tunnel. På gatan svarar husen hela vägen, precis som förut. */
  function rummet({ bana }: Lopp, k: Kart, dt: number, t: number) {
    tunnlar = bana.dack.length ? bana : null
    if (!tunnlar) { inne = false; ror?.niva.till(0, t, 0.1) }
    if (!bana.korsar) { ekot.till(HUSEKO, t, 0.3); return }
    if ((hustid -= dt) <= 0) { hustid = 0.4; husnara = bana.nara(k.x, k.z, 22).vaggar.some((v) => v.slag === 'hus') ? 1 : 0 }
    inne = !!tunnlar && bana.tak(k.x, k.z, k.y + 0.4) < Infinity
    ekot.till(inne ? OPPET : blanda(OPPET, HUSEKO, husnara), t, inne ? 0.1 : 0.7)
    if (!tunnlar) return
    if (!ror) {
      const c = ctx!, g = c.createGain(), eko = c.createConvolver()
      eko.normalize = false
      eko.buffer = roreko(c)
      eko.connect(summa)
      g.connect(eko)
      fasta.push(g, eko)
      ror = { in: g, niva: new Reglage(g.gain, 0), pa: false }
    }
    if (inne && !ror.pa) { spel.connect(ror.in); korta.connect(ror.in); ror.pa = true }
    ror.niva.till(inne ? RORET : 0, t, inne ? 0.09 : 0.16)
    if (ror.pa && !inne && (rorslut += dt) > 1.6) { spel.disconnect(ror.in); korta.disconnect(ror.in); ror.pa = false }
    if (inne) rorslut = 0
  }

  // Slingan och vad som ska höras ---------------------------------------------------------------------------
  /** Tonar ut varvet som spelas. Ett nytt kan börja direkt, för varje varv har sin egen volym. */
  function slutaSlinga() {
    if (!slinga || !ctx) return
    const { s, g } = slinga, t = nu()
    slinga = null
    g.gain.cancelScheduledValues(t)
    g.gain.setTargetAtTime(0, t, 0.18)
    s.stop(t + 1.2)
    s.onended = () => { s.disconnect(); g.disconnect() }
  }
  function sattSlinga() {
    if (!ctx || kastad) return
    const vill = menyn && musik && pa
    if (!vill) return slutaSlinga()
    if (slinga) return
    const vald = arstid
    slingor[vald] ??= slingan(vald === 'jul')
    void slingor[vald]!.then((b) => {
      if (!ctx || kastad || slinga || !menyn || !musik || !pa || arstid !== vald) return
      const s = ctx.createBufferSource(), g = ctx.createGain()
      s.buffer = b; s.loop = true; s.loopEnd = SLINGA
      s.connect(g).connect(sang)
      g.gain.value = 0
      g.gain.setTargetAtTime(1, nu(), 0.12)
      s.start()
      slinga = { s, g }
    }).catch((e) => console.warn('Slingan gick inte att skapa', e))
  }
  const vaken = () => {
    if (!ctx || !eget || kastad) return
    const c = ctx as AudioContext, vill = pa && !document.hidden
    if (vill && c.state !== 'running' && c.state !== 'closed') void c.resume().catch(() => {})
    else if (!vill && c.state === 'running') void c.suspend().catch(() => {})
  }
  /** Klockan står still när ljudet sover. Då får inget läggas på kö, annars smäller allt på en gång när det vaknar. */
  const sover = () => eget && (!pa || ctx!.state !== 'running')
  const synlig = () => vaken()
  let sovtimer = 0

  function tysta() {
    if (!ctx) return
    const t = nu(), M = matta
    for (const m of motorer) { m.niva.till(0, t, 0.05); m.slapp = 0.3 }
    for (const x of [M.skrik, M.skrik2, M.kras, M.rull, M.vind, laddton, tjut, klippton]) x.niva.till(0, t, 0.05)
    ror?.niva.till(0, t, 0.05)
    hordes = 0
  }

  const api: Speljud = {
    get igang() { return !!ctx && ctx.state === 'running' },
    get arstid() { return arstid }, set arstid(v) { if (v === arstid) return; arstid = v; slutaSlinga(); sattSlinga() },
    get spelare() { return spelare }, set spelare(v) { spelare = v },
    get oron() { return oron }, set oron(v) { oron = v },
    get gas() { return gas }, set gas(v) { gas = v },
    get styrka() { return styrka }, set styrka(v) { styrka = klamp(v); if (ctx && pa) ut.gain.setTargetAtTime(styrka, nu(), 0.04) },
    get musik() { return musik }, set musik(v) { musik = v; sattSlinga() },
    get pa() { return pa },
    set pa(v) {
      if (v === pa) return
      pa = v
      if (!ctx) return
      clearTimeout(sovtimer)
      if (v) vaken()
      ut.gain.setTargetAtTime(v ? styrka : 0, nu(), 0.04)
      sattSlinga()
      if (!v && eget) sovtimer = window.setTimeout(vaken, 350) // först när det tonat ut
    },
    starta() {
      if (kastad) return
      if (!ctx) {
        if (val.ctx) ctx = val.ctx
        else {
          const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
          if (!C) return
          try { ctx = new C({ latencyHint: 'interactive' }) } catch { return }
          eget = true
          document.addEventListener('visibilitychange', synlig)
        }
        bygg(ctx)
        sattSlinga()
      }
      vaken()
    },
    meny(v) { menyn = v; sattSlinga() },
    paus(v) { pausad = v; if (!ctx) return; spel.gain.cancelScheduledValues(nu()); spel.gain.setTargetAtTime(v ? 0 : BAKGRUND, nu(), 0.04) },
    klick(slag = 'val') {
      if (!ctx || !pa || sover()) return
      const c = kanal(0.45, 0, 0)
      if (slag === 'kor') [67, 74, 79].forEach((n, i) => klubba(c, not(n), 0.4, i * 0.06, 0.25))
      else if (slag === 'tillbaka') klubba(c, not(64), 0.4, 0, 0.12)
      else klubba(c, not(76), 0.32, 0, 0.1)
    },
    tyst: tysta,
    smallar(t, niva) {
      if (!ctx || kastad) return
      if (!gorNyar) { nyarsklass ??= import('../../varld/nyar/ljud').then((m) => { gorNyar = m.Nyarsljud }).catch((e) => console.warn('Smällarna gick inte att hämta', e)); return }
      if (sover()) return
      if (!nyar) { const g = ctx.createGain(); g.connect(korta); nyar = { ut: g, niva: new Reglage(g.gain, 0), ljud: new gorNyar(ctx as AudioContext, g) } }
      nyar.niva.till(niva * SMALLAR, nu(), 0.12)
      if (oron) { ora.x = oron.x; ora.y = oron.y ?? 1.4; ora.z = oron.z; ora.hx = oron.hx; ora.hz = oron.hz }
      nyar.ljud.stega(t, ora)
    },
    uppdatera(lopp, handelser, dt) {
      if (!ctx || kastad) return
      if (sover()) { hordes = 0; return }
      const t = nu()
      hittaSpelare = null
      for (let i = 0; i < lopp.karts.length; i++) if (lopp.karts[i].id === spelare) hittaSpelare = lopp.karts[i]
      for (let i = 0; i < handelser.length; i++) handelse(handelser[i], lopp)
      if (dt <= 0) return
      const k = hittaSpelare
      if (k) {
        // Gasen: den riktiga om vi fått den, annars ur hur farten ändras
        const a = (k.fart - forraFart) / Math.max(dt, STEG)
        forraFart = k.fart
        gissadGas += ((a > 0.6 || k.fart > TOPPFART * 0.8 ? 1 : a < -2 ? 0 : gissadGas) - gissadGas) * (1 - Math.exp(-8 * dt))
        const last = k.fika > 0 ? 0.1 : k.mal !== null ? 0.35 : klamp(gas ?? gissadGas), m = motorer[0], ny = m.kart !== k.id || !hordes
        m.kart = k.id
        m.slapp = 0
        motorljud(m, k, last, k.mal !== null ? 0.1 : 0.14, 0, 1, dt, t, ny)
        dack(k, dt, t)
        rummet(lopp, k, dt, t)
      }
      andra(lopp, dt, t)
      klipparen(lopp, t)
      hordes = 1
    },
    kasta() {
      if (kastad) return
      kastad = true
      clearTimeout(sovtimer)
      document.removeEventListener('visibilitychange', synlig)
      if (!ctx) return
      if (nyar) { nyar.ljud.kasta(); nyar.ut.disconnect(); nyar = null }
      if (slinga) { slinga.s.stop(); slinga.s.disconnect(); slinga.g.disconnect(); slinga = null }
      for (const m of motorer) m.kasta()
      for (const m of Object.values(matta)) m.kasta()
      for (const b of [laddton, tjut, klippton]) b.kasta()
      for (const s of kallor) { s.onended = null; try { s.stop() } catch { /* hann inte börja */ } s.disconnect() }
      for (const n of fasta) n.disconnect()
      motorer = []; kallor = []; fasta = []; slingor = {}; ror = null
      if (eget) void (ctx as AudioContext).close().catch(() => {})
      ctx = null
    }
  }
  return api
}
