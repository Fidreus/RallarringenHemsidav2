/**
 * Nissen i fönstret: tittar upp, sjunker ihop, hoppar, får tag i fönsterblecket, dinglar, häver sig upp och tittar in, släpper och landar.
 * Regin för klockan (`Hang`), figuren läser den och fyller i kroppens reglage (`hangpose`). Ren räkning utan three.
 * Kroppens läge är `f` meter in mot väggen och `y` meter upp från den punkt på marken där nissen stod. I luften är det en kastparabel.
 */
import { AH, ANTAL, AV, AXEL, FVX, H, HALS, HP, HR, HX, HY, HZ, KJ, NP, NR, NYA, RP, RR, RYA, SKAGGET, steg, V } from './reglage'

/** Hur stora sorterna i nisse.ts är, och vilka som bär lykta. Regin behöver veta det för att kunna räkna på hoppet. */
const SKALOR = [1, 0.86, 0.92, 1.04, 0.88, 0.97, 0.84, 1.06], LYKTOR = [true, false, false, false, true, false, false, true]
export const nisskala = (i: number) => SKALOR[i % SKALOR.length] * (1 + ((i * 0.37) % 1) * 0.05 - 0.025), harLykta = (i: number) => LYKTOR[i % LYKTOR.length]

export const VILA = 0, STALLER = 1, TITTAR = 2, HUKAR = 3, HOPPAR = 4, HANGER = 5, FALLER = 6, LANDAR = 7, TAR = 8
const G = 9.81, { sin, cos, asin, PI, max, min, abs, exp, sqrt, floor } = Math
/** Dinglar så länge, häver sig upp så länge, och sjunker ner så länge innan den släpper. */
const DINGEL = 0.7, HAV = 1.05, NER = 0.38
/** Så länge tar stegen tillbaka från väggen, när den avbryts efter ett hopp som inte räckte. */
const BAKAT = 0.42
/** Höften när den hänger i raka armar och när den har hävt sig upp, räknat från händerna, i nissens mått. Höften sitter 0,225 upp. */
const LAGT = 0.55, HOGT = 0.404

/** Fönstrets underkant, sedd från punkten där nissen står. */
export interface Underkant {
  /** Meter över marken till blecket (med snön). */
  hojd: number
  /** Meter till väggen, och hur långt blecket sticker ut från den. */
  vagg: number; bleck: number
  /** Riktningen in mot väggen. */
  yaw: number
}

export class Hang implements Underkant {
  hojd = 1; vagg = 0.6; bleck = 0.08; yaw = 0
  fas = VILA
  /** Sekunder in i fasen, och hur lång den är. */
  t = 0; langd = 0
  f = 0; y = 0
  /** Hur högt den har hävt sig: 0 = raka armar, 1 = ögonen över kanten. */
  u = 0
  /** Lyktan står på snön. */
  nere = false
  /** Avbruten: landar och är borta så fort den kan. */
  radd = false
  /** Hoppet blir för kort, och den måste försöka igen. */
  miss = false
  forsok = 0
  /** Lyckade hopp i rad: högst vart tredje får missa. */
  raka = 0
  /** Någon är på väg för att titta: den gnuggar vantarna lite till och hoppar när de är framme, men väntar aldrig längre än ett par sekunder. */
  vanta = false
  #talamod = 0
  /** Räknas upp när den tar tag och när den landar, så att figuren vet när snön ska yra. */
  tag = 0; duns = 0
  /** Hur mycket knäna får ta emot när den landar. */
  tungt = 1
  #dar = 4
  #kort = false // hoppet som pågår når inte fram
  #dipp = 0; #dipp2 = 0
  /** När foten halkar, sekunder efter att den tog tag. */
  halk = 0
  // Fasens början: läge och fart
  #f0 = 0; #y0 = 0; #vf = 0; #vy = 0
  constructor(readonly s: number, readonly lykta: boolean) {}

