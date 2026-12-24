/** En tomtenisse: nätet, lederna och hur den rör sig. Måtten gäller en nisse på 78 cm med luva, skalan gör resten. */
import type { Hallning, Rorelse } from '../typer'
import { HANGER, hangpose, harLykta, LANDAR, LYKTPLATS, nisskala, type Hang } from './hang'
import { bland, Form, kurva, kurvtal, steg, ton, yta, type P3, type Yta } from './form'
import { huvudform, P_RAND, P_ROCK, P_STRUMPA, P_VANTE, TOFS, ur } from './huvud'
import { AH, ANTAL, AV, AXEL, BOKV, FVX, H, HALS, HP, HR, HX, HY, HYA, HZ, KIKV, KJ, LYFT, NP, NR, NYA, PENV, RP, RR, RYA, SKAGGET, V } from './reglage'
import { Fjader, LAMPA, mot, PALETT, RADER, REGLAGE, Skelett } from './skelett'

// Lederna -----------------------------------------------------------------------------------------------

const HOFT = 0, BROST = 1, HUVUD = 2, LUVA = 3, TOPP = 4, SKAGG = 5, FLATOR = 6, OARM = 7, LAR = 11, KJOL = 17, LYKTA = 18, BOK = 19, PENNA = 20, KIKARE = 21, OGON = 22
const AX = 0.082, LX = 0.043
const LED: readonly P3[] = [
  [0, 0.225, 0], [0, 0.315, 0], [0, 0.452, 0.004], [0, 0.625, -0.008], [0.006, 0.7, -0.033], [0, 0.505, 0.075], [0, 0.515, 0],
  [AX, 0.415, 0], [AX, 0.33, 0], [-AX, 0.415, 0], [-AX, 0.33, 0],
  [LX, 0.225, 0], [LX, 0.135, 0], [LX, 0.045, 0], [-LX, 0.225, 0], [-LX, 0.135, 0], [-LX, 0.045, 0],
  [0, 0.27, 0], [AX, 0.21, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0.541, 0.072]
]
const OL = 0.085, UL = 0.108, LL = 0.09, SL = 0.09, ANKEL = 0.045, TRAMP = 0.042 // fotens trampdyna ligger så långt fram om ankeln

// Utseendet ---------------------------------------------------------------------------------------------

interface Sort { palett: readonly number[]; bred: number; skagg: number; flator: number; kikare: boolean; kant: number }
const ROD = 0xa8161a, GRA = 0x74706a
/** luva, rock, strumpa, rand, hår, vante. Hur långa de är och vilka som bär lykta står i hang.ts, för det behöver regin veta. */
const SORTER: readonly Sort[] = [
  { palett: [ROD, GRA, 0xb01c20, 0xe9e2d3, 0xe6e0d4, 0x7d1a1c], bred: 1.08, skagg: 1, flator: 0, kikare: false, kant: 1 }, //            gubben: grå vadmal, vitt skägg, lykta
  { palett: [0xb3181c, 0xa3191c, 0xe8e1d2, 0x2f5d3a, 0xc98a3c, 0xe5dccb], bred: 1, skagg: 0, flator: 1, kikare: false, kant: 1 }, // flickan med linblonda flätor
  { palett: [0x9c1418, 0x59646b, 0x2c3f63, 0xddd5c4, 0x9b5a2a, 0x8f1b1d], bred: 0.96, skagg: 0, flator: 0, kikare: true, kant: 0.7 }, // pojken med tubkikare
  { palett: [0xa01a1c, 0x5d4a37, 0x54633f, 0xd9cfb9, 0xa9a297, 0x3d4a35], bred: 1.14, skagg: 1.12, flator: 0, kikare: true, kant: 0.8 }, // den tjocke, brun rock och långt skägg
  { palett: [0xb91d20, 0x6f7d86, 0xb5201f, 0xe6ddcc, 0x5b3520, 0xddd3c0], bred: 0.98, skagg: 0, flator: 0.9, kikare: false, kant: 0.9 }, // flicka med bruna flätor och lykta
  { palett: [0x8f1317, 0x9d1b1c, 0x4a4a4c, 0xcfc6b4, 0xc7bfae, 0x4f4a44], bred: 1.04, skagg: 0.8, flator: 0, kikare: false, kant: 0.9 }, // röd kolt, kort skägg
  { palett: [0x3f6b45, 0x8a8478, 0xa81e20, 0xe5ddcd, 0xd9a24e, 0xa11d1f], bred: 1, skagg: 0, flator: 0, kikare: true, kant: 1 }, //      minst, grön luva
  { palett: [0xad191c, 0x4c5560, 0xd8cfbd, 0x9d1b1c, 0xb8b0a4, 0x9d1b1c], bred: 1.02, skagg: 1, flator: 0, kikare: false, kant: 0.8 }
]
export const sort = (i: number) => SORTER[i % SORTER.length]

