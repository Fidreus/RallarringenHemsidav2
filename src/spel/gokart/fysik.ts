/**
 * Gokartens fysik. Ren räkning i fasta steg (STEG), inget Three.js, ingen DOM, ingen slump: samma indata ger samma resultat.
 *
 *   const fysik = skapaFysik(bana, { arstid, hjalpratt })
 *   const karts = [nyKart(0, 'rav', true, bana.start[0]), ...]          kart.id = plats i listan
 *   fysik.steg(karts, styrningar, handelser)                            en gång per STEG. Saknad styrning = rullar fritt
 *
 * Fysiken äger: läge, fart, hjul, luft, nick, krang, underlag, sladd, gnista, sug, s, sida, felhall, och räknar ner turbo, snurr,
 * fika, vast och fred. Loppet och sakerna äger resten (varv, strack, plats, sak, lottar ...) och får när som helst
 * sätta k.turbo, k.snurr, k.fika, k.vast och k.fred, helst genom turbo() och snurra() så att det blir en händelse.
 * Flytta aldrig en kart genom att skriva i k.x och k.z: fysiken tror då att den åkt igenom en vägg. Använd placera().
 * Nytt lopp = ny skapaFysik, för den minns varje kart mellan stegen.
 *
 * Känslan i korthet: farten är trög, nosen är kvick. Ratten vrider nosen, däcken drar sedan farten dit nosen pekar.
 * Hur fort de gör det är greppet. En sladd är samma sak med släppta däck, skarpare nos och nästan ingen fartförlust.
 */
import type { Lage } from '../../varld/typer'
import {
  FORARE, STEG, TOPPFART, type Bana, type ForarId, type Handelse, type Kart, type Losdel, type LosdelLage, type Narmast, type SiggeLage, type Stolpe, type Styrning, type Underlag, type Vagg
} from './typer'
import { bit, hoppVid, olikaPlan, skilda } from './vaning'

// --- Talen -----------------------------------------------------------------------------------------

/** Sidokraft innan karten går rakt fram, m/s². 1,2 g är mer än en riktig gokart, men då går norra hörnen nästan för fullt och hårnålen i halva farten. */
export const GREPP = 12
/** Gasens dragkraft från stillastående, m/s². 0 till 90 % av toppfarten på 2,6 s: en krock ska inte kosta ett halvt varv. */
export const DRAG = 8
/** Bromsen är nästan dubbelt så stark som gasen, så att sen inbromsning känns modig men går. */
export const BROMS = 18
/** Sladden svänger i sig själv som fullt rattutslag. Ratten in i kurvan ger två tredjedelar till men kostar lite fart, ratten ut går nästan rakt fram. */
const SLADD_IN = 0.65, SLADD_UT = 0.65, SLADDFORLUST = 0.14
const RULLA = 2.4 //          m/s² när gasen släpps. Lågt: man får lyfta lite i en kurva utan att tappa allt
const BACKFART = 5
const RMIN = 2.5 //           minsta svängradie i låg fart, så att man vänder på gatan (6,5 m) i ett drag
const HJUL_UT = 6 //          hjulens mjukning, utslag per sekund. Ett kort tryck på tangenten blir en liten rättelse, 0,17 s ger fullt
const HJUL_IN = 10 //         tillbaka mot mitten och över går fortare, annars känns den seg att rätta upp
const GIRSVAR = 16 //         hur fort nosen svarar på hjulen (1/s)
const GLID = 9 //             hur fort sidofarten dör på torr asfalt (1/s). 7 graders avdrift i full sväng, precis så att det syns
const GLID_SLADD = 3.3 //     samma i en sladd: 20-30 graders vinkel
const SPARAD = 0.5 //         andel av den bortslitna sidofarten som blir fart framåt
const SPARAD_SLADD = 0.94 //  i en sladd behålls nästan allt. Därför lönar den sig
const SVANGFORLUST = 0.3 //    toppfarten sjunker så mycket med fullt rattutslag. Full gas går runt hårnålen, men sakta
export const SLADDFART = 6 // lägsta fart för sladd
/** Sekunder sladd till blå och orange gnistor, och turbon de ger. */
export const GNISTTID = [0.7, 1.5] as const
export const GNISTTURBO = [0.4, 0.9] as const
/** Turbo: så mycket högre toppfart, och så hårt den trycker på. Varje sekund turbo är värd cirka 4 m. */
export const TURBOFART = 1.32
const TURBODRAG = 22
const PLATTURBO = 0.75
const TRICKTURBO = 0.6 //     sladdknappen i luften efter en ramp ger en liten turbo vid landningen
export const TYNGDKRAFT = 17 //      lite mer än på riktigt, annars svävar karten
const HOPP = 2.5 //           m/s uppåt, 0,3 s i luften och två decimeter högt: man ser det men hinner inte tappa kontrollen
/** Två cirklar, en över varje axel, räcker som form: rund nos glider av kanter. */
export const AXEL = 0.42
export const KROPP = 0.56
/** Så mycket plats i höjdled tar en kart: under tunnelns tak, och under det som hör till vägen ovanpå. */
export const HOG = 1.35
const SKJUTSTAK = 7.6 //     m/s uppåt som mest från en stor ramp: med turbo flyger man längre, inte högre
const VOLT = 1 //            sekunder snurr för den som landar i halmbalarna efter den stora rampen
const RAMPKANT = 0.5 //       så nära rampens sida kommer kartens mitt
const HJALPMINST = 0.6 //     så mycket av ratten har hjälpratten alltid, så fort som den låter det gå (m/s)
const HJALPFART = 10.5
const KILAD = 0.35 //         sekunder stilla mot en vägg med gasen nere, sedan vrider sig karten loss
const SUGTID = 1 //           sekunder bakom någon innan suget ger en liten turbo
/** Sigge: så nära honom kommer axlarnas mitt aldrig, i luften inte heller. Kroppen är då minst sju decimeter bort. */
export const SIGGER = 1.3
/** Den som är på väg rakt på (inom så många meter från mitt på) i fart bromsar av sig själv och sladdar ett varv runt honom. Det kostar ungefär en sekund. */
const VAJ = 1, VAJMINST = 6, VAJFART = 5.2, VAJBROMS = 42, VAJTID = 0.95, VAJRADIE = 1.95
/** Så nära ska axeln komma, och så fort ska det gå, för att det ska vara tätt förbi. Turbon man får för det. */
const SPINNER = 1.8, SPINNFART = 8, SPINNTURBO = 0.6

interface Yta { grepp: number; topp: number; drag: number }
/** Sidan om asfalten ska kosta, men aldrig stoppa. Turbo tar bort två tredjedelar av bromsningen. */
const YTOR: Record<Lage, Record<Underlag, Yta>> = {
  dag: {
    asfalt: { grepp: 1, topp: 1, drag: 1 }, sten: { grepp: 0.95, topp: 0.96, drag: 0.95 }, grus: { grepp: 0.62, topp: 0.72, drag: 0.7 },
    gras: { grepp: 0.66, topp: 0.6, drag: 0.65 }, rabatt: { grepp: 0.55, topp: 0.45, drag: 0.55 }
  },
  // Packad snö: tre fjärdedelar av greppet men samma toppfart, så att sladdarna blir långa i stället för att allt blir segt
  jul: {
    asfalt: { grepp: 0.76, topp: 0.99, drag: 0.88 }, sten: { grepp: 0.74, topp: 0.95, drag: 0.86 }, grus: { grepp: 0.62, topp: 0.74, drag: 0.7 },
    gras: { grepp: 0.58, topp: 0.6, drag: 0.62 }, rabatt: { grepp: 0.5, topp: 0.47, drag: 0.55 }
  }
}
export const greppPa = (arstid: Lage, u: Underlag = 'asfalt') => YTOR[arstid][u].grepp

