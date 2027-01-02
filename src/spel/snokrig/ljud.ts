/**
 * Snöbollskrigets ljudbild, skapad i webbläsaren med Web Audio. Inga filer. Uppbyggd som gokartens.
 *
 *   const ljud = skapaLjud({ arstid, pa: val.ljud })
 *   ljud.starta()                           i ett tryck eller en tangent. Innan dess är allt tyst och inget skapas
 *   ljud.meny(true)                         den lugna, glada slingan
 *   ljud.oron = kamera.oron                 var man hör ifrån
 *   ljud.uppdatera(m, handelser, dt, alfa)  varje bild medan matchen går
 *   ljud.smallar(tabla, 1)                  på nyår, varje bild: fyrverkerierna runt om
 *   ljud.paus(true)  ljud.pa = false  ljud.tyst()  ljud.kasta()
 *
 * Bara lastaren, plogbladet och menyslingan låter hela tiden. Allt annat är korta toner och brus som städar efter sig själva.
 * Paus och `tyst` tar bort allt från matchen. Slutsignalen går en egen väg, för den ska klinga klart bakom resultatet.
 */
import type { Nyarsljud } from '../../varld/nyar/ljud'
import type { Tabla } from '../../varld/nyar/tabla'
import { slump } from '../../varld/slump'
import type { Lage } from '../../varld/typer'
import type { Bilddel, Handelse, LagId, Match, Spelare } from './typer'

export interface LjudVal {
  arstid: Lage
  /** Vems öron och vems lag det gäller. */
  spelare?: number
  pa?: boolean
  /** 0..1. */
  styrka?: number
  musik?: boolean
  /** Eget sammanhang, för att räkna fram ljudet i förväg när det provas. */
  ctx?: BaseAudioContext
}
export interface Speljud extends Bilddel {
  /** Måste anropas i ett tryck eller en tangent, annars vägrar webbläsaren. Går att anropa flera gånger. */
  starta(): void
  readonly igang: boolean
  arstid: Lage
  pa: boolean
  musik: boolean
  styrka: number
  oron: { x: number; y?: number; z: number; hx: number; hz: number } | null
  /** Slår på eller av slingan i menyn. Den tonar mjukt. */
  meny(pa: boolean): void
  /** Tystar matchen. Knappljuden hörs fortfarande. */
  paus(pa: boolean): void
  /** Korta ljud till rutornas knappar. */
  klick(slag?: 'val' | 'kor' | 'tillbaka'): void
  /** Tystar det som låter hela tiden och glömmer matchen, när den rivs. */
  tyst(): void
  /** Nyår: smällarna i tablån. `niva` = hur mycket de hörs just nu, 0 till 1. Går vid sidan om `paus`. */
  smallar(t: Tabla, niva: number): void
}

const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
/** Tonhöjd ur nottalet (69 = A, 440 Hz). */
const not = (n: number) => 440 * 2 ** ((n - 69) / 12)

const HORS = 45 //       meter. Längre bort är det tyst
const SAMTIDIGA = 36 //  korta ljud som mest. Signaler och fanfarer får gå till TAKET
const TAKET = 60
const SMALLAR = 0.5
const STEGLANGD = 0.72 // meter mellan stegen
/** Så nära ska en boll gå förbi huvudet för att det ska vina. */
const NARA = 2.2
/** Var och en har sin egen röst för skratt och oj. Hertz. */
const ROSTER = [330, 262, 392, 294, 247, 349, 277, 370]

// Byggstenar ------------------------------------------------------------------------------------------

function bruslada(ctx: BaseAudioContext, sek: number, prov: (r: () => number, i: number, n: number) => number, kanaler = 1, fro = 5) {
  const n = Math.round(sek * ctx.sampleRate), b = ctx.createBuffer(kanaler, n, ctx.sampleRate)
  for (let k = 0; k < kanaler; k++) { const d = b.getChannelData(k), r = slump(fro + k * 91); for (let i = 0; i < n; i++) d[i] = prov(r, i, n) }
  return b
}
const kurva = (n: number, f: (x: number) => number) => { const c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = f((i / (n - 1)) * 2 - 1); return c }

// Slingan i menyn ---------------------------------------------------------------------------------------

/** Åtta takter i F, en lek där frågan ställs lågt och får svar högre upp. Nottal, 0 = paus, ett steg = en åttondel. */
const MELODI = [
  77, 0, 81, 84, 0, 81, 77, 0, 74, 0, 77, 81, 0, 77, 74, 0, 82, 81, 79, 77, 74, 0, 77, 0, 79, 0, 79, 76, 79, 84, 0, 0,
  81, 0, 84, 89, 0, 84, 81, 0, 88, 0, 84, 81, 0, 84, 76, 0, 82, 0, 86, 82, 79, 0, 76, 79, 77, 81, 84, 81, 77, 0, 0, 0
]
const ACKORD = [[41, 57, 60, 65], [38, 57, 62, 65], [46, 58, 62, 65], [48, 55, 60, 64], [41, 57, 60, 65], [45, 57, 60, 64], [48, 58, 62, 67], [41, 57, 60, 65]]
const ATTONDEL = 60 / 108 / 2, SLINGA = 64 * ATTONDEL

