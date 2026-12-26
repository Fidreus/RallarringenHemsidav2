/**
 * Regin för hararna och rådjuren: var de är, vad de vill och vad de är rädda för. Ren räkning utan three, provas i node med verktyg/viltprov.mjs.
 * Var och en har ett manus som på resten av gatan (liv/regi.ts), men de rör sig på ett eget sätt: farten bestämmer hur snävt de kan svänga, och de provar bågen framför sig
 * innan de tar den. Därför glider de aldrig längs en vägg, och en hare i full fart tar ut svängen.
 * Bilarna känner inte till dem. Det är djuren som håller sig undan: de väntar vid kanten, och kommer någon ändå springer de.
 */
import { hojd } from '../../gata/hojd'
import { gronska } from '../../gata/mark/former'
import { slump } from '../../slump'
import type { Kvalitet, Lage } from '../../typer'
import type { Hallning, Rorelse } from '../typer'
import { klamp, langd, mjuk, mot, SLINGA, Sokare, ur12, ur66, vinkel, type Falt, type Fraga, type Lada, type Vana } from '../vagar'
import { HARAR, RADJUR, type Omgivning, type Vild } from './matt'

type Slump = () => number
/** Vänta så många sekunder, tills den är framme, eller tills något är sant. Frågan ställs i varje steg och får styra under tiden. */
type Steg = number | 'framme' | (() => boolean)
type Manus = Generator<Steg, void, void>
interface Punkt { x: number; z: number }
type Slag = 'kamera' | 'buller' | 'katt' | 'nisse' | 'folk'

const TVA = Math.PI * 2
const mellan = (r: Slump, a: number, b: number) => a + (b - a) * r()

/** Hur ett slag är byggt. Två tal i rad: i lugn och ro, och när det är bråttom. */
interface Sort {
  /** Kroppens radie, från mitten till nosen, och ögonens höjd. */
  r: number; nos: number; ogon: number; vana: Vana
  /** Så trångt klarar den om den måste, för att ta sig ur en vrå. */
  smal: Vana
  acc: readonly [number, number]; broms: readonly [number, number]
  /** Så hårt den kan ta en kurva, meter per sekund i kvadrat, hur fort den kan vrida sig som mest, och hur fort det ändras. */
  sid: number; snurr: readonly [number, number]; ryck: number
  /** Radianer per sekund på stället, och farten när den vänder helt om. */
  vrid: number; vand: number
  /** Här blir skutten eller travet till språng. */
  spring: number
  /** Så fort den flyr, och så långt innan den vågar stanna. */
  flykt: readonly [number, number]; langt: readonly [number, number]
  /** Så långt från asfalten väntar den innan den går över. */
  kant: number
  /** Så nära får någon komma som är på väg mot den. Den som står still får komma närmare. För bilen är det luften i sidled när den kör förbi. */
  radd: Record<Slag | 'bil', number>
}
const HARE_: Sort = {
  r: 0.2, nos: 0.3, ogon: 0.36, vana: { r: 0.36, gata: 1.3 }, smal: { r: 0.24, gata: 1.3 }, acc: [4.5, 10], broms: [5, 10], sid: 13, snurr: [4.5, 6], ryck: 42, vrid: 3, vand: 2.2, spring: 3.6,
  flykt: [7.5, 10.5], langt: [14, 27], kant: 0.8, radd: { folk: 6.5, nisse: 3, katt: 2, kamera: 5.5, buller: 6.5, bil: 1 }
}
const RADJUR_: Sort = {
  r: 0.3, nos: 0.56, ogon: 0.98, vana: { r: 0.72, gata: 1.4 }, smal: { r: 0.42, gata: 1.4 }, acc: [1.1, 5.5], broms: [1.4, 5.5], sid: 8, snurr: [1.1, 2.6], ryck: 8, vrid: 0.9, vand: 0.9, spring: 3.8,
  flykt: [6.5, 9], langt: [24, 42], kant: 2, radd: { folk: 14, nisse: 5.5, katt: 0.8, kamera: 12.5, buller: 14, bil: 1.7 }
}

/** Någon eller något som kan skrämmas: vi mäter själva åt vilket håll den går. */
interface Folk { slag: Slag; x: number; z: number; ogon: number; vx: number; vz: number; fart: number; uppe: boolean; finns: boolean; /** Sekunder sedan den dök upp. */ sedd: number }
/** En bil: mitten, riktningen den rör sig åt, farten, hur den svänger, och halva längden och bredden. */
interface Vagn { x: number; z: number; yaw: number; at: number; v: number; w: number; l: number; b: number; finns: boolean; /** Sekunder sedan den stannade. */ vilat: number; /** Hur varje del rör sig: x, z, fart i x och z, och hur fort den vrider sig. */ ror: Float32Array; /** Vinkeln den hade nyss. */ vinklar: Float32Array; /** Lådorna den består av: hjullastaren viker sig på mitten och har plogen på sned. */ delar: readonly Lada[] | null }
/** Det som skrämde den, och hur nära det är: 1 = precis vid gränsen. */
interface Hot { x: number; z: number; q: number; slag: Slag | 'bil' }

/** Rutorna där djuren håller till: [x0, x1, z0, z1]. Den gröna triangeln inne i ringen, tomterna runt om, och gräset utanför. */
type Ruta = readonly [x0: number, x1: number, z0: number, z1: number]
const TRIANGELN: Ruta = [-43, -19, -20, 27], TOMTERNA: Ruta = [-82, -45, -10, 60], INNERSIDAN: Ruta = [-30, 6, 8, 60], NORR: Ruta = [-56, -6, -72, -20], ANGEN: Ruta = [-106, -78, -62, 66], OSTER: Ruta = [-14, 20, 36, 60], KANTEN: Ruta = [-98, -78, 18, 48]
/** Hur gärna varje hare är där. Den första håller sig alltid inne i området, den sista är ofta ute på ängen. */
const REVIR: readonly (readonly [Ruta, number])[][] = [[[TRIANGELN, 6], [TOMTERNA, 3], [INNERSIDAN, 1]], [[TRIANGELN, 3], [TOMTERNA, 2], [INNERSIDAN, 2], [NORR, 1]], [[TRIANGELN, 2], [TOMTERNA, 2], [NORR, 1], [ANGEN, 3]]]
const RADJURSREVIR: readonly (readonly [Ruta, number])[] = [[TRIANGELN, 7], [TOMTERNA, 1.4], [KANTEN, 1.2], [ANGEN, 0.6], [OSTER, 0.8]]
/** Här står de när världen visas: det är prövat att det är gräs, för den kartan finns kanske inte än när regin byggs. */
const START: Record<'hare' | 'radjur', readonly (readonly [number, number, number])[][]> = {
  hare: [[[-36.5, 12.5, 2.4], [-33.5, -3, 0.6]], [[-31.5, 8.5, -1.2], [-38, 1, 1.8]], [[-57.5, 17, 1.2], [-24, -9, -2]]],
  radjur: [[[-34.5, 2.5, 2.6], [-29, -7.5, -2.2]], [[-29.5, -1.5, -2.6], [-36.5, -10.5, 1.2]]]
}
/** Spåret i snön från gräset vid 66 till triangeln (fotspar i mark/sno.ts), på de ställen där haren kan stanna till. Den hittar själv emellan. */
const SPARET: readonly Punkt[] = ([[12.6, -9], [12.1, -2], [11.4, 1.8], [8.6, 3.6], [9.5, 14.4], [15, 19]] as const).map(([X, Z]) => { const [x, z] = ur66(X, Z); return { x, z } })
/** Mitt i triangeln: härifrån når man allt som går att nå. */
const MITTEN: Punkt = { x: -35, z: 8 }
/** Gräsmattan på 12 klipps på sommaren: där betar ingen. */
const MATTAN = (() => { const [x, z] = ur12(5.2, 3.2); return { x, z, r: 7 } })()

/** Meter till en låda, negativt inne i den. */
const tillLada = (q: Lada, x: number, z: number) => { const a = x - q.x, b = z - q.z, l = Math.abs(a * q.s + b * q.c) - q.l, t = Math.abs(a * q.c - b * q.s) - q.b; return l > 0 && t > 0 ? langd(l, t) : l > t ? l : t }
/** Så mycket luft den håller åt sidorna. Står den redan trångt får den gå därifrån, men den klämmer sig aldrig in där den inte hittar ut igen. */
const marginal = (s: Sort, har: number, vill: number) => Math.min(vill, har > s.smal.r + 0.03 ? Math.max(har - 0.03, s.smal.r) : Math.max(har - 0.03, Math.min(har - 0.004, s.r)))
const SIDOR = [-0.6, 0, 0.6]
const HAR = { x: 0, z: 0 }
/** Så många meter utanför trakten där de håller till, 0 innanför. */
const utom = (x: number, z: number) => Math.max(0, -108 - x, x - 22, -74 - z, z - 64)
/** Rutnätet som minns var det är gräs: kartan frågas bara en gång per ruta. */
const RUTA = 0.8, GX0 = -136, GZ0 = -96, GNX = 208, GNZ = 292

export class Djur implements Vild {
  x = 0; z = 0; yaw = 0
  syns = false
  readonly ror: Rorelse = { fart: 0, svang: 0, hallning: 'sta', blick: [0, 0] }
  gor = ''
  intresse = 0.3
  /** Det manuset säger att den gör och hur kul det är. Det som syns utåt (`gor`, `intresse`) räknas om i varje steg. */
  vad = ''; kul = 0.35
  manus: Manus | null = null
  steg: Steg = 0
  /** 0 = sitt eget, 1 = leker med en annan, 3 = flyr, 4 = undan för en bil, 5 = loppet. */
  vikt = 0
  stilla: Hallning = 'sta'
  /** Betar medan den går. */
  betar = false
  /** Har bråttom: hårdare gas, broms och svängar. */
  brad = false
  framme = true
  missade = false
  /** Vägen: x, z, x, z ... och nästa punkt på den. `fri` = manuset styr själv med `kurs` i stället. */
  vag: Float32Array | null = null
  i = 0
  fraga: Fraga | null = null
  readonly mal = { x: 0, z: 0 }
  fri = false
  kurs = 0
  vill = 0
  slutyaw: number | null = null
  /** Gatan: 0 = inte där, 1 = har sett efter och får gå, 2 = är ute på den. Hur länge den har väntat vid kanten, och hur länge den vill titta först. */
  lagst = 9 // så nära gatan går vägen strax framför den
  langs = 0 // så länge har den gått på själva kanten
  over = 0; kant = 0; tveka = 0; overfart = 1; skynda = 0
  /** Stannar upp till dess, tittar och går vidare. */
  paus = 0; rast = 1e9; vaken = 0
  /** Den tittar på en punkt, eller på någon som rör sig. */
  readonly sikte = { x: 0, y: 0, z: 0 }
  ser: { x: number; z: number } | null = null
  serY = 0
  blickar = false
  /** Tvära kast: så mycket åt sidan den springer just nu, hur mycket den gör det och när den byter. */
  kast = 0; kastar = 0; kastat = 0
  readonly fas: number
  /** Hur van den är vid var och en, 0 till 1. */
  readonly vana = new Float32Array(64)
  readonly hot: Hot = { x: 0, z: 0, q: 9, slag: 'folk' }
  /** Dit den inte vill gå på en stund. */
  readonly undvik = { x: 0, z: 0, till: 0 }
  /** Bilar som står, och andra djur, i närheten. */
  readonly lador: Lada[] = []
  readonly rullar: Lada[] = [] // och de som kryper fram
  readonly nara: Djur[] = []
  /** Har kört fast: sekunder, och senaste stället den kom någonstans. */
  segt = 0; omtag = 0; readonly forr = { x: 0, z: 0 }
  narmst = 1e9; gickNar = 0 // så nära målet den har varit, och när
  /** Gatan är en vägg just nu, så långt från kanten. null = den får gå ut på den. */
  vagg: number | null = null
  /** Vägen hit från det senaste stället där den hittade överallt: samma väg leder ut igen. */
  readonly spar = new Float32Array(160); antalSpar = 0
  rest = 0 // sekunder kvar innan den har rest sig
  valde = -99 // när den senast valde håll undan en bil
  skramd = -99 // när den senast blev skrämd
  omvag = false // får ta en lång omväg
  trang = false // får gå där det är trångt
  klamd = 0 // nosen tog emot åt båda hållen: så länge kliver den baklänges eller åt sidan
  tog = -9; togs = 0 // när nosen tog emot senast, och när den började
  sparr = 0; at = 1 // nosen tog emot: så länge vrider den sig åt andra hållet i stället, 1 = vänster
  constructor(readonly slag: 'hare' | 'radjur', readonly nr: number, readonly s: Sort, readonly slump: Slump) { this.fas = nr * 2.1 + (slag === 'hare' ? 0 : 1) }
  avst(o: { x: number; z: number }) { return langd(o.x - this.x, o.z - this.z) }
}