/** Låga saker går att hoppa över: höjden i meter. */
export const LAG: Partial<Record<Vagg['slag'], number>> = { halm: 0.6, mur: 0.4 }
/** Från rampens kant till marken: höjden efter `d` meter i farten `v`, för den som kör rakt över en stor ramp. */
export const flyghojd = (r: { hojd: number; langd: number; skjuts?: number }, v: number, d: number) => { const t = d / v; return r.hojd + Math.min(SKJUTSTAK, (v * r.hojd / r.langd) * (r.skjuts ?? 1)) * t - (TYNGDKRAFT / 2) * t * t }
/** Halva tjockleken på väggarna och hur mycket de studsar. Halm och häck äter upp smällen. */
export const TJOCK: Record<Vagg['slag'], number> = { hus: 0, hack: 0.45, mur: 0.15, staket: 0.05, halm: 0.3, racke: 0.05, grans: 0.03 }
const STUDS: Record<string, number> = { hus: 0.24, mur: 0.24, staket: 0.2, grans: 0.12, halm: 0.12, hack: 0.1, buske: 0.05, trad: 0.22, lykta: 0.25, sten: 0.22, bil: 0.2, annat: 0.2 }
/** Lösa saker: radie, hur mycket fart karten tappar, studs, hur segt de rullar. */
const LOS: Record<Losdel['slag'], { r: number; h: number; tapp: number; studs: number; rull: number; lyft: number }> = {
  kon: { r: 0.2, h: 0.2, tapp: 0.02, studs: 0.35, rull: 2.4, lyft: 3.4 },
  kartong: { r: 0.32, h: 0.25, tapp: 0.03, studs: 0.15, rull: 3.2, lyft: 2.6 },
  boll: { r: 0.24, h: 0.24, tapp: 0.005, studs: 0.68, rull: 0.35, lyft: 3.2 },
  sopkarl: { r: 0.36, h: 0.32, tapp: 0.1, studs: 0.2, rull: 2.8, lyft: 1.8 },
  snogubbe: { r: 0.5, h: 0.4, tapp: 0.08, studs: 0, rull: 4, lyft: 1.5 }
}
const LOSVILA = 12 // sekunder innan en påkörd sak står på sin plats igen

const klamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const mot = (v: number, mal: number, steg: number) => (v < mal ? Math.min(mal, v + steg) : Math.max(mal, v - steg))
/** Vinkel till -pi..pi. */
export const vinkel = (a: number) => { a %= 2 * Math.PI; return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a }
/** Hur fort karten kan svänga i en viss fart, rad/s. Låg fart: ratten begränsar. Hög fart: greppet. */
export const maxGir = (fart: number, grepp = 1) => { const v = Math.abs(fart); return v / Math.hypot(RMIN, (v * v) / (GREPP * grepp)) }

/** Rattens kurva: små utslag är finare än stora. */
const kurva = (h: number) => h * (0.62 + 0.38 * Math.abs(h))
/** Rattutslaget som ger en viss girhastighet (rad/s, positivt = höger) just nu, med eller utan sladd. För datorförare. */
export function ratt(k: Kart, gir: number, arstid: Lage): number {
  const grepp = YTOR[arstid][k.underlag].grepp * FORARE[k.forare].grepp
  let u = gir / Math.max(0.2, maxGir(Math.max(2, k.fart), k.sladd ? Math.sqrt(grepp) : grepp))
  if (k.sladd) { const v = u * k.sladd - 1; u = (k.sladd * v) / (v > 0 ? SLADD_IN : SLADD_UT) }
  u = klamp(u, -1, 1)
  return Math.sign(u) * ((-0.62 + Math.sqrt(0.3844 + 1.52 * Math.abs(u))) / 0.76)
}

/** Så långt från honom ska kartens mitt vara när man kör förbi. */
export const FORBI = 1.95
/** Smidigaste sidan att sikta på i sträckan `s` för den som är vid `k`, om man helst vill till `vill`. För hjälpratten och provens förare. */
export function runtSigge(S: Pick<SiggeLage, 's' | 'sida'>, langd: number, k: { s: number; sida: number }, s: number, vill: number) {
  const varv = (d: number) => { d %= langd; return d > langd / 2 ? d - langd : d < -langd / 2 ? d + langd : d }, kvar = varv(S.s - k.s)
  if (kvar < -1.5 || kvar > 32) return vill
  const sida = S.sida > 1.1 ? -1 : S.sida < -1.1 ? 1 : k.sida > S.sida ? 1 : -1, grans = S.sida + sida * (FORBI - Math.max(0, varv(S.s - s) - 2) * 0.18)
  return sida > 0 ? Math.max(vill, grans) : Math.min(vill, grans)
}

// --- Kartarna ----------------------------------------------------------------------------------------

export function nyKart(id: number, forare: ForarId, manniska: boolean, plats: { x: number; z: number; rikt: number; s?: number }): Kart {
  return {
    id, forare, manniska, x: plats.x, y: 0, z: plats.z, rikt: plats.rikt, vx: 0, vy: 0, vz: 0, fart: 0, hjul: 0, luft: false, nick: 0, krang: 0, underlag: 'asfalt',
    sladd: 0, sladdtid: 0, gnista: 0, turbo: 0, snurr: 0, fika: 0, vast: 0, fred: 0, sug: 0, sak: null, antal: 0, lottar: 0,
    varv: 0, s: plats.s ?? 0, sida: 0, strack: 0, plats: id + 1, varvtid: 0, bastaVarv: null, mal: null, felhall: false
  }
}
export const TOM: Styrning = { styr: 0, gas: 0, broms: 0, sladd: false, sak: false, bakat: false, tillbaka: false }

/** Det fysiken minns om en kart men som ingen annan behöver veta. */
interface Minne {
  gir: number; knapp: boolean; nar: Narmast; hopp: boolean; trick: boolean; forhand: boolean; hogt: number; over: boolean; markvy: number; lufttid: number
  snurrtid: number; snurrfran: number; krockvila: number; knuffvila: number; plattvila: number; bakvand: number; spinn: number; accel: number; x0: number; z0: number
  /** Så länge karten stått och tryckt mot en vägg, och åt vilket håll väggarna trycker tillbaka. */
  kil: number; kx: number; kz: number
  /** Snurrets hela vinkel, och åt vilket håll karten sladdar runt Sigge (0 = vanligt snurr). */
  varv: number; vaj: number
  /** Närmast honom den här gången, om den störde honom, och vilket av hans besök som redan är räknat. */
  katt: number; stord: boolean; kattbesok: number
}
const nyttMinne = (): Minne => ({
  gir: 0, knapp: false, nar: { s: 0, sida: 0, i: -1 }, hopp: false, trick: false, forhand: false, hogt: 0, over: false, markvy: 0, lufttid: 0,
  snurrtid: 0, snurrfran: 0, krockvila: 0, knuffvila: 0, plattvila: 0, bakvand: 0, spinn: 0, accel: 0, x0: NaN, z0: NaN, kil: 0, kx: 0, kz: 0,
  varv: 2 * Math.PI, vaj: 0, katt: 99, stord: false, kattbesok: 0
})
/** Lös sak i rörelse. */
interface Lost extends LosdelLage { slag: Losdel['slag']; x0: number; y0?: number; z0: number; rikt: number; vx: number; vy: number; vz: number; gx: number; gy: number; gz: number; ror: boolean; borta: number }