/** d = finhet: 1 för nära håll i hög kvalitet, 0,45 för långt håll. */
export function nissform(d: number) {
  const f = new Form(d), n = (x: number, minst = 3) => f.delar(x, minst), fin = d > 0.6
  const lader = yta(0x3a2416, 0.55), sko = yta(0x4d3120, 0.6), guld = yta(0xc9973f, 0.3, 10), mork = yta(0x120d0a, 0.95), svart = yta(0x0b0807, 0.16)

  // Rocken: axlar, mage, skärp och en vid kjol som svänger
  const Y = [0.456, 0.438, 0.418, 0.388, 0.345, 0.306, 0.287, 0.262, 0.215, 0.172, 0.158, 0.17], RX = [0.038, 0.062, 0.084, 0.09, 0.093, 0.099, 0.099, 0.108, 0.121, 0.131, 0.128, 0.09], RZ = [0.036, 0.052, 0.062, 0.071, 0.083, 0.094, 0.095, 0.104, 0.115, 0.123, 0.12, 0.085]
  const rader = fin ? Y.map((_, i) => i) : [0, 2, 4, 6, 8, 9, 11], v0 = rader.length - 1, kj = (y: number) => steg(0.275, 0.18, y)
  f.ror(rader.map((i): P3 => [0, Y[i], 0]), (t) => { const i = rader[Math.round(t * v0)]; return [RX[i], RZ[i]] }, n(22, 8), {
    axel: [1, 0, 0], ben: (_, p) => (p[1] > 0.3 ? [HOFT, BROST, steg(0.3, 0.36, p[1])] : [HOFT, KJOL, kj(p[1])]),
    yta: (t, v, p) => { const i = rader[Math.round(t * v0)]; return i >= 11 ? mork : i >= 9 ? ur(P_ROCK, 1.35) : ur(P_ROCK, (0.8 + 0.2 * steg(0.44, 0.4, p[1])) * (1 + 0.1 * Math.sin(v * 9) * kj(p[1]))) }, form: (_, v) => 1 + 0.004 * Math.sin(v * 9)
  })
  const varv = (yy: readonly number[], rr: readonly number[], seg: number, o: Yta, ben: number, cx = 0, cz = 0, platt = 1) => f.ror(yy.map((y): P3 => [cx, y, cz]), (t) => { const r = rr[Math.round(t * (yy.length - 1))]; return [r, r * platt] }, seg, { yta: o, ben, axel: [1, 0, 0] })
  varv(fin ? [0.301, 0.299, 0.275, 0.273] : [0.302, 0.287, 0.272], fin ? [0.098, 0.107, 0.11, 0.1] : [0.1, 0.112, 0.103], n(20, 8), lader, HOFT, 0, 0, 0.955)
  f.lada([0, 0.287, 0.106], [0.036, 0.03, 0.006], guld, HOFT); if (fin) f.lada([0, 0.287, 0.108], [0.02, 0.015, 0.006], lader, HOFT)
  if (fin) for (const y of [0.33, 0.365, 0.4]) f.klot([0, y, kurvtal([0.09, 0.083, 0.068], (y - 0.33) / 0.07)], [0.0065, 0.0065, 0.004], 6, guld, y < 0.35 ? HOFT : BROST)
  // Halsduken
  varv(fin ? [0.47, 0.463, 0.449, 0.435, 0.43] : [0.468, 0.449, 0.43], fin ? [0.044, 0.062, 0.069, 0.062, 0.05] : [0.048, 0.071, 0.052], n(16, 7), ur(P_VANTE), BROST, 0, 0.004)

  for (const s of [1, -1] as const) {
    const o = s > 0 ? 0 : 1, a = OARM + o * 2, l = LAR + o * 3, x = AX * s, lx = LX * s
    // Armen i ett stycke, med vid mudd och vante
    const ap = [...kurva([[x * 0.86, 0.428, 0], [x, 0.4, 0], [x, 0.36, 0], [x, 0.33, 0], [x, 0.29, 0], [x, 0.252, 0]], n(7, 4)), [x, 0.262, 0] as P3], am = ap.length - 1
    f.ror(ap, (t) => { const u = (t * am) / (am - 1); return u > 1.001 ? 0.008 : 0.026 + 0.008 * Math.sin(Math.PI * Math.min(1, u * 1.6)) + 0.007 * steg(0.6, 1, u) }, n(10, 5), {
      lock: 1, axel: [1, 0, 0], ben: (_, p) => (p[1] > 0.405 ? [a, BROST, steg(0.405, 0.43, p[1]) * 0.6] : [a, a + 1, steg(0.35, 0.31, p[1])]), yta: (t, _v, p) => (t > 0.999 ? mork : (t * am) / (am - 1) > 0.94 ? ur(P_ROCK, 1.35) : ur(P_ROCK, p[0] * s < AX ? 0.82 : 1.03))
    })
    f.klot([x, 0.222, 0.002], [0.02, 0.031, 0.024], n(11, 5), (e) => ur(P_VANTE, e[1] > 0.5 ? 0.75 : 1.05), a + 1)
    if (fin) f.klot([x - s * 0.013, 0.228, 0.019], [0.009, 0.016, 0.01], n(8, 5), ur(P_VANTE), a + 1)
    // Benet: byxor under kjolen och randig strumpa
    const band = fin ? 7 : 3, y0 = 0.166, y1 = 0.05, pkt: P3[] = [[lx, 0.236, 0], [lx, 0.2, 0], [lx, y0 + 0.0005, 0]]
    for (let k = 0; k < band; k++) pkt.push([lx, bland(y0, y1, k / band) - 0.0005, 0], [lx, bland(y0, y1, (k + 1) / band) + 0.0005, 0])
    f.ror(pkt, (t) => { const y = pkt[Math.round(t * (pkt.length - 1))][1]; return y > y0 ? 0.037 : kurvtal([0.023, 0.03, 0.026, 0.034], (y - y1) / (y0 - y1)) }, n(9, 5), {
      ben: (_, p) => (p[1] > 0.2 ? l : [l, l + 1, steg(0.152, 0.118, p[1])]),
      yta: (_t, _v, p) => { const k = (y0 - p[1]) / (y0 - y1); return k < 0 ? ton(mork, 3) : ur(Math.floor(k * band) % 2 ? P_RAND : P_STRUMPA) }
    })
    // Näbbkängan
    f.ror(kurva([[lx, 0.02, -0.03], [lx, 0.026, -0.008], [lx, 0.024, 0.026], [lx, 0.02, 0.052], [lx, 0.029, 0.074], [lx, 0.047, 0.083]], fin ? n(8) : 3), (t) => [kurvtal([0.022, 0.027, 0.027, 0.022, 0.012, 0.005], t), kurvtal([0.019, 0.025, 0.022, 0.017, 0.011, 0.005], t)], n(10, 5), { lock: 3, axel: [1, 0, 0], ben: l + 2, yta: (_t, _v, p) => (p[1] < 0.008 ? mork : ton(sko, 0.8 + p[1] * 8)) })
    varv(fin ? [0.034, 0.05, 0.066, 0.07, 0.06] : [0.034, 0.068], fin ? [0.027, 0.029, 0.032, 0.029, 0.024] : [0.027, 0.03], n(9, 5), ton(sko, 1.25), l + 2, lx, -0.004)
  }
  huvudform(f, { huvud: HUVUD, luva: LUVA, topp: TOPP, skagg: SKAGG, flator: FLATOR, ogon: OGON })

  // Lyktan hänger i vänster hand
  const q = (h: number): P3 => [AX, 0.21 - h, 0], plat = yta(0x17181a, 0.5, 10)
  const lv = (hh: number[], rr: number[], y: Yta, seg = 6) => f.ror(hh.map(q), (t) => rr[Math.round(t * (hh.length - 1))], seg, { yta: y, ben: LYKTA, axel: [1, 0, 0] })
  if (fin) f.ror(kurva([[AX - 0.021, 0.166, 0], [AX - 0.015, 0.193, 0], [AX, 0.205, 0], [AX + 0.015, 0.193, 0], [AX + 0.021, 0.166, 0]], 6), 0.0018, 4, { yta: plat, ben: LYKTA })
  if (fin) { lv([0.022, 0.032, 0.046, 0.048, 0.05], [0.004, 0.012, 0.028, 0.029, 0.015], plat); lv([0.108, 0.109, 0.118, 0.119], [0.014, 0.029, 0.029, 0.01], plat) } else { lv([0.02, 0.048], [0.003, 0.029], plat, 4); lv([0.108, 0.119], [0.029, 0.029], plat, 4) }
  lv(fin ? [0.05, 0.078, 0.108] : [0.05, 0.108], fin ? [0.02, 0.021, 0.02] : [0.021, 0.021], { ...yta(0xffb060, 0.42, 20) }, fin ? 6 : 4)
  if (fin) for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.785, c = Math.cos(a) * 0.0235, e = Math.sin(a) * 0.0235; f.ror([[AX + c, 0.162, e], [AX + c, 0.1, e]], 0.0022, 4, { yta: plat, ben: LYKTA }) }
  // Boken ligger uppslagen med sidorna mot +y, texten läses från -z
  const bark = yta(0x5a1f1b, 0.6), blad = yta(0xe9dfc6, 0.8)
  for (const s of [-1, 1]) { if (fin) f.lada([s * 0.024, 0.003, 0], [0.05, 0.004, 0.07], bark, BOK, [1, s * 0.22, 0]); f.lada([s * 0.0225, 0.0085, 0], [0.043, 0.007, 0.062], blad, BOK, [1, s * 0.22, 0]) }
  if (fin) for (let k = 0; k < 5; k++) f.lada([-0.022, 0.0083, -0.02 + k * 0.0095], [0.03, 0.0012, 0.0018], yta(0x4a4038, 0.8), BOK, [1, -0.22, 0])
  // Den stora pennan: spetsen i origo
  if (!fin) f.ror([[0, 0, 0], [0, 0.024, 0], [0, 0.14, 0]], (t) => (t < 0.2 ? 0.001 : 0.0088), 4, { yta: yta(0xc98a1c, 0.45), ben: PENNA })
  else f.ror([[0, 0, 0], [0, 0.008, 0], [0, 0.024, 0], [0, 0.0241, 0], [0, 0.128, 0], [0, 0.1281, 0], [0, 0.14, 0]], (t) => [0.0006, 0.0028, 0.0085, 0.0085, 0.0085, 0.0088, 0.0088][Math.round(t * 6)], 6, { yta: (t) => (t < 0.2 ? mork : t < 0.4 ? yta(0xd3a873, 0.8) : t < 0.7 ? yta(0xc98a1c, 0.45) : yta(0xb8483f, 0.8)), ben: PENNA, lock: 2 })
  // Tubkikaren: ögat i origo
  if (!fin) f.ror([[0, 0, 0], [0, 0, 0.07], [0, 0, 0.142]], (t) => 0.013 + t * 0.006, 5, { yta: (t) => (t > 0.4 && t < 0.6 ? lader : guld), ben: KIKARE, axel: [1, 0, 0], lock: 2 })
  else f.ror([[0, 0, 0], [0, 0, 0.004], [0, 0, 0.045], [0, 0, 0.046], [0, 0, 0.09], [0, 0, 0.091], [0, 0, 0.138], [0, 0, 0.142], [0, 0, 0.14]], (t) => [0.006, 0.0125, 0.0115, 0.0145, 0.0145, 0.0175, 0.0175, 0.0195, 0.0155][Math.round(t * 8)], n(12, 6), { yta: (t) => (t > 0.99 ? svart : t < 0.05 || t > 0.8 ? guld : t > 0.55 ? lader : ton(guld, 0.85)), ben: KIKARE, axel: [1, 0, 0] })
  return f
}