export class Viltregi {
  readonly harar: readonly Djur[]
  readonly radjur: readonly Djur[]
  /** Händelser, räknade för provet. */
  readonly rakning: Record<string, number> = {}
  logg: ((vad: string, v: Djur) => void) | null = null
  tid = 0
  readonly #alla: Djur[]
  readonly #falt: Falt
  readonly #sokare: Sokare
  readonly #vinter: boolean
  readonly #sr: Slump
  readonly #folk: Folk[] = []
  readonly #vagnar: Vagn[] = []
  /** Bilar som står still eller kryper fram, med plog och allt. Fältet känner bara till de parkerade. */
  readonly #stilla: Lada[] = []
  readonly #rullar: boolean[] = [] // kryper den fram?
  #antalStilla = 0
  readonly #gras = new Uint8Array(GNX * GNZ)
  /** Husens väggar, för att veta om något är skymt: [ax, az, bx, bz ...]. */
  readonly #vaggar: Float32Array
  readonly #ut = { x: 0, z: 0 }
  readonly #kamera = { x: 0, y: 1000, z: 0 }
  #bild = 0
  #lopp = false
  /** Nästa gång två harar får för sig att jaga varandra. */
  #lek = 0
  /** Dit geten är på väg, och hur många gånger hon har bytt plats. Bocken håller sig i närheten. */
  readonly #flock = { x: 0, z: 0, nr: 0 }
  #bage_ = 0 // minsta avståndet längs bågen som provades sist
  #asfalt = 0 // så många meter av strålen låg på gatan

  constructor(falt: Falt, lage: Lage, kval: Kvalitet, fro = 0) {
    this.#falt = falt; this.#vinter = lage === 'jul'; this.#sr = slump(4110 + fro * 97)
    this.#sokare = new Sokare(falt); this.#sokare.forbered(HARE_.vana.r, RADJUR_.vana.r, HARE_.smal.r, RADJUR_.smal.r)
    this.harar = Array.from({ length: HARAR[lage][kval] }, (_, i) => new Djur('hare', i, HARE_, slump(4200 + i * 31 + fro * 101)))
    this.radjur = Array.from({ length: RADJUR[lage][kval] }, (_, i) => new Djur('radjur', i, RADJUR_, slump(4300 + i * 37 + fro * 103)))
    this.#alla = [...this.harar, ...this.radjur]
    this.#vaggar = Float32Array.from(falt.vaggar.filter((w) => w.slag === 'hus').flatMap((w) => [w.a[0], w.a[1], w.b[0], w.b[1]]))
    this.borja()
  }

