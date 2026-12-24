/**
 * "Livet på gatan": en kamera som letar upp det som händer. Den flyger snabbt dit, stannar ungefär tre meter snett ovanför så att man ser var på gatan
 * det är, och hänger med om den som visas rör sig. Sedan vidare till nästa, eller tidigare om något skymmer eller det händer något roligare.
 */
import { MathUtils, Vector3, type PerspectiveCamera } from 'three/webgpu'
import { hojd } from '../../varld/gata/hojd'
import type { Foljbar } from '../../varld/liv/typer'
import { narmasteGata, type Gang } from './ga'
import { friHojd, iKrona, takSkymmer, underTak } from './hinder'

/** Sekunder: kortaste och längsta stopp, och hur länge något får skymma. */
const KORTAST = 7, LANGST = [11, 18] as const, SKYMD = 1.2
/** Är den mitt i något stannar kameran högst så länge till, och lite efteråt. */
const VANTAR = 14, EFTER = 2.5
/** Så långt ovanför den som visas hänger kameran, meter. */
const OVAN = 2.7
/** Och så långt bort, längs marken. */
const BORT: Record<Foljbar['id'], number> = { sigge: 5, katt12: 5, vegas: 5.2, nisse: 5.6, skottare: 7.5, ladcykel: 7, v70: 9.5, lastare: 17, tomte: 17, firare: 9, himlen: 40 }
/** När han som kör hjullastaren tar kaffe är det han som visas. */
const bort = (f: Foljbar) => (f.id === 'lastare' && f.hojd < 2.5 ? 8 : BORT[f.id])
const RIKTNINGAR = 20
/** Halva längden på det som är stort nog att skymma, meter. */
const LANGD: Partial<Record<Foljbar['id'], number>> = { v70: 2.4, lastare: 4.2, ladcykel: 1.2 }
/** Den som visas ligger så långt under bildens mitt, som del av bildvinkeln. Ovanför syns gatan och husen. */
const UNDER = 0.2
/** Hjullastaren är stor och har plogen fyra meter framför sig: den ligger närmare mitten, så att plogen är med. */
const under = (f: Foljbar) => (f.id === 'lastare' && f.hojd > 2.5 ? 0.09 : UNDER)
/** Så långt från gatan som tomten är värd att flyga till. */
const TOMTEN = 150

const varv = (v: number) => Math.atan2(Math.sin(v), Math.cos(v))
const mjuk = (t: number) => t * t * t * (t * (6 * t - 15) + 10)
/** Lyftet under åkningen, 0 till 1 och tillbaka. Det börjar före farten framåt och landar mjukt. */
const hopp = (t: number) => Math.sin(Math.PI * t * t * (3 - 2 * t))
/**
 * Kritiskt dämpad fjäder: mjuk start, mjukt stopp och inget efterspel. `v` = målets egen fart under bilden.
 * Den räknas exakt, så att avståndet till något som kör eller flyger är detsamma när bilderna kommer ojämnt.
 */