// Rörelsen ----------------------------------------------------------------------------------------------

/** Varje hållning fyller i alla reglagen (reglage.ts), och de vägs ihop: då blir alla övergångar mjuka. */
const LAGEN: readonly Hallning[] = ['sta', 'ga', 'spring', 'smyg', 'spana', 'anteckna', 'vinka', 'sitt', 'hanga', 'tanda', 'huka', 'jubla', 'skaka'], NL = LAGEN.length, IGA = 1, ISPRING = 2, ISMYG = 3, ISPANA = 4, IHANG = 8, ITAND = 9, IHUKA = 10, IJUBLA = 11, ISKAKA = 12
const lage = (h: Hallning) => { const i = LAGEN.indexOf(h); return i < 0 ? 0 : i }
const { sin, cos, PI, max, min, abs, floor } = Math, TVA = PI * 2
const hypot = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z) // Math.hypot lämnar skräp efter sig
const tmp = new Float64Array(ANTAL), pt = new Float64Array(6), hand = new Float64Array(6), fot = new Float64Array(6), rk = new Float64Array(3), LP = new Float64Array(3)

/** Fotens väg: u = 0 till 1 genom ett steg, `b` = andelen den står stilla mot marken, `hel` = stegcykelns längd, `lyft` = så högt den lyfts. Skriver z, y och tåvinkel. */
function steget(u: number, b: number, hel: number, lyft: number, ta: number, o: number, ut: Float64Array) {
  const halv = (hel * b) / 2
  if (u < b) { const s = u / b; ut[o + 2] = halv * (1 - 2 * s); ut[o + 1] = 0; ut[o + 3] = ta * steg(0.45, 1, s) - 0.22 * steg(0.18, 0, s) } else {
    // Foten fortsätter lite bakåt när den lämnat marken och är på väg bakåt igen när den landar: annars rycker den till
    const s = (u - b) / (1 - b), h = s * s * (3 - 2 * s), k = (halv * 2 * (1 - b)) / b, z = -halv + 2 * halv * h - k * s * (1 - s) * (1 - 2 * s) * 0.5
    ut[o + 2] = z; ut[o + 1] = lyft * sin(PI * s ** 0.8) * (1 + 0.5 * (1 - s)); ut[o + 3] = ta * (1 - steg(0, 0.75, s)) + sin(PI * s) * ta * 0.6 - 0.22 * steg(0.75, 1, s)
  }
}

/** En nisse i rörelse. `stall` tar emot vad regin vill, `rakna` räknar fram lederna, `skriv` lägger dem i bufferten. */
export class Nisse {
  readonly sort: Sort
  readonly s: number
  x = 0
  y = -999
  z = 0
  yaw = 0
  syns = false
  /** 1 i den bild då en fot tar i marken, per fot. */
  readonly ned = [0, 0]
  readonly fotplats = new Float64Array(6)
  /** Lyktans mitt i världen, och hur starkt den lyser. */
  readonly lampa = new Float64Array(4)
  fart = 0
  /** Mitten under kroppen, och hur högt över marken fötterna är. */
  mx = 0
  mz = 0
  luft = 0
  /** 1 när den hukar sig så djupt att rockfållen nästan når marken. */
  huk = 0
  /** 1 i den bild då den tar tag i blecket, och då den landar efter hoppet. */
  tag = 0
  duns = 0
  /** Lyktan står på snön. Då hålls glöden liten, annars skär marken av den. */
  nere = false
  /** Snö på luva och axlar, 0 till 1, och hur häftigt den skakar av sig den just nu. */
  sno = 0
  skakar = 0
  /** Högerhanden i världen, åt vilket håll kroppen är vänd, och hur väl den håller i det den bär. */
  readonly grepp = new Float64Array(5)
  /** Ett annat sken än lyktans i ansiktet: tändstickan och stubinen. Plats och styrka, sätts av den som ritar dem. */
  readonly glod = new Float64Array(4)
  /** Vantarna på blecket, i världen: vänster, höger. */
  readonly kant = new Float64Array(6)
  readonly lykta: boolean
  readonly #sk = new Skelett(LED)
  readonly #p = new Float64Array(ANTAL)
  readonly #w = new Float64Array(NL)
  readonly #tofs = new Fjader(150, 7.5, 5)
  readonly #dingel = new Fjader(95, 3.2)
  readonly #flat = new Fjader(120, 8)
  readonly #palett = new Float32Array(24)
  #hall = 0
  #svang = 0
  #blick = [0, 0]
  #blickN = [0, 0]
  #malfart = 0
  #hopp = 0
  // I fönstret: var i rörelsen den är, hållningen utjämnad, och ljuset inifrån på ansiktet
  #hang: Hang | null = null
  readonly #hp = new Float64Array(ANTAL)
  #hangde = false
  #tag = 0
  #duns = 0
  #inne = 0
  #acc = 0
  // Nyår: det den bär, dit handen ska, och hoppen av glädje
  #bar = 0
  #barv = 0
  #hand: Rorelse['hand'] = null
  #uppe = 0
  #fas: number
  #u = 0
  #blink = 1
  #glans = 1
  #ny = true