export interface FysikVal { arstid: Lage; hjalpratt?: boolean }
export interface Fysik {
  /** Sigge. Ingen kart kommer in i ringen runt honom, vad den än gör. */
  fredad: SiggeLage | null
  /** Koner, kartonger, bollar ... med läge just nu. */
  readonly losa: readonly LosdelLage[]
  /** Flyttar allt ett steg. Händelser läggs till sist i `ut`. */
  steg(karts: readonly Kart[], styrningar: Readonly<Record<number, Styrning | undefined>>, ut: Handelse[]): void
  /** Ger turbo i `sek` sekunder. Längsta kvarvarande gäller, de läggs inte ihop. `styrka` 0..1 följer med händelsen. */
  turbo(k: Kart, sek: number, ut?: Handelse[], styrka?: number): void
  /** Karten snurrar ett varv på `sek` sekunder och tappar det mesta av farten. Sladden går förlorad. */
  snurra(k: Kart, sek: number): void
  /** Hjulspinn efter en tjuvstart: nästan inget drag i `sek` sekunder. */
  hjulspinn(k: Kart, sek: number): void
  /** Ställer karten stilla på en plats och glömmer sladd, sug och snurr. För "tillbaka till banan". Skicka med sträckan `s`: på en bana i två våningar behövs den. */
  placera(k: Kart, x: number, z: number, rikt: number, s?: number): void
  /** Något annat än en kart (en boll, en gräsklippare) slår till de lösa sakerna med farten (vx, vz). `kart` = den som skickade den. Ger true om något träffades. */
  stot(x: number, y: number, z: number, r: number, vx: number, vz: number, kart: number, ut: Handelse[]): boolean
  /** Ställer tillbaka alla lösa saker. */
  stada(): void
}

/** Går vägen från (ax, az) till (bx, bz) tvärs genom väggen? */
export const korsar = (ax: number, az: number, bx: number, bz: number, w: Vagg) => {
  const cx = w.a[0], cz = w.a[1], dx = w.b[0], dz = w.b[1], ex = bx - ax, ez = bz - az, fx = dx - cx, fz = dz - cz
  return (ex * (cz - az) - ez * (cx - ax)) * (ex * (dz - az) - ez * (dx - ax)) < 0 && (fx * (az - cz) - fz * (ax - cx)) * (fx * (bz - cz) - fz * (bx - cx)) < 0
}

/** Är den som är på höjden `niva` helt över eller helt under? Det mesta har ingen höjd och stoppar alltid. */
const utanfor = (o: { y0?: number; y1?: number }, niva: number, hog = HOG) => (o.y1 !== undefined && niva >= o.y1) || (o.y0 !== undefined && niva + hog <= o.y0)
/** Går väggen att passera? Låga saker utan egen höjd räknas från marken man står på. */
const forbi = (w: Vagg, y: number, niva: number, hog = HOG) => { const lag = LAG[w.slag]; return lag !== undefined && w.y1 === undefined ? y > lag : utanfor(w, niva, hog) }

/** Något runt som ska hållas utanför väggar och stolpar: karten, en boll, en gräsklippare. */
export interface Kropp { x: number; z: number; vx: number; vz: number }
export interface Traff { slag: string; nx: number; nz: number; djup: number; fart: number }
const traff: Traff = { slag: '', nx: 0, nz: 0, djup: 0, fart: 0 }
/**
 * Trycker ut en cirkel ur väggar och stolpar och studsar farten. `dx`, `dz` flyttar cirkeln från kroppens mitt, `y` är höjden över marken och `niva`
 * höjden i världen, för det som hör till en annan våning.
 * Ger den hårdaste träffen, eller null. Svaret återanvänds.
 */