/** Räknar fram slingan en gång. Det som klingar över slutet läggs i början, så att den går runt utan skarv. */
async function slingan(sno: boolean): Promise<AudioBuffer> {
  const takt = 32000, ctx = new OfflineAudioContext(1, Math.ceil((SLINGA + 1.4) * takt), takt), r = slump(12)
  const brus = bruslada(ctx, 0.5, (q) => q() * 2 - 1)
  const slag = (t: number, d: number, g: number, a = 0.004) => { const e = ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(g * 0.001, t + d); e.gain.linearRampToValueAtTime(0, t + d + 0.01); e.connect(ctx.destination); return e }
  const ton = (t: number, f: number, d: number, g: number, typ: OscillatorType, a?: number) => { const o = ctx.createOscillator(); o.type = typ; o.frequency.value = f; o.connect(slag(t, d, g, a)); o.start(t); o.stop(t + d + 0.02) }
  const sus = (t: number, d: number, g: number, f: number) => { const b = ctx.createBufferSource(), h = ctx.createBiquadFilter(); b.buffer = brus; h.type = 'highpass'; h.frequency.value = f; b.connect(h).connect(slag(t, d, g, 0.004)); b.start(t, r() * 0.3); b.stop(t + d + 0.02) }
  for (let i = 0; i < 64; i++) {
    const t = (i + (i % 2 ? 0.18 : 0)) * ATTONDEL + 0.002 + r() * 0.004, m = MELODI[i], [bas, ...a] = ACKORD[i >> 3], lyft = 0.88 + r() * 0.2
    if (m) {
      const f = not(m)
      ton(t, f, sno ? 0.8 : 0.4, 0.15 * lyft, 'sine')
      ton(t, f * (sno ? 2.76 : 3.98), sno ? 0.3 : 0.08, 0.035 * lyft, 'sine')
      if (!sno) ton(t, f / 2, 0.25, 0.05 * lyft, 'triangle')
    }
    if (i % 4 === 0) ton(t, not(i % 8 ? bas + 7 : bas), 0.5, 0.2, 'triangle', 0.01)
    if (i % 8 === 2 || i % 8 === 6) for (const n of a) ton(t, not(n), 0.34, 0.04, 'triangle', 0.012)
    if (sno) { if (i % 2 === 0) { sus(t, 0.06, i % 4 ? 0.03 : 0.015, 6800); ton(t, 5210, 0.08, 0.004, 'sine') } } else sus(t, 0.04, i % 4 === 2 ? 0.04 : 0.014, 5400)
  }
  const b = await ctx.startRendering(), d = b.getChannelData(0), n = Math.round(SLINGA * takt)
  for (let i = n; i < d.length; i++) d[i - n] += d[i]
  let topp = 1e-6
  for (let i = 0; i < n; i++) topp = Math.max(topp, Math.abs(d[i]))
  for (let i = 0; i < n; i++) d[i] *= 0.5 / topp
  return b
}

// --------------------------------------------------------------------------------------------------------

