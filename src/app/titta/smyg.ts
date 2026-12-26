/**
 * "Livet på gatan": en kamera som letar upp det som händer. Den flyger snabbt dit, stannar ungefär tre meter snett ovanför så att man ser var på gatan
 * det är, och hänger med om den som visas rör sig. Sedan vidare till nästa, eller tidigare om något skymmer eller det händer något roligare.
 */
import { MathUtils, Vector3, type PerspectiveCamera } from 'three/webgpu'
import { hojd } from '../../varld/gata/hojd'
import type { Foljbar } from '../../varld/liv/typer'
import { AVFYRNING, FEST } from '../../varld/nyar/platser'
import { tabla } from '../../varld/nyar/tabla'
import { Busblick, farUpp, mitten, tillSmallen } from './bus'
import { narmasteGata, type Gang } from './ga'
import { VEGAS } from './folj'
import { Himmelsblick, MINUT } from './himmel'
import { friHojd, iBuske, iKrona, takSkymmer, underTak, vaxtSkymmer } from './hinder'
import { fjader } from './rundblick'

/** Sekunder: kortaste och längsta stopp, och hur länge något får skymma. */
const KORTAST = 7, LANGST = [11, 18] as const, SKYMD = 1.2
/** Är den mitt i något stannar kameran högst så länge till, och lite efteråt. */
const VANTAR = 14, EFTER = 2.5
/** Så långt ovanför den som visas hänger kameran, meter. */
const OVAN = 2.7
/** Och så långt bort, längs marken. */
const BORT: Record<Foljbar['id'], number> = { sigge: 5, katt12: 5, vegas: 5.2, nisse: 5.6, skottare: 7.5, klippare: 5.8, ladcykel: 7, v70: 9.5, lastare: 17, hare: 6, radjur: 9, tomte: 17, firare: 7.8, himlen: 40 }
/** När han som kör hjullastaren tar kaffe är det han som visas. */
const bort = (f: Foljbar, nyar: boolean) => (f.id === 'lastare' && f.hojd < 2.5 ? (nyar ? 6.4 : 8) : BORT[f.id])
const RIKTNINGAR = 20
/** Halva längden på det som är stort nog att skymma, meter. */
const LANGD: Partial<Record<Foljbar['id'], number>> = { v70: 2.4, lastare: 4.2, ladcykel: 1.2 }
/** Den som visas ligger så långt under bildens mitt, som del av bildvinkeln. Ovanför syns gatan och husen. */
const UNDER = 0.2
/** Hjullastaren är stor och har plogen fyra meter framför sig: den ligger närmare mitten, så att plogen är med. */
const under = (f: Foljbar) => (f.id === 'lastare' && f.hojd > 2.5 ? 0.09 : UNDER)
/** Så långt från gatan som tomten är värd att flyga till. */
const TOMTEN = 150
/** Nyår: så länge stannar kameran vid himlen, och så länge vilar den och grannarna på gräset innan de visas igen medan det stora fyrverkeriet pågår. */
const HIMLEN = [13, 19] as const, VILA = 26
/** Grannarna: kameran börjar så att hela sällskapet syns, och sjunker sedan så här många meter medan blicken lyfts mot himlen bakom dem. */
const SJUNK = 1.7, LYFT = 0.12
/** En katt innanför ett fönster syns bara framifrån: så långt från riktningen ut, radianer, och från de här avstånden och höjderna över den. */
const FRAMFOR = 0.8, FONSTER = [[3.3, 0.4], [4.2, 0.5], [3.4, 0.4], [5.2, 0.8], [4, 1.2], [3.2, 1.1], [2.5, 0.35]] as const
/** En nisse som tänder något: kameran backar så mycket och ser högre, så att även en raket på sned kommer med. */
const BUS = { bak: 1.12, upp: 0.08, fov: 8, /** Och medan den smyger fram och tänder: ett snävare utsnitt, så att man ser den ordentligt. */ nara: -7 }
/** Så många meter över platsen hänger den då, nissarna är inte stora, och så nära platsen ska den som bär raketen vara för att det ska vara dags att åka dit. */
const BUSOVAN = 1.9, NARA = 15
/** När kameran landar ska det vara minst så här länge kvar till smällen, sekunder: helst innan den tänder, annars medan stubinen brinner. Så länge vilar nissarna mellan två bus, och så länge väntar kameran på smällen. */
const HINNER = [3.9, 1.8] as const, BUSVILA = [6, 34] as const, BUSTID = 45
/** Grannarna: bärs en tårta ut till avfyrningen stannar kameran hos sällskapet och ser det hända bakom dem, högst så här långt från mitten. */
const FOLK = 2.2

/** Så många meter åt sidan får åkningen svänga runt ett träd. */
const SVANG = [0, 4, -4, 8, -8, 13, -13]

const varv = (v: number) => Math.atan2(Math.sin(v), Math.cos(v))
const mjuk = (t: number) => t * t * t * (t * (6 * t - 15) + 10)
/** Lyftet under åkningen, 0 till 1 och tillbaka. Det börjar före farten framåt och landar mjukt. */
const hopp = (t: number) => Math.sin(Math.PI * t * t * (3 - 2 * t))
/** Mjukt efter ett mål som rör sig, med samma noggrannhet. `v` = målets fart. */
const efter = (nu: number, mal: number, takt: number, dt: number, v: number) => mal - v / takt + (nu - mal + v * (dt + 1 / takt)) * Math.exp(-takt * dt)

