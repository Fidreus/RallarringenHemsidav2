/**
 * Blicken upp mot fyrverkerierna på nyår. Kameran står några meter över marken med gatan och husen i nedre delen av bilden och himlen ovanför,
 * vrider sig lugnt mot det som smäller och glider sakta åt sidan. Används av "Livet på gatan" (smyg.ts), av den som följer fyrverkerierna (folj.ts)
 * och av åkningen vid tolvslaget. Lägena är utprovade i bild: inget tak och ingen trädkrona alldeles framför.
 */
import { MathUtils, Vector3, type PerspectiveCamera } from 'three/webgpu'
import { hojd } from '../../varld/gata/hojd'
import { tittarUpp } from '../../varld/nyar/himlen'

type P3 = readonly [x: number, over: number, z: number]
/** Var man står (höjden över marken) och åt vilket håll utsikten är bäst, i grader: 0 = söderut, 90 = österut. */
interface Utsikt { fran: P3; yaw: number }
export const UTSIKTER: readonly Utsikt[] = [
  { fran: [-27, 8.2, 36.5], yaw: 184 }, //   upp längs gatan, med gräset och granen mitt i
  { fran: [-14, 5.5, 5], yaw: 222 }, //      över gräset mot 60 och 7
  { fran: [-9, 7.5, -6], yaw: 262 }, //      över gräset mot 62 och 64
  { fran: [-6, 6.5, -13], yaw: 322 }, //     ner längs gatan mot 68
  { fran: [-44.6, 6.5, -28], yaw: 18 }, //   söderut förbi granarna
  { fran: [-47, 7, 27], yaw: 75 }, //        mot 14 och 12, med skogen bakom
  { fran: [-37, 7, 29], yaw: 135 } //        mot 16 och 18
]
/**
 * Tolvslaget. Det börjar nära grannarna på gräset medan alla räknar ner, och när det smäller backar kameran sakta tills hela himlen är med.
 * Den står öster om de höga björkarna, så att sällskapet, granen, husen och gatan syns fritt och raketerna går upp mot öppen himmel.
 * På en hög skärm är bilden smal: då siktar den lite längre åt väster, så att grannarna är med. fov = vågrät och hög skärm.
 */
const TOLV = {
  nara: { fran: [-20, 2.6, 13] as P3, yaw: 208, over: 0.28, fov: [62, 76] }, bort: { fran: [-17, 4.4, 19] as P3, yaw: 202, over: 0.2, fov: [78, 88] }, hog: 4,
  /** Sekunder från tolvslaget när den börjar backa, och hur länge. */
  fran: -2.5, sek: 12
}
/** Så länge efter tolvslaget stannar kameran där, sekunder. */
export const MINUT = 60

const G = Math.PI / 180, varv = (v: number) => Math.atan2(Math.sin(v), Math.cos(v))
const mjuk = (t: number) => { const u = MathUtils.clamp(t, 0, 1); return u * u * u * (u * (6 * u - 15) + 10) }
/** Så långt från den bästa riktningen får blicken vridas, och så fort, radianer. */
const UT = 34 * G, FORT = 8 * G
/** Så stor del av bilden som ligger under horisonten. Husen sticker upp en bit till. */
const UNDER = 0.25

/** Lodrät bildvinkel: mycket himmel, men husen ska fortfarande se ut som hus. */
export const himmelsfov = (k: PerspectiveCamera) => (k.aspect < 1 ? 76 : 62)
/** Halva bildvinkeln i sidled. */
const halva = (fov: number, k: PerspectiveCamera) => Math.atan(Math.tan((fov * G) / 2) * k.aspect)
/** Lutningen som lägger horisonten `under` upp i bilden. */
const lutning = (fov: number, under: number) => Math.atan((1 - 2 * under) * Math.tan((fov * G) / 2))

export class Himmelsblick {
  readonly fran = new Vector3()
  yaw = 0
  lut = 0
  fov = 62
  /** Den som bett om lugn får stillbilder: inget glid och ingen vridning. */
  stilla = false
  #u = UTSIKTER[0]
  #tolv = false
  #bas = 0
  #lut: number | null = null
  #t = 0
  #fart = 0
  #lyft = 0
  /** Sekunder efter tolvslaget, i kamerans egen jämna takt. */
  #T = 0