export function tryckUt(bana: Bana, p: Kropp, r: number, y = 0, studs = 1, dx = 0, dz = 0, niva = NaN, hog = HOG): Traff | null {
  const { vaggar, stolpar } = bana.nara(p.x + dx, p.z + dz, r + 0.6)
  traff.fart = -1
  for (let i = 0; i < vaggar.length; i++) {
    const w = vaggar[i]
    if (forbi(w, y, niva, hog)) continue
    const ax = w.a[0], az = w.a[1], ex = w.b[0] - ax, ez = w.b[1] - az, px = p.x + dx, pz = p.z + dz
    const t = klamp(((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez || 1), 0, 1), R = r + (w.tjock ?? TJOCK[w.slag])
    // Har cirkeln hamnat på andra sidan väggen sett från kroppens mitt ska den tillbaka, inte vidare ut
    if (t > 0 && t < 1 && (dx || dz)) {
      const fore = ex * (p.z - az) - ez * (p.x - ax), nu = ex * (pz - az) - ez * (px - ax)
      if (fore * nu < 0) { const l = Math.sqrt(ex * ex + ez * ez), s = Math.sign(fore), bort = Math.abs(nu) / l; if (bort < R) { ut(p, (-ez / l) * s * 0.001, (ex / l) * s * 0.001, R + bort, w.slag, studs); continue } }
    }
    ut(p, px - ax - ex * t, pz - az - ez * t, R, w.slag, studs)
  }
  for (let i = 0; i < stolpar.length; i++) { const s = stolpar[i]; if (utanfor(s, niva, hog)) continue; ut(p, p.x + dx - s.x, p.z + dz - s.z, r + s.r, s.slag, studs) }
  return traff.fart >= 0 ? traff : null
}
function ut(p: Kropp, dx: number, dz: number, r: number, slag: string, studs: number) {
  const d2 = dx * dx + dz * dz
  if (d2 >= r * r) return
  const d = Math.sqrt(d2), nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0, vn = p.vx * nx + p.vz * nz
  p.x += nx * (r - d)
  p.z += nz * (r - d)
  if (vn < 0) {
    // Normalfarten studsar lite, resten glider vidare med en liten förlust som växer med smällen
    const e = 1 + (STUDS[slag] ?? 0.2) * studs, k = 1 - Math.min(0.3, -vn * 0.022)
    p.vx = (p.vx - nx * vn) * k + nx * vn * (1 - e)
    p.vz = (p.vz - nz * vn) * k + nz * vn * (1 - e)
  }
  if (-vn > traff.fart || traff.fart < 0) { traff.slag = slag; traff.nx = nx; traff.nz = nz; traff.djup = r - d; traff.fart = Math.max(0, -vn) }
}

/** Det som kastas eller rullar studsar mjukt på en osynlig ring runt Sigge. Ger true när det studsade. */
export function studsa(S: { x: number; z: number }, p: Kropp, r: number, ring = 0.75) {
  const dx = p.x - S.x, dz = p.z - S.z, d = Math.hypot(dx, dz), R = ring + r
  if (d >= R) return false
  const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0, vn = p.vx * nx + p.vz * nz
  p.x += nx * (R - d); p.z += nz * (R - d)
  if (vn >= 0) return false
  p.vx -= 1.7 * nx * vn; p.vz -= 1.7 * nz * vn
  return true
}

export function skapaFysik(bana: Bana, val: FysikVal): Fysik {
  const ytor = YTOR[val.arstid], vinter = val.arstid === 'jul', minnen: Minne[] = [], P = { x: 0, z: 0, rikt: 0 }
  const minne = (k: Kart) => (minnen[k.id] ??= nyttMinne())
  let katt: SiggeLage | null = null
  const losa: Lost[] = bana.losa.filter((l) => !l.bara || l.bara === val.arstid).map((l) => ({
    id: l.id, slag: l.slag, x: l.x, y: 0, z: l.z, rx: 0, ry: l.rikt, rz: 0, hel: true, x0: l.x, y0: l.y, z0: l.z, rikt: l.rikt, vx: 0, vy: 0, vz: 0, gx: 0, gy: 0, gz: 0, ror: false, borta: 0
  }))

  /** Rampernas höjd i en punkt, 0 utanför. Stiger rakt från 0 i bakkant till full höjd i framkant. */
  const ramphojd = (x: number, z: number) => {
    let h = 0
    for (const r of bana.ramper) {
      const dx = x - r.x, dz = z - r.z, c = Math.cos(r.rikt), s = Math.sin(r.rikt), fram = -dx * s - dz * c, sida = dx * c - dz * s
      if (Math.abs(sida) <= r.bredd / 2 && Math.abs(fram) <= r.langd / 2) h = Math.max(h, (fram / r.langd + 0.5) * r.hojd)
    }
    return h
  }
  /** Marken under den som är på höjden `y`, med ramper. */
  const mark = (x: number, z: number, y?: number) => bana.hojd(x, z, y) + (bana.ramper.length ? ramphojd(x, z) : 0)
  /** Så mycket den stora rampen i punkten kastar upp karten, 0 om där inte finns någon. */
  const skjuts = (x: number, z: number) => {
    for (const r of bana.ramper) if (r.skjuts) {
      const dx = x - r.x, dz = z - r.z, c = Math.cos(r.rikt), s = Math.sin(r.rikt)
      if (Math.abs(dx * c - dz * s) <= r.bredd / 2 && Math.abs(-dx * s - dz * c) <= r.langd / 2) return r.skjuts
    }
    return 0
  }
  /** Farten uppåt över en kant. En stor ramp kastar upp karten mer än lutningen ger. */
  const kast = (k: Kart, vy: number) => { const m = skjuts(k.x - 2 * k.vx * STEG, k.z - 2 * k.vz * STEG); return m ? Math.min(SKJUTSTAK, vy * m) : vy }

  const turbo: Fysik['turbo'] = (k, sek, h, styrka = Math.min(1, sek / 1.2)) => {
    if (k.snurr > 0) return
    k.turbo = Math.max(k.turbo, sek)
    h?.push({ typ: 'turbo', kart: k.id, styrka })
  }
  const slappSladd = (k: Kart, h: Handelse[] | null) => {
    if (h && k.gnista) turbo(k, GNISTTURBO[k.gnista - 1], h, k.gnista / 2)
    k.sladd = 0
    k.sladdtid = 0
    k.gnista = 0
  }
  const snurra: Fysik['snurra'] = (k, sek) => {
    const m = minne(k)
    k.snurr = m.snurrtid = sek
    m.snurrfran = k.rikt
    m.varv = 2 * Math.PI
    m.vaj = 0
    k.turbo = 0
    slappSladd(k, null)
  }

  /**
   * Hjälpratten: styr mot bästa spåret framför karten när ingen rör ratten, och tar över när karten är på väg av gatan. Den hjälper till
   * lite hela tiden, även den som rattar för fullt: det är den som inte kan som behöver den. Farten hålls nere så att man hinner med,
   * så bara gasen intryckt räcker för ett helt varv men inte för att köra ifrån de andra.
   */
  const hjalp = { styr: 0, lyft: false }
  /** Är karten som räknas just nu på väg mot ett stort hopp? Då gäller full fart, och ingen kan sakta ner den med sina saker. */
  let zon = false
  function hjalpratt(k: Kart, st: Styrning, m: Minne) {
    hjalp.styr = st.styr
    hjalp.lyft = false
    const n = bana.punkter.length, p = bana.punkter[m.nar.i < 0 ? 0 : m.nar.i]
    if (k.sladd || st.broms > 0.1 || k.fart < 1 || Math.abs(k.sida) > 9 || k.felhall) return
    const fram = 3 + 0.42 * k.fart, ds = bana.langd / n, q = bana.punkter[Math.floor((k.s + fram) / ds) % n]
    bana.punkt(k.s + fram, katt ? runtSigge(katt, bana.langd, k, k.s + fram, q.spar) : q.spar, P)
    const dx = P.x - k.x, dz = P.z - k.z, d = Math.hypot(dx, dz) || 1, fel = vinkel(Math.atan2(-dx, -dz) - k.rikt)
    if (Math.abs(fel) > 2) return
    const auto = klamp((-(2 * Math.sin(fel)) / d) * k.fart / maxGir(k.fart, ytor[k.underlag].grepp) * 1.15, -1, 1)
    // Var är karten om en halv sekund?
    const om = k.sida + (k.vx * -p.tz + k.vz * p.tx) * 0.5
    const fara = klamp((Math.max(om - p.hoger, -om - p.vanster) + 1.4) / 1.4, 0, 1), ledig = 1 - klamp((Math.abs(st.styr) - 0.05) / 0.4, 0, 1)
    const del = Math.max(ledig * 0.95, fara, HJALPMINST)
    hjalp.styr = st.styr + (auto - st.styr) * del
    hjalp.lyft = k.turbo <= 0 && !zon && k.fart > Math.min(HJALPFART, q.fart * (vinter ? 0.86 : 1) + 0.8)
  }

  function stegKart(k: Kart, st: Styrning, h: Handelse[]) {
    const m = minne(k), f = FORARE[k.forare], dt = STEG
    if (m.nar.i < 0) {
      if (bana.korsar) { bana.narmast(k.x, k.z, bit(bana, k.s), m.nar); k.y = mark(k.x, k.z, bana.profil(m.nar.s)) } else { bana.narmast(k.x, k.z, undefined, m.nar); k.y = mark(k.x, k.z) }
    }
    zon = bana.hopp.length > 0 && hoppVid(bana, m.nar.s) !== null
    if (zon) k.fred = Math.max(k.fred, 0.1)
    if (k.turbo > 0) k.turbo = Math.max(0, k.turbo - dt)
    if (k.fika > 0) k.fika = Math.max(0, k.fika - dt)
    if (k.vast > 0) k.vast = Math.max(0, k.vast - dt)
    if (k.fred > 0) k.fred = Math.max(0, k.fred - dt)
    if (m.krockvila > 0) m.krockvila -= dt
    if (m.knuffvila > 0) m.knuffvila -= dt
    if (m.plattvila > 0) m.plattvila -= dt
    if (m.spinn > 0) m.spinn -= dt
    if (m.hogt > 0) m.hogt -= dt

    k.underlag = bana.underlag(k.x, k.z, k.y)
    const yta = ytor[k.underlag], snurrar = k.snurr > 0, flyger = k.luft && !m.hopp, grepp = yta.grepp * f.grepp
    if (val.hjalpratt && k.manniska) hjalpratt(k, st, m)
    else { hjalp.styr = st.styr; hjalp.lyft = false }
    const styr = snurrar ? 0 : klamp(hjalp.styr || 0, -1, 1), broms = snurrar ? 0 : klamp(st.broms || 0, 0, 1), gas = snurrar || hjalp.lyft ? 0 : klamp(st.gas || 0, 0, 1) * (broms > 0 ? 0.3 : 1)

    // Hjulen följer ratten mjukt
    k.hjul = mot(k.hjul, styr, (Math.abs(styr) < Math.abs(k.hjul) || styr * k.hjul < 0 ? HJUL_IN : HJUL_UT) * dt)
    const hjul = kurva(k.hjul)

    let fx = -Math.sin(k.rikt), fz = -Math.cos(k.rikt), F = k.vx * fx + k.vz * fz, H = k.vx * -fz + k.vz * fx

    // Hopp och sladd. Knappen ger ett litet skutt, och är den nere med ratten vriden när däcken tar i marken börjar sladden
    const knapp = st.sladd && !snurrar, tryck = knapp && !m.knapp
    m.knapp = st.sladd
    // På den stora rampen skulle ett skutt ta bort farten uppåt. Där räknas trycket som ett trick i förväg
    if (tryck && !k.luft && bana.hopp.length && skjuts(k.x, k.z)) m.forhand = true
    else if (tryck && !k.luft && F > 2) { k.luft = m.hopp = true; k.vy = HOPP; m.lufttid = 0; h.push({ typ: 'hopp', kart: k.id, styrka: 0.3 }) } else if (tryck && flyger && !m.trick && m.lufttid > 0.03) { m.trick = true; h.push({ typ: 'hopp', kart: k.id, styrka: 1 }) }
    if (k.sladd) {
      if (!knapp || F < SLADDFART * 0.7) slappSladd(k, F < SLADDFART * 0.7 ? null : h)
      else if (!k.luft) {
        k.sladdtid += dt * (k.underlag === 'asfalt' || k.underlag === 'sten' ? 1 : 0.5) * (k.forare === 'skata' ? 1.12 : 1)
        const niva = k.sladdtid >= GNISTTID[1] ? 2 : k.sladdtid >= GNISTTID[0] ? 1 : 0
        if (niva > k.gnista) { k.gnista = niva; h.push({ typ: 'gnista', kart: k.id, niva: niva as 1 | 2 }) }
      }
    } else if (knapp && !k.luft && F > SLADDFART && Math.abs(styr) > 0.25) {
      k.sladd = styr > 0 ? 1 : -1
      k.sladdtid = 0
      h.push({ typ: 'sladdstart', kart: k.id })
    }

    // Nosen
    if (snurrar) {
      if (m.snurrtid <= 0) { m.snurrtid = k.snurr; m.snurrfran = k.rikt; m.varv = 2 * Math.PI; m.vaj = 0 }
      k.snurr = Math.max(0, k.snurr - dt)
      const t = 1 - k.snurr / m.snurrtid
      k.rikt = vinkel(m.snurrfran + m.varv * (1 - (1 - t) ** 2.2))
      if (!k.snurr) m.snurrtid = 0
      m.gir = 0
    } else {
      let gir: number
      if (k.sladd) {
        // Rakt fram i en sladd svänger lagom, mot kurvan skärper och från kurvan öppnar
        const in_ = hjul * k.sladd
        gir = k.sladd * maxGir(F, Math.sqrt(grepp)) * (1 + (in_ > 0 ? SLADD_IN : SLADD_UT) * in_)
      } else gir = hjul * maxGir(F, grepp) * (F < 0 ? -1 : 1)
      if (flyger) gir = hjul * 1.5
      m.gir += (gir - m.gir) * (1 - Math.exp(-GIRSVAR * dt))
      k.rikt = vinkel(k.rikt - m.gir * dt)
    }

    // Däcken drar farten dit nosen pekar. En del av det som slits bort sidled blir fart framåt
    fx = -Math.sin(k.rikt); fz = -Math.cos(k.rikt)
    F = k.vx * fx + k.vz * fz; H = k.vx * -fz + k.vz * fx
    const F0 = F
    if (snurrar && m.vaj && katt) runt(k, m, katt)
    else if (snurrar) { const d = Math.exp(-1.9 * dt); k.vx *= d; k.vz *= d } else if (flyger) {
      // I luften går det att sikta lite, inte mer
      const a = -m.gir * 0.35 * dt, c = Math.cos(a), s = Math.sin(a), vx = k.vx * c + k.vz * s
      k.vz = -k.vx * s + k.vz * c
      k.vx = vx
    } else {
      const g = (k.sladd ? GLID_SLADD * Math.sqrt(grepp) : GLID * grepp) * (m.hopp && k.luft ? 0.5 : 1), H1 = H * Math.exp(-g * dt)
      const fore = Math.hypot(F, H), efter = Math.hypot(F, H1)
      if (Math.abs(F) > 1) F += Math.sign(F) * (fore - efter) * (k.sladd ? SPARAD_SLADD : SPARAD)
      H = H1

      const boost = k.turbo > 0, yt = boost ? 1 - (1 - yta.topp) * 0.35 : yta.topp
      const topp = TOPPFART * f.topp * yt * (boost ? TURBOFART : 1) * (k.fika > 0 && !zon ? 0.5 : 1) * (1 + 0.035 * Math.min(1, k.sug)) * (k.sladd ? 1 - SLADDFORLUST * Math.max(0, hjul * k.sladd) : 1 - SVANGFORLUST * hjul * hjul)
      if (broms > 0 && F > 0.3) F = Math.max(0, F - BROMS * broms * (0.35 + 0.65 * yta.grepp) * dt)
      else if (broms > 0 && gas < 0.05) F = Math.max(-BACKFART * broms, F - 7 * dt)
      else if (F > topp) F = Math.max(topp, F - (F - topp + 0.6) * (yta.topp < 0.9 ? 2.6 : 1.7) * dt)
      else if (gas > 0 || boost) {
        const kvar = 1 - (Math.max(0, F) / topp) ** 2
        F = Math.min(topp, F + (DRAG * f.drag * yta.drag * gas * (m.spinn > 0 ? 0.18 : 1) + (boost ? TURBODRAG : 0)) * kvar * dt + (F < 0 ? 6 * dt : 0))
      }
      if (gas < 0.05 && broms <= 0 && !boost) F = mot(F, 0, (RULLA + (yta.topp < 0.9 ? 2.5 : 0)) * dt)
      k.vx = F * fx - H * fz
      k.vz = F * fz + H * fx
    }

    k.x += k.vx * dt
    k.z += k.vz * dt
    stegRamper(k, m, h, fx, fz)
    stegHojd(k, m, h)
    const vx = k.x, vz = k.z
    stegVaggar(k, m, h, fx, fz)
    lossa(k, m, gas, k.x - vx, k.z - vz)
    stegPlattor(k, m, h)

    // Var på banan
    bana.narmast(k.x, k.z, m.nar.i, m.nar)
    k.s = m.nar.s
    k.sida = m.nar.sida
    fx = -Math.sin(k.rikt); fz = -Math.cos(k.rikt)
    k.fart = k.vx * fx + k.vz * fz
    const p = bana.punkter[m.nar.i], langs = k.vx * p.tx + k.vz * p.tz
    m.bakvand = langs < -1.5 && Math.abs(k.sida) < 12 ? Math.min(1, m.bakvand + dt) : langs > 0.5 ? 0 : m.bakvand
    k.felhall = m.bakvand >= 0.8

    // Lutning för bilden: gasa och bromsa ger nick, kurvor ger kräng, och marken under hjulen syns
    m.accel += ((snurrar || k.luft ? 0 : klamp((k.fart - F0) / dt, -25, 25)) - m.accel) * (1 - Math.exp(-9 * dt))
    let nick = m.accel * 0.0045, krang = 0
    if (k.luft) nick = m.hopp ? 0.05 : klamp(k.vy * 0.045, -0.3, 0.3)
    else {
      nick += Math.atan((mark(k.x + fx * 0.55, k.z + fz * 0.55, k.y) - mark(k.x - fx * 0.55, k.z - fz * 0.55, k.y)) / 1.1)
      krang = klamp((m.gir * k.fart) / GREPP, -1.6, 1.6) * 0.07 + Math.atan(bana.hojd(k.x - fz * 0.5, k.z + fx * 0.5, k.y) - bana.hojd(k.x + fz * 0.5, k.z - fx * 0.5, k.y))
    }
    const mjuk = 1 - Math.exp(-13 * dt)
    k.nick += (nick - k.nick) * mjuk
    k.krang += (krang - k.krang) * mjuk
  }

  function stegHojd(k: Kart, m: Minne, h: Handelse[]) {
    const g = mark(k.x, k.z, k.y)
    if (!k.luft) {
      if (k.y - g > 0.12) { k.luft = true; m.hopp = false; m.trick = m.forhand; m.forhand = false; m.hogt = k.y - g > 0.6 ? 2 : 0; m.lufttid = 0; k.vy = kast(k, Math.max(0, m.markvy)); h.push({ typ: 'hopp', kart: k.id, styrka: Math.min(1, 0.4 + k.vy / 8) }) } else {
        m.markvy += ((g - k.y) / STEG - m.markvy) * 0.3
        k.y = g
        k.vy = 0
      }
    }
    if (k.luft) {
      m.lufttid += STEG
      k.vy -= TYNGDKRAFT * STEG
      k.y += k.vy * STEG
      if (bana.dack.length) { const t = bana.tak(k.x, k.z, k.y) - HOG; if (k.y > t && t > g) { k.y = t; k.vy = Math.min(0, k.vy) } }
      // En ramp kan stiga fortare än ett skutt: den som skuttar strax före ska landa på plankan och inte sjunka ner i den
      const brant = m.hopp && k.vy >= 0 && k.y < g && bana.hopp.length > 0
      if (k.y <= g && (k.vy < 0 || brant)) {
        const fall = -k.vy
        k.y = g
        k.vy = 0
        k.luft = false
        if (!brant) m.markvy = 0 // farten uppför finns kvar till kanten
        if (!m.hopp || fall > 3) h.push({ typ: 'landning', kart: k.id, styrka: Math.min(1, fall / 8) })
        if (m.trick) turbo(k, TRICKTURBO, h, 0.5)
        m.hopp = m.trick = m.over = m.forhand = false
        m.hogt = Math.min(m.hogt, 0.5) // balarna räknas en kort stund till
      }
    }
  }

  /** Nosen vrids längs väggen så att man glider vidare. Rakt på: åt det håll banan går. */
  function vridNos(k: Kart, m: Minne, nx: number, nz: number, fart: number, nos: number, fx: number, fz: number) {
    if (k.snurr > 0 || nos >= 0.05) return
    const p = bana.punkter[Math.max(0, m.nar.i)]
    let lx = -nz, lz = nx, l = fx * lx + fz * lz
    if (Math.abs(l) < 0.35) l = p.tx * lx + p.tz * lz
    if (l < 0) { lx = -lx; lz = -lz }
    const fel = vinkel(Math.atan2(-(lx + nx * 0.12), -(lz + nz * 0.12)) - k.rikt)
    k.rikt = vinkel(k.rikt + fel * (1 - Math.exp(-(3 + fart * 6) * STEG)))
    if (fart > 1) k.rikt = vinkel(k.rikt + klamp(fel, -0.6, 0.6) * Math.min(0.5, fart * 0.05))
  }

  /** Rampens framkant och sidor är väggar för den som står nedanför: man glider runt hörnet. Bakifrån rullar man upp. */
  function stegRamper(k: Kart, m: Minne, h: Handelse[], fx: number, fz: number) {
    for (const r of bana.ramper) {
      const dx = k.x - r.x, dz = k.z - r.z
      if (dx * dx + dz * dz > (r.langd / 2 + RAMPKANT) ** 2 + (r.bredd / 2 + RAMPKANT) ** 2) continue
      const c = Math.cos(r.rikt), s = Math.sin(r.rikt), fram = -dx * s - dz * c, sida = dx * c - dz * s, a = r.bredd / 2 + RAMPKANT - Math.abs(sida), b = r.langd / 2 + RAMPKANT - fram
      if (a <= 0 || b <= 0 || fram <= -r.langd / 2 || (Math.min(1, fram / r.langd + 0.5)) * r.hojd + bana.hojd(k.x, k.z, k.y) - k.y <= 0.28) continue
      const t = Math.sign(sida) || 1, nx = a < b ? c * t : -s, nz = a < b ? -s * t : -c
      traff.fart = -1
      ut(k, nx * 0.001, nz * 0.001, Math.min(a, b) + 0.001, 'annat', 1)
      const small = Math.max(0, traff.fart)
      vridNos(k, m, nx, nz, small, fx * nx + fz * nz, fx, fz)
      if (small > 1.4 && m.krockvila <= 0) { m.krockvila = 0.18; h.push({ typ: 'krock', kart: k.id, mot: 'vagg', styrka: Math.min(1, small / 12), x: k.x - nx * RAMPKANT, y: k.y + 0.3, z: k.z - nz * RAMPKANT, slag: 'ramp' }) }
    }
  }

  function stegVaggar(k: Kart, m: Minne, h: Handelse[], fx: number, fz: number) {
    let y = k.y - bana.hojd(k.x, k.z, k.y)
    // Är framaxeln över balarna efter ett högt hopp så klarar sig resten också
    if (m.hogt > 0 && k.luft && !m.over) for (const w of bana.nara(k.x, k.z, 1).vaggar) if (w.slag === 'halm' && korsar(k.x, k.z, k.x + fx * AXEL, k.z + fz * AXEL, w)) m.over = true
    if (m.over) y = Math.max(y, 1)
    for (let sida = 1; sida >= -1; sida -= 2) {
      const vx = k.vx, vz = k.vz, t = tryckUt(bana, k, KROPP, y, 1, fx * AXEL * sida, fz * AXEL * sida, k.y)
      if (!t) continue
      const { nx, nz, fart, slag } = t, nos = fx * nx + fz * nz
      if (slag === 'halm' && m.hogt > 0 && !m.over && fart > 2) {
        // För kort hopp: karten slår i balarna, voltar över och tappar det mesta. Dyrare än att ta vägen runt, men man sitter inte fast
        m.over = k.luft = true
        m.hopp = m.trick = false
        m.hogt = 0
        // Tvärs över med fast fart, så att det alltid räcker till andra sidan
        k.vx = vx * 0.25 - nx * 5.5
        k.vz = vz * 0.25 - nz * 5.5
        k.vy = 4.6
        m.krockvila = 0.3
        snurra(k, VOLT)
        h.push({ typ: 'krock', kart: k.id, mot: 'vagg', styrka: 0.8, x: k.x, y: k.y + 0.3, z: k.z, slag })
        return
      }
      if (sida > 0) vridNos(k, m, nx, nz, fart, nos, fx, fz)
      if (fart > 7 && nos < -0.55) slappSladd(k, null)
      if (fart > 1.4 && m.krockvila <= 0) {
        m.krockvila = 0.18
        const stolpe = STOLPSLAG.has(slag)
        h.push({ typ: 'krock', kart: k.id, mot: stolpe ? 'stolpe' : 'vagg', styrka: Math.min(1, fart / 12), x: k.x + fx * AXEL * sida - nx * KROPP, y: k.y + 0.3, z: k.z + fz * AXEL * sida - nz * KROPP, slag })
      }
    }
  }

  /**
   * Står karten still med nosen i ett hörn räcker det inte att styra: båda axlarna ligger emot. Då vrider den sig själv mot vägen och
   * trycks loss åt det håll väggarna trycker, så att man kommer vidare på en halv sekund i stället för att vänta på att bli lyft.
   */
  function lossa(k: Kart, m: Minne, gas: number, dx: number, dz: number) {
    // Karten studsar mot väggen i små steg, så kontakten glöms långsamt
    m.kx = m.kx * 0.97 + dx; m.kz = m.kz * 0.97 + dz
    const l = Math.hypot(m.kx, m.kz), loss = m.kil > KILAD
    m.kil = gas > 0.3 && k.snurr <= 0 && !k.luft && l > 1e-4 && Math.abs(k.fart) < (loss ? 2 : 0.8) ? Math.min(1, m.kil + STEG) : Math.max(0, m.kil - STEG * 4)
    if (m.kil <= KILAD || l < 1e-6) return
    const ux = m.kx / l, uz = m.kz / l
    bana.punkt(m.nar.s + 5, 0, P)
    const ex = P.x - k.x, ez = P.z - k.z, e = Math.hypot(ex, ez) || 1, fel = vinkel(Math.atan2(-(ux * 0.8 + ex / e), -(uz * 0.8 + ez / e)) - k.rikt)
    k.rikt = vinkel(k.rikt + klamp(fel, -5 * STEG, 5 * STEG))
    k.x += ux * 1.6 * STEG
    k.z += uz * 1.6 * STEG
  }

  /** Sista spärren: i en trängsel mot en vägg kan flera knuffar på samma steg annars räcka för att pressa någon igenom. */
  function hallInne(k: Kart) {
    const m = minne(k)
    if (Number.isFinite(m.x0) && (k.x !== m.x0 || k.z !== m.z0)) {
      const { vaggar } = bana.nara(k.x, k.z, 1), y = m.over ? 1 : k.y - bana.hojd(k.x, k.z, k.y)
      for (let i = 0; i < vaggar.length; i++) {
        const w = vaggar[i]
        if (forbi(w, y, k.y) || !korsar(m.x0, m.z0, k.x, k.z, w)) continue
        k.x = m.x0
        k.z = m.z0
        k.vx *= 0.2
        k.vz *= 0.2
        return
      }
    }
    m.x0 = k.x
    m.z0 = k.z
  }

  function stegPlattor(k: Kart, m: Minne, h: Handelse[]) {
    if (k.luft || m.plattvila > 0 || k.snurr > 0) return
    for (const p of bana.turbo) {
      const dx = k.x - p.x, dz = k.z - p.z
      if (dx * dx + dz * dz > 9 || olikaPlan(bana, p.s, m.nar.s, 9)) continue
      const c = Math.cos(p.rikt), s = Math.sin(p.rikt)
      if (Math.abs(dx * c - dz * s) > p.bredd / 2 + 0.3 || Math.abs(dx * s + dz * c) > p.langd / 2 + 0.3) continue
      m.plattvila = 1
      turbo(k, PLATTURBO, h, 0.6)
      return
    }
  }

  /** Kartar mot varandra: tyngst vinner, och en knuff ska märkas även i lika fart. */
  function stegKnuffar(karts: readonly Kart[], h: Handelse[]) {
    for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j], dx = b.x - a.x, dz = b.z - a.z
      if (dx * dx + dz * dz > 4.2 || Math.abs(a.y - b.y) > 0.8 || olikaPlan(bana, a.s, b.s, 30)) continue
      const ax = -Math.sin(a.rikt) * AXEL, az = -Math.cos(a.rikt) * AXEL, bx = -Math.sin(b.rikt) * AXEL, bz = -Math.cos(b.rikt) * AXEL
      let djup = 0, nx = 0, nz = 0
      for (let p = -1; p <= 1; p += 2) for (let q = -1; q <= 1; q += 2) {
        const ex = dx + bx * q - ax * p, ez = dz + bz * q - az * p, d = Math.hypot(ex, ez)
        if (2 * KROPP - d > djup) { djup = 2 * KROPP - d; nx = d > 1e-6 ? ex / d : 1; nz = d > 1e-6 ? ez / d : 0 }
      }
      if (djup <= 0) continue
      const ta = FORARE[a.forare].tyngd * (a.turbo > 0 ? 1.5 : 1) * (a.vast > 0 ? 2 : 1), tb = FORARE[b.forare].tyngd * (b.turbo > 0 ? 1.5 : 1) * (b.vast > 0 ? 2 : 1), sum = ta + tb
      a.x -= (nx * djup * tb) / sum; a.z -= (nz * djup * tb) / sum
      b.x += (nx * djup * ta) / sum; b.z += (nz * djup * ta) / sum
      const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz, ma = minne(a), mb = minne(b), ny = ma.knuffvila <= 0 || mb.knuffvila <= 0
      const kraft = (vn < 0 ? -vn * 1.45 : 0) + (ny ? 1.3 : 0)
      if (kraft <= 0) continue
      a.vx -= (nx * kraft * tb) / sum; a.vz -= (nz * kraft * tb) / sum
      b.vx += (nx * kraft * ta) / sum; b.vz += (nz * kraft * ta) / sum
      if (ny) {
        ma.knuffvila = mb.knuffvila = 0.35
        const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, y = (a.y + b.y) / 2 + 0.3, styrka = klamp(kraft / 9, 0.12, 1)
        h.push({ typ: 'krock', kart: a.id, mot: 'kart', styrka, x, y, z }, { typ: 'krock', kart: b.id, mot: 'kart', styrka, x, y, z })
      }
    }
  }

  // --- Sigge ---------------------------------------------------------------------------------------------------------------
  /** Sladdar runt honom: farten ner till en löpares, åt sidan tills det är fritt och sedan vidare längs banan. */
  function runt(k: Kart, m: Minne, S: SiggeLage) {
    const p = bana.punkter[Math.max(0, m.nar.i)], dx = k.x - S.x, dz = k.z - S.z, fram = dx * p.tx + dz * p.tz, sida = -dx * p.tz + dz * p.tx
    const v = mot(Math.hypot(k.vx, k.vz), VAJFART, VAJBROMS * STEG), ut = fram > 0.6 ? 0 : klamp((m.vaj * VAJRADIE - sida) * 2.2, -1.35, 1.35)
    const nu = Math.atan2(k.vz * p.tx - k.vx * p.tz, k.vx * p.tx + k.vz * p.tz), ny = nu + klamp(vinkel(ut - nu), -14 * STEG, 14 * STEG), c = Math.cos(ny), s = Math.sin(ny)
    k.vx = (p.tx * c - p.tz * s) * v
    k.vz = (p.tz * c + p.tx * s) * v
  }
  /** Karten får aldrig röra honom. Rakt på i fart: sladda runt. Snett på eller sakta: glid längs ringen. Tätt förbi utan att störa: en liten turbo. */
  function stegFredad(k: Kart, h: Handelse[]) {
    const S = katt!, m = minne(k), dx = S.x - k.x, dz = S.z - k.z, d2 = dx * dx + dz * dz
    if (d2 > 196 || olikaPlan(bana, S.s, k.s, 30)) { m.katt = 99; m.stord = false; return }
    const v = Math.hypot(k.vx, k.vz), p = bana.punkter[Math.max(0, m.nar.i)]
    if (v > VAJMINST && k.snurr <= 0) {
      const fram = (dx * k.vx + dz * k.vz) / v, sida = (dx * k.vz - dz * k.vx) / v
      if (fram > 0 && Math.abs(sida) < VAJ && fram - SIGGER - AXEL < (v * v - VAJFART * VAJFART) / (2 * VAJBROMS) + 0.5) {
        // Åt den sida man redan lutar, om det är väg där
        const vid = -(k.x - S.x) * p.tz + (k.z - S.z) * p.tx
        const at = S.sida > 1.2 ? -1 : S.sida < -1.2 ? 1 : Math.abs(vid) > 0.1 ? Math.sign(vid) : k.hjul < 0 ? -1 : 1
        snurra(k, VAJTID)
        m.vaj = at
        m.varv = -at * 2 * Math.PI + vinkel(Math.atan2(-p.tx, -p.tz) - k.rikt)
        k.fred = Math.max(k.fred, VAJTID + 0.8)
        m.stord = true
        if (m.kattbesok !== S.besok || !S.ute) h.push({ typ: 'sigge', kart: k.id, vad: 'stopp' })
        m.kattbesok = S.besok
      }
    }
    const fx = -Math.sin(k.rikt), fz = -Math.cos(k.rikt)
    for (let a = 1; a >= -1; a -= 2) {
      const ex = k.x + fx * AXEL * a - S.x, ez = k.z + fz * AXEL * a - S.z, e = Math.hypot(ex, ez)
      if (e < m.katt) m.katt = e
      if (e >= SIGGER) continue
      const nx = e > 1e-6 ? ex / e : 1, nz = e > 1e-6 ? ez / e : 0, vn = k.vx * nx + k.vz * nz
      k.x += nx * (SIGGER - e)
      k.z += nz * (SIGGER - e)
      if (vn < 0) { k.vx -= nx * vn; k.vz -= nz * vn }
      m.stord = true
      if (a > 0) vridNos(k, m, nx, nz, Math.max(0, -vn), fx * nx + fz * nz, fx, fz)
    }
    // Förbi honom
    if (m.katt < 98 && dx * p.tx + dz * p.tz < -0.7) {
      if (m.katt < SPINNER && !m.stord && S.ute && !k.felhall && m.kattbesok !== S.besok && v > SPINNFART && k.snurr <= 0) {
        m.kattbesok = S.besok
        k.turbo = Math.max(k.turbo, SPINNTURBO)
        h.push({ typ: 'sigge', kart: k.id, vad: 'spinner' })
      }
      m.stord = true // räknas en gång per förbifart
    }
  }

  /** Vindsug: ligg nära och rakt bakom någon i en sekund, så kommer en liten turbo. */
  function stegSug(karts: readonly Kart[], h: Handelse[]) {
    for (const k of karts) {
      let suger = false
      if (k.fart > 9 && !k.luft) {
        const fx = -Math.sin(k.rikt), fz = -Math.cos(k.rikt)
        for (const o of karts) {
          if (o === k || o.fart < 7) continue
          const dx = o.x - k.x, dz = o.z - k.z, fram = dx * fx + dz * fz
          if (fram < 1.6 || fram > 9 || Math.abs(dx * -fz + dz * fx) > 0.9 + fram * 0.06 || Math.cos(o.rikt - k.rikt) < 0.88 || skilda(bana, o.s, k.s, 20)) continue
          suger = true
          break
        }
      }
      k.sug = suger ? k.sug + STEG / SUGTID : Math.max(0, k.sug - STEG * 1.6)
      if (k.sug >= 1) { k.sug = 0; turbo(k, 0.6, h, 0.4) }
    }
  }

  function stegLosa(karts: readonly Kart[], h: Handelse[]) {
    const dt = STEG
    for (const l of losa) {
      const L = LOS[l.slag]
      if (l.hel) for (const k of karts) {
        const dx = l.x - k.x, dz = l.z - k.z, r = L.r + 0.72
        if (dx * dx + dz * dz > r * r || Math.abs(l.y - k.y) > 0.9) continue
        // Sparken: kartens fart och lite till, uppåt och ut åt den sida man träffar
        const v = Math.hypot(k.vx, k.vz), d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, vn = (k.vx - l.vx) * nx + (k.vz - l.vz) * nz
        if (vn < 0.4) { l.x += nx * (r - d) * 0.5; l.z += nz * (r - d) * 0.5; continue }
        const kick = l.slag === 'boll' ? 1.35 : 0.95
        l.vx = k.vx * kick * 0.75 + nx * v * 0.35
        l.vz = k.vz * kick * 0.75 + nz * v * 0.35
        l.vy = Math.min(1, v / 9) * L.lyft * (0.8 + 0.4 * Math.abs(nx))
        l.gx = l.vz * 1.6; l.gz = -l.vx * 1.6; l.gy = (nx * k.vz - nz * k.vx) * 0.6
        l.ror = true
        l.borta = LOSVILA
        if (l.slag === 'snogubbe' && v > 4) l.hel = false
        if (v > 3) {
          k.vx *= 1 - L.tapp; k.vz *= 1 - L.tapp
          h.push({ typ: 'krock', kart: k.id, mot: 'losdel', styrka: Math.min(1, v / 15), x: l.x, y: l.y + 0.3, z: l.z, slag: l.slag })
        }
        break
      }
      if (l.ror) {
        l.vy -= TYNGDKRAFT * dt
        l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt
        l.rx += l.gx * dt; l.ry += l.gy * dt; l.rz += l.gz * dt
        const g = bana.hojd(l.x, l.z, l.y)
        if (l.y < g) {
          l.y = g
          const v = Math.hypot(l.vx, l.vz)
          l.vy = l.vy < -1.2 ? -l.vy * L.studs : 0
          const broms = v > 0.01 ? Math.max(0, 1 - (L.rull * dt * (l.vy > 0 ? 4 : 1)) / v * (1 + v * 0.2)) : 0
          l.vx *= broms; l.vz *= broms; l.gy *= 1 - 3 * dt
          // Bollen rullar som den ska, resten tumlar till ro
          if (l.slag === 'boll') { l.gx = l.vz / L.r; l.gz = -l.vx / L.r } else { const s = 1 - Math.min(1, 7 * dt); l.gx = l.gx * s; l.gz = l.gz * s }
          if (l.vy === 0 && v < 0.15) { l.ror = false; l.vx = l.vz = 0 }
        }
        tryckUt(bana, l, L.r, l.y - g, 2, 0, 0, l.y)
        if (katt && !(katt.y !== undefined && Math.abs(katt.y - l.y) > 1)) studsa(katt, l, L.r)
      }
      if (l.borta > 0 && (l.borta -= dt) <= 0) {
        // Kommer tillbaka när ingen är i närheten
        let nara = false
        for (const k of karts) if (Math.hypot(k.x - l.x0, k.z - l.z0) < 5) nara = true
        if (nara) l.borta = 0.5
        else ater(l)
      }
    }
  }
  const ater = (l: Lost) => { l.x = l.x0; l.z = l.z0; l.y = bana.hojd(l.x0, l.z0, l.y0); l.rx = l.rz = 0; l.ry = l.rikt; l.vx = l.vy = l.vz = l.gx = l.gy = l.gz = 0; l.ror = false; l.hel = true; l.borta = 0 }
  losa.forEach(ater)

  return {
    losa,
    get fredad() { return katt },
    set fredad(s) { katt = s },
    steg(karts, styrningar, h) {
      for (let i = 0; i < karts.length; i++) stegKart(karts[i], styrningar[karts[i].id] ?? TOM, h)
      stegKnuffar(karts, h)
      if (katt) for (let i = 0; i < karts.length; i++) stegFredad(karts[i], h)
      for (let i = 0; i < karts.length; i++) hallInne(karts[i])
      stegSug(karts, h)
      stegLosa(karts, h)
    },
    turbo,
    snurra,
    hjulspinn(k, sek) { minne(k).spinn = sek },
    placera(k, x, z, rikt, s) {
      Object.assign(minne(k), nyttMinne())
      k.x = x; k.z = z; k.rikt = rikt
      if (bana.korsar && s !== undefined) { const { nar } = minne(k); bana.narmast(x, z, bit(bana, s), nar); k.s = nar.s; k.sida = nar.sida; k.y = mark(x, z, bana.profil(nar.s)) } else k.y = mark(x, z)
      k.vx = k.vy = k.vz = k.fart = k.hjul = k.nick = k.krang = 0
      k.sladd = 0; k.sladdtid = 0; k.gnista = 0; k.turbo = k.snurr = k.sug = 0
      k.luft = k.felhall = false
    },
    stot(x, y, z, r, vx, vz, kart, h) {
      for (const l of losa) {
        const L = LOS[l.slag], dx = l.x - x, dz = l.z - z, d2 = dx * dx + dz * dz
        if (!l.hel || d2 > (L.r + r) ** 2 || Math.abs(l.y - y) > 1) continue
        const d = Math.sqrt(d2) || 1, nx = dx / d, nz = dz / d, v = Math.hypot(vx, vz)
        if ((vx - l.vx) * nx + (vz - l.vz) * nz < 0.4) continue
        l.vx = vx * 0.8 + nx * v * 0.3
        l.vz = vz * 0.8 + nz * v * 0.3
        l.vy = Math.min(1, v / 9) * L.lyft
        l.gx = l.vz * 1.6; l.gz = -l.vx * 1.6; l.gy = (nx * vz - nz * vx) * 0.6
        l.ror = true
        l.borta = LOSVILA
        if (l.slag === 'snogubbe') l.hel = false
        h.push({ typ: 'krock', kart, mot: 'losdel', styrka: Math.min(0.5, v / 30), x: l.x, y: l.y + 0.3, z: l.z, slag: l.slag })
        return true
      }
      return false
    },
    stada() { losa.forEach(ater) }
  }
}
const STOLPSLAG = new Set<string>(['trad', 'lykta', 'sten', 'bil', 'buske', 'annat'] satisfies Stolpe['slag'][])