export class Smyg {
  vem: Foljbar | null = null
  /** Kamerans riktning från den som visas, avstånd längs marken och höjd över den. */
  #v = 0
  /** Riktningen just nu: den svänger mjukt till #v. */
  #vnu = 0
  #vfart = 0
  #under = UNDER
  #r = 5
  #h = 3
  /** Punkten kameran hänger över. Den följer efter när den som visas gått en bit. */
  #ankar = new Vector3()
  #fart = new Vector3()
  #mal = new Vector3()
  #ser2 = new Vector3()
  #ekipage = { x: 0, y: 0, z: 0, yaw: 0 }
  /** Kameran håller sig på samma sida om släden också när den svänger: vinkeln från dess riktning. */
  #sida = 0
  #prov = new Vector3()
  /** Var den som visas var förra bilden, och hur fort den far. */
  #forr = new Vector3()
  #far = new Vector3()
  /** Åkningen: var den började, åt vilket håll kameran såg, och hur långt den kommit. */
  #a = { fran: new Vector3(), yaw: 0, lut: 0, fov: 45, langd: 6, /** Så mycket vrids kameran, åt det håll som är kortast. */ vrid: 0 }
  #u = 1
  /** Farten som kameran hade när åkningen började, meter och radianer per sekund: den klingar av, så att inget tvärstannar. Och var kameran var förra bilden. */
  #glid = new Vector3()
  #glidyaw = 0
  #dt = 0
  #nyss = { p: new Vector3(), yaw: 0, lut: 0, fart: new Vector3(), yawfart: 0 }
  #sek = 1
  #lyft = 0
  #t = 0
  #slut = 0
  #tak = 0
  /** Så länge den som visas varit skymd, och om det inte finns någon fri plats att åka till. */
  #skymd = 0
  #last = false
  #kolla = 0
  /** När var och en visades senast, i vyns egen tid. */
  #sett = new Map<string, number>()
  #tid = 0
  /** Blicken upp när himlen visas, och om det är tolvslaget. */
  #himmel = new Himmelsblick()
  #upp = false
  #tolv = false
  /** Så många gånger i rad himlen eller grannarna har visats under det stora fyrverkeriet. Efter två är det någon annans tur. */
  #fest = 0
  /** På väg tillbaka till en åktur som gick före: dit ska kameran, och så långt bort ligger punkten den ser på. */
  #hem: { fran: Vector3; yaw: number; lut: number; langd: number; fov: number } | null = null
  /** Riktningen ut från fönstret när platsen valdes. Går katten in eller ut väljs den om, och då är det samma katt som visas igen. */
  #utat: number | null = null
  #igen = false
  /** Hur mycket kameran har backat för en nisse som busar, 0 till 1, och om det är för trångt för att backa. */
  #bus = 0
  /** Så många grader bredare eller snävare är bilden då. */
  #vidd = BUS.fov
  #trangt = false
  #blick = new Busblick()
  /** Buset som kameran har ställt sig för, och så mycket den lutade förra bilden innan blicken lyftes efter raketen. */
  #valt: Busblick['bus'] = null
  #lut = 0
  /** Är det nyår? Bara då finns himlen att titta på. */
  #nyar = false
  /** Så långt åt sidan svänger åkningen, runt en trädkrona som står i vägen. */
  #sving = new Vector3()
  constructor(private gang: Gang) {}