export function skapaLjud(val: LjudVal): Speljud {
  const jag = val.spelare ?? 0
  let ctx: BaseAudioContext | null = null, eget = false, kastad = false
  let arstid = val.arstid, pa = val.pa ?? true, musik = val.musik ?? true, styrka = val.styrka ?? 0.8
  let oron: Speljud['oron'] = null, menyn = false, pausad = false
  let ut!: GainNode, spel!: GainNode, knapp!: GainNode, slutet!: GainNode, sang!: GainNode, rum!: GainNode, summa!: GainNode
  let vitt!: AudioBuffer, knaster!: AudioBuffer
  let motor!: { g: GainNode; p: StereoPannerNode; f1: AudioParam; f2: AudioParam; lp: AudioParam; takt: AudioParam; blad: GainNode; bp: StereoPannerNode }
  let fasta: AudioNode[] = [], standiga: AudioScheduledSourceNode[] = [], ljudande = 0
  /** De korta ljud som är på gång, och vilken väg de går. */
  const kallor = new Map<AudioScheduledSourceNode, AudioNode>()
  let slinga: { s: AudioBufferSourceNode; g: GainNode } | null = null, slingor: Partial<Record<Lage, Promise<AudioBuffer>>> = {}
  let nyar: { ljud: Nyarsljud; ut: GainNode } | null = null, nyarsklass: Promise<void> | null = null, gorNyar: typeof Nyarsljud | null = null
  const ora = { x: 0, y: 1.4, z: 0, hx: 1, hz: 0 }
  const rnd = slump(404)

  // Det som hör till en match, och glöms när den byts ut
  let match: Match | null = null
  const gatt: number[] = [], gor: number[] = [], passerade = new Set<number>(), senast: Record<string, number> = {}
  let nastaSlag = 0, slagNr = 0, puttra = 0, pip = 0, fagel = 0, motorPa = false, bladPa = false
  function glom() { match = null; gatt.length = gor.length = 0; passerade.clear(); nastaSlag = slagNr = puttra = pip = 0; fagel = 1.5; for (const k in senast) delete senast[k] }

  // Grunden --------------------------------------------------------------------------------------------
  function bygg(c: BaseAudioContext) {
    const nod = <N extends AudioNode>(n: N) => { fasta.push(n); return n }
    const gain = (v: number, till?: AudioNode) => { const g = nod(c.createGain()); g.gain.value = v; if (till) g.connect(till); return g }
    const press = nod(c.createDynamicsCompressor()), tak = nod(c.createWaveShaper()), eko = nod(c.createConvolver())
    // Begränsaren tar hand om topparna, och kurvan efter den gör att det aldrig kan slå i taket.
    press.threshold.value = -14; press.knee.value = 10; press.ratio.value = 10; press.attack.value = 0.003; press.release.value = 0.2
    tak.curve = kurva(2049, (x) => { const a = Math.abs(x); return Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.25 * Math.tanh((a - 0.6) / 0.25)) })
    ut = gain(pa ? styrka : 0, c.destination)
    summa = gain(1, press)
    press.connect(tak).connect(ut)
    spel = gain(pausad ? 0 : 1, summa); knapp = gain(0.8, summa); slutet = gain(0.8, summa); sang = gain(0.5, summa)
    // Husen runt triangeln svarar kort. Ekot går in i matchens väg, så att paus tar det med.
    const f = c.sampleRate
    let lag = 0
    rum = gain(0.18, eko)
    eko.normalize = false
    eko.buffer = bruslada(c, 0.4, (r, i, n) => { const t = i / f; lag += (r() * 2 - 1 - lag) * 0.3; return t < 0.02 ? 0 : lag * Math.exp(-t * 13) * (i > n - 200 ? (n - i) / 200 : 1) * 0.16 }, 2, 77)
    eko.connect(spel)

    vitt = bruslada(c, 2, (r) => r() * 2 - 1)
    // Knaster: tusentals små korn som går sönder, för snö och halm.
    let korn = 0, dov = 0
    knaster = bruslada(c, 2, (r) => { if (r() < 420 / f) korn = 0.35 + r() ** 3 * 1.3; korn *= 1 - 520 / f; dov += (korn * (r() * 2 - 1) - dov) * 0.6; return dov }, 1, 9)

    // Hjullastaren: två dieseltoner och lite brus som slår i takt med tändningen, och plogbladet som skrapar
    const osc = (typ: OscillatorType, fr: number) => { const o = nod(c.createOscillator()); o.type = typ; o.frequency.value = fr; o.start(); standiga.push(o); return o }
    const brus = (b: AudioBuffer) => { const s = nod(c.createBufferSource()); s.buffer = b; s.loop = true; s.start(0, rnd()); standiga.push(s); return s }
    const filter = (typ: BiquadFilterType, fr: number, q: number) => { const q_ = nod(c.createBiquadFilter()); q_.type = typ; q_.frequency.value = fr; q_.Q.value = q; return q_ }
    const o1 = osc('sawtooth', 38), o2 = osc('square', 57), slag = osc('sawtooth', 12), lp = filter('lowpass', 240, 1), puls = gain(0.6), djup = gain(-0.4), g = gain(0), p = nod(c.createStereoPanner())
    slag.connect(djup).connect(puls.gain)
    o1.connect(gain(0.5, puls)); o2.connect(gain(0.22, puls)); brus(vitt).connect(gain(0.5, puls))
    puls.connect(lp).connect(g).connect(p).connect(spel)
    const blad = gain(0), bp = nod(c.createStereoPanner())
    brus(knaster).connect(filter('bandpass', 900, 0.7)).connect(blad).connect(bp).connect(spel)
    motor = { g, p, f1: o1.frequency, f2: o2.frequency, lp: lp.frequency, takt: slag.frequency, blad, bp }
    motorPa = bladPa = false
  }

  // Allt nedanför utgår från att `ctx` finns.
  const nu = () => ctx!.currentTime
  const sno = () => arstid !== 'dag'

  // Korta ljud ------------------------------------------------------------------------------------------
  /** Dit de korta ljuden just nu går: placerade i sidled och på avstånd. Kopplas bort när det sista tystnat. */
  interface Kanal { g: GainNode; p: StereoPannerNode; ut: AudioNode; eko: boolean; viktig: boolean; kvar: number }
  function kanal(niva: number, sida = 0, o: { ut?: AudioNode; eko?: boolean; viktig?: boolean } = {}): Kanal {
    const g = ctx!.createGain(), p = ctx!.createStereoPanner()
    g.gain.value = niva
    p.pan.value = sida
    return { g, p, ut: o.ut ?? spel, eko: o.eko ?? true, viktig: o.viktig ?? false, kvar: 0 }
  }
  /** Mjuk början och ett slut som når ända ner till noll. Annars hörs ett klick. */
  function hulla(p: AudioParam, t: number, a: number, d: number, g: number) {
    p.setValueAtTime(0, t)
    p.linearRampToValueAtTime(g, t + a)
    p.exponentialRampToValueAtTime(g * 0.002, t + a + d)
    p.linearRampToValueAtTime(0, t + a + d + 0.012)
  }
  const ryms = (k: Kanal) => ljudande < (k.viktig ? TAKET : SAMTIDIGA)
  function spela(k: Kanal, s: AudioScheduledSourceNode, noder: AudioNode[], t: number, slut: number, fran?: number) {
    ljudande++
    if (!k.kvar++) { k.g.connect(k.p); k.p.connect(k.ut); if (k.eko && k.ut === spel) k.p.connect(rum) }
    kallor.set(s, k.ut)
    s.onended = () => {
      ljudande--
      s.onended = null
      kallor.delete(s)
      s.disconnect()
      for (const n of noder) n.disconnect()
      if (!--k.kvar) { k.g.disconnect(); k.p.disconnect() }
    }
    if (fran === undefined) s.start(t); else (s as AudioBufferSourceNode).start(t, fran)
    s.stop(slut)
  }
  /** Ton från f0 till f1. `sen` = sekunder tills den börjar, a = anslag, d = utklang. */
  function ton(k: Kanal, f0: number, f1: number, d: number, g: number, typ: OscillatorType = 'sine', sen = 0, a = 0.005, lp = 0) {
    if (!ryms(k)) return
    const c = ctx!, t = nu() + 0.004 + sen, o = c.createOscillator(), e = c.createGain(), noder: AudioNode[] = [e]
    o.type = typ
    o.frequency.setValueAtTime(f0, t)
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d)
    hulla(e.gain, t, a, d, g)
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f).connect(e); noder.push(f) } else o.connect(e)
    e.connect(k.g)
    spela(k, o, noder, t, t + a + d + 0.03)
  }
  /** Brus genom ett filter som glider från f0 till f1. */
  function sus(k: Kanal, typ: BiquadFilterType, f0: number, f1: number, q: number, d: number, g: number, sen = 0, a = 0.004, b = vitt) {
    if (!ryms(k)) return
    const c = ctx!, t = nu() + 0.004 + sen, s = c.createBufferSource(), f = c.createBiquadFilter(), e = c.createGain()
    s.buffer = b; s.loop = true
    f.type = typ; f.Q.value = q
    f.frequency.setValueAtTime(f0, t)
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + a + d)
    hulla(e.gain, t, a, d, g)
    s.connect(f).connect(e).connect(k.g)
    spela(k, s, [f, e], t, t + a + d + 0.03, rnd() * 1.5)
  }
  /** En syntetisk liten röst utan ord: en sågtand genom två formanter som glider. */
  function lat(k: Kanal, f: readonly [number, number, number], form: readonly [number, number, number, number], d: number, g: number, sen = 0) {
    if (!ryms(k)) return
    const c = ctx!, t = nu() + 0.004 + sen, o = c.createOscillator(), e = c.createGain(), lp = c.createBiquadFilter(), noder: AudioNode[] = [e, lp]
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(f[0], t)
    o.frequency.exponentialRampToValueAtTime(f[1], t + d * 0.35)
    o.frequency.exponentialRampToValueAtTime(f[2], t + d)
    lp.type = 'lowpass'; lp.frequency.value = 3000
    for (const [fran, till, q] of [[form[0], form[1], 5], [form[2], form[3], 8]]) {
      const b = c.createBiquadFilter()
      b.type = 'bandpass'; b.Q.value = q
      b.frequency.setValueAtTime(fran, t)
      b.frequency.exponentialRampToValueAtTime(till, t + d)
      o.connect(b).connect(e)
      noder.push(b)
    }
    e.gain.setValueAtTime(0, t)
    e.gain.linearRampToValueAtTime(g, t + 0.02)
    e.gain.setTargetAtTime(g * 0.6, t + 0.03, d * 0.4)
    e.gain.setTargetAtTime(0, t + d * 0.75, d * 0.08)
    e.gain.linearRampToValueAtTime(0, t + d + 0.08)
    e.connect(lp).connect(k.g)
    spela(k, o, noder, t, t + d + 0.1)
  }
  const oj = (k: Kanal, id: number, sorg = false) => { const f = ROSTER[id % 8]; lat(k, sorg ? [f * 1.05, f * 0.9, f * 0.66] : [f, f * 1.35, f * 0.9], [520, 420, 850, 1900], sorg ? 0.5 : 0.26, 0.5) }
  const skratt = (k: Kanal, id: number, sen = 0) => { const f = ROSTER[id % 8] * 1.15; for (let i = 0; i < 4; i++) lat(k, [f * (1 - i * 0.07), f * (1.1 - i * 0.07), f * (0.9 - i * 0.07)], [780, 700, 1250, 1150], 0.09, 0.4 - i * 0.05, sen + i * 0.135) }
  /** Klocka: grundton och två övertoner som inte passar ihop. */
  function klang(k: Kanal, f: number, d: number, g: number, sen = 0) { ton(k, f, f, d, g, 'sine', sen, 0.004); ton(k, f * 2.76, f * 2.76, d * 0.4, g * 0.25, 'sine', sen, 0.004); ton(k, f * 5.33, f * 5.33, d * 0.18, g * 0.08, 'sine', sen, 0.004) }
  /** Träklubba, som en marimba. */
  function klubba(k: Kanal, f: number, g: number, sen = 0, d = 0.3) { ton(k, f, f, d, g, 'sine', sen, 0.004); ton(k, f * 3.98, f * 3.98, d * 0.2, g * 0.2, 'sine', sen, 0.003) }
  /** Blåsorkester i miniatyr: två sågtänder som är lite osams, dämpade så att de inte blir gälla. */
  function bleck(k: Kanal, n: number, d: number, g: number, sen: number) { const f = not(n); ton(k, f * 0.996, f, d, g * 0.5, 'sawtooth', sen, 0.02, 1800); ton(k, f * 1.004, f, d, g * 0.5, 'sawtooth', sen, 0.024, 1400); ton(k, f / 2, f / 2, d, g * 0.3, 'triangle', sen, 0.02) }

  /** Avstånd och sida för något i världen, sett från kameran. */
  const hor = { g: 1, sida: 0 }
  function plats(x: number, z: number) {
    if (!oron) { hor.g = 1; hor.sida = 0; return hor }
    const dx = x - oron.x, dz = z - oron.z, d = Math.hypot(dx, dz)
    hor.g = (1 / (1 + (d / 11) ** 2)) * klamp((HORS - d) / 10)
    hor.sida = klamp(((dx * oron.hx + dz * oron.hz) / (d + 2.5)) * 0.95, -0.9, 0.9)
    return hor
  }
  /** Kanal för något som händer på en plats. `egen` hörs nästan mitt i. Null = för långt bort. */
  function vid(x: number, z: number, niva: number, egen = false) {
    const h = plats(x, z)
    if (egen) return kanal(niva, h.sida * 0.3)
    return h.g < 0.04 ? null : kanal(niva * Math.min(1, h.g * 1.4), h.sida)
  }
  const fick = (vad: string, minst: number) => { const t = nu(); if (t - (senast[vad] ?? -9) < minst) return false; senast[vad] = t; return true }

  // Snö och vatten ---------------------------------------------------------------------------------------
  /** Ett fotsteg: häl och tå i snön, eller ett mjukt prassel i gräset. */
  function fotsteg(k: Kanal, tung: number) {
    const v = 0.85 + rnd() * 0.3
    if (sno()) {
      sus(k, 'bandpass', 1500 * v, 1000 * v, 0.8, 0.075, 0.9 * tung, 0, 0.012, knaster)
      sus(k, 'bandpass', 2100 * v, 1500 * v, 0.9, 0.055, 0.55 * tung, 0.06, 0.01, knaster)
      ton(k, 95 * v, 60, 0.06, 0.18 * tung, 'sine', 0, 0.008)
    } else {
      sus(k, 'bandpass', 2600 * v, 1700 * v, 0.6, 0.09, 0.16 * tung, 0, 0.02)
      ton(k, 110 * v, 65, 0.06, 0.25 * tung, 'sine', 0, 0.006)
    }
  }
  /** Poff i snö och mot mur, plask på sommaren. */
  function poff(k: Kanal, g = 1) {
    const v = 0.9 + rnd() * 0.2
    if (sno()) {
      ton(k, 125 * v, 55, 0.13, 0.55 * g, 'sine', 0, 0.004)
      sus(k, 'lowpass', 1100 * v, 250, 0.5, 0.2, 0.65 * g, 0, 0.006)
      sus(k, 'bandpass', 1800 * v, 1200, 0.7, 0.16, 0.3 * g, 0.015, 0.01, knaster)
    } else plask(k, g)
  }
  function plask(k: Kanal, g: number) {
    sus(k, 'bandpass', 3200, 700, 0.7, 0.26, 0.55 * g, 0, 0.004)
    sus(k, 'lowpass', 800, 250, 0.7, 0.18, 0.5 * g, 0, 0.005)
    for (let i = 0; i < 4; i++) { const f = 420 + rnd() * 500; ton(k, f, f * 1.8, 0.05, 0.13 * g, 'sine', 0.05 + i * 0.045 + rnd() * 0.02, 0.006) }
  }
  /** Blött klatsch mot en jacka. */
  function klatsch(k: Kanal, g: number) {
    sus(k, 'bandpass', 2300, 800, 1, 0.075, 0.85 * g, 0, 0.002)
    ton(k, 190, 75, 0.11, 0.55 * g, 'sine', 0, 0.003)
    if (sno()) sus(k, 'lowpass', 2600, 500, 0.6, 0.22, 0.4 * g, 0.02, 0.008, knaster); else plask(k, 0.7 * g)
  }
  function ras(k: Kanal, antal: number) {
    const n = Math.min(6, 2 + antal)
    for (let i = 0; i < n; i++) {
      const sen = i * 0.055 + rnd() * 0.04, v = 0.8 + rnd() * 0.5
      ton(k, 105 * v, 50, 0.14, 0.4 * (1 - i / (n + 1)), 'sine', sen, 0.006)
      sus(k, 'lowpass', (sno() ? 900 : 2200) * v, 250, 0.5, 0.2, 0.35, sen, 0.012, sno() ? vitt : knaster)
    }
    sus(k, 'bandpass', sno() ? 1600 : 3400, 700, 0.6, 0.6, 0.4, 0.03, 0.08, knaster)
  }
  /** Missnöjt mjau, eller ett kort nöjt när han kommer. */
  function mjau(k: Kanal, missnojd: boolean) {
    if (missnojd) { lat(k, [430, 590, 300], [700, 500, 1900, 900], 0.62, 0.55, 0.12) } else lat(k, [560, 760, 620], [600, 900, 1500, 2000], 0.3, 0.3)
  }

  // Signaler ---------------------------------------------------------------------------------------------
  /** En liten fanfar för flaggan. */
  function fanfar(stor: boolean, sen = 0) {
    const k = kanal(stor ? 0.75 : 0.6, 0, { eko: true, viktig: true })
    if (!stor) { [[67, 0], [72, 0.11], [76, 0.22]].forEach(([n, t], i) => bleck(k, n, i === 2 ? 0.34 : 0.1, 0.34, sen + t)); return }
    for (const [n, t, d] of [[67, 0, 0.1], [72, 0.13, 0.1], [76, 0.26, 0.1], [79, 0.39, 0.28], [76, 0.72, 0.12], [79, 0.86, 0.8]]) bleck(k, n, d, 0.36, sen + t)
    for (const n of [60, 64, 67]) bleck(k, n, 0.8, 0.14, sen + 0.86)
    ;[84, 88, 91, 96].forEach((n, i) => klang(k, not(n), 0.5, 0.08, sen + 0.9 + i * 0.09))
  }
  function slutsignal(vinnare: LagId | null, mitt: LagId) {
    const k = kanal(0.75, 0, { ut: slutet, viktig: true })
    for (let i = 0; i < 3; i++) ton(k, 587, 587, i < 2 ? 0.14 : 0.55, 0.4, 'triangle', i * 0.22, 0.012, 2000)
    const melodi = vinnare === null ? [[72, 0], [74, 0.18], [72, 0.36]] : vinnare === mitt ? [[72, 0], [76, 0.14], [79, 0.28], [84, 0.46], [79, 0.72], [84, 0.86]] : [[72, 0], [68, 0.24], [65, 0.48], [67, 0.76]]
    melodi.forEach(([n, t], i) => bleck(k, n, i === melodi.length - 1 ? 0.8 : 0.18, 0.3, 0.85 + t))
  }

  // Ett ljud för varje händelse ---------------------------------------------------------------------------
  function handelse(h: Handelse, m: Match) {
    const egen = m.spelare[jag], mitt = egen.lag
    switch (h.typ) {
      case 'nedrakning': { const k = kanal(0.6, 0, { eko: false, viktig: true }); klubba(k, not(72), 0.5, 0, 0.3); return }
      case 'start': { const k = kanal(0.7, 0, { viktig: true }); for (const [n, g] of [[79, 0.4], [84, 0.25], [72, 0.25]]) { klubba(k, not(n), g, 0, 0.6); ton(k, not(n), not(n), 0.45, g * 0.4, 'triangle', 0, 0.012, 2200) } return }
      case 'klocka': {
        const k = kanal(0.5, 0, { eko: false, viktig: true })
        if (h.kvar <= 10) klubba(k, not(h.kvar <= 3 ? 84 : 79), 0.6, 0, 0.09); else [0, 0.18].forEach((sen) => klang(k, not(76), 0.5, 0.3, sen))
        return
      }
      case 'forlangning': { const k = kanal(0.65, 0, { viktig: true }); [67, 72, 67, 74].forEach((n, i) => bleck(k, n, 0.16, 0.32, i * 0.18)); return }
      case 'slut': return slutsignal(h.vinnare, mitt)
      case 'kast': {
        const e = h.av === jag, k = vid(h.x, h.z, e ? 0.9 : 0.45, e)
        if (k) sus(k, 'bandpass', 450 + h.kraft * 200, 1200 + h.kraft * 1200, 1.4, 0.13, 0.4, 0, 0.04)
        return
      }
      case 'tom': if (h.av === jag && fick('tom', 0.3)) { const k = kanal(0.4, 0, { eko: false }); klubba(k, not(55), 0.5, 0, 0.09); klubba(k, not(51), 0.5, 0.11, 0.12) } return
      case 'traff': {
        const pa_ = h.pa === jag, av = h.av === jag, k = vid(h.x, h.z, pa_ ? 1 : av ? 0.85 : 0.65, pa_)
        if (!k) return
        klatsch(k, 1)
        oj(k, h.pa, h.nersnoad)
        // Man hör när det tog: ett litet pling, och ibland skrattar den träffade åt det
        if (av) { const p = kanal(0.4, 0, { eko: false }); klang(p, not(84), 0.25, 0.3, 0.05); klang(p, not(91), 0.35, 0.2, 0.13) }
        if (!h.nersnoad && rnd() < 0.22) skratt(k, h.pa, 0.5)
        return
      }
      case 'murtraff': {
        const k = vid(h.x, h.z, h.av === jag ? 0.75 : 0.6)
        if (!k) return
        poff(k)
        if (h.rasade.length && fick('ras', 0.15)) ras(k, h.rasade.length)
        return
      }
      case 'miss': {
        const k = vid(h.x, h.z, h.av === jag ? 0.65 : 0.5)
        if (h.mot === 'sigge') {
          const s = vid(h.x, h.z, 0.8, h.av === jag)
          if (s) { poff(s, 0.5); if (fick('mjau', 0.9)) mjau(s, true) }
        } else if (k) poff(k, h.mot === 'mark' || h.mot === 'hinder' ? 0.85 : 0.6)
        return
      }
      case 'gjord': {
        const s = m.spelare[h.av], k = vid(s.x, s.z, h.av === jag ? 0.6 : 0.25, h.av === jag)
        if (k) { if (sno()) sus(k, 'bandpass', 1300, 800, 0.9, 0.09, 0.6, 0, 0.012, knaster); ton(k, 300, 520, 0.07, 0.25, 'sine', 0.05, 0.006) }
        return
      }
      case 'lagad': {
        const s = m.spelare[h.av], k = vid(s.x, s.z, h.av === jag ? 0.7 : 0.35, h.av === jag)
        if (k) { for (const sen of [0, 0.13]) { ton(k, 160, 80, 0.07, 0.4, 'sine', sen, 0.004); sus(k, 'lowpass', 1400, 500, 0.6, 0.07, 0.5, sen, 0.006, sno() ? knaster : vitt) } if (h.av === jag) klubba(k, not(81), 0.25, 0.28) }
        return
      }
      case 'flaggtagen': {
        if (h.lag !== mitt) return fanfar(false)
        // Vår flagga är borta: två mjuka, låga hornstötar två gånger
        const k = kanal(0.7, 0, { viktig: true })
        for (let i = 0; i < 4; i++) ton(k, not(i % 2 ? 50 : 55), not(i % 2 ? 50 : 55), 0.22, 0.5, 'triangle', i * 0.24, 0.03, 900)
        return
      }
      case 'flaggtappad': { const k = vid(h.x, h.z, 0.7, h.av === jag); if (k) { poff(k, 0.5); [76, 72, 67].forEach((n, i) => klubba(k, not(n), 0.3, 0.08 + i * 0.09, 0.2)) } return }
      case 'flagghemma': { const k = kanal(0.5, 0, { viktig: true }); [72, 79].forEach((n, i) => klang(k, not(n), 0.5, 0.25, i * 0.14)); return }
      case 'flaggpoang': {
        if (m.spelare[h.av].lag === mitt) { fanfar(true); const s = m.spelare[h.av], k = vid(s.x, s.z, 0.45, h.av === jag); if (k) skratt(k, h.av, 0.6) }
        else { const k = kanal(0.6, 0, { viktig: true }); [[67, 0], [63, 0.2], [60, 0.4]].forEach(([n, t], i) => bleck(k, n, i === 2 ? 0.6 : 0.16, 0.32, t)) }
        return
      }
      case 'varm': if (h.av === jag) { const k = kanal(0.55); [72, 76, 79, 84].forEach((n, i) => klubba(k, not(n), 0.3, i * 0.08, 0.35)) } return
      case 'sigge': if (h.gor === 'kommer') { const k = vid(m.sigge.x, m.sigge.z, 0.6); if (k) mjau(k, false) } return
      case 'lastare': return
    }
  }

  // Det som följer spelarna och bollarna -------------------------------------------------------------------
  function folket(m: Match, dt: number) {
    for (const s of m.spelare) {
      const e = s.id === jag, fart = Math.hypot(s.vx, s.vz)
      // Stegen i takt med hur långt man gått
      if (fart < 0.4) gatt[s.id] = STEGLANGD * 0.6
      else if ((gatt[s.id] = (gatt[s.id] ?? 0) + fart * dt) >= STEGLANGD) {
        gatt[s.id] %= STEGLANGD
        const h = plats(s.x, s.z)
        if (e || (h.g > 0.2 && ljudande < SAMTIDIGA - 14)) fotsteg(kanal(e ? 0.55 : 0.28 * h.g, e ? 0 : h.sida, { eko: false }), s.huk > 0.5 ? 0.6 : 1)
      }
      handerna(s, dt)
    }
  }
  /** Kramandet, vattnet som fyller ballongen och klappen när muren lagas. */
  function handerna(s: Spelare, dt: number) {
    if (!s.gor) { gor[s.id] = 0; return }
    if ((gor[s.id] = (gor[s.id] ?? 0) - dt) > 0) return
    const mur = s.gor === 'mur', e = s.id === jag
    gor[s.id] = mur ? 0.3 : 0.27
    const k = vid(s.x, s.z, e ? (mur ? 0.55 : 0.85) : 0.25, e)
    if (!k) return
    if (mur) { ton(k, 150 + rnd() * 30, 80, 0.06, 0.4, 'sine', 0, 0.005); sus(k, 'lowpass', 1500, 600, 0.6, 0.07, 0.5, 0, 0.008, sno() ? knaster : vitt) }
    else if (sno()) { sus(k, 'bandpass', 900 + rnd() * 300, 1500 + rnd() * 300, 1, 0.15, 0.8, 0, 0.05, knaster); sus(k, 'lowpass', 700, 400, 0.6, 0.1, 0.2, 0, 0.04) }
    else { sus(k, 'bandpass', 900, 1900, 2.5, 0.2, 0.25, 0, 0.04); for (let i = 0; i < 3; i++) { const f = 350 + rnd() * 300; ton(k, f, f * 1.7, 0.04, 0.16, 'sine', i * 0.08, 0.006) } }
  }
  /** Det viner om en boll som går förbi nära det egna huvudet. Ljudet läggs så att det är starkast just när den är närmast. */
  function bollarna(m: Match) {
    const s = m.spelare[jag]
    for (const b of m.bollar) {
      if (b.av === jag || passerade.has(b.id)) continue
      const rx = b.x - s.x, ry = b.y - 1.5, rz = b.z - s.z, v2 = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz
      if (v2 < 1) continue
      const t = -(rx * b.vx + ry * b.vy + rz * b.vz) / v2
      if (t < 0 || t > 0.16) continue
      const dx = rx + b.vx * t, dz = rz + b.vz * t, d = Math.hypot(dx, ry + b.vy * t, dz)
      if (d > NARA) continue
      passerade.add(b.id)
      const sida = oron ? klamp((dx * oron.hx + dz * oron.hz) / (d + 0.2), -0.9, 0.9) : 0, k = kanal(0.9 * (1 - d / (NARA * 1.6)), sida, { eko: false })
      sus(k, 'bandpass', 2100, 600, 3.5, 0.18, 0.9, Math.max(0, t - 0.1), 0.1)
    }
    if (passerade.size > 300) passerade.clear()
  }
  /** Chokladen puttrar så länge någon värmer sig. */
  function chokladen(m: Match, dt: number) {
    let s: Spelare | null = null
    for (const q of m.spelare) if (q.varm > 0 && q.nersnoad && (!s || q.id === jag)) s = q
    if (!s || (puttra -= dt) > 0) return
    puttra = 0.09 + rnd() * 0.16
    const e = s.id === jag, [x, z] = m.falt.baser[s.lag].varm, k = vid(x, z, e ? 0.65 : 0.4, e)
    if (!k) return
    const f = 190 + rnd() * 260
    ton(k, f, f * 2.1, 0.06, 0.34, 'sine', 0, 0.012)
    if (rnd() < 0.4) sus(k, 'lowpass', 900, 500, 0.6, 0.18, 0.12, 0, 0.06)
  }
  function lastaren(m: Match, dt: number, t: number) {
    const l = m.lastare
    if (!l.ute) { tystaLastaren(t, 0.2); return }
    const h = plats(l.x, l.z), fart = Math.abs(l.fart), varv = klamp(fart / 4)
    motorPa = true
    motor.g.gain.setTargetAtTime(0.75 * h.g, t, 0.15)
    motor.p.pan.setTargetAtTime(h.sida, t, 0.06)
    motor.f1.setTargetAtTime(36 + 20 * varv, t, 0.2); motor.f2.setTargetAtTime(55 + 29 * varv, t, 0.2)
    motor.takt.setTargetAtTime(11 + 9 * varv, t, 0.2); motor.lp.setTargetAtTime(220 + 260 * varv, t, 0.2)
    bladPa = l.blad * varv > 0.02
    motor.blad.gain.setTargetAtTime(l.blad * klamp(fart / 1.5) * 0.9 * h.g, t, 0.1)
    motor.bp.pan.setTargetAtTime(h.sida, t, 0.06)
    // Backpipen
    if (l.fart > -0.15) pip = 0
    else if ((pip -= dt) <= 0) {
      pip = 0.85
      ton(kanal(0.3 * Math.min(1, h.g * 1.5), h.sida), 1150, 1150, 0.4, 0.5, 'square', 0, 0.015, 1900)
    }
  }
  function tystaLastaren(t: number, trog = 0.04) {
    if (motorPa) { motor.g.gain.setTargetAtTime(0, t, trog); motorPa = false }
    if (bladPa) { motor.blad.gain.setTargetAtTime(0, t, trog); bladPa = false }
  }
  /** Fåglar långt borta, bara på sommaren. */
  function faglarna(dt: number) {
    if (sno() || (fagel -= dt) > 0) return
    fagel = 2.5 + rnd() * 5
    const k = kanal(0.1 + rnd() * 0.06, rnd() * 1.6 - 0.8, { eko: true }), f = 2300 + rnd() * 1100, n = 2 + ((rnd() * 4) | 0), upp = rnd() < 0.5
    for (let i = 0; i < n; i++) ton(k, f * (upp ? 0.85 : 1.15), f * (upp ? 1.15 : 0.9), 0.07, 0.4, 'sine', i * 0.13, 0.015)
  }
  /** Rytmen under matchen: svag, och tätare och starkare de sista trettio sekunderna. */
  function rytmen(m: Match) {
    if (!musik || (m.fas !== 'match' && m.fas !== 'forlangning')) { nastaSlag = 0; return }
    const t = nu(), tryck = m.fas === 'forlangning' ? 1 : klamp((30 - m.kvar) / 30), hetta = m.fas === 'forlangning' || m.kvar <= 30
    if (nastaSlag < t - 0.3) nastaSlag = t + 0.02
    while (nastaSlag < t + 0.14) {
      const sen = Math.max(0, nastaSlag - t), i = slagNr++ % 8, g = 0.14 + (hetta ? 0.07 + 0.16 * tryck : 0), k = kanal(g, 0, { eko: false })
      if (i % 4 === 0) ton(k, 110, 55, 0.14, 0.9, 'sine', sen, 0.006)
      if (i === 2 || i === 6) klubba(k, not(i === 2 ? 53 : 48), 0.5, sen, 0.14)
      if (hetta && i % 2) sus(k, 'highpass', 5000, 5000, 0.7, 0.04, 0.25 + 0.25 * tryck, sen, 0.004)
      if (hetta && (i === 3 || i === 7)) klubba(k, not(65), 0.35 * tryck + 0.1, sen, 0.1)
      nastaSlag += 30 / (100 + (hetta ? 10 + 30 * tryck : 0))
    }
  }

  // Slingan och vad som ska höras ---------------------------------------------------------------------------
  function slutaSlinga() {
    if (!slinga || !ctx) return
    const { s, g } = slinga, t = nu()
    slinga = null
    g.gain.cancelScheduledValues(t)
    g.gain.setTargetAtTime(0, t, 0.18)
    s.onended = () => { s.disconnect(); g.disconnect() }
    s.stop(t + 1.2)
  }
  function sattSlinga() {
    if (!ctx || kastad) return
    if (!menyn || !musik || !pa) return slutaSlinga()
    if (slinga) return
    const vald = arstid
    slingor[vald] ??= slingan(vald !== 'dag')
    void slingor[vald]!.then((b) => {
      if (!ctx || kastad || slinga || !menyn || !musik || !pa || arstid !== vald) return
      const s = ctx.createBufferSource(), g = ctx.createGain()
      s.buffer = b; s.loop = true; s.loopEnd = SLINGA
      s.connect(g).connect(sang)
      g.gain.value = 0
      g.gain.setTargetAtTime(1, nu(), 0.15)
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
  let sovtimer = 0

  /** Slutar med alla korta ljud i matchen. Det som inte hunnit börja hörs aldrig. */
  function avbryt() {
    const t = nu()
    for (const [s, v] of kallor) if (v === spel) s.stop(t + 0.08)
    tystaLastaren(t)
  }
  function tyst() {
    if (ctx) avbryt()
    glom()
  }

  const api: Speljud = {
    get igang() { return !!ctx && ctx.state === 'running' },
    get arstid() { return arstid }, set arstid(v) { if (v === arstid) return; arstid = v; slutaSlinga(); sattSlinga() },
    get oron() { return oron }, set oron(v) { oron = v },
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
          document.addEventListener('visibilitychange', vaken)
        }
        bygg(ctx)
        sattSlinga()
      }
      vaken()
    },
    meny(v) { menyn = v; sattSlinga() },
    paus(v) {
      pausad = v
      if (!ctx) return
      if (v) avbryt()
      spel.gain.cancelScheduledValues(nu())
      spel.gain.setTargetAtTime(v ? 0 : 1, nu(), 0.02)
    },
    klick(slag = 'val') {
      if (!ctx || !pa || sover()) return
      const k = kanal(0.45, 0, { ut: knapp, viktig: true })
      if (slag === 'kor') [65, 72, 77].forEach((n, i) => klubba(k, not(n), 0.4, i * 0.06, 0.25))
      else if (slag === 'tillbaka') klubba(k, not(62), 0.4, 0, 0.12)
      else klubba(k, not(74), 0.32, 0, 0.1)
    },
    tyst,
    smallar(t, niva) {
      if (!ctx || kastad) return
      if (!gorNyar) { nyarsklass ??= import('../../varld/nyar/ljud').then((m) => { gorNyar = m.Nyarsljud }).catch((e) => console.warn('Smällarna gick inte att hämta', e)); return }
      if (sover()) return
      if (!nyar) { const g = ctx.createGain(); g.gain.value = 0; g.connect(summa); nyar = { ut: g, ljud: new gorNyar(ctx as AudioContext, g) } }
      nyar.ut.gain.setTargetAtTime(niva * SMALLAR, nu(), 0.12)
      if (oron) { ora.x = oron.x; ora.y = oron.y ?? 1.4; ora.z = oron.z; ora.hx = oron.hx; ora.hz = oron.hz }
      nyar.ljud.stega(t, ora)
    },
    uppdatera(m, handelser, dt) {
      if (!ctx || kastad || pausad || sover()) return
      if (m !== match) { glom(); match = m }
      for (const h of handelser) handelse(h, m)
      if (dt <= 0) return
      if (m.fas !== 'slut') { folket(m, dt); bollarna(m); chokladen(m, dt) }
      lastaren(m, dt, nu())
      faglarna(dt)
      rytmen(m)
    },
    kasta() {
      if (kastad) return
      kastad = true
      clearTimeout(sovtimer)
      document.removeEventListener('visibilitychange', vaken)
      if (!ctx) return
      if (nyar) { nyar.ljud.kasta(); nyar.ut.disconnect(); nyar = null }
      if (slinga) { slinga.s.stop(); slinga.s.disconnect(); slinga.g.disconnect(); slinga = null }
      for (const s of [...kallor.keys()]) { const slut = s.onended; s.stop(); slut?.call(s, new Event('ended')) }
      for (const s of standiga) s.stop()
      for (const n of fasta) n.disconnect()
      standiga = []; fasta = []; slingor = {}; match = null
      if (eget) void (ctx as AudioContext).close().catch(() => {})
      ctx = null
    }
  }
  return api
}