  get kort() { return this.#kort }
  get igang() { return this.fas !== VILA }
  /** Fötterna är inte på marken. */
  get uppe() { return this.fas === HOPPAR || this.fas === HANGER || this.fas === FALLER }
  /** Händernas höjd över marken och avstånd från väggen: vanten ligger över bleckets framkant. */
  get handY() { return this.hojd + 0.016 }
  get handD() { return this.bleck - 0.004 }
  /** Här hänger höften: så nära att armarna räcker, men så långt ut att näsan går fri från blecket. */
  get #inne() { return this.vagg - this.bleck - 0.022 - 0.135 * this.s }
  #hojd(u: number) { return this.handY - (LAGT + (HOGT - LAGT) * u) * this.s }

  /** `dar` = så många sekunder den tittar in. */
  borja(k: Underkant, dar: number, miss: boolean, r: () => number) {
    this.hojd = k.hojd; this.vagg = k.vagg; this.bleck = k.bleck; this.yaw = k.yaw
    this.f = this.y = this.u = 0; this.nere = this.radd = false; this.forsok = 0; this.#talamod = 3.5
    this.miss = miss && this.#hojd(0) > 0.16; this.raka = this.miss ? 0 : this.raka + 1
    this.#dar = dar
    this.#dipp = DINGEL + HAV + dar * (0.3 + r() * 0.2); this.#dipp2 = dar > 5 ? this.#dipp + 2.3 : 1e9; this.halk = DINGEL + HAV + dar * (0.08 + r() * 0.1)
    this.#till(this.lykta ? STALLER : TITTAR)
  }
  /** Släpper det den har för händerna. Hänger den så faller den, landar och tar lyktan innan den är klar. */
  slapp() {
    if (this.fas === VILA || this.radd) return
    this.radd = true; this.miss = false
    if (this.fas === HANGER) this.#till(FALLER)
    else if (!this.uppe && this.fas !== LANDAR) {
      // Är den redan nere vid lyktan reser den sig med den, från samma läge i ryggen
      const b = this.bojd
      this.#till(this.f > 0.01 ? LANDAR : this.nere || this.lyktgrepp > 0.45 ? TAR : VILA)
      if (this.fas === TAR) this.t = 0.4 * this.langd * (0.5 - sin(asin(1 - 2 * b) / 3))
    } else if (this.fas === LANDAR) {
      // Står den kvar för nära väggen hinner den ta steget tillbaka först
      if (this.f > 0.02) { this.langd = max(this.langd, this.t + BAKAT); this.#f0 = this.f; this.#bak = this.t } else this.langd = max(this.t, min(this.langd, 0.2))
    }
  }
  /** Klar på en gång: den har flyttats någon annanstans. */
  nolla() { this.fas = VILA; this.t = this.f = this.y = this.u = 0; this.nere = this.radd = false }

  #till(fas: number) {
    const { s, radd } = this, luften = this.uppe
    this.fas = fas; this.t = 0; this.#f0 = this.f; this.#y0 = this.y
    if (fas === STALLER) this.langd = 1.05
    else if (fas === TITTAR) this.langd = this.forsok ? 1.15 : 1
    else if (fas === HUKAR) this.langd = this.forsok ? 0.56 : 0.46
    else if (fas === HOPPAR) {
      this.#kort = this.miss
      if (this.miss) {
        // Når nästan: slår i väggen strax under blecket och rasar rakt ner
        const topp = this.#hojd(0) - 0.05 * s
        this.#vy = sqrt(2 * G * topp); this.langd = (2 * this.#vy) / G; this.#vf = (this.#inne - 0.04 - this.f) / (this.langd / 2)
      } else {
        const h = this.#hojd(0) + 0.035 * s, T = max(0.27, sqrt((2 * h) / G) * 0.9)
        this.langd = T; this.#vy = h / T + (G * T) / 2; this.#vf = (this.#inne - this.f) / T
      }
    } else if (fas === HANGER) { this.langd = DINGEL + HAV + this.#dar + NER; this.#vy -= G * this.#t0; this.tag++ }
    else if (fas === FALLER) {
      // Skjuter ifrån med fötterna, så att den landar där den stod
      const v = radd ? 0.15 : 0.35, T = max(0.24, (v + sqrt(v * v + 2 * G * this.y)) / G)
      this.langd = T; this.#vy = (G * T) / 2 - this.y / T; this.#vf = -this.f / T
    } else if (fas === LANDAR) {
      // Ur luften tar knäna emot och snön yr. Annars avbröts den där den stod, nära väggen, och går bara tillbaka
      this.tungt = luften ? 1 : 0.3; if (luften) this.duns++
      this.#bak = luften ? 0.08 : 0; this.langd = !radd ? 0.55 : this.f > 0.02 ? this.#bak + BAKAT : 0.2; this.y = 0
    }
    else if (fas === TAR) this.langd = radd ? 0.55 : 1
    else if (fas === VILA) { this.f = this.y = this.u = 0; this.nere = this.radd = false }
  }
  #t0 = 0
  #bak = 0 // när i landningen steget bakåt börjar
  #nasta() {
    const { fas } = this
    this.#t0 = this.langd
    if (fas === STALLER) this.#till(TITTAR)
    else if (fas === TITTAR) this.#till(HUKAR)
    else if (fas === HUKAR) this.#till(HOPPAR)
    else if (fas === HOPPAR) { this.#lage(this.langd); this.#till(this.#kort ? LANDAR : this.radd ? FALLER : HANGER) }
    else if (fas === HANGER) { this.#lage(this.langd); this.#till(FALLER) }
    else if (fas === FALLER) { this.f = 0; this.#till(LANDAR) }
    else if (fas === LANDAR && this.miss) { this.miss = false; this.forsok++; this.#till(TITTAR) }
    else if (fas === LANDAR && this.nere) this.#till(TAR)
    else this.#till(VILA)
  }
  /** Kroppens läge t sekunder in i fasen. */
  #lage(t: number) {
    const { fas } = this
    if (fas === HOPPAR || fas === FALLER) {
      this.y = max(0, this.#y0 + this.#vy * t - (G * t * t) / 2)
      this.f = this.#f0 + this.#vf * (fas === HOPPAR && this.#kort ? min(t, this.langd / 2) : t)
      if (fas === FALLER) this.u *= 0.8
    } else if (fas === HANGER) {
      const u = (this.u = this.#hav(t)), d = exp(-5 * t), a = this.#y0 - this.#hojd(0), b = (this.#vy + 5 * a) / 9.8
      // Farten in studsar mot väggen, farten upp fjädrar i armarna
      this.y = max(0, this.#hojd(u) + d * (a * cos(9.8 * t) + b * sin(9.8 * t)))
      this.f = this.#inne - 0.045 * exp(-3.6 * t) * abs(sin((PI * t) / 0.38)) + 0.012 * steg(0.5, 1, u)
    } else {
      this.y = 0
      // Blev den stående för nära väggen tar den ett steg tillbaka
      if (fas === LANDAR && !this.miss) this.f = this.#f0 * (1 - steg(this.#bak, 0.95 * this.langd, t))
    }
  }
  /** Hur högt den har hävt sig: ett tag, orkar inte riktigt, ett tag till. Sedan sjunker den ner någon gång och tar i igen. */
  #hav(t: number) {
    const x = (t - DINGEL) / HAV, slut = this.langd - NER, dipp = (a: number) => steg(a, a + 0.4, t) - steg(a + 0.75, a + 1.35, t), h = t - this.halk
    const u = 0.5 * steg(0, 0.3, x) - 0.13 * steg(0.3, 0.48, x) + 0.67 * steg(0.5, 0.85, x) - 0.04 * steg(0.85, 1, x) - 0.44 * dipp(this.#dipp) - 0.5 * dipp(this.#dipp2) - 0.17 * (steg(0, 0.09, h) - steg(0.2, 0.75, h))
    return max(0, u + 0.012 * sin(t * 8.3) * steg(0, 1, x)) * (1 - 0.94 * steg(slut, slut + NER * 0.9, t))
  }

  stega(dt: number) {
    if (this.fas === VILA) return
    if (this.vanta && this.fas === TITTAR && this.t > this.langd * 0.6 && (this.#talamod -= dt) > 0) return
    this.t += dt
    for (let i = 0; i < 6 && this.fas !== VILA && this.t >= this.langd; i++) { const kvar = this.t - this.langd; this.#nasta(); if (this.fas !== VILA) this.t = kvar }
    if (this.fas === VILA) return
    if (this.fas === STALLER && this.t > this.langd * 0.5) this.nere = true
    if (this.fas === TAR && this.t > this.langd * 0.47) this.nere = false
    this.#lage(this.t)
  }
  /** Hur hårt vantarna håller i blecket, 0 till 1. */
  get grepp() { const { fas, t, langd } = this; return fas === HANGER ? 1 : fas === FALLER ? 1 - steg(0, 0.09, t) : fas !== HOPPAR ? 0 : this.#kort ? steg(0.2, 0.42, t / langd) * (1 - steg(0.56, 0.75, t / langd)) : steg(0.35, 0.96, t / langd) }
  /** Hur långt ner ryggen är böjd mot lyktan, 0 till 1. */
  get bojd() { const x = this.t / this.langd; return this.fas === STALLER ? steg(0, 0.42, x) * (1 - steg(0.62, 1, x)) : this.fas === TAR ? steg(0, 0.4, x) * (1 - steg(0.55, 1, x)) : 0 }
  /** Under landningen: så långt in mot väggen från sin plats den stod när den kom ner, meter. */
  get fran() { return this.fas === LANDAR ? this.#f0 : 0 }
  /** Hur mycket armarna bär: då får kroppen flyttas så att de räcker. I luften följer den bara sin kastparabel. */
  get bar() { return this.fas === HANGER ? 1 : this.fas === FALLER ? 1 - steg(0, 0.12, this.t) : 0 }
  /** Och hur mycket vänster hand har med lyktan på marken att göra. */
  get lyktgrepp() { const x = this.t / this.langd; return this.fas === STALLER ? steg(0.14, 0.44, x) * (1 - steg(0.58, 0.78, x)) : this.fas === TAR ? steg(0.18, 0.44, x) * (1 - steg(0.5, 0.7, x)) : 0 }
}

/** Dit lyktan ställs: åt vänster och framåt från punkten där nissen står, och handtagets höjd, i nissens mått. */
export const LYKTPLATS = [0.19, 0.05, 0.121] as const

const fot = (p: Float64Array, k: number, x: number, y: number, z: number, vinkel: number) => { const o = FVX + k * 4; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = vinkel }
const armar = (p: Float64Array, x: number, y: number, z: number, armbage: number) => { p[V] = x; p[H] = -x; p[V + 1] = p[H + 1] = y; p[V + 2] = p[H + 2] = z; p[AV] = p[AH] = armbage }
const bl = (a: number, b: number, t: number) => a + (b - a) * t

/** Fyller i kroppens reglage för var i rörelsen `h` är. q = nissens egen fas, tid = sekunder. */
export function hangpose(h: Hang, p: Float64Array, q: number, tid: number) {
  const { fas, t, langd, u } = h, x = langd ? t / langd : 0, s = h.s
  p.fill(0, 0, ANTAL)
  for (let k = 0; k < 2; k++) fot(p, k, k ? -0.05 : 0.05, 0, 0.042, 0)
  armar(p, 0.052, -0.166, 0.03, 0.7)
  if (fas === STALLER || fas === TAR) {
    const b = h.bojd
    p[HY] = -0.102 * b; p[HP] = 0.16 * b; p[RP] = 0.62 * b; p[RR] = -0.16 * b; p[RYA] = 0.18 * b; p[NP] = -0.12 * b; p[NYA] = 0.45 * b; p[HX] = 0.018 * b; p[HZ] = -0.03 * b
    p[H] = bl(-0.052, -0.02, b); p[H + 1] = bl(-0.166, -0.13, b); p[H + 2] = bl(0.03, 0.11, b)
    if (h.lykta && !(fas === STALLER ? h.nere : !h.nere)) { p[V] = 0.075; p[V + 1] = -0.105; p[V + 2] = 0.095; p[AV] = 0.6 }
  } else if (fas === TITTAR) {
    // Tittar upp mot fönstret och gnuggar vantarna. Efter ett misslyckat hopp skakar den först på huvudet
    const om = h.forsok ? 1 - steg(0.3, 0.45, x) : 0, upp = steg(0, 0.3, x) * (1 - om), gno = steg(h.forsok ? 0.5 : 0.3, h.forsok ? 0.6 : 0.42, x) * (1 - steg(0.84, 1, x))
    p[NP] = -0.5 * upp + 0.24 * om; p[NYA] = 0.42 * sin(t * 13) * om; p[RP] = -0.06 * upp + 0.1 * om; p[NR] = 0.14 * sin(q * 5) * upp; p[HY] = 0.008 * upp
    p[V] = bl(0.052, -0.052, gno); p[H] = -p[V]; p[V + 1] = p[H + 1] = bl(-0.166, -0.066, gno); p[V + 2] = 0.03 + gno * (0.09 + 0.013 * sin(tid * 25)); p[H + 2] = 0.03 + gno * (0.09 - 0.013 * sin(tid * 25)); p[AV] = p[AH] = 0.7 + gno * 0.4
  } else if (fas === HUKAR) {
    // Djupt ner med armarna bakåt, och upp med full kraft på slutet
    const d = steg(0, 0.7, x), e = steg(0.8, 1, x), n = d - e, djup = h.forsok ? 1.12 : 1
    p[HY] = -0.092 * n * djup + 0.03 * e; p[HZ] = -0.022 * n; p[HP] = 0.24 * n; p[RP] = 0.44 * n; p[NP] = -0.95 * n - 0.4 * e; p[KJ] = 0.15 * n
    armar(p, 0.052 - 0.01 * n, -0.166 + 0.05 * n + 0.13 * e, 0.03 - 0.165 * n + 0.09 * e, 0.5)
    for (let k = 0; k < 2; k++) fot(p, k, k ? -0.05 : 0.05, 0, 0.042, 0.2 * n + 0.95 * e)
  } else if (fas === HOPPAR) {
    // Fötterna släpar efter och dras sedan in mot väggen
    const e = steg(0.4, 1, x), upp = steg(0, 0.4, x), ras = h.kort ? steg(0.55, 0.8, x) : 0
    p[HY] = 0.03 * (1 - e); p[HP] = -0.16 * e * (1 - ras); p[RP] = 0.06; p[NP] = -0.42 * (1 - ras) + 0.2 * ras; p[AXEL] = 0.022 * upp * (1 - ras)
    armar(p, bl(0.05, 0.035, upp) + 0.07 * ras, bl(-0.03, 0.155, upp) - 0.1 * ras, bl(0.12, 0.09, upp), 0.8)
    for (let k = 0; k < 2; k++) fot(p, k, k ? -0.046 : 0.046, 0.012 + (k ? 0.05 : 0.03) * e * (1 - ras), bl(-0.02, k ? 0.1 : 0.07, e) - 0.05 * ras, bl(1.15, 0.5, e) * (1 - 0.7 * ras))
  } else if (fas === HANGER) {
    const in_ = steg(0.62, 0.98, u), fram = h.vagg - h.f, vagg = fram / s, sv = -0.42 * exp(-2.3 * t) * sin(6.4 * t), sid = 0.11 * exp(-1.3 * t) * sin(5.6 * t + q), slut = langd - NER, hs = t - h.halk, halk = steg(0, 0.09, hs) - steg(0.75, 1, hs), klar = DINGEL + HAV
    // Lutar sig in över blecket först när hakan är uppe, och ut igen innan den sjunker
    p[HP] = 0.2 * in_ - 0.1 * (1 - in_) + sv; p[RP] = 0.4 * in_ + 0.03 - sv * 0.6; p[HR] = sid + 0.09 * halk; p[RR] = -p[HR] * 0.7; p[HX] = 0.01 * sin(t * 1.3 + q) * in_
    const spana = 0.62 * sin(1.35 * (t - klar) + q * 2 + 0.55 * sin(0.9 * t + q)), ner = steg(slut - 0.25, slut, t)
    p[NP] = -(p[HP] + p[RP]) * 0.94 - 0.3 * (1 - in_) * (1 - ner) + 0.05 * in_ + 0.55 * ner * (1 - in_); p[NYA] = spana * in_ * steg(klar - 0.2, klar + 0.5, t) + 0.35 * ner * (q % 1 < 0.5 ? 1 : -1); p[NR] = in_ * 0.13 * sin(1.1 * t + q * 3) - p[HR] * 0.3
    p[AXEL] = 0.022; p[HALS] = 0.02 * in_; p[SKAGGET] = 0.42 * steg(0.1, 0.45, u); p[AV] = p[AH] = 0.6 + 1.1 * steg(0.1, 0.8, u); p[KJ] = -0.16 - sv * 0.5
    // Fötterna slår i väggen, sprattlar medan den häver sig, och sedan tar den ena spjärn medan den andra dinglar
    const sprattel = max(steg(DINGEL - 0.2, DINGEL + 0.05, t) * (1 - steg(klar - 0.15, klar + 0.15, t)), 0)
    for (let k = 0; k < 2; k++) {
      const c = (t * 2.7 + k * 0.5) % 1, glid = c < 0.62, stod = k ? 0 : 1 - (steg(0, 0.09, hs) - steg(0.95, 1.2, hs)), sok = k ? 0 : steg(0.12, 0.2, hs) - steg(0.9, 1.1, hs)
      let b = max(steg(0.02, 0.16, t) * (1 - 0.75 * steg(0.18, 0.4, t)) * (1 - steg(0.5, 0.7, t)), (stod + (k ? 0.1 + 0.12 * sin(t * 2.1 + q) : 0)) * steg(klar - 0.1, klar + 0.2, t)), y = 0.05 + (k ? 0.012 : 0)
      const kr = max(sprattel, sok), kb = glid ? 1 : 0.5, ky = glid ? bl(0.105, 0.015, c / 0.62) : bl(0.015, 0.105, (c - 0.62) / 0.38)
      b = bl(b, kb, kr) * (1 - 0.8 * steg(slut - 0.1, slut + 0.1, t)); y = bl(y, ky, kr)
      fot(p, k, (k ? -1 : 1) * bl(0.043, 0.062, b), bl(-0.012 + k * 0.007, y, b), bl(0.05 + 0.022 * sin(t * 2.5 + k * 1.9 + q) - sv * 0.12, vagg - 0.03, b), bl(0.85 + 0.12 * sin(t * 3 + k), -0.35, b))
    }
  } else if (fas === FALLER) {
    const n = steg(0.35, 1, x), vift = sin(t * 34 + q) * 0.02
    p[HP] = 0.05; p[RP] = 0.1; p[NP] = 0.16; p[AXEL] = 0.012 * (1 - n); p[KJ] = -0.05
    armar(p, 0.1, 0.075 - 0.05 * n + vift, 0.05, 0.9)
    for (let k = 0; k < 2; k++) fot(p, k, k ? -0.056 : 0.056, 0.035 * (1 - n) + (k ? 0.012 : 0), bl(0.1, 0.05, n), bl(0.1, 0.45, n) * (1 - steg(0.85, 1, x)))
  } else if (fas === LANDAR) {
    const n = steg(0, h.radd ? 0.5 : 0.17, x) * (1 - steg(h.radd ? 0.8 : 0.32, 1, x)) * h.tungt, ut = 1 - steg(0.45, 1, x), f0 = h.fran, gatt = f0 > 0.05 ? 1 - h.f / f0 : 0
    p[HY] = -0.1 * n; p[HZ] = -0.026 * n; p[HP] = 0.2 * n; p[RP] = 0.36 * n; p[NP] = -0.38 * n; p[KJ] = 0.1 * n
    armar(p, 0.052 + 0.045 * ut, -0.166 + 0.13 * ut, 0.03 + 0.06 * ut, 0.9)
    for (let k = 0; k < 2; k++) {
      // Två korta steg bakåt med var fot: den som bär står still på marken medan kroppen flyttas
      const c = min(1.999, max(0, gatt * 2.5 - k * 0.5)), i = floor(c), a = gatt ? steg(0, 0.7, c - i) : 0
      fot(p, k, k ? -0.056 : 0.056, gatt ? 0.032 * sin(PI * a) : 0, (k ? 0.03 : 0.055) + (gatt ? (f0 * (1 - (i + a) / 2) - h.f) / s : 0), 0)
    }
  }
}