function fjader(nu: number, mal: number, fart: number, tid: number, dt: number, v = 0): [number, number] {
  const w = 2 / tid, e = Math.exp(-w * dt), d = nu - mal + v * (dt + tid), t = (fart - v + w * d) * dt
  return [mal - v * tid + (d + t) * e, v + (fart - v - w * t) * e]
}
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
  constructor(private gang: Gang) {}

  get flyger() { return this.#u < 1 }

  #intresse = (f: Foljbar) => f.intresse?.() ?? 0.4
  /** Fri sikt förbi hus, häckar, granar och de andra bilarna på gatan? */
  #ser(alla: readonly Foljbar[], f: Foljbar, px: number, py: number, pz: number, x: number, y: number, z: number) {
    if (this.gang.fri(px, py, pz, x, y, z, true) < 1 || takSkymmer(px, py, pz, x, y, z)) return false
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
    if (!this.#iLuften(f)) return f.plats
    const { x, y, z, yaw } = f.plats, l = k.aspect < 1 ? 1.5 : 4.5, m = this.#ekipage
    m.x = x + Math.sin(yaw) * l; m.y = y; m.z = z + Math.cos(yaw) * l; m.yaw = yaw
    return m
  }
  /** Högt över marken finns inget som skymmer. */
  #iLuften = (f: Foljbar) => f.id === 'tomte'
  #ut(f: Foljbar, v: number, r: number, h: number, ut: Vector3, fran: { x: number; y: number; z: number } = f.plats) {
    ut.set(fran.x + Math.sin(v) * r, fran.y + h, fran.z + Math.cos(v) * r)
    ut.y = Math.max(ut.y, hojd(ut.x, ut.z) + 1.6)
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
    return !underTak(p, 0.7) && !iKrona(p.x, p.y, p.z) && this.#ser(alla, f, f.plats.x, f.plats.y, f.plats.z, p.x, p.y, p.z)
  }

  /** Vem som är roligast att titta på nu. Den som nyss visats får vänta. */
  #valj(alla: readonly Foljbar[]) {
    let bast: Foljbar | null = null, poang = -1
    for (const f of alla) {
      if (!f.finns() || (f.id === 'tomte' && Math.hypot(f.plats.x + 20, f.plats.z + 10) > TOMTEN)) continue
      const sedan = this.#tid - (this.#sett.get(f.id) ?? -200), p = this.#intresse(f) * MathUtils.smoothstep(sedan, 4, 70) + Math.random() * 0.12
      if (p > poang) { poang = p; bast = f }
    }
    return bast
  }

  /** Väljer vem som ska visas härnäst och börjar åka dit från där kameran är. null = ingen syns från någonstans just nu. */
  nasta(alla: readonly Foljbar[], k: PerspectiveCamera): Foljbar | null {
    for (let forsok = 0; forsok < 4; forsok++) {
      const f = this.#valj(alla)
      if (!f) return null
      this.#sett.set(f.id, this.#tid)
      const p = this.#mitt(f, k), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), gata = narmasteGata(p.x, p.z).yaw, ruta = !!f.vidFonster?.(), bas = bort(f) * (k.aspect < 1 ? 1.1 : 1), h = f.hojd / 2 + OVAN, c = this.#mal
      const start = Math.random() * 2 * Math.PI, yaw = Math.atan2(k.getWorldDirection(c).x, c.z)
      let bast = -Infinity
      for (let i = 0; i < RIKTNINGAR; i++) for (const [r, hh] of [[bas, h], [bas * 1.25, h + 0.4], [bas * 0.8, h]]) {
        const v = start + (i / RIKTNINGAR) * 2 * Math.PI
        if (!this.#duger(alla, f, this.#ut(f, v, r, hh, c, p))) continue
        // Den som ska upp i ett fönster syns bäst från sidan, lite bakifrån. Annars helst snett framifrån, med gatan i bakgrunden, fri sikt dit den är på väg, och utan att behöva vända sig om mitt i åkningen
        const fram = this.#iLuften(f) ? 1 : this.gang.fri(p.x + fx * 4, p.y, p.z + fz * 4, c.x, c.y, c.z, true)
        const s = fram * 0.9 - (this.#iLuften(f) ? Math.abs(Math.sin(v) * fx + Math.cos(v) * fz - 0.15) * 2 : Math.abs(Math.sin(v) * fx + Math.cos(v) * fz - (ruta ? -0.4 : 0.5)) * (ruta ? 1 : 0.4)) + Math.abs(Math.cos(v - gata)) * 0.45 - Math.abs(r - bas) * (r < bas ? 0.3 : 0.05) - Math.hypot(c.x - k.position.x, c.z - k.position.z) * 0.004 - Math.abs(varv(v + Math.PI - yaw)) * 0.12 - (this.#iLuften(f) ? 0 : this.#vaggen(c, p.x, p.z) * 0.9) + Math.random() * 0.3
        if (s > bast) { bast = s; this.#v = v; this.#r = r; this.#h = hh }
      }
      if (bast === -Infinity) continue
      this.vem = f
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
      this.#avfard(k)
      return f
    }
    return null
  }
  /** Sparar var åkningen börjar och räknar ut hur högt den måste gå för att klara tak och träd på vägen. */
  #avfard(k: PerspectiveCamera) {
    const a = this.#a, d = k.getWorldDirection(this.#mal)
    a.fran.copy(k.position)
    a.yaw = Math.atan2(d.x, d.z); a.lut = Math.asin(MathUtils.clamp(d.y, -1, 1)); a.fov = k.fov
    const b = this.#ut(this.vem!, this.#v, this.#r, this.#h, this.#mal, this.#ankar), vag = Math.hypot(b.x - a.fran.x, b.z - a.fran.z), N = 28, krav: number[] = []
    for (let i = 1; i < N; i++) { const u = mjuk(i / N), x = MathUtils.lerp(a.fran.x, b.x, u), z = MathUtils.lerp(a.fran.z, b.z, u); krav.push(hojd(x, z) + friHojd(x, z) - MathUtils.lerp(a.fran.y, b.y, u)) }
    let minst = Infinity
    for (let l = vag < 9 ? 0 : Math.min(5, vag * 0.1); l < 27; l += 1.5) {
      const kostnad = krav.reduce((s, m, i) => s + (hopp((i + 1) / N) * l < m ? 6 : 0), l)
      if (kostnad < minst) { minst = kostnad; this.#lyft = l }
    }
    a.langd = Math.max(4, this.#r)
    this.#u = 0
    a.vrid = varv(this.#v + Math.PI - a.yaw)
    this.#sek = MathUtils.clamp(0.75 + 0.155 * Math.sqrt(vag + 1.5 * this.#lyft) + 0.2 * Math.abs(a.vrid), 0.9, 3.4)
  }
  /** Hoppar över åkningen, för den som bett om lugn. */
  framme() { this.#u = 1 }

  #fov = (k: PerspectiveCamera) => (k.aspect < 1 ? 60 : 46)

  /** Ställer kameran för bilden. `mot` blir punkten den ser på. true = dags för någon annan. */
  stega(dt: number, alla: readonly Foljbar[], k: PerspectiveCamera, mot: Vector3): boolean {
    this.#tid += dt
    const f = alla.find((q) => q.id === this.vem?.id)
    if (!f?.finns()) return true
    this.vem = f
    const p = this.#mitt(f, k), luft = this.#iLuften(f), a = this.#a, fov = this.#fov(k), far = this.#far.set(0, 0, 0)
    // Farten, men inte om den flyttats i ett hopp
    if (dt > 0) far.set(p.x - this.#forr.x, p.y - this.#forr.y, p.z - this.#forr.z).divideScalar(dt)
    if (far.length() > 40) far.set(0, 0, 0)
    this.#forr.set(p.x, p.y, p.z)
    if (luft) this.#v += varv(p.yaw + this.#sida - this.#v)
    // Kameran hänger still så länge den som visas håller sig i närheten, och åker mjukt efter när den går iväg
    const dx = p.x - this.#ankar.x, dz = p.z - this.#ankar.z, bort = Math.hypot(dx, dz), slack = luft || this.#skymd || this.#u < 1 ? 0 : this.#r * 0.16, drag = this.#last ? 0 : Math.max(0, bort - slack) / (bort || 1), tid = luft ? 0.25 : 0.42, v = drag ? 1 : 0
    ;[this.#ankar.x, this.#fart.x] = fjader(this.#ankar.x, this.#ankar.x + dx * drag, this.#fart.x, tid, dt, far.x * v)
    ;[this.#ankar.z, this.#fart.z] = fjader(this.#ankar.z, this.#ankar.z + dz * drag, this.#fart.z, tid, dt, far.z * v)
    ;[this.#ankar.y, this.#fart.y] = fjader(this.#ankar.y, p.y, this.#fart.y, 0.7, dt, luft ? far.y : 0)
    ;[this.#vnu, this.#vfart] = fjader(this.#vnu, this.#v, this.#vfart, luft ? 1.1 : 0.7, dt)
    const hem = this.#ut(f, this.#vnu, this.#r, this.#h, this.#mal, this.#ankar)
    if (this.#u < 1) {
      this.#u = Math.min(1, this.#u + dt / this.#sek)
      const u = mjuk(this.#u)
      k.position.lerpVectors(a.fran, hem, u)
      k.position.y += this.#lyft * hopp(this.#u)
    } else {
      this.#t += dt
      k.position.copy(hem)
      k.position.x += Math.sin(this.#t * 0.31) * 0.05; k.position.y += Math.sin(this.#t * 0.83) * 0.02 // den svävar
    }
    this.#under += (under(f) - this.#under) * (1 - Math.exp(-dt * 1.5))
    const takt = this.#u < 1 ? 12 : luft ? 9 : 4, q = this.#ser2
    q.set(efter(q.x, p.x, takt, dt, far.x), efter(q.y, p.y, takt, dt, luft ? far.y : 0), efter(q.z, p.z, takt, dt, far.z))
    // På vägen vrids kameran mot det den kommer att se när den är framme, inte mot det den flyger förbi
    const s = this.#ser2, o = this.#u < 1 ? hem : k.position, vag = Math.max(0.5, Math.hypot(s.x - o.x, s.z - o.z)), u = this.#u < 1 ? mjuk(Math.min(1, this.#u * 1.15)) : 1
    let yaw = Math.atan2(s.x - o.x, s.z - o.z), lut = Math.atan2(s.y - o.y, vag) + MathUtils.degToRad(fov) * this.#under
    if (this.#u < 1) { a.vrid += varv(yaw - a.yaw - a.vrid); yaw = a.yaw + a.vrid * u; lut = MathUtils.lerp(a.lut, lut, u) }
    const l = MathUtils.lerp(a.langd, Math.hypot(vag, s.y - o.y), u)
    mot.set(k.position.x + Math.sin(yaw) * Math.cos(lut) * l, k.position.y + Math.sin(lut) * l, k.position.z + Math.cos(yaw) * Math.cos(lut) * l)
    const vinkel = MathUtils.lerp(a.fov, fov, u)
    if (Math.abs(k.fov - vinkel) > 0.01) { k.fov = vinkel; k.updateProjectionMatrix() }
    if (this.#u < 1) return false

    this.#kolla -= dt
    if (this.#kolla > 0) return false
    this.#kolla = 0.25
    if (!luft) this.#vidare(alla, f, k.position)
    if (this.#skymd > SKYMD || vag > this.#r * 2 + 4 || (luft && Math.hypot(p.x + 20, p.z + 10) > TOMTEN * 1.3)) return true
    if (f.upptagen?.() && this.#t < this.#tak) { this.#slut = Math.max(this.#slut, this.#t + EFTER); return false }
    if (this.#t < KORTAST) return false
    const nu = this.#intresse(f)
    return this.#t > this.#slut || (this.#t > KORTAST + 2 && alla.some((q) => q !== f && q.finns() && this.#intresse(q) > nu + 0.35 && this.#tid - (this.#sett.get(q.id) ?? -200) > 30))
  }
  /** Är platsen dit kameran är på väg upptagen eller skymd går den runt till närmaste fria sida. Finns ingen står den kvar tills det blivit för länge. */
  #vidare(alla: readonly Foljbar[], f: Foljbar, nu: Vector3) {
    const q = new Vector3(), dit = (v: number) => this.#duger(alla, f, this.#ut(f, v, this.#r, this.#h, q)) && this.gang.fri(nu.x, nu.y, nu.z, q.x, q.y, q.z, true) === 1
    this.#skymd = this.#ser(alla, f, f.plats.x, f.plats.y, f.plats.z, nu.x, nu.y, nu.z) ? 0 : this.#skymd + (underTak(nu, 0.1) ? 0.7 : 0.25)
    for (let i = 0; i <= 12; i++) {
      const v = this.#v + ((i + 1) >> 1) * (i % 2 ? 1 : -1) * 0.2
      if (dit(v)) { this.#v = v; this.#last = false; return }
    }
    this.#last = true
  }
}