  /** Ställer dem på vanliga platser, mitt i något. */
  borja() {
    this.#lopp = false; this.#lek = this.tid + mellan(this.#sr, 25, 45)
    for (const v of this.#alla) {
      const l = START[v.slag][v.nr], [x, z, yaw] = l[Math.floor(v.slump() * l.length) % l.length], p = this.#falt.plats(x, z, v.slag === 'hare' ? 0.6 : 1, 6, 1.5) ?? { x, z }
      this.#nolla(v); v.x = p.x; v.z = p.z; v.yaw = yaw + mellan(v.slump, -0.6, 0.6); v.syns = true
      v.ror.fart = v.ror.svang = 0; v.ror.blick[0] = v.ror.blick[1] = 0; v.ror.hallning = v.stilla = v.nr % 2 ? (v.slag === 'hare' ? 'sitt' : 'sta') : 'beta'; v.vana.fill(0); v.undvik.till = 0; v.antalSpar = 0
      v.vad = this.#ater(v); v.kul = 0.4
      this.#eget(v, true)
      this.#visa(v)
    }
    const g = this.radjur[0]
    if (g) { this.#flock.x = g.x; this.#flock.z = g.z }
  }

  /** I ett lopp är gatan kartarnas: de springer undan, gömmer sig bakom husen och försvinner när ingen ser det. Efteråt kommer de tillbaka på samma sätt. */
  lopp(pagar: boolean) {
    if (pagar === this.#lopp) return
    this.#lopp = pagar
    for (const v of this.#alla) {
      if (pagar) { if (v.syns && !this.#synlig(v.x, v.z)) this.#gom(v); this.#satt(v, this.#undanLoppet(v), 5) } else this.#satt(v, v.syns ? this.#vanligt(v) : this.#aterkommer(v), v.syns ? 0 : 5)
    }
  }

  stega(dt: number, o: Omgivning) {
    dt = Math.min(dt, 0.25)
    if (dt <= 0) return
    this.#lasIn(dt, o)
    const n = Math.ceil(dt / 0.034), d = dt / n
    for (let j = 0; j < n; j++) {
      this.tid += d; this.#bild++
      this.#sokare.stega(Math.min(600, Math.max(60, Math.round(22000 * d))))
      if (!this.#lopp && this.#bild % 30 === 0) this.#leken()
      for (let i = 0; i < this.#alla.length; i++) {
        const v = this.#alla[i]
        if (v.syns) this.#lev(v, d, (this.#bild + i) % 4 === 0)
        else this.#manus(v, d)
      }
    }
  }

  // --- Det de ser omkring sig ------------------------------------------------------------------------------------------------------------
  #lasIn(dt: number, o: Omgivning) {
    const { kamera: k, buller: b, alla, bilar } = o, F = this.#folk
    this.#kamera.x = k.x; this.#kamera.y = k.y; this.#kamera.z = k.z
    this.#en(0, dt, 'kamera', k.x, k.z, 1.5, !k.foljd && k.y - hojd(k.x, k.z) < 3.6, false)
    this.#en(1, dt, 'buller', b ? b.x : 0, b ? b.z : 0, 1, !!b, false)
    for (let i = 0; i < alla.length; i++) {
      // En katt är mindre än en nisse, och en nisse än ett barn. Regins varelser vet hur högt ögonen sitter
      const a = alla[i], ogon = (a as { k?: { ogon?: number } }).k?.ogon ?? 1.6
      this.#en(i + 2, dt, ogon < 0.4 ? 'katt' : ogon < 0.7 ? 'nisse' : 'folk', a.x, a.z, ogon, a.syns, a.y !== null)
    }
    for (let i = alla.length + 2; i < F.length; i++) F[i].finns = false
    // Bilarna: farten står i `v`, men åt vilket håll de rör sig får vi mäta själva, för de backar också
    const V = this.#vagnar
    this.#antalStilla = 0
    for (let i = 0; i < bilar.length; i++) {
      const c = bilar[i], m = (c as { matt?: { langd: number; bredd: number; redskap?: { bredd: number } } }).matt, q = V[i] ?? (V[i] = { x: c.x, z: c.z, yaw: c.yaw, at: c.yaw, v: 0, w: 0, l: 2.4, b: 0.95, finns: false, vilat: 9, ror: new Float32Array(40), vinklar: new Float32Array(8), delar: null })
      const dx = c.x - q.x, dz = c.z - q.z, l = langd(dx, dz), v = Math.abs(c.v), ny = !c.syns || !q.finns || l > v * dt * 2 + 1
      q.at = ny || l < 0.004 ? (v < 0.05 || ny ? c.yaw : q.at) : Math.atan2(dx, dz)
      q.w = ny ? 0 : q.w + (klamp(vinkel(c.yaw - q.yaw) / dt, -1.2, 1.2) - q.w) * (1 - Math.exp(-dt * 8))
      q.x = c.x; q.z = c.z; q.yaw = c.yaw; q.v = v; q.finns = c.syns; q.vilat = v < 0.25 ? q.vilat + dt : 0
      if (m) { q.l = m.langd / 2; q.b = (m.redskap?.bredd ?? m.bredd) / 2 }
      const D = (q.delar = (c as { delar?: readonly Lada[] }).delar ?? null)
      if (D) for (let j = 0; j < D.length && j < 8; j++) {
        const e = D[j], M = q.ror, k = j * 5, y = Math.atan2(e.s, e.c), n = ny || langd(e.x - M[k], e.z - M[k + 1]) > v * dt * 4 + 1, u = 1 - Math.exp(-dt * 10)
        M[k + 2] = n ? 0 : M[k + 2] + ((e.x - M[k]) / dt - M[k + 2]) * u; M[k + 3] = n ? 0 : M[k + 3] + ((e.z - M[k + 1]) / dt - M[k + 3]) * u; M[k + 4] = n ? 0 : M[k + 4] + (klamp(vinkel(y - q.vinklar[j]) / dt, -1.5, 1.5) - M[k + 4]) * u
        M[k] = e.x; M[k + 1] = e.z; q.vinklar[j] = y
      }
      if (!c.syns || v > 2.5) continue
      if (D) for (const e of D) this.#star(c, e.x, e.z, e.s, e.c, e.l, e.b, v > 0.25); else this.#star(c, c.x, c.z, Math.sin(c.yaw), Math.cos(c.yaw), q.l, q.b, v > 0.25)
    }
    for (let i = bilar.length; i < V.length; i++) V[i].finns = false
  }
  #star(vem: Lada['vem'], x: number, z: number, s: number, c: number, l: number, b: number, rullar: boolean) {
    this.#rullar[this.#antalStilla] = rullar
    const q = this.#stilla[this.#antalStilla] ?? (this.#stilla[this.#antalStilla] = { vem, x, z, s, c, l, b })
    q.vem = vem; q.x = x; q.z = z; q.s = s; q.c = c; q.l = l; q.b = b
    this.#antalStilla++
  }
  #en(i: number, dt: number, slag: Slag, x: number, z: number, ogon: number, finns: boolean, uppe: boolean) {
    const f = this.#folk[i] ?? (this.#folk[i] = { slag, x, z, ogon, vx: 0, vz: 0, fart: 0, uppe, finns: false, sedd: 0 }), dx = x - f.x, dz = z - f.z, l = langd(dx, dz)
    if (!finns || !f.finns || l > 12 * dt + 0.6) { f.vx = f.vz = 0; f.sedd = 0 } else { const s = 1 - Math.exp(-dt * 7); f.vx += (dx / dt - f.vx) * s; f.vz += (dz / dt - f.vz) * s; f.sedd += dt }
    f.slag = slag; f.x = x; f.z = z; f.ogon = ogon; f.fart = langd(f.vx, f.vz); f.uppe = uppe; f.finns = finns
  }
  /** Meter fritt, med bilarna som står i närheten. I ett lopp, och när en bil kommer, är gatans kant också en vägg. */
  #fritt(v: Djur, x: number, z: number, rullar = true) {
    let d = this.#falt.fritt(x, z)
    if (rullar) for (let i = 0; i < v.rullar.length; i++) { const e = tillLada(v.rullar[i], x, z) - 0.06; if (e < d) d = e }
    for (let i = 0; i < v.lador.length; i++) { const e = tillLada(v.lador[i], x, z) - 0.06; if (e < d) d = e }
    // Haren viker för rådjuret, och på gatan väntar den andra på den första: annars blir de stående mot varandra
    for (let i = 0; i < v.nara.length; i++) { const o = v.nara[i], e = langd(x - o.x, z - o.z) - (v.over === 2 && v.slag === 'hare' ? 0.1 : o.slag === 'hare' ? (v.slag === 'hare' ? 0.12 : -0.15) : v.slag === 'radjur' && v.over === 2 && o.nr > v.nr ? 0.05 : 0.4); if (e < d) d = e }
    if (v.vagg !== null) d = Math.min(d, this.#falt.gata(x, z) - v.vagg)
    return d < 0 ? 0 : d
  }
  #omkring(v: Djur) {
    v.lador.length = v.rullar.length = v.nara.length = 0
    for (const o of this.#alla) if (o !== v && o.syns && Math.abs(o.x - v.x) < 6 && Math.abs(o.z - v.z) < 6) v.nara.push(o)
    // `dit` = någon är på väg dit, men där står ingen än. Den som väl står där finns bland de stilla
    for (const q of this.#falt.bilar) if (!q.dit && langd(q.x - v.x, q.z - v.z) < q.l + 12) v.lador.push(q)
    for (let i = 0; i < this.#antalStilla; i++) { const q = this.#stilla[i]; if (langd(q.x - v.x, q.z - v.z) < q.l + 12) (this.#rullar[i] ? v.rullar : v.lador).push(q) }
  }
  /** Är det gräs här? (eller snö på gräset) */
  #gron(x: number, z: number) {
    const i = Math.floor((x - GX0) / RUTA), j = Math.floor((z - GZ0) / RUTA), k = j * GNX + i
    if (i < 0 || j < 0 || i >= GNX || j >= GNZ) return false
    return (this.#gras[k] ||= gronska(GX0 + (i + 0.5) * RUTA, GZ0 + (j + 0.5) * RUTA) > 0.7 ? 2 : 1) === 2
  }
  /** Skymmer ett hus eller en häck sikten längs marken? */
  #skymt(x: number, z: number, tx: number, tz: number) {
    const l = langd(tx - x, tz - z), n = Math.floor(l / 0.8)
    for (let i = 1; i < n; i++) if (this.#falt.fritt(x + ((tx - x) * i) / n, z + ((tz - z) * i) / n) <= 0) return true
    return false
  }
  /** Kan kameran se den som står här? Bara husen räknas, och från luften ser den över dem. */
  #synlig(x: number, z: number, langst = 150) {
    const k = this.#kamera, dx = x - k.x, dz = z - k.z
    if (langd(dx, dz) > langst) return false
    if (k.y - hojd(k.x, k.z) > 3.2) return true
    const W = this.#vaggar
    // Hela kroppen ska vara skymd, av samma hus eller olika
    for (const s of SIDOR) {
      const l = langd(dx, dz) || 1, ex = dx + (dz / l) * s, ez = dz - (dx / l) * s
      let dolt = false
      for (let i = 0; i < W.length && !dolt; i += 4) {
        const ax = W[i] - k.x, az = W[i + 1] - k.z, bx = W[i + 2] - W[i], bz = W[i + 3] - W[i + 1], n = ex * bz - ez * bx
        if (Math.abs(n) < 1e-9) continue
        const t = (ax * bz - az * bx) / n, u = (ax * ez - az * ex) / n
        dolt = t > 0.02 && t < 0.98 && u >= 0 && u <= 1
      }
      if (!dolt) return true
    }
    return false
  }

  /** Meter till bilen där den är om t sekunder, om den fortsätter svänga som nu. Med plog och allt: hjullastaren viker sig på mitten. */
  #tillBilen(q: Vagn, x: number, z: number, t: number) {
    const a = q.w * t, s = q.v * t, S = Math.sin(a), C = Math.cos(a), dx = x - q.x - Math.sin(q.at + a / 2) * s, dz = z - q.z - Math.cos(q.at + a / 2) * s, rx = dx * C - dz * S, rz = dz * C + dx * S
    if (Math.abs(rx) > q.l + 4 || Math.abs(rz) > q.l + 4) return 9
    if (!q.delar) { const Y = Math.sin(q.yaw), K = Math.cos(q.yaw); return Math.max(Math.abs(rx * Y + rz * K) - q.l, Math.abs(rx * K - rz * Y) - q.b) }
    // Varje del rör sig på sitt sätt: när lastaren svänger sveper plogen åt sidan
    let d = 9
    const D = q.delar, M = q.ror
    for (let i = 0; i < D.length && i < 8; i++) {
      const e = D[i], j = i * 5, b = M[j + 4] * t, Sh = Math.sin(b / 2), Ch = Math.cos(b / 2), Sb = Math.sin(b), Cb = Math.cos(b), ex = x - e.x - (M[j + 2] * Ch + M[j + 3] * Sh) * t, ez = z - e.z - (M[j + 3] * Ch - M[j + 2] * Sh) * t, s = e.s * Cb + e.c * Sb, c = e.c * Cb - e.s * Sb
      const l = Math.abs(ex * s + ez * c) - e.l, u = Math.abs(ex * c - ez * s) - e.b
      d = Math.min(d, l > 0 && u > 0 ? langd(l, u) : Math.max(l, u))
    }
    return d
  }
  /** Är punkten i bilens väg då, med m meter till godo? */
  #ivagen(q: Vagn, x: number, z: number, t: number, m: number) { return this.#tillBilen(q, x, z, t) < m }
  /** Hur illa det är att vara där då: 0 = utanför bilens väg, 1 = mitt i den. */
  #trangt(q: Vagn, x: number, z: number, t: number, m: number) { const d = this.#tillBilen(q, x, z, t); return d >= m ? 0 : Math.min(1, 0.2 + (m - d) / m) }
  /** Bilen som strax är här. */
  #bilen(v: Djur): Vagn | null {
    for (const q of this.#vagnar) {
      if (!q.finns || q.v < 0.25) continue
      const d = v.avst(q)
      if (d > q.v * 2.6 + q.l + 5) continue
      // Hjullastaren låter och svänger med plogen: från den går de i god tid
      if (q.delar && q.delar.length > 1 && this.#ivagen(q, v.x, v.z, 0.5, v.s.radd.bil * 2.3)) return q
      for (let t = 0; t <= 2.4; t += 0.2) if (this.#ivagen(q, v.x, v.z, t, v.s.r + 0.6)) return q
      const S = Math.sin(q.at), C = Math.cos(q.at), l = (v.x - q.x) * S + (v.z - q.z) * C
      if (l > 0 && l < q.v * 1.1 + q.l + 1.5 && Math.abs((v.x - q.x) * C - (v.z - q.z) * S) - q.b - v.s.r < v.s.radd.bil) return q
    }
    return null
  }
  /** Hinner den över innan någon kommer? `tc` = så lång tid tar det. */
  #ledigt(x: number, z: number, tc: number) {
    for (const q of this.#vagnar) {
      if (!q.finns) continue
      const dx = x - q.x, dz = z - q.z, d = langd(dx, dz) - q.l, bort = Math.sin(q.at) * dx + Math.cos(q.at) * dz < 0
      if (q.v < 0.25) { if (q.vilat < 4 && d < 6) return false; continue } // den som nyss stannade kör snart igen
      if (d < 5 || (!bort && d < Math.max(q.v, 3) * (tc + 1.4) + 4) || (bort && d < 9)) return false
    }
    return true
  }

  /** Så nära får den komma just nu. */
  #grans(v: Djur, i: number, f: Folk) {
    const d = Math.max(0.1, v.avst(f)), mot_ = f.fart > 0.15 ? (f.vx * (v.x - f.x) + f.vz * (v.z - f.z)) / (f.fart * d) : 0
    return v.s.radd[f.slag] * (f.fart < 0.25 ? 0.42 : mot_ > 0.55 ? Math.min(1.2, 0.95 + f.fart * 0.05) : 0.62) * (1 - 0.5 * v.vana[i & 63]) * (f.uppe ? 0.6 : 1)
  }
  /** Känner efter: vad är farligast? Den vänjer sig vid dem som inte kommer närmare. */
  #kanner(v: Djur, dt: number) {
    const h = v.hot, bil = this.#bilen(v)
    h.q = 9
    if (bil) { h.q = 0.1; h.x = bil.x; h.z = bil.z; h.slag = 'bil' }
    for (let i = 0; i < this.#folk.length; i++) {
      const f = this.#folk[i]
      const k = i & 63
      if (!f.finns) { v.vana[k] = Math.max(0, v.vana[k] - dt / 90); continue }
      const d = v.avst(f), R = v.s.radd[f.slag]
      if (d > R * 2.4) { v.vana[k] = Math.max(0, v.vana[k] - dt / 90); continue }
      let g = this.#grans(v, i, f)
      const kommer = f.fart > 0.25 && (f.vx * (v.x - f.x) + f.vz * (v.z - f.z)) / (f.fart * d) > 0.55
      v.vana[k] = klamp(v.vana[k] + (kommer ? (d < R ? -dt / 8 : 0) : dt / 14))
      if (d < g * 1.7 && d > 2 && this.#skymt(v.x, v.z, f.x, f.z)) g *= 0.5
      const q = d / g
      if (q < h.q) { h.q = q; h.x = f.x; h.z = f.z; h.slag = f.slag }
      // Lyfter huvudet och tittar, först en gång och sedan då och då
      if (q > 1 && (q < 1.7 || (kommer && q < 2.2)) && this.tid > v.vaken && !v.vikt && v.over !== 2) this.#vaknar(v, f, f.ogon, mellan(v.slump, 1.8, 4))
    }
    if (h.q >= 1 && this.tid > v.vaken && !v.vikt && v.over !== 2 && !v.vag) for (const q of this.#vagnar) {
      if (!q.finns || q.v < 1 || v.avst(q) > (v.slag === 'hare' ? 13 : 24) || Math.sin(q.at) * (v.x - q.x) + Math.cos(q.at) * (v.z - q.z) < 0) continue
      if (v.slump() < 0.6) this.#vaknar(v, q, 0.8, mellan(v.slump, 1.6, 3)); else v.vaken = this.tid + 5
      break
    }
  }
  /** Stannar upp och tittar. Manuset får vänta så länge. */
  #vaknar(v: Djur, o: { x: number; z: number }, y: number, sek: number) { v.paus = this.tid + sek; v.vaken = this.tid + sek + mellan(v.slump, 6, 15); v.ser = o; v.serY = y }

  // --- Varje steg ----------------------------------------------------------------------------------------------------------------------------
  #satt(v: Djur, m: Manus, vikt: number) {
    this.#nolla(v)
    v.manus = m; v.vikt = vikt
  }
  #nolla(v: Djur) {
    if (v.fraga) v.fraga.avbruten = true
    v.fraga = null; v.vag = null; v.framme = true; v.missade = false; v.fri = false; v.vill = 0; v.betar = v.brad = v.blickar = false; v.slutyaw = null; v.ser = null; v.paus = 0; v.rast = 1e9; v.kast = v.kastar = 0; v.steg = 0; v.vikt = 0; v.kant = v.segt = v.omtag = v.skynda = 0; v.vagg = null; v.trang = false
    if (v.over === 1) v.over = 0
  }
  #notera(vad: string, v: Djur) { this.rakning[vad] = (this.rakning[vad] ?? 0) + 1; this.logg?.(vad, v) }
  #manus(v: Djur, dt: number) {
    if (!v.manus) return
    const s = v.steg
    if (typeof s === 'number' ? s > dt : s === 'framme' ? !v.framme : !s()) { if (typeof s === 'number') v.steg = s - dt; return }
    const m = v.manus, nu = m.next()
    if (v.manus !== m) return
    if (nu.done) this.#eget(v); else v.steg = nu.value
  }
  #lev(v: Djur, dt: number, kann: boolean) {
    if (kann) {
      this.#omkring(v); this.#minns(v)
      this.#kanner(v, dt * 4)
      const h = v.hot
      if (h.slag === 'bil' && h.q < 1) { if (v.vikt < 4 || (v.vikt === 5 && v.over === 2)) { this.#notera('undan för bil', v); this.#satt(v, this.#flyr(v, h), 4) } }
      else if (h.q < 1 && v.vikt < 3) { this.#notera(`rädd för ${h.slag}`, v); this.#satt(v, this.#flyr(v, h), 3) }
      // Rådjuren hör ihop: springer den ena springer den andra
      if (v.vikt === 3 && v.slag === 'radjur' && this.tid - v.skramd < 1) for (const o of this.radjur) if (o !== v && o.syns && o.vikt < 3 && this.tid - o.skramd > 12 && o.avst(v) < 22) { o.hot.x = h.x; o.hot.z = h.z; o.hot.slag = h.slag; this.#satt(o, this.#flyr(o, o.hot, mellan(o.slump, 0.1, 0.45)), 3) }
    }
    const lugn = !v.vikt && this.tid < v.paus
    if (!lugn) { if (v.paus && this.tid >= v.paus) { v.paus = 0; v.ser = null } this.#manus(v, dt) }
    this.#flytta(v, dt, lugn)
    this.#isar(v, dt)
    this.#blick(v, dt)
    this.#visa(v)
  }

  /** Hur långt bågen är fri, högst `langt` meter. k = radianer per meter de första `sv` metrarna, sedan rakt fram. */
  #bage(v: Djur, k: number, langt: number, m: number, sv = 99) {
    let x = v.x, z = v.z, a = v.yaw, s = 0
    this.#bage_ = 9
    while (s < langt) {
      const d = Math.min(s < 0.3 ? 0.1 : 0.3, langt - s)
      if (s >= sv) k = 0
      a += k * d * 0.5; x += Math.sin(a) * d; z += Math.cos(a) * d; a += k * d * 0.5
      const f = this.#fritt(v, x, z)
      if (f < m) return s
      if (f < this.#bage_) this.#bage_ = f
      s += d
    }
    return langt
  }
  /** Hur långt det är fritt rakt åt ett håll. Bilar i rörelse räknas där de är när den kommer dit. */
  #strale(v: Djur, a: number, langt: number, fart: number, m: number) {
    const S = Math.sin(a), C = Math.cos(a)
    this.#asfalt = 0
    for (let s = 0.4; s < langt; s += 0.45) {
      const x = v.x + S * s, z = v.z + C * s, t = s / fart
      if (this.#fritt(v, x, z) < m) return s - 0.4
      if (this.#falt.gata(x, z) < 0.2) this.#asfalt += 0.45
      for (const q of this.#vagnar) if (q.finns && q.v > 0.25 && langd(q.x - x, q.z - z) < q.v * (t + 0.8) + q.l + 2 && (this.#ivagen(q, x, z, t, v.s.r + 0.7) || this.#ivagen(q, x, z, t + 0.5, v.s.r + 0.7))) return Math.max(0, s - 1.2)
    }
    return langt
  }

  #flytta(v: Djur, dt: number, lugn: boolean) {
    const R = v.ror, s = v.s, F = this.#falt, g = F.gata(v.x, v.z), b = v.brad || (g < 0 && !v.vag && !v.fri) ? 1 : 0
    let kurs = v.yaw, vill = 0, stopp = 99, letar = false, dit = 99
    if (g > -0.15 && v.over === 2) v.langs += dt; else v.langs = 0
    if (g < 0 && v.langs < 0.5) v.over = 2; else if ((g > 0.5 || v.langs >= 0.5) && v.over === 2) v.over = 0 // följer den kanten får den se sig om igen innan den går över
    const egen = v.vikt < 3 || (v.vikt < 5 && !!v.vag)
    if (v.vag) {
      const w = v.vag, n = w.length / 2, f = R.fart
      while (v.i < n - 1 && (langd(w[v.i * 2] - v.x, w[v.i * 2 + 1] - v.z) < 0.4 + f * 0.14 || ((this.#bild + v.nr) % 6 === 0 && g > 1.5 && F.gata(w[v.i * 2], w[v.i * 2 + 1]) > 1.5 && F.rakt(v.x, v.z, w[v.i * 2 + 2], w[v.i * 2 + 3], s.vana.r)))) v.i++
      const tx = w[v.i * 2], tz = w[v.i * 2 + 1], d0 = langd(tx - v.x, tz - v.z)
      let kvar = d0
      for (let i = v.i + 1; i < n; i++) kvar += langd(w[i * 2] - w[i * 2 - 2], w[i * 2 + 1] - w[i * 2 - 1])
      if (kvar < 0.25 + f * 0.08 || (v.i === n - 1 && kvar < 0.7 && Math.abs(vinkel(mot(v.x, v.z, tx, tz) - v.yaw)) > 1.2)) { v.framme = true; v.vag = null } else {
        kurs = mot(v.x, v.z, tx, tz); vill = v.vill; dit = d0
        if (v.over === 2 && !v.brad) vill = Math.max(vill, v.overfart)
        if (v.skynda > this.tid) vill = Math.max(vill, v.slag === 'hare' ? 8 : 5.5)
        const d = Math.abs(vinkel(kurs - v.yaw))
        // Så fort att svängen ryms före nästa punkt, och så att den hinner stanna vid den sista
        if (d > 0.25) { const q = d0 / (2 * Math.sin(Math.min(d, 1.57))); vill = Math.min(vill, Math.max(0.2, Math.min(Math.sqrt(s.sid * 0.8 * q), s.snurr[b] * 0.75 * q)) * (d > 1.7 ? 0.5 : 1)) }
        if (kvar < v.narmst - 0.3 || lugn || v.kant > 0.05) { v.narmst = lugn ? 1e9 : kvar; v.gickNar = this.tid } else if (this.tid - v.gickNar > 7) { v.gickNar = this.tid; v.segt = 9; v.forr.x = v.x; v.forr.z = v.z } // kommer inte närmare: ny väg
        // Kurvorna längre fram, långsammare där det är trångt. Punkter som ligger tätt är en och samma sväng
        for (let j = v.i, S = d0, hall = kurs, a = 0, l = 9; j < n - 1 && S < 12; j++) {
          const x = w[j * 2], z = w[j * 2 + 1], dx = w[j * 2 + 2] - x, dz = w[j * 2 + 3] - z, h = Math.atan2(dx, dz)
          a = vinkel(h - hall) + (l < 0.9 ? a : 0); hall = h; l = langd(dx, dz)
          if (Math.abs(a) > 0.4) vill = Math.min(vill, Math.sqrt(((s.sid * 1.1) / Math.abs(a)) * klamp((F.fritt(x, z) - s.r) / 0.8, 0.3, 1) + 2 * s.broms[b] * 0.7 * S))
          S += l
        }
        vill = Math.min(vill, Math.sqrt(2 * s.broms[b] * 0.65 * Math.max(0, kvar - 0.1)) + 0.15)
        const e = this.#vidGatan(v, g, dt)
        if (e < 98) { vill = Math.min(vill, e); stopp = e }
        // Ingen går spikrakt: haren vinglar lite, och flyr den kastar den sig åt sidorna
        if (v.kastar) { if (this.tid > v.kastat) { v.kastat = this.tid + mellan(v.slump, 0.35, 1); v.kast = -Math.sign(v.kast || 1) * mellan(v.slump, 0.3, 1) * v.kastar } } else v.kast = 0
        if (kvar > 2.5 && g > 1) kurs += (v.kast * mjuk((g - 1) / 1.5) + (v.slag === 'hare' ? 0.16 : 0.1) * Math.sin(this.tid * (v.slag === 'hare' ? 1.7 : 0.6) + v.fas * 3)) * mjuk((F.fritt(v.x, v.z) - 0.9) / 0.7)
      }
    } else if (v.fri) { kurs = v.kurs; vill = v.vill }
    else if (g < 0.35) {
      // Blev stående på asfalten (letar väg, eller blev avbruten): ut åt sidan så länge
      const gx = F.gata(v.x + 0.7, v.z) - F.gata(v.x - 0.7, v.z), gz = F.gata(v.x, v.z + 0.7) - F.gata(v.x, v.z - 0.7)
      kurs = langd(gx, gz) > 0.05 ? Math.atan2(gx, gz) : v.yaw; vill = v.slag === 'hare' ? 4 : 1.6; letar = true
    }
    if (lugn && v.over !== 2 && !letar) vill = 0
    if (egen) v.vagg = v.over || g < 0.35 ? null : Math.min(0.2, (v.vag ? Math.min(g, v.lagst) : g) - s.vana.r * 0.75 - 0.1) // bara den som har sett sig om går ut på gatan, men längs kanten får den gå
    // Reser sig först
    if (vill > 0 && (R.hallning === 'ligg' || v.rest > 0)) { if (R.hallning === 'ligg') { v.rest = v.slag === 'hare' ? 0.12 : v.brad ? 0.4 : 1.3; v.stilla = 'sta' } v.rest -= dt; if (v.rest > 0) vill = 0 } else v.rest = 0

    if (vill < 0.02 && R.fart < 0.04) {
      // Står still. Vrider sig bara om den ska titta åt ett annat håll
      R.fart = 0
      const d = v.slutyaw === null || v.stilla === 'ligg' ? 0 : vinkel(v.slutyaw - v.yaw), w = klamp(d * 3.5, -s.vrid, s.vrid)
      if (v.slutyaw !== null && Math.abs(d) < 0.04) v.slutyaw = null
      R.svang += klamp(w - R.svang, -dt * s.ryck * 0.5, dt * s.ryck * 0.5)
      if (Math.abs(R.svang) < 1e-3) R.svang = 0
      if (R.svang) { this.#vrid(v, dt); this.#nosfritt(v, dt) }
      return
    }
    // Ligger målet bakom den vänder den nästan på stället innan den sätter fart
    const bak = Math.abs(vinkel(kurs - v.yaw))
    const vand = s.vand * (v.brad && v.over === 2 ? 2.2 : 1)
    if (bak > 1.1 && vill > vand) vill += (vand - vill) * mjuk((bak - 1.1) / 0.8)
    // Bågen den vill ta, och en rad andra om den inte är fri
    const f = R.fart, fe = Math.max(f, Math.min(vill, 0.8), 0.35), wm = Math.min(s.snurr[b], s.sid / fe), har = this.#fritt(v, v.x, v.z), m = marginal(s, har, v.trang ? s.smal.r : s.vana.r * 0.75 + Math.min(0.3, f * 0.03))
    const langt = Math.max(s.nos + 0.35, Math.min((f * f) / (2 * s.broms[1]) + f * 0.22 + s.nos + 0.35, 8, dit + 0.3)), d = vinkel(kurs - v.yaw), snabb = v.slag === 'hare' ? 5 : b ? 4 : 2.2
    let w = klamp(d * snabb, -wm, wm), l = this.#bage(v, w / fe, langt, m, w ? (Math.abs(d) * fe) / Math.abs(w) : 0)
    if (l < langt - 0.01) {
      let bast = -99
      const T = Math.min(0.5, langt / fe), stopp1 = (f * f) / (2 * s.broms[1]) + s.nos * 0.7
      for (let i = -6; i <= 6; i++) {
        const q = (wm * i) / 6, e = this.#bage(v, q / fe, langt, m), p = -Math.abs(vinkel(d - q * T)) - 3.2 * (1 - e / langt) - Math.max(0, stopp1 - e) * 5 + Math.min(0.5, this.#bage_) * 0.4 - Math.abs(q - R.svang) * 0.02
        if (p > bast) { bast = p; w = q; l = e }
      }
      if (l < langt) vill = Math.min(vill, Math.sqrt(2 * s.broms[1] * 0.75 * Math.max(0, l - s.nos * 0.7)))
    }
    // Kommer den ingen vart framåt vrider den sig mot det håll där det är öppet
    if ((l < 0.32 || (v.sparr > this.tid && Math.abs(d) > 0.5) || (f < 0.35 && bak > 0.9 && l < langt - 0.01)) && f < 0.6) {
      const o = this.#oppet(v, kurs)
      let e = vinkel(o - v.yaw)
      const bakat = v.klamd > this.tid
      if (bakat) {
        const x = v.x + Math.sin(o) * 0.4 * dt, z = v.z + Math.cos(o) * 0.4 * dt
        if (this.#fritt(v, x, z) >= Math.min(s.r, har) && this.#nos(v, x, z) >= Math.min(0.04, this.#nos(v))) { v.x = x; v.z = z }
      }
      if (v.sparr > this.tid && Math.abs(e) > 0.15 && Math.sign(e) !== v.at) e += v.at * TVA
      R.fart = Math.max(0, f - s.broms[1] * dt)
      const vrid = Math.min(s.snurr[1], s.vrid * (b ? 3 : 1.3))
      R.svang += klamp(klamp(e * 4, -vrid, vrid) - R.svang, -dt * s.ryck, dt * s.ryck)
      this.#vrid(v, dt); if (!bakat) this.#nosfritt(v, dt)
      this.#fast(v, dt)
      return
    }
    R.fart = Math.max(0, f + klamp(vill - f, -s.broms[stopp < 98 || v.brad || l < langt ? 1 : 0] * dt, s.acc[b] * dt))
    // Den som ska vända går en liten båge och vrider sig inte på fläcken
    R.svang += klamp(w - R.svang, -s.ryck * dt, s.ryck * dt)
    const tak = Math.min(s.snurr[1], (s.sid * 1.15) / Math.max(R.fart, 0.35)); R.svang = klamp(R.svang, -tak, tak)
    this.#vrid(v, dt)
    this.#fram(v, R.fart * dt)
    if (vill > 0.2 || v.vag) this.#fast(v, dt)
  }
  /** Så fritt är det framför nosen. */
  #nos(v: Djur, x = v.x, z = v.z) {
    const nx = x + Math.sin(v.yaw) * v.s.nos, nz = z + Math.cos(v.yaw) * v.s.nos
    let d = this.#falt.fritt(nx, nz)
    for (let i = 0; i < v.lador.length; i++) d = Math.min(d, tillLada(v.lador[i], nx, nz))
    return Math.max(0, d)
  }
  /** Vrider kroppen, men inte så att nosen går in i en vägg eller häck: då får den ta andra hållet. */
  #vrid(v: Djur, dt: number) {
    const forr = v.yaw, f0 = this.#nos(v)
    v.yaw = vinkel(forr + v.ror.svang * dt)
    const f1 = this.#nos(v)
    if (f1 > 0.1 || f1 >= f0) return
    v.yaw = forr
    // Först kliver den undan lite (nosfritt). Hjälper inte det tar den andra hållet
    if (this.tid - v.tog > 0.5) v.togs = this.tid
    v.tog = this.tid
    if (this.tid - v.togs < 0.35) { v.ror.svang *= 0.5; return }
    if (this.tid < v.sparr) v.klamd = this.tid + 1.2
    v.at = -Math.sign(v.ror.svang); v.sparr = this.tid + 5.7 / (v.s.vrid * 1.3); v.ror.svang = 0
  }
  /** Vrider den sig på stället kliver den undan lite, så att nosen inte hamnar i häcken. */
  #nosfritt(v: Djur, dt: number) {
    const u = this.#ut, n = v.s.nos + 0.12
    for (let i = 0; i < v.lador.length; i++) {
      const q = v.lador[i], e = tillLada(q, v.x, v.z)
      if (e >= n) continue
      const gx = tillLada(q, v.x + 0.05, v.z) - e, gz = tillLada(q, v.x, v.z + 0.05) - e, l = langd(gx, gz) || 1, x = v.x + (gx / l) * 0.45 * dt, z = v.z + (gz / l) * 0.45 * dt
      if (this.#fritt(v, x, z) >= Math.min(v.s.smal.r, this.#fritt(v, v.x, v.z))) { v.x = x; v.z = z; return }
    }
    if (this.#falt.fritt(v.x, v.z) >= n) return
    this.#falt.putta(v.x, v.z, n, u)
    const dx = u.x - v.x, dz = u.z - v.z, l = langd(dx, dz), h = Math.min(1, (0.45 * dt) / (l || 1))
    if (this.#fritt(v, v.x + dx * h, v.z + dz * h) >= Math.min(v.s.smal.r, this.#fritt(v, v.x, v.z))) { v.x += dx * h; v.z += dz * h }
  }
  #fram(v: Djur, steg: number) {
    const F = this.#falt, u = this.#ut, x = v.x + Math.sin(v.yaw) * steg, z = v.z + Math.cos(v.yaw) * steg, forr = this.#fritt(v, v.x, v.z)
    u.x = x; u.z = z
    if (F.fritt(x, z) < v.s.r + 0.02) {
      F.putta(x, z, v.s.r + 0.03, u)
      // Knuffen åt sidan får vara liten: annars glider den på sned längs häcken
      const S = Math.sin(v.yaw), C = Math.cos(v.yaw), dx = u.x - v.x, dz = u.z - v.z, fram = klamp(dx * S + dz * C, 0, steg), hogst = fram * 0.35 + 0.002, sida = klamp(dx * C - dz * S, -hogst, hogst)
      if (fram < steg * 0.6) v.ror.fart *= 0.85
      u.x = v.x + S * fram + C * sida; u.z = v.z + C * fram - S * sida
    }
    const nu = this.#fritt(v, u.x, u.z)
    if (nu < v.s.r && nu < forr) { v.ror.fart *= 0.6; return }
    const n0 = this.#nos(v), n1 = this.#nos(v, u.x, u.z)
    if (n1 < (v.trang ? 0.02 : 0.1) && n1 < n0) { v.ror.fart *= 0.6; return }
    v.x = u.x; v.z = u.z
  }
  /** Har den kört fast? Ny väg, och till slut ett nytt mål. På gatan går den av åt sidan i stället. */
  #fast(v: Djur, dt: number) {
    if (v.segt < 9 && langd(v.x - v.forr.x, v.z - v.forr.z) > 0.5) { v.forr.x = v.x; v.forr.z = v.z; v.segt = 0; return }
    if ((v.segt += dt) < (v.over === 2 ? 0.7 : 1.4) || v.kant > 0.05) return
    v.segt = 0
    if (!v.vag) { if (v.fri) v.kurs = this.#oppet(v, v.kurs + 1.5); return }
    if (v.omtag++ < (v.over === 2 ? 0 : 2)) { const q = v.vill, p = v.fri; this.#sok(v); v.vill = q; v.fri = p } else { v.framme = v.missade = true; v.vag = null; this.#notera('fast', v) }
  }
  /** Det mest öppna hållet i närheten av `kurs`. */
  #oppet(v: Djur, kurs: number) {
    let bast = -99, ut = kurs
    const m = marginal(v.s, this.#fritt(v, v.x, v.z), v.s.r + 0.1)
    for (let i = 0; i < 20; i++) { const a = kurs + (i / 20) * TVA, l = this.#strale(v, a, 3.5, 2, m), p = l - Math.abs(vinkel(a - kurs)) * 0.8; if (p > bast) { bast = p; ut = a } }
    return vinkel(ut)
  }
  /** Två kroppar tar inte samma plats: den som rör sig håller ut lite. */
  #isar(v: Djur, dt: number) {
    for (const o of this.#alla) {
      if (o === v || !o.syns) continue
      const dx = v.x - o.x, dz = v.z - o.z, vill = v.slag === 'radjur' || o.slag === 'radjur' ? (v.slag === o.slag ? 1.15 : 0.9) : 0.6
      if (Math.abs(dx) > vill || Math.abs(dz) > vill) continue
      const d = langd(dx, dz) || 0.01
      if (d >= vill) continue
      const u = Math.min(vill - d, (0.28 + v.ror.fart * 0.1) * dt), x = v.x + (dx / d) * u, z = v.z + (dz / d) * u
      if ((v.ror.fart > 0.05 || o.ror.fart < 0.05) && this.#fritt(v, x, z) > v.s.smal.r && (v.stilla !== 'ligg' || v.ror.fart > 0)) { v.x = x; v.z = z }
    }
  }

  /** Högsta farten med tanke på gatan längre fram på vägen, eller 99. Här står den och ser sig om innan den går över. */
  #vidGatan(v: Djur, g: number, dt: number): number {
    v.lagst = 9
    const s = v.s, f = v.ror.fart, b = v.brad ? 1 : 0
    if (v.over === 2) {
      // Ute på gatan, och nu kommer någon: då springer den
      if (this.#bild % 3 === 0) for (const q of this.#vagnar) if (q.finns && q.v > 0.25 && v.avst(q) < q.v * 3.2 + 7 && Math.sin(q.at) * (v.x - q.x) + Math.cos(q.at) * (v.z - q.z) > 0) v.skynda = this.tid + 1.2
      v.kant = 0
      return 99
    }
    if (g > 6 + f) { v.over = 0; v.kant = 0; return 99 }
    // Var börjar gatan, och hur bred är den där?
    const w = v.vag!, stopp = (f * f) / (2 * s.broms[b] * 0.8) + s.kant + 0.3
    let fran = -1, till = -1, x = v.x, z = v.z, gatx = 0, gatz = 0, S = 0
    for (let i = v.i; i < w.length / 2 && till < 0 && S < stopp + 18; i++) {
      const dx = w[i * 2] - x, dz = w[i * 2 + 1] - z, l = langd(dx, dz), n = Math.max(1, Math.ceil(l / 0.4))
      for (let j = 1; j <= n; j++) {
        const px = x + (dx * j) / n, pz = z + (dz * j) / n, q = this.#falt.gata(px, pz), e = S + (l * j) / n
        if (q < v.lagst) v.lagst = q
        if (fran < 0) { if (q < 0.1) { fran = e; if (e > stopp) return 99 } } else if (q > 0.3) { till = e; gatx = px; gatz = pz; break } else { gatx = px; gatz = pz }
      }
      x = w[i * 2]; z = w[i * 2 + 1]; S += l
      if (fran < 0 && S > stopp) return 99
    }
    if (fran < 0) { v.kant = 0; return 99 }
    if (till < 0) till = Math.max(fran + 1, S)
    if (!v.kant) { v.kant = 1e-3; const r = v.slump; v.tveka = v.brad ? 0 : v.slag === 'hare' ? (r() < 0.45 ? 0 : mellan(r, 0.5, 2)) : mellan(r, 1.2, 3.2); v.overfart = v.brad ? v.vill : v.slag === 'hare' ? mellan(r, 6, 9) : r() < 0.3 ? 2.6 : mellan(r, 1.1, 1.35) }
    const tc = till / v.overfart + (v.slag === 'hare' ? 0.7 : 1.4), mx = (this.#pa(v, fran, 0) + gatx) / 2, mz = (this.#pa(v, fran, 1) + gatz) / 2
    const fritt = !this.#lopp && this.#ledigt(mx, mz, tc) && this.#ledigt(v.x, v.z, tc)
    if (v.over === 1) { v.kant = 1e-3; if (fritt || fran < (f * f) / (2 * s.broms[1]) + 0.15) return 99; v.over = 0 }
    if (fritt && v.tveka <= 0) { v.over = 1; this.#notera(`${v.slag} över gatan`, v); return 99 }
    if (f < 0.3 && fran < s.kant + 0.8) {
      v.kant += dt; v.tveka -= dt
      if (v.brad && v.kant > 0.8) { v.vag = null; v.framme = v.missade = true; v.kant = 0 } // kommer inte över: åt ett annat håll
      if (v.kant > 24) { v.vag = null; v.framme = v.missade = true; v.kant = 0; this.#notera('gav upp vid gatan', v) }
    }
    else if (f > 0.8) v.kant = 1e-3 // är inte framme vid kanten än
    return Math.sqrt(2 * s.broms[b] * 0.8 * Math.max(0, fran - s.kant))
  }
  /** Punkten s meter fram på vägen, x eller z. */
  #pa(v: Djur, s: number, led: 0 | 1) {
    const w = v.vag!
    let x = v.x, z = v.z
    for (let i = v.i; i < w.length / 2; i++) { const dx = w[i * 2] - x, dz = w[i * 2 + 1] - z, l = langd(dx, dz); if (s <= l) return led ? z + (dz * s) / (l || 1) : x + (dx * s) / (l || 1); s -= l; x = w[i * 2]; z = w[i * 2 + 1] }
    return led ? z : x
  }

  #blick(v: Djur, dt: number) {
    const b = v.ror.blick, m = v.ser ?? (v.blickar ? v.sikte : null), h = v.ror.hallning, langst = v.slag === 'hare' ? 0.95 : 1.5
    let a = 0, u = 0
    if (m && h !== 'tvatta' && h !== 'beta') {
      const y = v.ser ? hojd(m.x, m.z) + v.serY : v.sikte.y, d = Math.max(0.4, langd(m.x - v.x, m.z - v.z)), t = vinkel(mot(v.x, v.z, m.x, m.z) - v.yaw)
      a = klamp(t, -langst, langst); u = klamp(Math.atan2(y - hojd(v.x, v.z) - v.s.ogon, d), -0.5, 0.6)
      // Räcker inte halsen vrider den på sig
      if (Math.abs(t) > langst + 0.15 && v.ror.fart < 0.04 && v.stilla !== 'ligg' && v.slutyaw === null) v.slutyaw = vinkel(v.yaw + t - Math.sign(t) * langst * 0.5)
    } else if (v.ror.fart > 0.3) a = klamp(v.ror.svang * 0.14, -0.45, 0.45)
    const s = 1 - Math.exp(-dt * (v.brad ? 9 : 5))
    b[0] += (a - b[0]) * s; b[1] += (u - b[1]) * s
  }
  /** Hållningen, och det som står i listan "Följ någon". */
  #visa(v: Djur) {
    const R = v.ror, f = R.fart, hare = v.slag === 'hare', lugn = !v.vikt && this.tid < v.paus, vantar = v.kant > 0.05 && f < 0.1
    if (f > 0.1) R.hallning = v.betar ? 'beta' : f > v.s.spring + (R.hallning === 'spring' ? -0.5 : 0.2) ? 'spring' : 'ga'
    else R.hallning = Math.abs(R.svang) > 0.25 && v.stilla !== 'ligg' ? 'sta' : lugn || vantar ? (v.stilla === 'ligg' ? 'ligg' : 'spana') : v.stilla
    v.gor = v.vad; v.intresse = v.kul
    if (v.over === 2 && f > 0.3) { v.gor = hare || f > 3 ? 'springer över gatan' : 'går över gatan'; v.intresse = hare ? 0.85 : 0.82 }
    else if (vantar) { v.gor = 'väntar vid gatan'; v.intresse = 0.6 }
    else if (lugn && f < 0.1 && v.stilla !== 'ligg') { v.gor = hare ? 'sätter sig upp och spanar' : 'lyfter huvudet och spanar'; v.intresse = Math.max(v.kul, 0.5) }
    if (v.vikt < 5) v.intresse = Math.max(v.intresse, f > 5 ? 0.88 : f > 3.2 ? 0.7 : hare && f > 1 ? 0.55 : 0)
  }

  // --- Ta sig någonstans ---------------------------------------------------------------------------------------------------------------------
  /** Skicka iväg den. Är det fritt rakt fram går den på en gång, annars när sökaren har svarat. */
  #sand(v: Djur, x: number, z: number, fart: number, trang = false) {
    v.trang = trang
    if (v.fraga) v.fraga.avbruten = true
    v.fraga = null; v.framme = v.missade = false; v.vill = fart; v.vag = null; v.i = 0; v.omtag = 0; v.segt = 0; v.kant = 0; v.narmst = 1e9; v.gickNar = this.tid; v.mal.x = x; v.mal.z = z; v.forr.x = v.x; v.forr.z = v.z
    if (v.avst(v.mal) < 0.2) { v.framme = true; return }
    let gata = false
    for (let i = 0, n = Math.ceil(v.avst(v.mal) / 1.5); i <= n && !gata; i++) gata = this.#falt.gata(v.x + ((x - v.x) * i) / n, v.z + ((z - v.z) * i) / n) < 0.4
    if (!gata && this.#falt.rakt(v.x, v.z, x, z, v.s.vana.r)) v.vag = new Float32Array([x, z]); else this.#sok(v)
  }
  #sok(v: Djur) {
    v.vag = null
    const a = this.#fran(v), f = (v.fraga = this.#sokare.fraga({
      ax: a.x, az: a.z, bx: v.mal.x, bz: v.mal.z, vana: this.#lopp ? { ...v.s.vana, hinder: 2.2 } : v.trang ? v.s.smal : v.s.vana, svar: (l) => {
        if (v.fraga !== f) return
        if (!l && !v.trang) { v.trang = true; this.#sok(v); return } // står den i en trång öppning får den klämma sig ut
        // Ett hål i en häck som visar sig ligga ett kvarter bort är ingen väg till gräset bredvid
        if (l && v.vikt < 2) {
          let s = langd(l[0] - v.x, l[1] - v.z)
          for (let i = 2; i < l.length; i += 2) s += langd(l[i] - l[i - 2], l[i + 1] - l[i - 1])
          if (!v.trang && !v.omvag && s > 22 + 2.2 * v.avst(v.mal)) l = null
          else if (v.slag === 'radjur' && s > 38) v.vill = Math.max(v.vill, mellan(v.slump, 1.9, 2.6)) // långt att gå: i trav
        }
        v.fraga = null; v.i = 0; v.vag = l; v.narmst = 1e9; v.gickNar = this.tid
        if (!l) { v.framme = v.missade = true; this.#notera('ingen bra väg', v) }
      }
    }))
  }
  #stanna(v: Djur) { if (v.fraga) v.fraga.avbruten = true; v.fraga = null; v.vag = null; v.framme = true; v.vill = 0 }
  *#ga(v: Djur, p: Punkt, fart: number): Manus { this.#sand(v, p.x, p.z, fart); yield 'framme'; v.betar = false }

  /** Härifrån räknas vägarna. Står den i en springa mellan två rutor i kartan tas stället den nyss stod på. */
  #fran(v: Djur): Punkt { const p = v.spar; HAR.x = v.x; HAR.z = v.z; if (v.antalSpar && langd(v.x - p[0], v.z - p[1]) < 0.45) { HAR.x = p[0]; HAR.z = p[1] } return HAR }
  /** Hittar den dit? */
  #nar(v: Djur, x: number, z: number) { const a = this.#fran(v); return this.#sokare.nar(a.x, a.z, x, z, v.s.vana.r) }
  /** Lägger ut brödsmulor när den är i en vrå. */
  #minns(v: Djur) {
    const p = v.spar, n = v.antalSpar
    if (this.#sokare.nar(v.x, v.z, MITTEN.x, MITTEN.z, v.s.vana.r)) { p[0] = v.x; p[1] = v.z; v.antalSpar = 1 } else if (n && n < 80 && !v.trang && langd(v.x - p[n * 2 - 2], v.z - p[n * 2 - 1]) > 0.4) { p[n * 2] = v.x; p[n * 2 + 1] = v.z; v.antalSpar++ }
  }
  /** Har den hamnat i en vrå som vägarna inte når, letar den sig ut genom närmaste öppning. */
  *#loss(v: Djur): Manus {
    const inne = (q: Vana) => this.#sokare.nar(v.x, v.z, MITTEN.x, MITTEN.z, q.r) || (q === v.s.vana && this.#nar(v, MITTEN.x, MITTEN.z)), hare = v.slag === 'hare'
    if (inne(v.s.vana)) return
    this.#notera('ur en vrå', v)
    v.vad = hare ? 'skuttar vidare' : 'går sakta vidare'; v.kul = 0.45; v.stilla = 'sta'
    // Samma väg ut som in, från den brödsmula som ligger närmast
    let n = 0
    for (let i = 0, d = 1.5; i < v.antalSpar; i++) { const e = langd(v.x - v.spar[i * 2], v.z - v.spar[i * 2 + 1]); if (e < d) { d = e; n = i + 1 } }
    if (n > 1 || inne(v.s.smal)) {
      this.#sand(v, n > 1 ? v.spar[0] : MITTEN.x, n > 1 ? v.spar[1] : MITTEN.z, hare ? 1.5 : 0.9, true)
      if (n > 1) { if (v.fraga) (v.fraga as Fraga).avbruten = true; v.fraga = null; v.framme = false; v.vag = new Float32Array(n * 2); for (let i = 0; i < n; i++) { v.vag[i * 2] = v.spar[(n - 1 - i) * 2]; v.vag[i * 2 + 1] = v.spar[(n - 1 - i) * 2 + 1] } }
      yield () => v.framme || inne(v.s.vana)
      v.trang = false
      if (inne(v.s.vana)) { this.#stanna(v); return }
    }
    // Helt instängd, kanske av en bil: väntar, och byter plats när ingen ser den
    v.vad = 'sitter och spanar'; v.stilla = hare ? 'sitt' : 'sta'
    yield 20
    if (!inne(v.s.vana) && !this.#synlig(v.x, v.z)) { this.#gom(v); this.#satt(v, this.#aterkommer(v), 5) }
  }
  /** Hur bra platsen är för att stanna på, eller -99. Gräs, luft omkring, inte intill gatan, en bil eller någon som skrämmer den. */
  #duger(v: Djur, x: number, z: number, luft: number, gata: number) {
    const F = this.#falt, hare = v.slag === 'hare'
    if (utom(x, z) > 0 || F.fritt(x, z) < luft || F.gata(x, z) < gata || !this.#gron(x, z)) return -99
    if (!this.#vinter && langd(x - MATTAN.x, z - MATTAN.z) < MATTAN.r) return -99
    let p = 0
    if (x > 4 || x < -100) p -= 0.8
    if (!v.nr && !iOmradet(x, z, 20)) p -= hare ? 3 : 1.2 // den första haren är alltid i närheten av ringen
    for (const q of F.bilar) if (langd(q.x - x, q.z - z) < q.l + 1.8) return -99
    for (let i = 0; i < this.#folk.length; i++) { const f = this.#folk[i]; if (f.finns) { const d = langd(f.x - x, f.z - z) / v.s.radd[f.slag]; if (d < 0.6) return -99; if (d < 1.5) p -= (1.5 - d) * 2.5 } }
    for (const o of this.#alla) if (o !== v && o.syns) { const d = langd(o.x - x, o.z - z), minst = v.slag === 'radjur' && o.slag === 'radjur' ? 2.6 : 1.6; if (d < minst) return -99 }
    if (this.tid < v.undvik.till) { const d = langd(v.undvik.x - x, v.undvik.z - z); if (d < 22) p -= (22 - d) * 0.2 }
    return p
  }
  /** En plats i närheten, helst framåt. */
  #nara(v: Djur, r0: number, r1: number, om: Punkt = v, n = 12): Punkt | null {
    const r = v.slump, hare = v.slag === 'hare'
    let bast = -50, ut: Punkt | null = null
    for (let i = 0; i < n; i++) {
      const a = om === v ? v.yaw + (r() + r() - 1) * 2.6 : r() * TVA, d = mellan(r, r0, r1), x = om.x + Math.sin(a) * d, z = om.z + Math.cos(a) * d, p = this.#duger(v, x, z, hare ? 0.7 : 1.15, hare ? 1.2 : 2.6) + r()
      if (p > bast && this.#nar(v, x, z)) { bast = p; ut = { x, z } }
    }
    return ut
  }
  /** En plats längre bort, i något av reviren. */
  #langre(v: Djur): Punkt | null {
    const r = v.slump, hare = v.slag === 'hare', l = hare ? REVIR[v.nr % REVIR.length] : RADJURSREVIR, k = this.#kamera
    let bast = -50, ut: Punkt | null = null, sum = 0, j = 0
    for (const q of l) sum += q[1]
    for (let i = 0; i < 36; i++) {
      if (i % 12 === 0) { if (ut) break; let u = !hare && !i && !iOmradet(v.x, v.z) && r() < 0.92 ? 0 : r() * sum; for (j = 0; j < l.length - 1 && (u -= l[j][1]) > 0;) j++ }
      const q = l[j][0], x = mellan(r, q[0], q[1]), z = mellan(r, q[2], q[3]), d = v.avst({ x, z })
      if (d < 9) continue
      let p = this.#duger(v, x, z, hare ? 0.8 : 1.4, hare ? 1.6 : 3.8) + r() * 2.2 - d * (hare ? 0.012 : 0.025)
      // Hellre där någon kan se den, men inte tätt inpå
      const e = langd(k.x - x, k.z - z)
      if (v.nr === 0 && e > 9 && e < 45 && k.y < 40) p += 0.9
      if (p > bast && this.#nar(v, x, z)) { bast = p; ut = { x, z } }
    }
    return ut
  }

  // --- Det de gör -------------------------------------------------------------------------------------------------------------------------------
  #ater(v: Djur) { return this.#vinter ? (v.slag === 'hare' ? 'letar efter gräs under snön' : 'krafsar fram gräs ur snön') : 'äter gräs' }
  #vanligt(v: Djur, forst = false): Manus { return v.slag === 'hare' ? this.#haren(v, forst) : v.nr ? this.#bocken(v, forst) : this.#geten(v, forst) }
  #eget(v: Djur, forst = false) { this.#satt(v, this.#lopp ? this.#undanLoppet(v) : this.#vanligt(v, forst), this.#lopp ? 5 : 0) }
  /** Tittar sig omkring en stund: på något som rör sig, eller bara ut i luften. */
  *#spanar(v: Djur, h: Hallning, sek: number): Manus {
    const r = v.slump, slut = this.tid + sek
    v.stilla = h; v.blickar = true
    while (this.tid < slut) {
      let o: { x: number; z: number } | null = null, d = v.slag === 'hare' ? 22 : 34
      if (r() < 0.45) { for (const f of this.#folk) if (f.finns && f.fart > 0.3 && v.avst(f) < d) { o = f; d = v.avst(f) } for (const q of this.#alla) if (q !== v && q.syns && q.ror.fart > 1 && v.avst(q) < d) { o = q; d = v.avst(q) } }
      const a = o ? mot(v.x, v.z, o.x, o.z) : v.yaw + mellan(r, -1.2, 1.2)
      v.sikte.x = o ? o.x : v.x + Math.sin(a) * 9; v.sikte.z = o ? o.z : v.z + Math.cos(a) * 9; v.sikte.y = hojd(v.x, v.z) + v.s.ogon + (o ? 0 : mellan(r, -0.6, 1.6))
      yield Math.min(mellan(r, 1.1, 3.2), Math.max(0.3, slut - this.tid))
    }
    v.blickar = false
  }
  /** Ett litet skutt eller några steg framåt medan den äter. */
  *#lite(v: Djur, fart: number, langt: number, betar: boolean): Manus {
    const r = v.slump, m = v.slag === 'hare' ? 0.5 : 0.9
    for (let i = 0; i < 6; i++) {
      const a = v.yaw + (r() + r() - 1) * (0.7 + i * 0.5), x = v.x + Math.sin(a) * langt, z = v.z + Math.cos(a) * langt
      if (this.#duger(v, x, z, m, v.slag === 'hare' ? 0.8 : 2) < -20 || !this.#falt.rakt(v.x, v.z, x, z, v.s.r + 0.12)) continue
      this.#sand(v, x, z, fart); v.betar = betar
      yield 'framme'
      v.betar = false
      return
    }
  }

  *#haren(v: Djur, forst: boolean): Manus {
    const r = v.slump, trogt = this.#vinter ? 1.5 : 1
    for (; ; forst = false) {
      yield* this.#loss(v)
      if (this.#vinter && !forst && r() < 0.3) yield* this.#sparet(v)
      // Betar en stund: några tuggor, ett kort skutt, några till
      const n = 2 + Math.floor(r() * 3)
      for (let i = 0; i < n; i++) {
        v.vad = this.#ater(v); v.kul = 0.36; v.stilla = 'beta'
        yield mellan(r, 3, 7) * trogt
        if (r() < 0.35) { v.vad = 'sitter och spanar'; v.kul = 0.42; yield* this.#spanar(v, r() < 0.6 ? 'spana' : 'sitt', mellan(r, 1.5, 4.5) * trogt) }
        v.stilla = 'sta'
        if (r() < 0.8) yield* this.#lite(v, mellan(r, 0.8, 1.6), mellan(r, 0.4, 1.5), false)
      }
      const u = !v.nr && !iOmradet(v.x, v.z, 20) ? 9 : r() // den första går hem om den har sprungit för långt bort
      if (u < 0.22) { v.vad = 'tvättar sig'; v.kul = 0.5; v.stilla = 'tvatta'; yield mellan(r, 4, 9); v.stilla = 'sitt'; yield mellan(r, 0.6, 2) }
      else if (u < 0.3 * trogt) { v.vad = 'ligger och vilar'; v.kul = 0.16; v.stilla = 'ligg'; yield mellan(r, 12, 30) * trogt; v.stilla = 'sitt'; yield mellan(r, 0.5, 1.5) }
      const w = u > 1 ? 9 : r() * trogt, p = w < 0.3 ? this.#nara(v, 9, 24) : w < 0.68 ? this.#nara(v, 3, 11) : null
      if (p && w < 0.3) {
        // Glädjerus: över gräset med tvära kast, bara för att det går
        v.vad = 'rusar över gräset'; v.kul = 0.85; v.kastar = 0.9; v.brad = true; this.#notera('hare rusar', v); yield* this.#ga(v, p, mellan(r, 6.8, 9.5)); v.kastar = 0; v.brad = false; v.vad = 'har satt sig att pusta'; v.kul = 0.5; yield* this.#spanar(v, 'sitt', mellan(r, 1.5, 4))
      } else if (p) { v.vad = 'skuttar vidare'; v.kul = 0.5; this.#notera('hare skuttar', v); yield* this.#ga(v, p, mellan(r, 1.4, 2.8)) }
      else { const q = this.#langre(v); if (q) yield* this.#skuttar(v, q) }
      v.omvag = v.missade
      if (v.missade) yield mellan(r, 0.4, 1.2)
      v.stilla = 'sta'
    }
  }
  /** En längre väg i skutt, med stopp för att sitta upp och se sig om. */
  *#skuttar(v: Djur, p: Punkt): Manus {
    const r = v.slump
    v.vad = 'skuttar vidare'; v.kul = 0.55; this.#notera('hare flyttar', v)
    this.#sand(v, p.x, p.z, mellan(r, 2, 3.1))
    v.stilla = 'sta'
    let nasta = this.tid + mellan(r, 4, 9)
    yield () => {
      if (v.framme) return true
      if (this.tid > nasta && v.vag && v.over === 0 && !v.kant && this.#falt.gata(v.x, v.z) > 1.5) {
        nasta = this.tid + mellan(r, 6, 13)
        const u = r()
        if (u < 0.55) { v.paus = this.tid + mellan(r, 1, 2.6); v.ser = null; v.blickar = true; const a = v.yaw + mellan(r, -1.1, 1.1); v.sikte.x = v.x + Math.sin(a) * 9; v.sikte.z = v.z + Math.cos(a) * 9; v.sikte.y = hojd(v.x, v.z) + 0.6 } else v.vill = u < 0.75 ? mellan(r, 5, 7.5) : mellan(r, 1.6, 3)
      }
      return false
    }
    v.blickar = false
  }
  /** Sitt eget spår i snön, från gräset vid 66 över gatan till triangeln eller tillbaka. */
  *#sparet(v: Djur): Manus {
    const S = SPARET, n = S.length, fram = v.avst(S[0]) < v.avst(S[n - 1]), r = v.slump
    this.#notera('hare i spåret', v)
    for (let i = 0; i < n; i++) {
      v.vad = 'följer sitt eget spår'; v.kul = 0.58; v.stilla = 'sta'
      yield* this.#ga(v, S[fram ? i : n - 1 - i], mellan(r, 1.7, 2.6))
      if (v.missade) return
      if (r() < 0.45 && this.#falt.gata(v.x, v.z) > 1.2) yield* this.#spanar(v, r() < 0.5 ? 'spana' : 'sitt', mellan(r, 1.5, 5))
    }
  }

  // --- Två harar jagar varandra -------------------------------------------------------------------------------------------------------------
  /** Då och då får två harar som är i närheten av varandra för sig att springa ikapp. */
  #leken() {
    if (this.harar.length < 2 || this.tid < this.#lek) return
    this.#lek = this.tid + 4
    for (const a of this.harar) for (const b of this.harar) {
      if (a === b || a.vikt || b.vikt || !a.syns || !b.syns || a.stilla === 'ligg' || a.over || b.over || a.avst(b) > 38 || ((!a.nr || !b.nr) && !iOmradet(a.x, a.z, 16))) continue
      const p = this.#oppen(a)
      if (!p) continue
      this.#lek = this.tid + mellan(this.#sr, 55, 125)
      this.#notera('jakt', a)
      const slut = { t: 0, klar: false }
      this.#satt(a, this.#jagas(a, b, p, slut), 1); this.#satt(b, this.#jagar(b, a, slut), 1)
      return
    }
  }
  /** En öppen gräsyta i närheten, med plats för cirklar. */
  #oppen(v: Djur): (Punkt & { r: number }) | null {
    const r = this.#sr
    for (let i = 0; i < 8; i++) {
      const a = r() * TVA, d = mellan(r, 0, 12), x = v.x + Math.sin(a) * d, z = v.z + Math.cos(a) * d
      if (this.#duger(v, x, z, 1.4, 5) < -1) continue
      let R = 0
      for (const q of [6.5, 5.2, 4]) { let bra = true; for (let k = 0; k < 14 && bra; k++) { const px = x + Math.sin((k / 14) * TVA) * q, pz = z + Math.cos((k / 14) * TVA) * q; bra = this.#falt.fritt(px, pz) > 0.7 && this.#falt.gata(px, pz) > 1.4 && this.#gron(px, pz) } if (bra) { R = q; break } }
      if (R && this.#nar(v, x, z)) return { x, z, r: R }
    }
    return null
  }
  /** Den som springer först: cirklar runt en punkt, och vänder tvärt. */
  *#jagas(v: Djur, o: Djur, p: Punkt & { r: number }, slut: { t: number; klar: boolean }): Manus {
    const r = v.slump
    v.vad = 'väntar på en annan hare'; v.kul = 0.7
    if (v.avst(p) > p.r + 1) yield* this.#ga(v, p, 3)
    v.ser = o; v.serY = 0.3; v.stilla = 'spana'
    const T = this.tid + 14
    yield () => v.avst(o) < 3.2 || this.tid > T || o.vikt !== 1
    if (v.avst(o) > 5 || o.vikt !== 1) { slut.klar = true; return }
    v.ser = null; v.stilla = 'sta'; v.vad = 'springer ifrån en annan hare'; v.kul = 0.93; v.brad = v.fri = true
    slut.t = this.tid + mellan(r, 9, 19)
    let hall = r() < 0.5 ? 1 : -1, radie = p.r * 0.7, fart = 7, nasta = this.tid + 1.5, kast = 0
    yield () => {
      if (this.tid > slut.t || o.vikt !== 1) return true
      if (this.tid > nasta) {
        nasta = this.tid + mellan(r, 0.7, 2.4); radie = p.r * mellan(r, 0.3, 0.95); fart = mellan(r, 6, 8.6)
        if (r() < 0.5) { hall = -hall; kast = this.tid + 0.35; this.#notera('tvärt kast', v) }
      }
      const a = mot(p.x, p.z, v.x, v.z), d = v.avst(p)
      v.kurs = a + hall * (Math.PI / 2 + klamp((d - radie) * 0.55, -0.9, 1.1)); v.vill = this.tid < kast ? 3.6 : d > p.r * 1.3 ? 5 : fart
      return false
    }
    slut.klar = true; v.fri = v.brad = false; v.vill = 0
    v.vad = 'har satt sig att pusta'; v.kul = 0.6; v.ser = o; v.serY = 0.3; v.stilla = 'sitt'
    yield mellan(r, 1.5, 4); v.ser = null
    yield* this.#spanar(v, 'spana', mellan(r, 1, 3))
  }
  /** Den som jagar: siktar strax bakom den andra och håller sig ett par meter efter. */
  *#jagar(v: Djur, o: Djur, slut: { t: number; klar: boolean }): Manus {
    const r = v.slump
    v.vad = 'skuttar fram till en annan hare'; v.kul = 0.7; v.stilla = 'sta'
    let nasta = 0
    yield () => {
      if (slut.klar || slut.t || o.vikt !== 1) return true
      if (v.avst(o) < 2.6) { v.vag = null; v.framme = true; v.ser = o; v.serY = 0.3; v.stilla = 'spana' } else if (this.tid > nasta) { nasta = this.tid + 1.6; const a = mot(o.x, o.z, v.x, v.z), p = this.#falt.plats(o.x + Math.sin(a) * 1.8, o.z + Math.cos(a) * 1.8, 0.4, 2, 0.8); if (p && !v.fraga) this.#sand(v, p.x, p.z, 4.4) }
      return false
    }
    if (slut.klar || !slut.t) return
    v.ser = null; v.vag = null; v.framme = true; v.stilla = 'sta'; v.vad = 'jagar en annan hare'; v.kul = 0.95; v.brad = v.fri = true
    yield () => {
      if (slut.klar || o.vikt !== 1) return true
      const d = v.avst(o), S = Math.sin(o.yaw), C = Math.cos(o.yaw)
      v.kurs = mot(v.x, v.z, o.x - S * 0.7, o.z - C * 0.7); v.vill = klamp(o.ror.fart + (d - 1.7) * 1.6, d < 1 ? 0.8 : 2.5, 9.4)
      return false
    }
    v.fri = v.brad = false; v.vill = 0; v.vad = 'har satt sig att pusta'; v.kul = 0.6; v.stilla = 'sitt'
    yield mellan(r, 1.5, 3.5)
    if (r() < 0.5) { v.vad = 'tvättar sig'; v.stilla = 'tvatta'; yield mellan(r, 3, 6) }
  }

  // --- Rådjuren ----------------------------------------------------------------------------------------------------------------------------------
  /** Betar med huvudet nere, lyfter det, tar några steg och betar igen. */
  *#betarRadjur(v: Djur, klar: () => boolean): Manus {
    const r = v.slump, slut = this.tid + mellan(r, 7, 17)
    while (this.tid < slut && !klar()) {
      v.vad = this.#ater(v); v.kul = 0.45; v.stilla = 'beta'
      const T = this.tid + mellan(r, 3, 7)
      yield () => this.tid > T || klar()
      if (!klar() && r() < 0.75) yield* this.#lite(v, mellan(r, 0.22, 0.4), mellan(r, 0.5, 1.6), true)
    }
    v.stilla = 'sta'; v.vad = 'lyfter huvudet och spanar'; v.kul = 0.5
    yield* this.#spanar(v, r() < 0.7 ? 'spana' : 'sta', mellan(r, 2, 5.5))
  }
  *#vilar(v: Djur, klar: () => boolean): Manus {
    const r = v.slump, T = this.tid + mellan(r, 45, 110)
    v.vad = 'har lagt sig i gräset'; if (this.#vinter) v.vad = 'har lagt sig i snön'
    v.kul = 0.22; this.#notera('rådjur ligger', v)
    v.stilla = 'ligg'
    while (this.tid < T && !klar()) yield* this.#spanar(v, 'ligg', mellan(r, 5, 12))
    v.stilla = 'sta'; v.vad = 'reser sig'; v.kul = 0.45
    yield mellan(r, 1.6, 3)
  }
  /** Går lugnt, och stannar då och då för att lyssna. */
  *#vandrar(v: Djur, p: Punkt, fart: number): Manus {
    const r = v.slump
    v.vad = 'går sakta vidare'; v.kul = 0.6; v.stilla = 'sta'
    this.#sand(v, p.x, p.z, fart)
    let nasta = this.tid + mellan(r, 7, 16)
    yield () => {
      if (v.framme) return true
      if (this.tid > nasta && v.vag && v.over === 0 && !v.kant && this.#falt.gata(v.x, v.z) > 2) { nasta = this.tid + mellan(r, 12, 26); v.paus = this.tid + mellan(r, 1.6, 4); v.ser = null; v.blickar = true; const a = v.yaw + mellan(r, -1.3, 1.3); v.sikte.x = v.x + Math.sin(a) * 12; v.sikte.z = v.z + Math.cos(a) * 12; v.sikte.y = hojd(v.x, v.z) + 1 }
      return false
    }
    v.blickar = false
  }
  *#geten(v: Djur, forst: boolean): Manus {
    const r = v.slump, trogt = this.#vinter ? 1.3 : 1, F = this.#flock, aldrig = () => false
    for (let forsok = 0; ; forst = false) {
      if (!forst && this.tid - v.skramd < 25 && this.#duger(v, v.x, v.z, 1, 2.5) > -50) { F.x = v.x; F.z = v.z; F.nr++ } // har just sprungit: betar här i stället för att gå vidare med en gång
      else if (!forst) {
        yield* this.#loss(v)
        const p = this.#langre(v)
        if (!p) { yield 2; continue }
        F.x = p.x; F.z = p.z; F.nr++; this.#notera('rådjur flyttar', v)
        yield* this.#vandrar(v, p, mellan(r, 0.95, 1.25))
        v.omvag = v.missade
        if (v.missade) { F.x = v.x; F.z = v.z; yield 1; if (forsok++ < 3) continue }
        forsok = 0
      }
      for (let i = 0, n = Math.round((4 + r() * 4) * trogt * (iOmradet(v.x, v.z) ? 1.5 : 0.4)); i < n; i++) {
        yield* this.#betarRadjur(v, aldrig)
        if (r() < 0.55) { const p = this.#nara(v, 3, 9); if (!p) i += 3; else { v.vad = 'går sakta vidare'; v.kul = 0.5; yield* this.#ga(v, p, mellan(r, 0.8, 1.1)) } }
        if (i === 1 && r() < 0.3) yield* this.#vilar(v, aldrig)
      }
    }
  }
  /** Bocken gör som geten, i hennes närhet. */
  *#bocken(v: Djur, forst: boolean): Manus {
    const r = v.slump, F = this.#flock, get = this.radjur[0]
    let nr = forst ? F.nr : -1
    const klar = () => nr !== F.nr
    for (;;) {
      if (klar() || (v.avst(F) > 15 && v.avst(get) > 13)) {
        nr = F.nr
        yield mellan(r, 0.8, 3)
        yield* this.#loss(v)
        const p = this.#nara(v, 3, 7.5, F, 24) ?? this.#nara(v, 3, 8)
        if (p) yield* this.#vandrar(v, p, mellan(r, 1.1, 1.3)); else yield 2
        v.omvag = v.missade
        if (v.missade) yield 1.5
        continue
      }
      if (get.stilla === 'ligg' && r() < 0.4) yield* this.#vilar(v, () => klar() || get.stilla !== 'ligg')
      else yield* this.#betarRadjur(v, klar)
      if (!klar() && r() < 0.35) { const p = this.#nara(v, 3, 7.5, get); if (p) { v.vad = 'går sakta vidare'; v.kul = 0.5; yield* this.#ga(v, p, mellan(r, 0.8, 1.1)) } }
    }
  }

  // --- Rädslan -----------------------------------------------------------------------------------------------------------------------------------
  /** Bort från det som skrämde den. Först dit det är öppet, och så snart sökaren har svarat till ett ställe långt därifrån. */
  *#flyr(v: Djur, h: Hot, efter = 0): Manus {
    const r = v.slump, s = v.s, hare = v.slag === 'hare', liten = h.slag === 'nisse' || h.slag === 'katt' ? 0.5 : 1, fart = mellan(r, s.flykt[0], s.flykt[1]), langst = h.slag === 'bil' ? mellan(r, 6, 12) : mellan(r, s.langt[0], s.langt[1]) * liten, fran = { x: h.x, z: h.z }
    v.skramd = this.tid; v.vad = 'springer undan'; v.kul = 0.9; v.brad = true; v.stilla = v.stilla === 'ligg' ? 'ligg' : 'spana'
    if (efter) yield efter
    v.fri = true; v.vill = fart; v.vagg = this.#falt.gata(v.x, v.z) > 0.35 ? 0.1 : null; v.kurs = this.#falt.gata(v.x, v.z) < 0.4 || this.#korNara(v) ? this.#undan(v, fart, fran) : this.#flyktkurs(v, fran, fart); v.over = this.#falt.gata(v.x, v.z) < 0 ? 2 : 0
    if (h.slag !== 'bil') { const p = this.#fristad(v, fran, liten); if (p) { this.#sand(v, p.x, p.z, fart); v.fri = true; if (hare) v.kastar = 0.75 } }
    const T = this.tid, x0 = v.x, z0 = v.z
    let nasta = 0, kast = T + mellan(r, 0.5, 1.1), sned = 0, sag = T, sokt = T + 0.6
    yield () => {
      const g = this.#falt.gata(v.x, v.z), ut = langd(v.x - x0, v.z - z0)
      if (v.hot.q < 1.3) { sag = this.tid; fran.x = v.hot.x; fran.z = v.hot.z }
      const f = v.ror.fart, lugnt = g > 1.5 && this.#falt.gata(v.x + Math.sin(v.yaw) * f * f * 0.06, v.z + Math.cos(v.yaw) * f * f * 0.06) > 1 // stannar den nu blir det inte på gatan
      if (lugnt && this.tid > sag + 0.25 && (ut > langst || this.tid > T + 9 || (h.slag === 'bil' && ut > 3 && this.tid > sag + 0.8))) return true
      if (v.vag) {
        v.vill = fart
        // Leder vägen rakt mot den som skrämmer den? Då hellre åt ett öppet håll
        const w = v.vag, d = v.avst(fran), a = Math.abs(vinkel(mot(v.x, v.z, w[v.i * 2], w[v.i * 2 + 1]) - mot(v.x, v.z, fran.x, fran.z)))
        if (d > s.radd.folk * 0.8 || a > 0.9) return false
        v.vag = null
      }
      if (v.framme && !v.fraga && ut > langst * 0.6 && lugnt && this.tid > sag + 0.4) return true
      if (this.tid > nasta) {
        nasta = this.tid + 0.12
        if (hare && this.tid > kast) { kast = this.tid + mellan(r, 0.4, 1); sned = mellan(r, -0.8, 0.8) }
        if (g < 0.4 && !v.fraga && this.tid > sokt && this.#ledigt(v.x, v.z, 1)) {
          // Kommer inte av gatan av sig själv: söker en öppning
          sokt = this.tid + 2.5
          const p = this.#avfran(v)
          if (p) { this.#sand(v, p.x, p.z, fart); v.fri = true; return false }
        }
        if (g < 0.4 || this.#korNara(v)) { nasta = this.tid + 0.2; v.vagg = null; v.kurs = this.#undan(v, fart, fran); return false }
        v.vill = fart
        v.vagg = g > 0.35 && (v.fraga || !this.#ledigt(v.x, v.z, 2)) ? 0.1 : null // kör någon där, eller letar den än efter en väg, springer den inte ut på gatan
        v.kurs = this.#flyktkurs(v, fran, fart) + sned * mjuk((this.#falt.fritt(v.x, v.z) - 1) / 0.6)
      }
      return this.tid > T + 14 && lugnt
    }
    // Stannar, vänder sig om och tittar
    if (v.fraga) { v.fraga.avbruten = true; v.fraga = null }
    v.fri = false; v.vag = null; v.framme = true; v.vill = 0; v.kastar = 0; v.vagg = null
    yield () => v.ror.fart < 0.05
    v.brad = false; v.vikt = 2; v.vad = 'tittar tillbaka'; v.kul = 0.65; v.stilla = 'spana'; v.ser = fran; v.serY = 1.2
    v.undvik.x = fran.x; v.undvik.z = fran.z; v.undvik.till = this.tid + 45; v.vaken = this.tid + 8
    this.#notera('lugn igen', v)
    v.slutyaw = vinkel(mot(v.x, v.z, fran.x, fran.z) + (r() < 0.5 ? 0.7 : -0.7))
    yield mellan(r, 2.5, 6)
    v.ser = null
  }
  /** Kör någon här i närheten just nu? */
  #korNara(v: Djur) { for (const q of this.#vagnar) if (q.finns && q.v > 0.25 && v.avst(q) < q.v * 2.4 + q.l + 5) return true; return false }
  /** När någon kör: provar i tanken att springa åt varje håll, med svängen och allt (men inte rakt bakåt: då vet den inte åt vilket håll den ska vända), och tar det som snabbast leder av gatan utan att korsa bilens väg. Vid sidan av gatan håller den sig där. */
  #undan(v: Djur, fart: number, fran: Punkt | null) {
    const F = this.#falt, { s } = v, m = marginal(s, this.#fritt(v, v.x, v.z, false), s.vana.r), ute = F.gata(v.x, v.z) < 0.4, hall = this.tid - v.valde < 0.6, T = 0.1, langst = ute ? 2.8 : 1.6, d0 = fran ? v.avst(fran) : 0, nagon = this.#korNara(v)
    if (ute && nagon) fart = Math.max(fart, s.flykt[1]) // allt vad den har
    let bast = 99, ut = v.yaw, vill = fart
    for (let i = 0; i <= 25; i++) {
      // De två sista: den kurs den redan har, för den byter bara om en annan är klart bättre, och att stå kvar
      if ((i === 24 && (!hall || Math.abs(vinkel(v.kurs - v.yaw)) > 2.6)) || (i === 25 && !nagon)) continue
      const a = i < 24 ? v.yaw + (i / 11.5 - 1) * 2.5 : i === 24 ? v.kurs : v.yaw, till = i < 25 ? fart : 0
      let x = v.x, z = v.z, yaw = v.yaw, f = v.ror.fart, sv = v.ror.svang, t = 0, p = i < 24 ? 0 : i === 24 ? -0.5 : ute ? 1.5 : 0.6, korsar = false, tog = false
      for (; t < langst; t += T) {
        const d = vinkel(a - yaw), bak = Math.abs(d), vand = s.vand * (ute ? 2.2 : 1), mal = bak > 1.1 && till > vand ? till + (vand - till) * mjuk((bak - 1.1) / 0.8) : till
        f = Math.max(0, f + klamp(mal - f, -s.broms[1] * T, s.acc[1] * T))
        const w = Math.min(s.snurr[1], s.sid / Math.max(f, 0.8))
        sv += klamp(klamp(d / T, -w, w) - sv, -s.ryck * T, s.ryck * T); yaw += sv * T; x += Math.sin(yaw) * f * T; z += Math.cos(yaw) * f * T
        if (this.#fritt(v, x, z, false) < m && f > 0.2) {
          // En häck. Ute på gatan: hellre längs den mot en öppning. Vid sidan av den: blir stående, och då räknas det som kör förbi
          if (ute) { p += F.gata(x, z) > 0.45 ? 1 : 7 - t * 2; break }
          x -= Math.sin(yaw) * f * T; z -= Math.cos(yaw) * f * T
          if (!tog) { tog = true; p += 2.6 - t + f * 0.15 }
          f = 0
        }
        for (const q of this.#vagnar) if (q.finns && q.v > 0.25) p += Math.max(this.#trangt(q, x, z, t + T, s.r + 0.45), this.#trangt(q, x, z, t + 0.4, s.r + 0.45)) * (t < 1 ? 1.6 : 0.8)
        const g = F.gata(x, z)
        if (ute) { if (g > 0.6 && i < 25) break } else if (g < 0.2 && !korsar) { korsar = true; p += 4 }
      }
      p += ute ? t : fran ? -Math.min(8, langd(x - fran.x, z - fran.z) - d0) * 0.15 : 0
      if (p < bast) { bast = p; ut = a; vill = till }
    }
    v.vill = vill; v.valde = this.tid
    return vinkel(ut)
  }
  /** Det håll där det är längst fritt bort från hotet, utan att vända mer än nödvändigt eller springa ut framför en bil. */
  #flyktkurs(v: Djur, fran: Punkt, fart: number) {
    const bort = mot(fran.x, fran.z, v.x, v.z), har = this.#fritt(v, v.x, v.z), m = marginal(v.s, har, v.s.vana.r * 0.85), f = v.ror.fart, inne = this.#nar(v, MITTEN.x, MITTEN.z) // inte in i en återvändsgränd
    let bast = -99, ut = bort
    for (let i = 0; i < 24; i++) {
      const a = bort + (i / 24) * TVA, l = this.#strale(v, a, 11, Math.max(4, fart), m), x = v.x + Math.sin(a) * l * 0.8, z = v.z + Math.cos(a) * l * 0.8, g = this.#falt.gata(x, z)
      const p = l * 0.32 + 2.2 * Math.cos(a - bort) - Math.abs(vinkel(a - v.yaw)) * (0.25 + f * 0.08) - (g < 0.5 ? 1.2 : 0) - this.#asfalt * 0.3 - (l < 1.5 ? 4 : 0) - (inne && !this.#sokare.nar(x, z, MITTEN.x, MITTEN.z, v.s.vana.r) ? 2.5 : 0) + Math.min(6, langd(x - fran.x, z - fran.z) - v.avst(fran)) * 0.2 - utom(x, z) * 0.6
      if (p > bast) { bast = p; ut = a }
    }
    return ut
  }
  /** Ligger gatan emellan? */
  #over(ax: number, az: number, bx: number, bz: number) {
    const n = Math.ceil(langd(bx - ax, bz - az) / 1.5)
    for (let i = 1; i < n; i++) if (this.#falt.gata(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n) < 0) return true
    return false
  }
  /** Ett ställe att springa till: långt från alla som skrämmer den, och helst på samma sida om gatan när någon kör. */
  #fristad(v: Djur, fran: Punkt, k: number): Punkt | null {
    const r = v.slump, hare = v.slag === 'hare', bort = mot(fran.x, fran.z, v.x, v.z), [d0, d1] = v.s.langt
    let bast = -40, ut: Punkt | null = null
    for (let i = 0; i < 22; i++) {
      const a = bort + (r() + r() - 1) * 1.9, d = mellan(r, d0, d1) * k, x = v.x + Math.sin(a) * d, z = v.z + Math.cos(a) * d
      const p = this.#duger(v, x, z, hare ? 0.6 : 1.1, hare ? 1.4 : 3) - Math.abs(vinkel(a - bort)) * 1.2 + r() - (this.#over(v.x, v.z, x, z) ? (hare ? 1 : 2.5) : 0)
      if (p > bast && this.#nar(v, x, z)) { bast = p; ut = { x, z } }
    }
    return ut
  }

  // --- Loppet -------------------------------------------------------------------------------------------------------------------------------------
  #gom(v: Djur) { v.syns = false; v.ror.fart = v.ror.svang = 0; v.ror.hallning = v.stilla = 'sta'; this.#notera('gömd', v) }
  /** Närmaste plats en bit från gatan som den kan ta sig till. */
  #avfran(v: Djur): Punkt | null {
    const r = v.slump, m = v.s.vana.r
    let bast = 99, ut: Punkt | null = null
    for (let i = 0; i < 60; i++) {
      const a = r() * TVA, d = mellan(r, 2, 22), x = v.x + Math.sin(a) * d, z = v.z + Math.cos(a) * d
      if (d < bast && this.#falt.fritt(x, z) > m && this.#falt.gata(x, z) > 2.2 && this.#nar(v, x, z)) { bast = d; ut = { x, z } }
    }
    return ut
  }
  *#undanLoppet(v: Djur): Manus {
    const F = this.#falt, r = v.slump, hare = v.slag === 'hare'
    // Den som är på gatan eller intill den springer av åt närmaste håll
    if (v.syns && F.gata(v.x, v.z) < 1.8) {
      v.vad = 'springer undan'; v.kul = 0.8; v.brad = v.fri = true; v.vill = hare ? 8 : 6
      const T = this.tid + 9
      let nasta = 0
      // Kanten närmast, så att den rör sig med en gång. Är det häck eller mur där får sökaren visa vägen till en öppning
      const p = this.#avfran(v)
      if (p) { this.#sand(v, p.x, p.z, hare ? 8 : 6); v.brad = v.fri = true }
      yield () => {
        if (!v.vag && this.tid > nasta) { nasta = this.tid + 0.4; v.kurs = this.#undan(v, 6, null) }
        return F.gata(v.x, v.z) > 1.9 || this.tid > T
      }
      this.#stanna(v)
      v.fri = false; v.vill = 0
    }
    v.vagg = 1.35
    let nasta = 0
    const klar = () => { if (!v.syns) return true; if (this.tid > nasta) { nasta = this.tid + 0.3; if (!this.#synlig(v.x, v.z)) this.#gom(v) } return !v.syns }
    for (let n = 0; v.syns; n++) {
      // Bakom ett hus på samma sida om gatan
      const sida = F.sida(v.x, v.z)
      let bast = -40, p: Punkt | null = null
      for (let i = 0; i < 40; i++) {
        const a = r() * TVA, d = mellan(r, 6, 60), x = v.x + Math.sin(a) * d, z = v.z + Math.cos(a) * d
        if (F.sida(x, z) !== sida) continue
        const q = this.#duger(v, x, z, hare ? 0.5 : 0.95, 4) + (this.#synlig(x, z) ? 0 : 4) + Math.min(12, F.gata(x, z)) * 0.15 - d * 0.02 + r()
        if (q > bast && this.#nar(v, x, z)) { bast = q; p = { x, z } }
      }
      if (p && n < 5) {
        v.vad = 'springer undan'; v.kul = 0.5; v.brad = true; v.stilla = 'sta'
        this.#sand(v, p.x, p.z, hare ? 7 : 5.5)
        yield () => klar() || v.framme
        v.brad = false
      }
      v.vad = 'håller sig undan'; v.kul = 0.2; v.stilla = hare ? 'sitt' : 'sta'
      const T = this.tid + mellan(r, 6, 14)
      yield () => klar() || this.tid > T
    }
    yield () => false
  }
  /** Efter loppet: dyker upp på en vanlig plats som kameran inte ser. */
  *#aterkommer(v: Djur): Manus {
    const r = v.slump, hare = v.slag === 'hare'
    for (let n = 0; ; n++) {
      yield mellan(r, 0.3, 0.8)
      // Står kameran i luften ser den allt i närheten: då kommer den in från kanten av trakten, långt bort
      const ute = n > 6 ? { x: mellan(r, -106, 20), z: mellan(r, -72, 62) } : null, p = ute ? (this.#duger(v, ute.x, ute.z, hare ? 0.8 : 1.4, 3) > -20 && this.#sokare.nar(MITTEN.x, MITTEN.z, ute.x, ute.z, v.s.vana.r) ? ute : null) : this.#langre(v)
      if (!p || this.#synlig(p.x, p.z, n > 6 ? (this.#kamera.y - hojd(this.#kamera.x, this.#kamera.z) > 3.2 ? 85 : 132) : 150)) continue
      v.x = p.x; v.z = p.z; v.syns = true; v.vad = this.#ater(v); v.kul = 0.4; v.yaw = r() * TVA - Math.PI; v.antalSpar = 0
      this.#visa(v)
      if (v === this.radjur[0]) { this.#flock.x = p.x; this.#flock.z = p.z; this.#flock.nr++ }
      this.#notera('tillbaka', v)
      return
    }
  }
}

/** Är punkten inne i ringen, eller högst så många meter utanför den? För provet och för den som vill veta om någon är i närheten. */
export function iOmradet(x: number, z: number, m = 24) {
  let inne = false, d = 1e9
  for (let a = 0, b = SLINGA.length - 1; a < SLINGA.length; b = a++) {
    const [ax, az] = SLINGA[a], [bx, bz] = SLINGA[b], ex = bx - ax, ez = bz - az, u = klamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))
    if (az > z !== bz > z && x < (ex * (z - az)) / ez + ax) inne = !inne
    d = Math.min(d, langd(x - ax - ex * u, z - az - ez * u))
  }
  return inne || d < m
}