  /** Väljer utsikten där det som smäller hamnar bäst, helst inte alltför långt bort. */
  valj(mal: { x: number; z: number }, k: PerspectiveCamera) {
    let bast = Infinity
    for (const u of UTSIKTER) {
      const [x, , z] = u.fran, dx = mal.x - x, dz = mal.z - z, l = Math.hypot(dx, dz), fel = Math.abs(varv(Math.atan2(dx, dz) - u.yaw * G))
      // Rakt ovanför kameran syns det inte alls
      const p = fel * 1.6 + (l < 40 ? (40 - l) * 0.05 : 0) + Math.hypot(x - k.position.x, z - k.position.z) * 0.006 + Math.random() * 0.25
      if (p < bast) { bast = p; this.#u = u }
    }
    this.#borja(this.#u.yaw * G, k)
    this.yaw = this.#vill(mal, k)
    this.stega(0, mal, k)
  }
  /** Platsen för tolvslaget. */
  tolvslaget(kvar: number, k: PerspectiveCamera) {
    this.#borja((TOLV.nara.yaw + (k.aspect < 1 ? TOLV.hog : 0)) * G, k)
    this.#tolv = true
    this.#T = -kvar
    this.stega(0, null, k, kvar)
  }
  #borja(yaw: number, k: PerspectiveCamera) {
    this.#tolv = false
    this.#bas = this.yaw = yaw
    this.#lut = null
    this.#t = this.#fart = this.#lyft = 0
    this.fov = himmelsfov(k)
  }
  /** Besökaren har vridit blicken dit den vill: håll den där, och följ det som smäller därifrån. */
  vand(yaw: number, lut: number) { this.#bas = this.yaw = yaw; this.lut = this.#lut = lut; this.#fart = this.#lyft = 0 }

  /** Dit blicken vill: bara så mycket som behövs för att det som smäller ska komma in i bilden, och aldrig långt från den bästa riktningen. */
  #vill(mal: { x: number; z: number }, k: PerspectiveCamera) {
    const fri = Math.min(24 * G, halva(this.fov, k) * 0.42), d = varv(Math.atan2(mal.x - this.fran.x, mal.z - this.fran.z) - this.#bas), ut = Math.sign(d) * Math.max(0, Math.abs(d) - fri)
    return this.#bas + (Math.abs(ut) > 100 * G ? 0 : MathUtils.clamp(ut, -UT, UT)) // det som smäller bakom ryggen är inget att vrida sig efter
  }

  /** `kvar` = sekunder till tolvslaget, för platsen vid tolvslaget. */
  stega(dt: number, mal: { x: number; y?: number; z: number } | null, k: PerspectiveCamera, kvar = 0) {
    this.#t += dt
    if (this.#tolv) return this.#backa(dt, -kvar, k)
    // Sakta åt sidan och tillbaka, så att husen rör sig mot himlen
    const [x, over, z] = this.#u.fran, b = this.#u.yaw * G, s = this.stilla ? 0 : 1.5 * Math.sin(this.#t * 0.075), y = this.stilla ? 0 : 0.5 * (1 - Math.cos(this.#t * 0.06))
    this.fran.set(x + Math.cos(b) * s, 0, z - Math.sin(b) * s)
    this.fran.y = hojd(x, z) + over + y
    this.fov = himmelsfov(k)
    if (mal && !this.stilla && dt > 0) {
      // Fjäder med en högsta fart: blicken börjar och slutar vrida sig mjukt
      const w = 2 / 1.9, e = Math.exp(-w * dt), d = MathUtils.clamp(varv(this.yaw - this.#vill(mal, k)), -FORT * 1.9, FORT * 1.9), t = (this.#fart + w * d) * dt, dit = this.yaw - d
      this.#fart = (this.#fart - w * t) * e
      this.yaw = dit + (d + t) * e
      // Smäller det ovanför bildkanten lyfts blicken några grader
      const l = Math.hypot(mal.x - this.fran.x, mal.z - this.fran.z), upp = Math.atan2((mal.y ?? 50) - this.fran.y, l), bas = this.#lut ?? lutning(this.fov, UNDER), vill = Math.cos(Math.atan2(mal.x - this.fran.x, mal.z - this.fran.z) - this.yaw) > 0.5 ? MathUtils.clamp(upp - bas - 0.34 * this.fov * G, 0, 4 * G) : 0
      this.#lyft += (vill - this.#lyft) * (1 - Math.exp(-dt / 2.5))
    }
    this.lut = (this.#lut ?? lutning(this.fov, UNDER)) + this.#lyft
    tittarUpp(this.fran.x, this.fran.z, this.yaw, halva(this.fov, k))
  }
  /** Läget beror bara på klockan, så att alla som tittar ser samma sak. Klockan läses ojämnt, så takten är bildens egen med en mjuk rättning. */
  #backa(dt: number, klockan: number, k: PerspectiveCamera) {
    const fel = klockan - this.#T - dt, T = (this.#T += dt + (Math.abs(fel) > 1.5 ? fel : fel * (1 - Math.exp(-dt * 0.6))))
    const { nara: a, bort: b } = TOLV, u = this.stilla ? 1 : mjuk((T - TOLV.fran) / TOLV.sek), hog = k.aspect < 1 ? 1 : 0, sen = this.stilla ? 0 : Math.max(0, T - 6)
    const x = MathUtils.lerp(a.fran[0], b.fran[0], u), z = MathUtils.lerp(a.fran[2], b.fran[2], u)
    this.fran.set(x, hojd(x, z) + MathUtils.lerp(a.fran[1], b.fran[1], u) + 0.008 * sen, z)
    this.yaw = (MathUtils.lerp(a.yaw, b.yaw, u) + TOLV.hog * hog) * G + (this.stilla ? 0 : 0.03 * Math.sin(this.#t * 0.09))
    this.fov = MathUtils.lerp(a.fov[hog], b.fov[hog], u)
    this.lut = lutning(this.fov, MathUtils.lerp(a.over, b.over, u))
    tittarUpp(this.fran.x, this.fran.z, this.yaw, halva(this.fov, k))
  }
  /** Punkten kameran ser på, `l` meter bort. */
  mot(l: number, ut: Vector3, fran: Vector3 = this.fran) {
    const c = Math.cos(this.lut) * l
    return ut.set(fran.x + Math.sin(this.yaw) * c, fran.y + Math.sin(this.lut) * l, fran.z + Math.cos(this.yaw) * c)
  }
}

/** Så många grader högre ser åkturerna på nyår än i jul, så att himlen kommer med medan man läser. */
export const LYFT = { hela: 7, langs: 6, taken: 9, granen: 4 } as const
/** Lyfter blicken så många grader, med kameran kvar där den står. */
export function lyftBlick(fran: Vector3, mot: Vector3, grader: number) {
  if (!grader) return mot
  const dx = mot.x - fran.x, dy = mot.y - fran.y, dz = mot.z - fran.z, vag = Math.hypot(dx, dz) || 1e-6, l = Math.hypot(vag, dy), v = Math.min(1.2, Math.atan2(dy, vag) + grader * G), c = (Math.cos(v) * l) / vag
  return mot.set(fran.x + dx * c, fran.y + Math.sin(v) * l, fran.z + dz * c)
}