  constructor(i: number) {
    this.sort = sort(i)
    this.s = nisskala(i); this.lykta = harLykta(i)
    this.#fas = i * 1.713 + 0.4
    this.#blink = 1 + (i % 5) * 0.6
    const f = nyPalett(this.sort)
    this.#palett.set(f)
  }
  satt(x: number, y: number, z: number, yaw: number, r: Readonly<Rorelse>, syns: boolean) {
    if (!this.syns || hypot(x - this.x, z - this.z) > 3) this.#ny = true
    this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.syns = syns
    this.#malfart = r.fart; this.#svang = r.svang; this.#hall = lage(r.hallning); this.#blick[0] = r.blick[0]; this.#blick[1] = r.blick[1]; this.#hopp = r.hopp ?? 0; this.#hang = r.hallning === 'hanga' && r.fonster?.igang ? r.fonster : null
    this.#bar = r.bar === 'raket' ? 1 : r.bar ? 2 : 0; this.#hand = r.hallning === 'tanda' ? r.hand : null; this.sno = r.sno ?? 0
  }
  /** Ställer figuren i en bestämd fas av steget, för studion. */
  fas(u: number) { this.#u = u }

  #hallning(i: number, p: Float64Array, t: number, dt: number) {
    const q = this.#fas, andas = sin(t * 1.9 + q) * 0.5 + 0.5, vag = sin(t * 0.47 + q * 3)
    p.fill(0)
    // Stå: tyngden flyttas sakta från det ena benet till det andra
    p[HX] = vag * 0.012; p[HY] = -0.004 + andas * 0.0015; p[HR] = vag * 0.035; p[RP] = 0.02 - andas * 0.03; p[RR] = -vag * 0.05; p[NR] = vag * 0.04
    for (let k = 0; k < 2; k++) { const s = k ? -1 : 1, h = V + k * 3, o = FVX + k * 4; p[h] = s * (0.052 + andas * 0.004); p[h + 1] = -0.168; p[h + 2] = 0.03; p[o] = s * 0.05; p[o + 2] = TRAMP + (k ? -0.008 : 0.01); p[AV + k] = 0.7 }
    if (i === IGA || i === ISPRING || i === ISMYG) this.#gang(i, p, t)
    else if (i === ISPANA) {
      // Reser sig på tå, kikar länge åt ett håll och byter sedan
      const c = (t * 0.17 + q) % 1, upp = steg(0.05, 0.14, c) * steg(0.62, 0.5, c), svep = sin(t * 0.62 + q) * 0.3, har = this.sort.kikare ? 1 : 0
      p[HY] = 0.006 + upp * 0.034; p[HZ] = 0.012 * upp; p[RP] = 0.1 - upp * 0.08; p[RYA] = svep * 0.5; p[NYA] = svep * 0.6; p[NP] = -0.03; p[NR] = sin(t * 0.4 + q) * 0.08
      for (let k = 0; k < 2; k++) p[FVX + 3 + k * 4] = upp * 0.62
      if (har) { p[KIKV] = 1; p[H] = 0.052; p[H + 1] = 0.108; p[H + 2] = 0.112; p[AH] = 1; p[V] = -0.046; p[V + 1] = 0.103; p[V + 2] = 0.152; p[AV] = 1 }
      else { p[H] = 0.012; p[H + 1] = 0.17; p[H + 2] = 0.094; p[AH] = 1.5; p[NP] = 0.1; p[RR] = 0.07; p[V] = 0.055; p[V + 1] = -0.105; p[V + 2] = 0.045; p[AV] = 1.5 }
    } else if (LAGEN[i] === 'anteckna') {
      // Skriver, tittar upp, och nickar eller skakar på huvudet
      const c = (t * 0.14 + q * 0.7) % 1, upp = steg(0.56, 0.62, c) * steg(0.99, 0.93, c), nej = floor(t * 0.14 + q * 0.7 + q) % 3 === 0, takt = steg(0.66, 0.7, c) * steg(0.92, 0.86, c), rad = (t * 0.55 + q) % 1, skr = 1 - upp
      p[RP] = 0.1 - upp * 0.06; p[NP] = 0.42 * skr + (nej ? 0 : sin(t * 9) * 0.17 * takt); p[NYA] = nej ? sin(t * 8) * 0.34 * takt : 0; p[NR] = 0.1 * skr
      p[V] = -0.05; p[V + 1] = -0.052; p[V + 2] = 0.112; p[AV] = 0.8; p[BOKV] = p[PENV] = 1
      p[H] = 0.06 + skr * (rad * 0.026 + sin(t * 19) * 0.003) - upp * 0.012; p[H + 1] = 0.0 + upp * 0.028 + skr * abs(sin(t * 14)) * 0.004; p[H + 2] = 0.11 + skr * cos(t * 23) * 0.003; p[AH] = 1.1
    } else if (LAGEN[i] === 'vinka') {
      const g = sin(t * 9.5 + q)
      p[HY] = abs(sin(t * 4.75 + q)) * 0.007; p[RR] = 0.1 + g * 0.03; p[NR] = -0.12 + g * 0.05; p[NP] = -0.08; p[H] = -0.045 + g * 0.045; p[H + 1] = 0.158 - abs(g) * 0.012; p[H + 2] = 0.035; p[AH] = 1.3; p[AV] = 0.9; p[LYFT] = 0.3
    } else if (LAGEN[i] === 'sitt') {
      const d = sin(t * 2.3 + q) * 0.02
      p[HX] = 0; p[HY] = -0.166; p[HP] = -0.08; p[HR] = 0; p[RP] = 0.16 - andas * 0.03
      for (let k = 0; k < 2; k++) { const s = k ? -1 : 1, h = V + k * 3, o = FVX + k * 4; p[h] = s * -0.01; p[h + 1] = -0.118; p[h + 2] = 0.125; p[o] = s * 0.055; p[o + 1] = 0.03 + (k ? -d : d) * 0.5; p[o + 2] = 0.2; p[o + 3] = -0.55 + (k ? -d : d) * 6 }
    }
    if (i > IHANG) this.#bus(i, p, t)
    if (i === IHANG) {
      const h = this.#hang, u = this.#hp
      // När den är klar tonas det sista läget bort
      if (!h) { p.set(u); return }
      hangpose(h, p, q, t)
      const a = this.#hangde ? 1 - Math.exp(-dt * 26) : 1
      for (let j = 0; j < ANTAL; j++) p[j] = u[j] += (p[j] - u[j]) * a
    }
  }
  /** Nyårets hållningar. */
  #bus(i: number, p: Float64Array, t: number) {
    const q = this.#fas
    p[HX] = p[HR] = p[RR] = p[NR] = 0
    if (i === ITAND) {
      // På huk med ena foten fram. Högerhanden når fram till stubinen, och vänstern kupar runt lågan
      const pet = sin(t * 11 + q) * 0.5 + sin(t * 17.3) * 0.5
      p[HY] = -0.112; p[HZ] = 0.015; p[HP] = 0.3; p[RP] = 0.5; p[NP] = -0.32 + sin(t * 1.3 + q) * 0.05; p[RYA] = 0.16; p[NYA] = -0.1; p[NR] = sin(t * 0.9 + q) * 0.08
      p[H] = 0.05 + pet * 0.003; p[H + 1] = 0.09 + pet * 0.004; p[H + 2] = 0.155; p[AH] = 0.9; p[V] = -0.052; p[V + 1] = 0.066; p[V + 2] = 0.142; p[AV] = 0.9
      p[FVX] = 0.062; p[FVX + 2] = TRAMP + 0.062; p[FVX + 4] = -0.06; p[FVX + 6] = TRAMP - 0.055; p[FVX + 7] = 0.72; p[KJ] = -0.16
    } else if (i === IHUKA) {
      // Hopkrupen med händerna för öronen, darrar lite, och kikar upp ibland
      const c = (t * 0.31 + q) % 1, kik = steg(0.55, 0.62, c) * steg(0.86, 0.8, c), d = sin(t * 27 + q) * 0.0016
      p[HX] = d; p[HY] = -0.118 + kik * 0.012; p[HP] = 0.26; p[RP] = 0.5 - kik * 0.14; p[NP] = 0.2 - kik * 0.5; p[HALS] = -0.012 * (1 - kik); p[AXEL] = 0.012; p[KJ] = -0.14
      for (let k = 0; k < 2; k++) { const s = k ? -1 : 1, h = V + k * 3, o = FVX + k * 4; p[h] = s * 0.012 + d; p[h + 1] = 0.108 + d; p[h + 2] = 0.026; p[AV + k] = 1.7; p[o] = s * 0.052; p[o + 2] = TRAMP - 0.012; p[o + 3] = 0.42 }
      if (this.lykta) { p[NR] = 0.16; p[RR] = 0.06 } // den som bär lyktan trycker andra örat mot axeln
    } else if (i === IJUBLA) {
      const g = sin(t * 11 + q * 2)
      p[RP] = -0.1; p[NP] = -0.2; p[NR] = sin(t * 3.1 + q) * 0.12; p[RYA] = sin(t * 5.2 + q) * 0.12
      for (let k = 0; k < 2; k++) { const s = k ? -1 : 1, h = V + k * 3; p[h] = s * (0.122 + 0.016 * g * s); p[h + 1] = 0.176 - 0.012 * abs(g); p[h + 2] = 0.012 + 0.014 * g; p[AV + k] = 1.3 }
      p[LYFT] = 1.6
    } else {
      // Som en blöt hund: skakar hela sig, vilar, och borstar av axeln
      const c = (t * 0.62 + q) % 1, st = steg(0, 0.07, c) * steg(0.62, 0.5, c), w = t * 33, bo = steg(0.64, 0.7, c) * steg(1, 0.94, c), b = sin(t * 15)
      this.skakar = st
      p[HY] = -0.045 * st - 0.012; p[HP] = 0.14 * st; p[RP] = 0.2 * st + 0.04; p[HYA] = 0.2 * st * sin(w); p[RYA] = -0.12 * st * sin(w + 0.5) + 0.25 * bo; p[NYA] = 0.42 * st * sin(w + 1.1) + 0.55 * bo; p[NR] = 0.2 * st * sin(w + 0.8); p[NP] = 0.16 * st + 0.2 * bo
      for (let k = 0; k < 2; k++) { const s = k ? -1 : 1, h = V + k * 3, o = FVX + k * 4; p[h] = s * (0.05 + 0.06 * st) + 0.02 * st * sin(w); p[h + 1] = -0.166 + 0.062 * st; p[h + 2] = 0.03 + 0.03 * st * sin(w + k * PI); p[AV + k] = 1.2; p[o] = s * 0.066 }
      p[H] = bland(p[H], 0.142, bo); p[H + 1] = bland(p[H + 1], 0.02 + 0.025 * b, bo); p[H + 2] = bland(p[H + 2], 0.09 + 0.01 * b, bo)
    }
  }
  /** Gående, springande eller smygande, i den fas benen är i. */
  #gang(i: number, p: Float64Array, t: number) {
    const u = this.#u, sp = i === ISPRING ? 1 : 0, sm = i === ISMYG ? 1 : 0, v = this.fart / this.s, { b, hel } = takten(i, v), a = min(1, v * (sp ? 0.55 : 1.6)), c = cos(TVA * (u - b / 2)), s = sin(TVA * (u - b / 2))
    for (let k = 0; k < 2; k++) {
      const o = FVX + k * 4, y = k ? -1 : 1
      steget((u + k * 0.5) % 1, b, hel, sp ? 0.075 + a * 0.03 : sm ? 0.075 : 0.026, sp ? 1.25 : sm ? 0.75 : 0.6, o, p)
      p[o] = y * (sp ? 0.032 : 0.042); p[o + 1] *= a; p[o + 3] = p[o + 3] * a + sm * 0.42; p[o + 2] = p[o + 2] * min(1, v * 6) + TRAMP * (sp ? 0.6 : 1)
    }
    // Kroppen guppar två gånger per cykel: i språnget lägst över den fot som bär, i gången högst
    const gupp = cos(2 * TVA * (u - b / 2))
    p[HX] = (sp ? 0.006 : 0.013) * c * a; p[HY] = sp ? -0.016 - gupp * 0.013 * a : sm ? -0.052 + gupp * 0.005 * a : -0.008 + gupp * 0.0055 * a; p[HR] = 0.05 * c * a; p[HYA] = (sp ? 0.26 : 0.14) * s * -a
    p[HP] = sp ? 0.2 * a : 0; p[RP] = sp ? 0.17 * a + gupp * 0.05 : sm ? 0.46 : 0.05; p[RYA] = (sp ? -0.5 : -0.24) * s * -a; p[RR] = -0.05 * c * a; p[NYA] = (sp ? 0.24 : 0.1) * s * -a; p[NP] = sp ? -0.27 * a - gupp * 0.05 : sm ? -0.34 : 0; p[NR] = 0.04 * c * a
    for (let k = 0; k < 2; k++) {
      const y = k ? -1 : 1, h = V + k * 3, g = (k ? 1 : -1) * cos(TVA * u - 0.35)
      if (sp) { p[h] = y * (0.03 - 0.04 * max(0, g)); p[h + 1] = -0.095 + 0.095 * max(0, g) - 0.01 * max(0, -g); p[h + 2] = 0.03 + g * 0.125; p[AV + k] = 1 }
      else if (sm) { p[h] = y * -0.028; p[h + 1] = -0.05 + 0.016 * sin(TVA * u + k * PI) * a; p[h + 2] = 0.118; p[AV + k] = 1.2 }
      else { p[h] = y * 0.045; p[h + 1] = -0.166; p[h + 2] = 0.016 + g * 0.062 * a; p[AV + k] = 0.6 }
    }
    if (sm) { p[NYA] += sin(t * 0.9 + this.#fas) * 0.42; p[NP] += sin(t * 1.7) * 0.03 }
  }

  rakna(dt: number, t: number) {
    const w = this.#w, p = this.#p, s = this.s, k = this.#sk, S = this.sort, ny = this.#ny, forr = this.fart
    const hg = this.#hang, syaw = sin(hg ? hg.yaw : this.yaw), cyaw = cos(hg ? hg.yaw : this.yaw)
    if (ny) { this.fart = this.#malfart; w.fill(0); this.#tofs.borja(); this.#dingel.borja(); this.#flat.borja() }
    this.fart = mot(this.fart, this.#malfart, 11, dt)
    this.#acc = ny ? 0 : mot(this.#acc, max(-6, min(6, (this.fart - forr) / max(dt, 0.004))), 9, dt)
    const v = this.fart / s, rorsig = abs(this.fart) > 0.04
    // Vad regin kallar det och hur fort det går bestämmer ihop: ingen glider fram stående
    let vill = this.#hall
    if (rorsig && vill !== ISMYG) vill = v > 1.5 || (vill === ISPRING && v > 0.7) ? ISPRING : IGA
    else if (!rorsig && (vill === IGA || vill === ISPRING)) vill = 0
    // Från hoppet till landningen är det bara fönstret som gäller
    if (hg?.uppe) { w.fill(0); w[IHANG] = 1 }
    let summa = 0
    for (let i = 0; i < NL; i++) { w[i] = ny ? (i === vill ? 1 : 0) : mot(w[i], i === vill ? 1 : 0, i === ISPRING || i === IGA ? 9 : 6.5, dt); if (w[i] < 0.004) w[i] = 0; summa += w[i] }
    p.fill(0)
    // Benens takt: hela cykler per sekund, så att den fot som bär ligger still mot marken
    const gw = w[IGA] + w[ISPRING] + w[ISMYG], hel = gw > 0.01 ? (w[IGA] * takten(IGA, v).hel + w[ISPRING] * takten(ISPRING, v).hel + w[ISMYG] * takten(ISMYG, v).hel) / gw : 1, forrU = this.#u
    const takt = abs(v) / hel + (rorsig ? 0 : min(1.6, abs(this.#svang) * 0.8) * (w[0] + w[ISPANA]))
    this.#u = (this.#u + takt * dt * (v < 0 ? -1 : 1) + 1) % 1
    for (let i = 0; i < NL; i++) if (w[i]) { this.#hallning(i, tmp, t, dt); const a = w[i] / summa; for (let j = 0; j < ANTAL; j++) p[j] += tmp[j] * a }
    this.#hangde = !!hg
    if (!w[ISKAKA]) this.skakar = 0
    const wh = w[IHANG] / summa
    // Det den bär håller den framför sig, eller över axeln när det går undan. Då får kikaren vänta
    const barv = (this.#barv = ny ? (this.#bar ? 1 : 0) : mot(this.#barv, this.#bar && !w[ITAND] ? 1 : 0, 9, dt))
    if (barv > 0.01) {
      const j = w[ISPRING] / summa, sm = this.#bar === 2 ? 1 : 0
      p[H] = bland(p[H], 0.012, barv); p[H + 1] = bland(p[H + 1], bland(-0.045 - 0.02 * sm, -0.02, j) + sin(TVA * 2 * this.#u) * 0.006 * j, barv); p[H + 2] = bland(p[H + 2], 0.118, barv); p[AH] = bland(p[AH], 1, barv); p[KIKV] *= 1 - barv; p[PENV] *= 1 - barv
    }
    // Vänder den sig på stället trampar den runt
    const vander = rorsig || wh > 0.5 ? 0 : min(1, abs(this.#svang) * 1.2)
    if (vander > 0.05) for (let j = 0; j < 2; j++) p[FVX + j * 4 + 1] += max(0, sin(TVA * (this.#u + j * 0.5))) * 0.03 * vander
    const bara = w[ISPRING] / summa, bar = this.lykta ? 1 : 0
    for (let j = 0; j < 2; j++) { this.ned[j] = rorsig && (this.#u + j * 0.5) % 1 < (forrU + j * 0.5) % 1 && !ny ? (bara > 0.5 ? 1 : 0.4) : 0 }
    if (bar) { // Lyktarmen hålls ut från kroppen, och lite högre när det går fort
      const a = (1 - p[BOKV]) * (1 - wh) * (1 - w[IJUBLA] / summa)
      p[V] = bland(p[V], 0.075, 0.85 * a); p[V + 1] = bland(p[V + 1], -0.105 + bara * 0.03 + p[LYFT] * 0.1, 0.85 * a); p[V + 2] = bland(p[V + 2], 0.095, 0.75 * a)
    }
    // Fönstret sitter för högt: hukar sig, hoppar och tar emot med knäna
    let luft = 0
    const hop = this.#hopp * (w[ISPANA] / summa)
    if (hop > 0.02) {
      const T = Math.sqrt((8 * hop) / 9.81), per = 2.9 + (this.#fas % 1.3), a = ((t + this.#fas * 2.1) % per) - 1, u = max(0, min(1, a / T)), uppe = sin(PI * u)
      luft = 4 * hop * u * (1 - u)
      const huk = steg(-0.3, -0.07, a) * steg(0.03, -0.05, a) + 0.8 * steg(T - 0.01, T + 0.08, a) * steg(T + 0.42, T + 0.1, a)
      p[HY] -= 0.062 * huk; p[HP] += 0.12 * huk; p[RP] += 0.3 * huk - 0.06 * uppe; p[NP] -= 0.3 * huk
      for (let j = 0; j < 2; j++) { const o = FVX + j * 4; p[o + 1] += 0.03 * uppe * (j ? 1 : 0.5); p[o + 3] = bland(p[o + 3] * (1 - huk), 0.95, uppe) }
      if (!this.sort.kikare) { p[H] += 0.02 * uppe; p[H + 1] = bland(p[H + 1], 0.03, uppe); p[V + 1] = bland(p[V + 1] - 0.03 * huk, 0.03, uppe); p[V] += 0.03 * uppe }
    }
    // Jublar: hopp på hopp, med en liten tvekan emellan
    const ju = w[IJUBLA] / summa
    if (ju > 0.3 && !rorsig) {
      const h = 0.1 + 0.05 * sin(this.#fas * 3.7), T = Math.sqrt((8 * h) / 9.81), per = T + 0.24 + (this.#fas % 0.12), a = ((t + this.#fas) % per) - 0.12, u = max(0, min(1, a / T)), uppe = sin(PI * u), huk = 1 - steg(0, 0.09, min(abs(a), abs(a - T))) * (a > 0 && a < T ? 1 : 0.5)
      luft = 4 * h * u * (1 - u) * ju
      p[HY] -= 0.05 * huk * ju * (1 - uppe); p[RP] += 0.16 * huk * ju * (1 - uppe)
      for (let j = 0; j < 2; j++) { const o = FVX + j * 4; p[o + 1] += 0.055 * uppe * (j ? 1 : 0.6) * ju; p[o + 2] -= 0.03 * uppe * (j ? 1 : 0.2) * ju; p[o + 3] = bland(p[o + 3], 0.95, uppe * ju); p[V + j * 3 + 1] -= 0.05 * huk * (1 - uppe) * ju }
    }
    const hoppade = this.#uppe
    this.#uppe = luft
    // I fönstret är det roten som flyger: in mot väggen och upp
    const golv = this.y + luft + (hg ? hg.y : 0), rx = this.x + (hg ? syaw * hg.f : 0), rz = this.z + (hg ? cyaw * hg.f : 0), gr = hg ? hg.grepp : 0, bars = hg ? hg.bar : 0, gl = hg && bar ? hg.lyktgrepp : 0, K = this.kant, nere = (this.nere = !!hg && bar > 0 && hg.nere)
    this.mx = rx; this.mz = rz; this.luft = golv - this.y
    // Bara när det händer just nu: en som varit utom synhåll ska inte ta igen gamla snöpuffar
    this.tag = hg && !ny && hg.tag !== this.#tag && hg.fas === HANGER && hg.t < 0.2 ? 1 : 0; this.duns = hg && !ny && hg.duns !== this.#duns && hg.fas === LANDAR && hg.t < 0.2 ? 1 : ju > 0.3 && !ny && hoppade > 0 && !luft ? 0.4 : 0
    if (hg) {
      this.#tag = hg.tag; this.#duns = hg.duns
      for (let j = 0; j < 2; j++) { const a = (j ? -1 : 1) * 0.087 * s, d = hg.vagg - hg.handD; K[j * 3] = this.x + syaw * d + cyaw * a; K[j * 3 + 1] = this.y + hg.handY; K[j * 3 + 2] = this.z + cyaw * d - syaw * a }
      LP[0] = this.x + (cyaw * LYKTPLATS[0] + syaw * LYKTPLATS[1]) * s; LP[1] = this.y + LYKTPLATS[2] * s; LP[2] = this.z + (cyaw * LYKTPLATS[1] - syaw * LYKTPLATS[0]) * s
    }
    const b = this.#blickN
    b[0] = mot(b[0], max(-1.5, min(1.5, this.#blick[0])), 5.5, dt); b[1] = mot(b[1], max(-0.8, min(1.1, this.#blick[1])), 5.5, dt)
    const skriver = (w[5] + w[ITAND] * 0.9 + w[ISKAKA] * 0.8) / summa, tander = this.#hand ? w[ITAND] / summa : 0, blick = (1 - skriver * 0.75) * (1 - wh), lut = max(-0.32, min(0.32, this.#svang * this.fart * 0.075))

    // Håller den i något som inte rör sig flyttas kroppen så att armarna räcker, aldrig vantarna
    for (let n = 0, ox = 0, oy = 0, oz = 0; ; n++) {
      k.rot(HOFT, rx + (cos(this.yaw) * p[HX] + sin(this.yaw) * p[HZ]) * s + ox, golv + (LED[HOFT][1] + p[HY]) * s + oy, rz + (cos(this.yaw) * p[HZ] - sin(this.yaw) * p[HX]) * s + oz, this.yaw + p[HYA], p[HP] + max(-0.2, min(0.25, this.#acc * 0.045)), p[HR] - lut, s)
      k.hang(BROST, HOFT, p[RP], p[RYA] + b[0] * 0.28 * blick + this.#svang * 0.05 * (1 - wh), p[RR] - lut * 0.3, S.bred, 1 + p[HY] * 0.1, S.bred)
      if (n > 2 || (!bars && gl < 0.5)) break
      let mest = 1e-4
      for (let j = 0; j < 2; j++) {
        const a = OARM + j * 2, g = j || !gl ? bars : gl * 2 - 1, q = gl > gr ? LP : K, i = q === K ? j * 3 : 0
        if (g <= 0) continue
        k.punkt(BROST, LED[a][0], LED[a][1] - LED[BROST][1] + p[AXEL], 0, pt)
        const x = q[i] - pt[0], y = q[i + 1] - pt[1], z = q[i + 2] - pt[2], l = hypot(x, y, z), over = (l - 0.1915 * s) * g
        if (over > mest) { mest = over; rk[0] = (x / l) * over; rk[1] = (y / l) * over; rk[2] = (z / l) * over }
      }
      if (mest <= 1e-4) break
      ox += rk[0]; oy += rk[1]; oz += rk[2]
    }
    k.punkt(HOFT, 0, 0, 0, pt); this.huk = steg(0.012, 0.045, golv + LED[HOFT][1] * s - pt[1])
    k.hang(HUVUD, BROST, p[NP] - b[1] * blick, p[NYA] + b[0] * 0.66 * blick, p[NR] + lut * 0.6, 1 / S.bred, 1, 1 / S.bred, 0, 0, p[HALS])

    // Luvan släpar efter huvudet
    k.punkt(HUVUD, TOFS[0] - LED[HUVUD][0], TOFS[1] - LED[HUVUD][1], TOFS[2] - LED[HUVUD][2], pt)
    const T = this.#tofs
    T.folj(pt[0], pt[1], pt[2], dt, 0.13 * s)
    k.tillbaka(HUVUD, T.p[0] - pt[0], T.p[1] - pt[1], T.p[2] - pt[2], rk)
    for (let j = 0; j < 2; j++) {
      const led = j ? TOPP : LUVA, x = TOFS[0] - LED[led][0], y = TOFS[1] - LED[led][1], z = TOFS[2] - LED[led][2], q = (j ? 0.62 : 0.45) / (x * x + y * y + z * z)
      k.hang(led, j ? LUVA : HUVUD, (y * rk[2] - z * rk[1]) * q, (z * rk[0] - x * rk[2]) * q, (x * rk[1] - y * rk[0]) * q)
    }
    k.hang(SKAGG, HUVUD, max(-0.35, min(0.5 + p[HALS] * 14, rk[1] * 1.6 - p[NP] * 0.35 + p[HALS] * 14)), 0, rk[0] * 1.2, S.skagg || 0.0001, (S.skagg || 0.0001) * (1 - p[SKAGGET]))
    // Flätorna svänger som en pendel under öronen
    k.punkt(HUVUD, 0, -0.03, 0.02, pt); const F = this.#flat
    F.folj(pt[0], pt[1], pt[2], dt, 0.09 * s)
    k.tillbaka(HUVUD, F.p[0] - pt[0], F.p[1] - pt[1], F.p[2] - pt[2], rk)
    k.hang(FLATOR, HUVUD, max(-0.9, min(0.9, -rk[2] * 8 + p[NP] * -0.6)), 0, rk[0] * 6, S.flator || 0.0001)
    // Blinkningen
    this.#blink -= dt
    if (this.#blink < -0.13) this.#blink = 1.4 + ((sin(t * 91.7 + this.#fas) + 1) * 2.2)
    const lock = this.#blink < 0 ? 0.1 + 0.9 * abs(1 + this.#blink / 0.065) : 1
    k.hang(OGON, HUVUD, 0, 0, 0, 1, max(0.1, min(1, lock)) * (1 - p[KIKV] * 0.2), 1, b[0] * 0.004, b[1] * 0.004, 0)
    // Kjolen: vaggar med höften och slår bakåt i språnget
    k.hang(KJOL, HOFT, -p[HP] * 0.8 + bara * (0.1 + 0.09 * sin(2 * TVA * this.#u)) + p[HY] * -0.5 + p[KJ], 0, sin(TVA * this.#u) * 0.07 * min(1, v) * (rorsig ? 1 : 0), S.bred * (1 + bara * 0.05), 1 - 0.45 * (w[7] / summa) - 0.2 * bara, S.bred * (1 + bara * 0.2 + 0.2 * (w[ISMYG] / summa)))

    // Armar och ben: axeln och höften ger platsen, handen och foten målet
    for (let j = 0; j < 2; j++) {
      const y = j ? -1 : 1, a = OARM + j * 2, h = V + j * 3, ax = LED[a][0], ay = LED[a][1] - LED[BROST][1]
      k.punkt(BROST, ax, ay + p[AXEL], 0, pt); k.punkt(BROST, ax + p[h] / S.bred, ay + p[h + 1], p[h + 2] / S.bred, pt, 3)
      if (gr) for (let n = 0; n < 3; n++) pt[3 + n] = bland(pt[3 + n], K[j * 3 + n], gr)
      if (gl && !j) for (let n = 0; n < 3; n++) pt[3 + n] = bland(pt[3 + n], LP[n], gl)
      if (tander && j) for (let n = 0; n < 3; n++) pt[3 + n] = bland(pt[3 + n], this.#hand![n], tander * 0.94)
      k.riktning(BROST, y * 0.55 * p[AV + j], -0.62, -0.62, rk)
      k.boj(a, a + 1, pt, 0, pt[3], pt[4], pt[5], rk[0], rk[1], rk[2], OL * s, UL * s, s, -1, hand, j * 3)
      const l = LAR + j * 3, o = FVX + j * 4, lx = LED[l][0], pit = p[o + 3], ca = cos(pit), sa = sin(pit), cy = cos(this.yaw), sy = sin(this.yaw)
      // p pekar ut trampdynan: ankeln vrids upp kring den när hälen lyfter
      const fx = p[o], fz = p[o + 2] - TRAMP * ca + ANKEL * sa, fy = p[o + 1] + ANKEL * ca + TRAMP * max(0, sa) + 0.002
      k.punkt(HOFT, lx, 0, 0, pt)
      k.boj(l, l + 1, pt, 0, rx + (cy * fx + sy * fz) * s, golv + fy * s, rz + (cy * fz - sy * fx) * s, sy + cy * y * 0.22, 0.12, cy - sy * y * 0.22, LL * s, SL * s, s, 1, fot, j * 3)
      const ut = y * 0.16, fram = hypot(sy, cy)
      k.lem(l + 2, fot[j * 3], fot[j * 3 + 1], fot[j * 3 + 2], -sy * sa / fram, -ca, -cy * sa / fram, (sy + cy * ut) * ca, -sa, (cy - sy * ut) * ca, s)
      this.fotplats[j * 3] = this.x + (cy * p[o] + sy * p[o + 2]) * s; this.fotplats[j * 3 + 1] = this.y; this.fotplats[j * 3 + 2] = this.z + (cy * p[o + 2] - sy * p[o]) * s
    }
    const G = this.grepp
    G[0] = hand[3]; G[1] = hand[4]; G[2] = hand[5]; G[3] = this.yaw; G[4] = bara
    // Lyktan dinglar i handen
    const L = this.lampa, hv = hand
    if (nere) {
      // Den står på snön bredvid medan båda händerna behövs
      this.#dingel.borja()
      k.lem(LYKTA, LP[0], LP[1], LP[2], 0, -1, 0, syaw, 0, cyaw, s)
      this.#glans = mot(this.#glans, 0.86 + 0.16 * sin(t * 13.1 + this.#fas) * sin(t * 7.7) + 0.08 * sin(t * 31), 14, dt)
      L[0] = LP[0]; L[1] = LP[1] - 0.08 * s; L[2] = LP[2]; L[3] = this.#glans
    } else if (bar) {
      const D = this.#dingel, l = 0.08 * s
      D.folj(hv[0], hv[1] - l, hv[2], dt, l * 0.8)
      const dx = D.p[0] - hv[0], dy = min(-0.3 * l, D.p[1] - hv[1]), dz = D.p[2] - hv[2]
      k.lem(LYKTA, hv[0], hv[1], hv[2], dx, dy, dz, sin(this.yaw), 0, cos(this.yaw), s)
      const q = 1 / hypot(dx, dy, dz)
      this.#glans = mot(this.#glans, 0.86 + 0.16 * sin(t * 13.1 + this.#fas) * sin(t * 7.7) + 0.08 * sin(t * 31), 14, dt)
      L[0] = hv[0] + dx * q * l; L[1] = hv[1] + dy * q * l; L[2] = hv[2] + dz * q * l; L[3] = this.#glans
    } else { k.lem(LYKTA, hv[0], hv[1], hv[2], 0, -1, 0, 0, 0, 1, 0.0001); L[3] = 0 }
    // Boken i vänster hand, vänd upp mot ansiktet. Pennan i höger, med spetsen på sidan.
    const bv = p[BOKV] > 0.02 ? p[BOKV] : 0.0001
    k.punkt(BROST, 0.012, 0.074, 0.135, pt); k.riktning(BROST, 0, -0.88, 0.47, rk)
    k.riktning(BROST, 0, 0.47, 0.88, pt, 3)
    k.lem(BOK, bland(hv[0], pt[0], 0.75), bland(hv[1], pt[1], 0.75) + 0.018 * s, bland(hv[2], pt[2], 0.75), rk[0], rk[1], rk[2], pt[3], pt[4], pt[5], s * bv)
    k.riktning(BROST, 0.42, -0.86, 0.12, rk)
    { const pv = p[PENV] > 0.02 ? p[PENV] : 0.0001, q = (0.034 * s) / (hypot(rk[0], rk[1], rk[2]) || 1); k.lem(PENNA, hand[3] + rk[0] * q, hand[4] + rk[1] * q, hand[5] + rk[2] * q, rk[0], rk[1], rk[2], sin(this.yaw), 0, cos(this.yaw), s * pv) }
    // Kikaren sitter vid höger öga och följer huvudet
    const kv = p[KIKV] > 0.02 ? p[KIKV] : 0.0001
    k.punkt(HUVUD, -0.03, LED[OGON][1] - LED[HUVUD][1], 0.083, pt); k.riktning(HUVUD, 0, -1, 0, rk); k.riktning(HUVUD, 0.05, 0, 1, pt, 3)
    k.lem(KIKARE, bland(hand[3], pt[0], steg(0.4, 0.9, kv)), bland(hand[4], pt[1], steg(0.4, 0.9, kv)), bland(hand[5], pt[2], steg(0.4, 0.9, kv)), rk[0], rk[1], rk[2], pt[3], pt[4], pt[5], s * kv)
    // Ljuset inifrån rummet, när ansiktet är framme vid rutan. Släpper den taget slocknar det fort, annars far lampan förbi skorna på väg till lyktan
    this.#inne = hg?.fas === HANGER ? mot(this.#inne, 0.45 + 0.55 * hg.u, 5, dt) : mot(this.#inne, 0, 18, dt)
    this.#ny = false
  }
  skriv(ut: Float32Array, i: number) {
    const r = i * RADER, L = this.lampa, o = (r + LAMPA) * 4
    this.#sk.skriv(ut, r)
    ut.set(this.#palett, (r + PALETT) * 4)
    ut[o] = L[0]; ut[o + 1] = L[1]; ut[o + 2] = L[2]; ut[o + 3] = L[3] * 0.05
    if (this.#inne > 0.01) {
      // Samma lampa lyser från fönstret i stället: en halvmeter in och en bit upp
      const K = this.kant, a = this.#inne, sy = sin(this.yaw), cy = cos(this.yaw)
      ut[o] = bland(ut[o], (K[0] + K[3]) / 2 + sy * 0.42, a); ut[o + 1] = bland(ut[o + 1], K[1] + 0.34, a); ut[o + 2] = bland(ut[o + 2], (K[2] + K[5]) / 2 + cy * 0.42, a); ut[o + 3] = bland(ut[o + 3], 0.17, a)
    }
    const G = this.glod
    if (G[3] > 0.001) { const a = G[3] / (G[3] + ut[o + 3] * 0.35), l = ut[o + 3]; for (let n = 0; n < 3; n++) ut[o + n] = bland(ut[o + n], G[n], l ? a : 1); ut[o + 3] = bland(l, G[3], a) }
    const q = (r + REGLAGE) * 4
    ut[q] = 0; ut[q + 1] = 0.34 + this.sno * 0.66; ut[q + 2] = 0.05; ut[q + 3] = this.sno * 0.7
  }
}

/** Stegcykelns längd i meter (i nissens mått) och hur stor del av den en fot står på marken. */
const UT = { b: 0, hel: 0 }
function takten(i: number, v: number) {
  v = abs(v)
  if (i === ISPRING) { UT.hel = 0.42 + 0.17 * min(4, v); UT.b = min(0.4, 0.2 / UT.hel) } else if (i === ISMYG) { UT.hel = 0.26 + 0.12 * min(1.2, v); UT.b = 0.66 } else { UT.hel = 0.25 + 0.17 * min(1.6, v); UT.b = min(0.62, 0.22 / UT.hel) }
  return UT
}
const nyPalett = (s: Sort) => { const f = new Float32Array(24); s.palett.forEach((h, i) => { const y = yta(h).f; f.set([y[0], y[1], y[2], 0], i * 4) }); return f }