  get flyger() { return this.#u < 1 }
  /** Visas tolvslaget just nu? */
  get tolvslag() { return this.#tolv }
  /** Den som bett om lugn: inget glid när himlen visas. */
  set stilla(v: boolean) { this.#himmel.stilla = this.#blick.stilla = v }

  #intresse = (f: Foljbar) => {
    const b = f.buset?.()
    // Ett bus är roligast av allt, om kameran hinner dit innan det smäller och nissen är på plats
    if (!b) return f.intresse?.() ?? 0.4
    const l = this.#langt(f, b), kvar = tillSmallen(b) + l * 0.6 - 1.2 - 0.155 * Math.hypot(b.x - this.#kam.x, b.z - this.#kam.z) ** 0.5
    return l > NARA ? 0.45 : kvar > HINNER[0] ? 1.15 : kvar > HINNER[1] ? 0.6 : 0.3
  }
  /** Var kameran är just nu. */
  #kam = new Vector3()
  /** Så långt har den som bär raketen kvar till platsen. */
  #langt = (f: Foljbar, b: NonNullable<ReturnType<NonNullable<Foljbar['buset']>>>) => (b.fas === 'dit' ? Math.hypot(f.plats.x - b.x, f.plats.z - b.z) : 0)
  /** Han som blåser löv på 7 går tätt intill huset och på taket: då räknas taken och häckarna där noggrannare. */
  #tomten = (f: Foljbar) => (f.id === 'skottare' ? this.gang.tomt7 : null)
  /** Fri sikt förbi hus, häckar, granar och de andra bilarna på gatan? */
  #ser(alla: readonly Foljbar[], f: Foljbar, px: number, py: number, pz: number, x: number, y: number, z: number) {
    const ruta = f.utat?.() != null, tomt = this.#tomten(f)
    if (tomt ? tomt.fri(px, py, pz, x, y, z) < 1 : this.gang.fri(px, py, pz, x, y, z, !ruta) < 1 || takSkymmer(px, py, pz, x, y, z) || (ruta && (iBuske(x, y, z) || vaxtSkymmer(px, py, pz, x, y, z)))) return false
    for (const annan of alla) {
      const { id, hojd: hog } = annan
      if (id === f.id || !(id in LANGD) || !annan.finns()) continue
      const b = annan.plats, s = Math.sin(b.yaw), c = Math.cos(b.yaw), n = Math.ceil(Math.hypot(x - px, z - pz) / 0.5), topp = hojd(b.x, b.z) + hog + 0.2
      for (let i = 1; i <= n; i++) { const u = i / n, dx = px + (x - px) * u - b.x, dz = pz + (z - pz) * u - b.z; if (py + (y - py) * u < topp && Math.abs(dx * s + dz * c) < LANGD[id]! + 0.3 && Math.abs(dx * c - dz * s) < (id === 'lastare' ? 1.8 : 1.3)) return false }
    }
    return true
  }
  /** Punkten som ska vara mitt i bilden: den som visas, eller mitt på släden med alla renarna. Får inte hela ekipaget plats är tomten viktigast. */
  #mitt(f: Foljbar, k: PerspectiveCamera) {
    if (!this.#iLuften(f)) return this.#punkt(f)
    const { x, y, z, yaw } = f.plats, l = k.aspect < 1 ? 1.5 : 4.5, m = this.#ekipage
    m.x = x + Math.sin(yaw) * l; m.y = y; m.z = z + Math.cos(yaw) * l; m.yaw = yaw
    return m
  }
  /** Den som visas, eller platsen där nissen tänder, eller sällskapet på gräset. */
  #punkt(f: Foljbar) {
    if (f.id === 'nisse' && this.#nyar) return this.#blick.punkt
    if (f.id === 'lastare' && this.#nyar && f.hojd < 2.5) return this.#bredvid(f)
    if (f.id !== 'firare') return f.plats
    const { x, y, z, yaw } = f.plats, o = this.#folk, l = Math.hypot(x - FEST.x, z - FEST.z), s = Math.min(1, FOLK / (l || 1))
    o.x = FEST.x + (x - FEST.x) * s; o.z = FEST.z + (z - FEST.z) * s; o.y = y - hojd(x, z) + hojd(o.x, o.z); o.yaw = yaw
    return o
  }
  #folk = { x: 0, y: 0, z: 0, yaw: 0 }
  /** På nyår fikar Johnny tätt intill gaveln på 64. Mitten av bilden flyttas ut från väggen, så att hjullastaren kommer med i stället för en mörk gavel. */
  #bredvid(f: Foljbar) {
    const { x, y, z, yaw } = f.plats, o = this.#folk, q = this.#prov
    let sx = 0, sz = 0
    for (let i = 0; i < 12; i++) { const s = Math.sin(i * 0.5236), c = Math.cos(i * 0.5236); if (underTak(q.set(x + s * 2.6, y, z + c * 2.6), 0.05)) { sx -= s; sz -= c } }
    const l = Math.hypot(sx, sz) || 1
    o.x = x + (sx / l) * 1.7; o.z = z + (sz / l) * 1.7; o.y = y; o.yaw = yaw
    return o
  }
  /** Härifrån räknas sikten: den som visas, eller strax utanför rutan om den sitter innanför ett fönster. */
  #oga(f: Foljbar) {
    const ut = f.utat?.() ?? null, p = this.#punkt(f)
    if (ut === null) return p
    const o = this.#ruta
    for (let l = 0.3; l < 3; l += 0.15) if (!underTak(o.set(p.x + Math.sin(ut) * l, p.y, p.z + Math.cos(ut) * l), 0.3)) break
    return o
  }
  #ruta = new Vector3()
  /** Högt över marken finns inget som skymmer. */
  #iLuften = (f: Foljbar) => f.id === 'tomte'
  #ut(f: Foljbar, v: number, r: number, h: number, ut: Vector3, fran: { x: number; y: number; z: number } = this.#punkt(f)) {
    ut.set(fran.x + Math.sin(v) * r, fran.y + h, fran.z + Math.cos(v) * r)
    ut.y = Math.max(ut.y, hojd(ut.x, ut.z) + 1.6, this.#tomten(f)?.golv(ut.x, ut.z) ?? -99)
    return ut
  }
  /** Hur mycket av bilden som är ett hus alldeles framför kameran, 0 till 1. */
  #vaggen(c: Vector3, x: number, z: number) {
    const yaw = Math.atan2(x - c.x, z - c.z), q = this.#prov
    let n = 0
    for (const v of [-0.55, -0.3, 0.3, 0.55]) for (const l of [1.5, 3, 4.5]) if (underTak(q.set(c.x + Math.sin(yaw + v) * l, c.y - l * 0.25, c.z + Math.cos(yaw + v) * l), 0.1)) { n++; break }
    return n / 4
  }
  /** Får kameran hänga här, och syns den som visas därifrån? */
  #duger(alla: readonly Foljbar[], f: Foljbar, p: Vector3) {
    if (this.#iLuften(f)) return true
    const d = f.vidFonster?.()
    if (d && !this.#ser(alla, f, d.x, d.y, d.z, p.x, p.y, p.z)) return false
    const o = this.#oga(f)
    // Rutan ska synas med lite marginal, inte precis över kanten på en häck
    if (o === this.#ruta && !this.#ser(alla, f, o.x, o.y - 0.3, o.z, p.x, p.y, p.z)) return false
    if (f.id === 'lastare' && o === this.#folk && !this.#ser(alla, f, f.plats.x, f.plats.y, f.plats.z, p.x, p.y, p.z)) return false
    // På nyår står kameran inte heller i ett ljusträd eller bakom en lyktstolpe
    if (this.#nyar && this.gang.stolpe(o.x, o.y, o.z, p.x, p.y, p.z, f.utat?.() != null)) return false
    return (this.#tomten(f) !== null || !underTak(p, 0.7)) && !iKrona(p.x, p.y, p.z) && this.#ser(alla, f, o.x, o.y, o.z, p.x, p.y, p.z)
  }

  /** Vem som är roligast att titta på nu. Den som nyss visats får vänta. */
  #valj(alla: readonly Foljbar[]) {
    let bast: Foljbar | null = null, poang = -1
    for (const f of alla) {
      if (!f.finns() || (f.id === 'tomte' && Math.hypot(f.plats.x + 20, f.plats.z + 10) > TOMTEN)) continue
      const sedan = this.#tid - (this.#sett.get(f.id) ?? -200), fest = this.#firar(f), vila = f.buset?.() ? BUSVILA : [4, fest ? VILA : 70], p = (fest && this.#fest > 1 ? 0.2 : 1) * this.#intresse(f) * MathUtils.smoothstep(sedan, vila[0], vila[1]) + Math.random() * 0.12
        + (fest && this.#fest === 1 && f.id === 'firare' ? 0.4 : 0) // efter den första minuten: grannarna, med fyrverkeriet bakom sig
      if (p > poang) { poang = p; bast = f }
    }
    return bast
  }

  /** Så stor del av sällskapet på gräset som syns härifrån, 0 till 1. De står i en ring några meter bred, och en björk mitt framför gömmer flera av dem. */
  #sallskapet(alla: readonly Foljbar[], f: Foljbar, p: { x: number; y: number; z: number }, c: Vector3) {
    const l = Math.hypot(c.x - p.x, c.z - p.z), sx = (c.z - p.z) / l, sz = (p.x - c.x) / l
    let n = 0
    for (const s of [-5.6, -4.4, -3.2, -2.2, -1.1, 0, 1.1, 2.2, 3.2, 4.4, 5.6]) if (this.#ser(alla, f, p.x + sx * s, p.y, p.z + sz * s, c.x, c.y - SJUNK, c.z)) n++
    return n / 11
  }
  /** Hur bra syns buset härifrån: den som tänder, dit de springer och gömmer sig, och himlen som raketen far upp i. */
  #buspoang(alla: readonly Foljbar[], f: Foljbar, b: NonNullable<Busblick['bus']>, c: Vector3, k: PerspectiveCamera) {
    const m = mitten(b), yaw = Math.atan2(m.x - c.x, m.z - c.z), bred = Math.atan(Math.tan(MathUtils.degToRad(k.aspect < 1 ? 34 : 27)) * k.aspect) * 0.88
    let n = 0, antal = 0, krona = 0
    const se = (x: number, z: number, w: number) => {
      const l = Math.hypot(x - c.x, z - c.z)
      antal += w
      if (l > 3.4 && Math.abs(varv(Math.atan2(x - c.x, z - c.z) - yaw)) < bred && this.#ser(alla, f, x, hojd(x, z) + 0.5, z, c.x, c.y, c.z)) n += w
      return l
    }
    for (const [v, q] of b.undan) if (se(q.x, q.z, v === b.vem || v === b.offer ? 2 : 1) < 2.6) return -9 // står i vägen för den som springer
    if (b.fas === 'dit') se(f.plats.x, f.plats.z, 1)
    if (farUpp(b)) for (let i = 1; i < 8; i++) { const u = (i / 8) ** 1.6; if (iKrona(c.x + (b.x - c.x) * u, c.y + 28 * u, c.z + (b.z - c.z) * u)) krona++ }
    return (2 * n) / antal - Math.min(1, krona * 0.5) + (b.sort === 'sned' ? 0.4 * Math.abs(Math.sin(b.rikt - yaw)) : 0)
  }
  #firar = (f: Foljbar) => tabla.skede === 'tolvslag' && (f.id === 'himlen' || f.id === 'firare')

  /** Väljer vem som ska visas härnäst och börjar åka dit från där kameran är. null = ingen syns från någonstans just nu. */
  nasta(alla: readonly Foljbar[], k: PerspectiveCamera): Foljbar | null {
    this.#nyar = alla.some((q) => q.id === 'himlen' && q.finns())
    this.#kam.copy(k.position)
    for (let forsok = 0; forsok < 4; forsok++) {
      const igen = this.#igen, f: Foljbar | null = igen ? this.vem : this.#valj(alla)
      this.#igen = this.#upp = this.#tolv = false
      if (!f) return null
      this.#sett.set(f.id, this.#tid)
      this.#fest = this.#firar(f) ? this.#fest + 1 : 0
      if (f.id === 'himlen') { this.#himmel.valj(f.plats, k); return this.#seUpp(f, k) }
      const utat = f.utat?.() ?? null, firar = f.id === 'firare', bus = this.#busar(alla, f)
      const nytt = bus ? f.buset?.() ?? null : null, b = nytt && this.#langt(f, nytt) <= NARA ? nytt : null
      if (f.id === 'nisse') this.#blick.borja(f, !!b)
      const p = this.#mitt(f, k), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), gata = narmasteGata(p.x, p.z).yaw, ruta = !!f.vidFonster?.(), bas = bort(f, this.#nyar) * (k.aspect < 1 ? 1.1 : 1) * (b ? BUS.bak : 1), h = b ? BUSOVAN : f.hojd / 2 + OVAN, c = this.#mal
      const start = Math.random() * 2 * Math.PI, yaw = Math.atan2(k.getWorldDirection(c).x, c.z)
      let bast = -Infinity
      for (let i = 0; i < RIKTNINGAR; i++) for (const [r, hh] of utat !== null ? FONSTER : [[bas, h], [bas * 1.25, h + 0.4], [bas * 0.8, h]]) {
        const v = utat !== null ? utat + ((i / (RIKTNINGAR - 1)) * 2 - 1) * FRAMFOR : start + (i / RIKTNINGAR) * 2 * Math.PI
        if (firar && !this.#duger(alla, f, this.#ut(f, v, r, hh - SJUNK, c, p))) continue
        if (!this.#duger(alla, f, this.#ut(f, v, r, hh, c, p))) continue
        if (utat !== null) {
          const s = Math.random() * 0.2 - Math.abs(varv(v - utat - (this.#nyar && f.id === 'vegas' ? VEGAS : 0))) * 1.1 - Math.abs(r - FONSTER[0][0]) * 0.2 - hh * 0.3 - /* hellre rakt framifrån, över busken, än från sidan */ Math.hypot(c.x - k.position.x, c.z - k.position.z) * 0.02
          if (s > bast) { bast = s; this.#v = v; this.#r = r; this.#h = hh }
          continue
        }
        // Den som ska upp i ett fönster syns bäst från sidan, lite bakifrån. Annars helst snett framifrån, med gatan i bakgrunden, fri sikt dit den är på väg, och utan att behöva vända sig om mitt i åkningen
        const fram = this.#iLuften(f) ? 1 : (this.#tomten(f) ?? this.gang).fri(p.x + fx * 4, p.y, p.z + fz * 4, c.x, c.y, c.z, true)
        const s = fram * 0.9 - (this.#iLuften(f) ? Math.abs(Math.sin(v) * fx + Math.cos(v) * fz - 0.15) * 2 : Math.abs(Math.sin(v) * fx + Math.cos(v) * fz - (ruta ? -0.4 : 0.5)) * (ruta ? 1 : 0.4)) + Math.abs(Math.cos(v - gata)) * 0.45 - Math.abs(r - bas) * (r < bas ? 0.3 : 0.05) - Math.hypot(c.x - k.position.x, c.z - k.position.z) * 0.004 - Math.abs(varv(v + Math.PI - yaw)) * 0.12 - (this.#iLuften(f) ? 0 : this.#vaggen(c, p.x, p.z) * (this.#nyar ? 1.6 : 0.9)) + Math.random() * 0.3
          // Grannarna: hela sällskapet fritt från stammar, och himlen över avfyrningen bakom dem
          // Är kameran redan hos nissen byter den helst inte sida, då far den rakt över den som tänder
          + (b ? this.#buspoang(alla, f, b, c, k) - (igen ? 0.5 * Math.abs(varv(v - Math.atan2(k.position.x - p.x, k.position.z - p.z))) : 0) : 0)
          // Barnet på 12: från gatan, snett framifrån
          - (f.blickfang ? 1.4 * Math.abs(varv(v - f.blickfang.ut())) : 0)
          + (firar ? 3 * this.#sallskapet(alla, f, p, c) + 0.8 * Math.cos(v + Math.PI - Math.atan2(AVFYRNING.x - p.x, AVFYRNING.z - p.z)) : 0)
        if (s > bast) { bast = s; this.#v = v; this.#r = r; this.#h = hh }
      }
      if (bast === -Infinity) continue
      this.vem = f
      this.#utat = utat
      if (b) this.#r /= BUS.bak
      this.#bus = bus && (b || this.#duger(alla, f, this.#ut(f, this.#v, this.#r * BUS.bak, this.#h, c, p))) ? 1 : 0
      this.#trangt = !!bus && !this.#bus
      this.#valt = b
      this.#sida = this.#v - p.yaw
      this.#t = this.#skymd = 0
      this.#last = false
      this.#kolla = 0.25
      this.#slut = LANGST[0] + Math.random() * (LANGST[1] - LANGST[0])
      this.#tak = this.#slut + VANTAR
      this.#ankar.set(p.x, p.y, p.z)
      this.#fart.set(0, 0, 0)
      this.#vnu = this.#v
      this.#vfart = 0
      this.#ser2.copy(this.#ankar)
      this.#forr.copy(this.#ankar)
      this.#avfard(k, this.#ut(f, this.#v, this.#rnu, this.#h, this.#mal, this.#ankar), this.#v + Math.PI)
      return f
    }
    return null
  }
  /** Flyger till platsen för tolvslaget och stannar där genom den första minuten. false = himlen går inte att titta på. */
  tolvslaget(alla: readonly Foljbar[], k: PerspectiveCamera) {
    const f = alla.find((q) => q.id === 'himlen')
    if (!f?.finns() || tabla.kvar === null) return false
    this.#nyar = true
    this.#himmel.tolvslaget(tabla.kvar, k)
    this.#seUpp(f, k)
    this.#igen = false
    this.#fest = 1
    return (this.#tolv = true)
  }
  /** Åker till en fast plats. stega svarar true när kameran är framme. */
  akTill(fran: Vector3, mot: Vector3, fov: number, k: PerspectiveCamera) {
    const d = this.#mal.subVectors(mot, fran), langd = d.length(), yaw = Math.atan2(d.x, d.z)
    this.#hem = { fran: fran.clone(), yaw, lut: Math.asin(d.y / langd), langd, fov }
    this.#avfard(k, fran, yaw)
  }
  /** Åker till utsikten som himmel.ts har valt. */
  #seUpp(f: Foljbar, k: PerspectiveCamera) {
    this.vem = f
    this.#upp = true
    this.#utat = null
    this.#t = this.#skymd = this.#bus = 0
    this.#kolla = 0.25
    this.#slut = HIMLEN[0] + Math.random() * (HIMLEN[1] - HIMLEN[0])
    this.#tak = this.#slut + VANTAR / 2
    this.#avfard(k, this.#himmel.fran, this.#himmel.yaw)
    return f
  }
  /** Håller nissen på att tända något? Då ska det smälla innan kameran åker vidare. Hänger den i ett fönster är det inte bus. */
  #busar = (alla: readonly Foljbar[], f: Foljbar) => f.id === 'nisse' && !!f.upptagen?.() && !f.vidFonster?.() && alla.some((q) => q.id === 'himlen' && q.finns())
  get #rnu() { return this.#r * (1 + (BUS.bak - 1) * this.#bus) }
  /** Sparar var åkningen börjar och räknar ut hur högt den måste gå för att klara tak och träd på vägen. */
  #avfard(k: PerspectiveCamera, b: Vector3, yaw: number) {
    const a = this.#a, d = k.getWorldDirection(this.#prov)
    a.fran.copy(k.position)
    a.yaw = Math.atan2(d.x, d.z); a.lut = Math.asin(MathUtils.clamp(d.y, -1, 1)); a.fov = k.fov
    const n = this.#nyss, kvar = this.#nyar && n.p.distanceToSquared(k.position) < 1e-6
    this.#glid.copy(n.fart).multiplyScalar(kvar ? 1 : 0).clampLength(0, 10)
    this.#glidyaw = kvar ? MathUtils.clamp(n.yawfart, -1.2, 1.2) : 0
    if (kvar) { a.yaw = n.yaw; a.lut = n.lut } // kameran själv vrids först efter det här, och ligger en bild efter
    const vag = Math.hypot(b.x - a.fran.x, b.z - a.fran.z), N = 28
    let minst = Infinity
    // På nyår står grannar och nissar bland de höga träden på gräset: då får den svänga runt en krona också
    for (const s of this.#nyar && vag > 9 ? SVANG : [0]) {
      const krav: number[] = [], sx = ((b.z - a.fran.z) / (vag || 1)) * s, sz = ((a.fran.x - b.x) / (vag || 1)) * s
      for (let i = 1; i < N; i++) { const u = mjuk(i / N), h = hopp(i / N), x = MathUtils.lerp(a.fran.x, b.x, u) + sx * h, z = MathUtils.lerp(a.fran.z, b.z, u) + sz * h; krav.push(hojd(x, z) + friHojd(x, z) - MathUtils.lerp(a.fran.y, b.y, u)) }
      for (let l = vag < 9 ? 0 : Math.min(5, vag * 0.1); l < 27; l += 1.5) {
        const kostnad = krav.reduce((s, m, i) => s + (hopp((i + 1) / N) * l < m ? 6 : 0), l) + Math.abs(s) * 0.5
        if (kostnad < minst) { minst = kostnad; this.#lyft = l; this.#sving.set(sx, 0, sz) }
      }
    }
    a.langd = Math.max(4, this.#r)
    this.#u = 0
    a.vrid = varv(yaw - a.yaw)
    this.#sek = MathUtils.clamp(0.75 + 0.155 * Math.sqrt(vag + 1.5 * this.#lyft) + 0.2 * Math.abs(a.vrid), 0.9, 3.4)
  }
  /** Hoppar över åkningen, för den som bett om lugn. */
  framme() { this.#u = 1 }

  #fov = (k: PerspectiveCamera) => (k.aspect < 1 ? 60 : 46) + (this.vem?.id === 'firare' ? 8 : 0) + this.#vidd * this.#bus
    - /* katten i fönstret är liten, och på nyår är det mörkt runt om */ (this.#nyar && this.#utat !== null ? 16 : 0)

  /** Ställer kameran för bilden. `mot` blir punkten den ser på. true = dags för någon annan. */
  stega(dt: number, alla: readonly Foljbar[], k: PerspectiveCamera, mot: Vector3): boolean {
    this.#tid += dt
    this.#dt = dt
    if (this.#hem) {
      const h = this.#hem
      this.#flytta(dt, h.fran, k)
      this.#blicka(k, mot, h.yaw, h.lut, h.langd, h.fov)
      return this.#u === 1
    }
    // Går den som visas in medan kameran är på väg dit flyger den färdigt först: att tvärstanna i luften ser ut som ett fel
    const f = alla.find((q) => q.id === this.vem?.id) ?? null, klar = this.#nyar && this.#u < 1 && !this.#upp
    if (!f || (!f.finns() && !klar)) return true
    this.vem = f
    if (this.#upp) return this.#stegaUpp(dt, alla, f, k, mot)
    // Katten gick in, eller ut igen: samma katt, men från rätt sida
    const ut = f.utat?.() ?? null
    if ((ut === null) !== (this.#utat === null) || (ut !== null && Math.abs(varv(ut - this.#utat!)) > 0.5)) { if (!klar) return (this.#igen = true) }
    const bus = this.#busar(alla, f), firar = f.id === 'firare' ? MathUtils.smoothstep(this.#t, 3.5, 12) : 0
    if (this.#bus || bus) this.#bus += ((bus && !this.#trangt ? 1 : 0) - this.#bus) * (1 - Math.exp(-dt * 1.6))
    const nisse = this.#nyar && f.id === 'nisse', b = nisse ? f.buset?.() ?? null : null
    this.#vidd += ((b && (b.fas === 'dit' || b.fas === 'satter' || b.fas === 'tander') ? BUS.nara : BUS.fov) - this.#vidd) * (1 - Math.exp(-dt * 1.7))
    const fov = this.#fov(k)
    if (nisse) {
      // Börjar den busa medan kameran är där flyttar den sig till det bästa hållet. Är det långt dit får någon annan visas under tiden
      if (b && bus && b !== this.#valt && this.#u === 1 && Math.abs(this.#vfart) * this.#rnu < 0.8 && !this.#blick.ror && tillSmallen(b) > 2.2) { const l = this.#langt(f, b); if (l <= NARA) return (this.#igen = true); if (l > NARA * 1.7) return true }
      this.#blick.stega(dt, f, k.position, this.#lut, MathUtils.degToRad(fov))
    }
    const p = this.#mitt(f, k), luft = this.#iLuften(f), far = this.#far.set(0, 0, 0)
    // Farten, men inte om den flyttats i ett hopp
    if (dt > 0) far.set(p.x - this.#forr.x, p.y - this.#forr.y, p.z - this.#forr.z).divideScalar(dt)
    if (far.length() > 40) far.set(0, 0, 0)
    this.#forr.set(p.x, p.y, p.z)
    if (luft) this.#v += varv(p.yaw + this.#sida - this.#v)
    // Kameran hänger still så länge den som visas håller sig i närheten, och åker mjukt efter när den går iväg
    const dx = p.x - this.#ankar.x, dz = p.z - this.#ankar.z, bort = Math.hypot(dx, dz), slack = luft || this.#skymd || this.#u < 1 ? 0 : this.#rnu * 0.16, drag = this.#last ? 0 : Math.max(0, bort - slack) / (bort || 1), tid = luft ? 0.25 : 0.42, v = drag ? 1 : 0
    ;[this.#ankar.x, this.#fart.x] = fjader(this.#ankar.x, this.#ankar.x + dx * drag, this.#fart.x, tid, dt, far.x * v)
    ;[this.#ankar.z, this.#fart.z] = fjader(this.#ankar.z, this.#ankar.z + dz * drag, this.#fart.z, tid, dt, far.z * v)
    ;[this.#ankar.y, this.#fart.y] = fjader(this.#ankar.y, p.y, this.#fart.y, 0.7, dt, luft ? far.y : 0)
    ;[this.#vnu, this.#vfart] = fjader(this.#vnu, this.#v, this.#vfart, luft || this.#nyar ? 1.1 : 0.7, dt)
    const hem = this.#ut(f, this.#vnu, this.#rnu, this.#h - SJUNK * firar, this.#mal, this.#ankar)
    if (!this.#flytta(dt, hem, k)) {
      k.position.x += Math.sin(this.#t * 0.31) * 0.05; k.position.y += Math.sin(this.#t * 0.83) * 0.02 // den svävar
    }
    this.#under += ((ut !== null ? 0.07 : under(f) + LYFT * firar + BUS.upp * this.#bus) - this.#under) * (1 - Math.exp(-dt * 1.5))
    const takt = this.#u < 1 ? 12 : luft ? 9 : 4, q = this.#ser2
    q.set(efter(q.x, p.x, takt, dt, far.x), efter(q.y, p.y, takt, dt, luft ? far.y : 0), efter(q.z, p.z, takt, dt, far.z))
    // På vägen vrids kameran mot det den kommer att se när den är framme, inte mot det den flyger förbi
    const s = this.#prov.copy(this.#ser2), o = this.#u < 1 ? hem : k.position
    if (nisse) s.add(this.#blick.ut)
    const vag = Math.max(0.5, Math.hypot(s.x - o.x, s.z - o.z))
    this.#lut = Math.atan2(s.y - o.y, vag) + MathUtils.degToRad(fov) * this.#under
    this.#blicka(k, mot, Math.atan2(s.x - o.x, s.z - o.z), this.#lut + (nisse ? this.#blick.upp : 0), Math.hypot(vag, s.y - o.y), fov)
    if (this.#u < 1) return false

    this.#kolla -= dt
    if (this.#kolla > 0) return false
    this.#kolla = 0.25
    this.#kam.copy(k.position)
    if (!luft) this.#vidare(alla, f, k.position)
    // Mitt i en sväng runt den som visas, eller medan blicken går tillbaka från smällen, får ingen ny åkning börja: det blir ett ryck
    if (this.#nyar && (Math.abs(this.#vfart) * this.#rnu > 0.8 || (nisse && this.#blick.ror)) && this.#skymd < 3) return false
    if (this.#skymd > (bus ? 4 : SKYMD) || vag > this.#r * 2 + 4 || (luft && Math.hypot(p.x + 20, p.z + 10) > TOMTEN * 1.3)) return true
    if (f.upptagen?.() && this.#t < (b && tillSmallen(b) >= 0 ? BUSTID : this.#tak)) { this.#slut = Math.max(this.#slut, this.#t + EFTER); return false }
    if (nisse && this.#blick.ror) return false
    return this.#nog(alla, f)
  }
  /** Har kameran varit här länge nog, eller händer det något mycket roligare någon annanstans? */
  #nog(alla: readonly Foljbar[], f: Foljbar) {
    if (this.#t < KORTAST) return false
    const nu = f.intresse?.() ?? 0.4
    return this.#t > this.#slut || (this.#t > KORTAST + 2 && alla.some((q) => q !== f && q.finns() && this.#intresse(q) > nu + 0.35 && this.#tid - (this.#sett.get(q.id) ?? -200) > 30))
  }
  /** Så många sekunder av farten från förut som hunnit bli väg: full fart i början, ingen alls på slutet. */
  get #rest() { return this.#sek * this.#u * (1 - this.#u) ** 3 }
  /** Flyttar kameran mot platsen. true = på väg, false = framme. */
  #flytta(dt: number, hem: Vector3, k: PerspectiveCamera) {
    if (this.#u < 1) {
      this.#u = Math.min(1, this.#u + dt / this.#sek)
      k.position.lerpVectors(this.#a.fran, hem, mjuk(this.#u))
      k.position.y += this.#lyft * hopp(this.#u)
      k.position.addScaledVector(this.#sving, hopp(this.#u)).addScaledVector(this.#glid, this.#rest)
      return true
    }
    this.#t += dt
    k.position.copy(hem)
    return false
  }
  /** Riktar kameran, under åkningen från det håll den såg åt när den började. `l` = meter till det den ser på. */
  #blicka(k: PerspectiveCamera, mot: Vector3, yaw: number, lut: number, l: number, fov: number) {
    const a = this.#a, u = this.#u < 1 ? mjuk(Math.min(1, this.#u * 1.15)) : 1
    if (this.#u < 1) { a.vrid += varv(yaw - a.yaw - a.vrid); yaw = a.yaw + a.vrid * u + this.#glidyaw * this.#rest; lut = MathUtils.lerp(a.lut, lut, u) }
    l = MathUtils.lerp(a.langd, l, u)
    const n = this.#nyss
    if (this.#dt > 0) { n.fart.subVectors(k.position, n.p).divideScalar(this.#dt); n.yawfart = varv(yaw - n.yaw) / this.#dt }
    n.p.copy(k.position); n.yaw = yaw; n.lut = lut
    mot.set(k.position.x + Math.sin(yaw) * Math.cos(lut) * l, k.position.y + Math.sin(lut) * l, k.position.z + Math.cos(yaw) * Math.cos(lut) * l)
    const vinkel = MathUtils.lerp(a.fov, fov, u)
    if (Math.abs(k.fov - vinkel) > 0.01) { k.fov = vinkel; k.updateProjectionMatrix() }
  }
  /** Himlen: kameran står i en utsikt i stället för att hänga över någon. */
  #stegaUpp(dt: number, alla: readonly Foljbar[], f: Foljbar, k: PerspectiveCamera, mot: Vector3) {
    const h = this.#himmel, { kvar } = tabla
    // Den räknas som visad ända tills kameran åker, så att något annat får komma emellan
    this.#sett.set(f.id, this.#tid)
    if (this.#tolv && (kvar === null || kvar < -MINUT || kvar > 12)) return true
    h.stega(dt, f.plats, k, kvar ?? 0)
    this.#flytta(dt, h.fran, k)
    this.#blicka(k, mot, h.yaw, h.lut, 12, h.fov)
    if (this.#u < 1 || this.#tolv) return false
    if (f.upptagen?.() && this.#t < this.#tak) { this.#slut = Math.max(this.#slut, this.#t + EFTER); return false }
    return this.#nog(alla, f)
  }
  /** Är platsen dit kameran är på väg upptagen eller skymd går den runt till närmaste fria sida. Finns ingen står den kvar tills det blivit för länge. */
  #vidare(alla: readonly Foljbar[], f: Foljbar, nu: Vector3) {
    const q = new Vector3(), utat = this.#utat, tomt = this.#tomten(f), dit = (v: number, r = this.#rnu) => (utat === null || Math.abs(varv(v - utat)) < FRAMFOR + 0.05) && this.#duger(alla, f, this.#ut(f, v, r, this.#h - (f.id === 'firare' ? SJUNK : 0), q)) && (tomt ?? this.gang).fri(nu.x, nu.y, nu.z, q.x, q.y, q.z, utat === null) === 1
      && !(this.#nyar && [0.3, 0.6].some((u) => { this.#ut(f, MathUtils.lerp(this.#vnu, v, u), r, this.#h, q); return iKrona(q.x, q.y, q.z) || underTak(q, 0.3) })) // och inte genom en krona på vägen dit
    if (this.#busar(alla, f)) this.#trangt = !dit(this.#v, this.#r * BUS.bak)
    const o = this.#oga(f)
    this.#skymd = this.#ser(alla, f, o.x, o.y, o.z, nu.x, nu.y, nu.z) ? 0 : this.#skymd + (!tomt && underTak(nu, 0.1) ? 0.7 : 0.25)
    // Vänder barnet på 12 går kameran sakta över till andra sidan, så att ansiktet syns
    if (f.blickfang) { const ut = f.blickfang.ut(); for (let i = 0; i < 9; i++) { const v = ut + ((i + 1) >> 1) * (i % 2 ? 1 : -1) * 0.15; if (dit(v)) { this.#v += MathUtils.clamp(varv(v - this.#v), -0.06, 0.06); break } } }
    // Han på 7 är snart bakom nästa hörn: helst en sida där han syns om en stund också
    for (const sedan of tomt ? [1.2, 0] : [0]) for (let i = 0; i <= 12; i++) {
      const v = this.#v + ((i + 1) >> 1) * (i % 2 ? 1 : -1) * 0.2, d = this.#far
      if (dit(v) && (!sedan || tomt!.fri(o.x + d.x * sedan, o.y, o.z + d.z * sedan, q.x, q.y, q.z) === 1)) { this.#v = v; this.#last = false; return }
    }
    this.#last = true
  }
}
