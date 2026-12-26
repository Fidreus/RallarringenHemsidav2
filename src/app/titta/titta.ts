/** Upplevelsen "titta": åkturerna genom området, fri kamera, någon att följa, och att själv gå på gatan. */
import { MathUtils, Mesh, MeshBasicNodeMaterial, RingGeometry, Spherical, Vector3, type PerspectiveCamera } from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { hojd } from '../../varld/gata/hojd'
import type { Foljbar } from '../../varld/liv/typer'
import type { Lage } from '../../varld/typer'
import { tittarUpp } from '../../varld/nyar/himlen'
import { tabla } from '../../varld/nyar/tabla'
import type { Upplevelse, Varld } from '../../varld/varld'
import { GAFOV, Gang, narmasteGata, traffa } from './ga'
import { begransaKamera, begransaMal, underTak } from './hinder'
import { Foljare } from './folj'
import { MINUT, NYFOV, NYSTART, turblick, TURLUGN } from './himmel'
import { husvy } from './hus'
import { Smyg } from './smyg'
import { tur } from './tur'
import { hittaVy, turFor, type Vy, type VyId } from './vyer'

interface Pose { fran: Vector3; mot: Vector3; fov: number }
/** `lyft` = meter som kameran stiger på vägen, så att långa åkningar går över taken. */
interface Flykt { a: Pose; b: Pose; t: number; sek: number; lyft: number; /** Hur mycket kameran var fri från lyftet över hus och häckar när åkningen började, 0 till 1. */ fri: number; /** Lyftet är uträknat så att vägen är fri: kameran hålls inte undan från husen dessutom. */ fritt: boolean; /** Extra höjd över taken på vägen till ett hus, i jämna steg av tiden. */ over?: number[]; kurva(t: number): number }

const mjukBadaVagar = (t: number) => t * t * t * (t * (6 * t - 15) + 10)
/** Hur mycket bilden vrids när man drar, i OrbitControls mått. */
const VRID = 0.55
/** Ett tryck som varar kortare och rör sig mindre än så är ett klick, annars är det ett drag. */
const KLICK = { ms: 400, px: 7 }
/** Så länge räknas en skärmknapp som nedtryckt, även om man bara nuddar den. Millisekunder. */
const STEG = 340

/** tur = kameran åker själv, fri = besökaren vrider kameran runt en punkt, folj = samma sak runt någon som rör sig, gar = besökaren går på gatan. */
export type Laget = 'tur' | 'fri' | 'folj' | 'gar'
/** De här kommer och åker. Den som valts innan den är här följs så fort den dyker upp. */
const KOMMER: ReadonlySet<Foljbar['id']> = new Set(['tomte', 'lastare', 'v70', 'ladcykel'])
export type Knapp = 'fram' | 'bak' | 'vanster' | 'hoger' | 'sidav' | 'sidah' | 'spring' | 'in' | 'ut'
const TANGENT: Record<string, Knapp> = {
  KeyW: 'fram', ArrowUp: 'fram', KeyS: 'bak', ArrowDown: 'bak', KeyA: 'sidav', KeyD: 'sidah', ArrowLeft: 'vanster', ArrowRight: 'hoger',
  ShiftLeft: 'spring', ShiftRight: 'spring', NumpadAdd: 'in', NumpadSubtract: 'ut'
}

/** Så högt får blicken gå när besökaren styr själv: lutningen uppåt i radianer, och höjden på punkten man ser på. På nyår finns det mycket att se där uppe. */
const UPPAT = { annars: 0.2, nyar: 0.95 }, MOTHOJD = { annars: 7, nyar: 40 }

/** Åkturens början, med rätt bildvinkel för skärmens form. */
function pose(v: Vy, form: number, nyar: boolean): Pose {
  // Bredare än 16:9: samma lodräta vinkel. Smalare: behåll bredden så gott det går.
  const id = turFor(v.id), hog = form < 0.85, fov = (hog ? v.hog : v.fov) + (nyar ? NYFOV[id] : 0), mall = hog ? 0.52 : 16 / 9, p: Pose = { fran: new Vector3(), mot: new Vector3(), fov: form >= mall ? fov : Math.min(hog ? 78 : 70, MathUtils.radToDeg(2 * Math.atan((Math.tan(MathUtils.degToRad(fov / 2)) * mall) / form))) }
  tur(id).till(nyar ? NYSTART[id] : 0, p.fran, p.mot)
  if (nyar) turblick(id, p.fran, p.mot)
  return p
}

/** Kamerans mål: ett hus på gatan, annars en av vyerna. */
const plats = (vy: VyId | null, hus: number | null, lage: Lage, form: number, nyar: boolean): Pose => (hus && husvy(hus, form, nyar)) || pose(hittaVy(vy, lage), form, nyar)

export function stallVy(k: PerspectiveCamera, id: VyId | null, hus: number | null, form: number, nyar = false) {
  const p = plats(id, hus, 'jul', form, nyar)
  k.position.copy(p.fran)
  k.fov = p.fov
  k.lookAt(p.mot)
  k.updateProjectionMatrix()
}

export class Titta implements Upplevelse {
  #v!: Varld
  #k!: PerspectiveCamera
  #styr!: OrbitControls
  #flykt: Flykt | null = null
  #vy: VyId | null
  #hus: number | null
  #laget: Laget = 'fri'
  #tur = tur('hela')
  #folj: Foljare | null = null
  #smyg: Smyg | null = null
  /** Ett klipp till nästa händelse är på väg, för den som bett om lugn. Annars flyger kameran dit. */
  #klipper = false
  #klippaus = 0
  /** Tolvslaget: kameran har redan flugit dit, eller besökaren har valt något annat. */
  #firat = false
  /** Efter tolvslaget är kameran på väg tillbaka till åkturen. */
  #hemat = false
  /** Hur mycket av nyårets lyft av blicken i åkturerna som är gjort, 0 till 1. */
  #upp = 0
  #hogst = MOTHOJD.annars
  /** Den som ska följas men inte syns än: tomten är på väg. */
  #vantar: Foljbar['id'] | null = null
  #gang = new Gang()
  #ring!: Mesh
  #ned = new Map<string, Knapp>()
  /** Skärmknapparna: när de trycktes ner, och släppet som väntar. */
  #slapp = new Map<string, { t: number; sen?: number }>()
  #pek: { id: number; x: number; y: number; x0: number; y0: number; t: number; drag: boolean } | null = null
  #fler = false
  #over: { x: number; y: number } | null = null
  #av = new AbortController()
  #lugn = matchMedia('(prefers-reduced-motion: reduce)')
  #form = 0
  /** Läget som platsen framför huset räknades för. */
  #nyar = false
  /** 1 = i ögonhöjd, 0 = kameran hålls utanför hus och över häckar. */
  #ogon = 0
  /** Räknar vybyten, så att ett som väntar på världen inte görs när besökaren hunnit göra något annat. */
  #byte = 0
  #rull = 0
  #dt = 0
  #sf = new Spherical()
  #tmp = new Vector3()

  constructor(private val: {
    vy: VyId | null
    hus: number | null
    /** Anropas när användaren själv börjar flytta kameran. */
    rord?(): void
    andrat?(laget: Laget): void
    /** Vem kameran följer. null = ingen längre. */
    foljer?(id: Foljbar['id'] | null): void
    knappar?(ned: ReadonlySet<Knapp>): void
  }) { this.#vy = val.vy; this.#hus = val.hus }

  starta(v: Varld) {
    this.#v = v
    const k = (this.#k = v.kamera), duk = v.duk, s = (this.#styr = new OrbitControls(k, duk))
    s.enableDamping = true
    s.rotateSpeed = VRID
    s.zoomSpeed = 0.8
    s.panSpeed = 0.8
    s.minDistance = 1.6
    s.maxDistance = 260
    s.minPolarAngle = 0.25
    s.maxPolarAngle = Math.PI / 2 + UPPAT.annars
    this.#form = k.aspect
    this.#nyar = v.nyar
    this.#upp = v.nyar ? 1 : 0
    this.#granser(0)
    this.#satt(this.#plats())
    this.#byt(this.#vyLaget())
    this.val.andrat?.(this.#laget)
    this.#skapaRing()
    this.#gang.vinter = v.vinter
    void this.#gang.laddaVaggar(v.lage)
    // Före OrbitControls egna lyssnare, så att draget som avbryter en åkning också vrider.
    const o = { signal: this.#av.signal, capture: true }
    duk.addEventListener('pointerdown', this.#pekNed, o)
    duk.addEventListener('pointermove', this.#pekFlytt, o)
    duk.addEventListener('pointerup', this.#pekUpp, o)
    duk.addEventListener('pointercancel', this.#pekUpp, o)
    duk.addEventListener('pointerleave', () => { this.#over = null }, o)
    duk.addEventListener('wheel', this.#hjul, { ...o, passive: false })
    duk.addEventListener('contextmenu', (e) => e.preventDefault(), o)
    window.addEventListener('keydown', this.#tangent, { signal: this.#av.signal })
    window.addEventListener('keyup', (e) => { if (this.#ned.delete(e.code)) this.#visaKnappar() }, { signal: this.#av.signal })
    window.addEventListener('blur', () => { this.#ned.clear(); this.#visaKnappar() }, { signal: this.#av.signal })
  }

  gaTill(vy: VyId | null, hus: number | null = null) {
    // Kameran är redan där det händer, och går vidare därifrån när den första minuten är slut
    if (vy === 'livet' && !hus && this.#smyg?.tolvslag && !this.#hemat) { this.#vy = vy; return }
    // Den som väljer något annat medan det räknas ner eller smäller får det
    if (this.#tolvtid) this.#firat = vy !== 'livet'
    this.#slappFoljd()
    this.#vy = vy
    this.#hus = hus
    this.#byt(this.#vyLaget())
    if (this.#smyg && this.#v.liv) { this.#flykt = null; return } // letar själv upp det som händer
    this.#flyg(this.#plats())
  }
  #plats = () => plats(this.#vy, this.#hus, this.#v.lage, this.#k.aspect, this.#v.nyar)

  /** Följer någon på gatan. Kameran stannar på samma sida, och besökaren kan vrida och zooma hela tiden. */
  folj(id: Foljbar['id']) {
    const f = this.#hitta(id)
    if (!f || (id === 'tomte' && (this.#v.nyar || this.#v.vinter))) return // efter jul har tomten åkt hem
    this.#rord()
    this.#slappFoljd()
    if (!f.finns()) {
      if (!KOMMER.has(id)) return
      if (id === 'tomte') this.#v.liv?.tomte?.kom()
      this.#vantar = id
      return this.val.foljer?.(id)
    }
    this.#folj = new Foljare(f, this.#k, this.#styr, this.#gang, this.#v.lage, this.#v.nyar, this.#lugn.matches)
    this.#byt('folj')
    this.val.foljer?.(id)
    const p = this.#folj.start()
    this.#flyg({ ...p, fov: this.#folj.fov })
  }
  #hitta = (id: Foljbar['id']) => this.#v.liv?.foljbara.find((f) => f.id === id) ?? null
  #slappFoljd() {
    const nagon = this.#folj || this.#vantar
    this.#folj = this.#vantar = null
    this.#styr.enablePan = true
    this.#styr.maxDistance = 260
    this.#styr.minPolarAngle = 0.25
    this.#styr.rotateSpeed = VRID
    if (nagon) this.val.foljer?.(null)
  }

  /** Ner på gatan. Utan plats: där kameran är, om den redan är nära marken, annars på gatan mitt i bilden. */
  gaPaGatan(plats?: { x: number; z: number; yaw: number }) {
    if (this.#laget === 'gar') return
    const k = this.#k, mot = this.#styr.target, g = this.#gang, bort = { x: mot.x - k.position.x, z: mot.z - k.position.z }
    let p = plats
    if (!p) {
      const yaw = Math.atan2(bort.x, bort.z), lagt = k.position.y - hojd(k.position.x, k.position.z) < 5, fran = lagt ? k.position : mot, n = narmasteGata(fran.x, fran.z)
      // Redan på gatan: stå kvar. Annars till närmaste ställe på den, vänd mot huset som är valt eller längs gatan åt det håll man redan tittar
      if (lagt && Math.hypot(n.x - fran.x, n.z - fran.z) < 5) p = { x: fran.x, z: fran.z, yaw }
      else p = { x: n.x, z: n.z, yaw: this.#hus && lagt ? Math.atan2(mot.x - n.x, mot.z - n.z) : Math.cos(n.yaw - yaw) < 0 ? n.yaw + Math.PI : n.yaw }
    }
    this.#rord()
    this.#slappFoljd()
    this.#byt('gar')
    void g.laddaVaggar(this.#v.lage)
    g.borja(p.x, p.z, p.yaw)
    const b: Pose = { fran: new Vector3(), mot: new Vector3(), fov: this.#gafov() }
    g.blick(b.fran, b.mot)
    this.#flyg(b)
  }

  /** Knapparna på skärmen gör samma sak som tangenterna. Ett kort tryck räcker till ett par steg. */
  tryck(namn: Knapp, pa: boolean) {
    const id = `skarm-${namn}`, slapp = () => { this.#slapp.delete(id); if (this.#ned.delete(id)) this.#visaKnappar() }
    const vantar = this.#slapp.get(id)
    if (!pa) {
      // Släpps den två gånger räknas bara den första
      if (vantar?.sen || !this.#ned.has(id)) return
      const kvar = STEG - (performance.now() - (vantar?.t ?? 0))
      if (kvar <= 0) return slapp()
      this.#slapp.set(id, { t: 0, sen: window.setTimeout(slapp, kvar) })
      return
    }
    clearTimeout(vantar?.sen)
    this.#slapp.set(id, { t: performance.now() })
    this.#ned.set(id, namn)
    this.#visaKnappar()
    this.#borjaMed(namn)
  }

  /** Ställer åkturen u varv in på slingan. För verktygen. */
  turTill(u: number, vy: VyId = 'hela') { this.#flykt = null; this.#vy = vy; this.#satt(pose(hittaVy(vy, this.#v.lage), this.#k.aspect, false)); this.#byt('tur'); this.#tur.till(u, this.#k.position, this.#styr.target); turblick(this.#tur.id, this.#k.position, this.#styr.target, this.#upp); this.#k.lookAt(this.#styr.target) }
  get laget() { return this.#laget }

  uppdatera(dt: number) {
    const k = this.#k, s = this.#styr
    this.#dt = dt
    if (Math.abs(k.aspect - this.#form) > 0.01) {
      // Skärmen har vridits eller ändrat form: ta om utsnittet, om en vy är vald.
      this.#form = k.aspect
      if (this.#laget === 'gar') { if (this.#flykt) this.#flykt.b.fov = this.#gafov(); else { k.fov = this.#gafov(); k.updateProjectionMatrix() } } else if (this.#vy || this.#hus) {
        const p = this.#plats()
        if (this.#flykt) this.#flykt.b = p
        else if (this.#laget === 'tur') { if (!this.#smyg?.vem) { k.fov = p.fov; k.updateProjectionMatrix() } } else this.#satt(p)
      }
    }
    if (this.#v.nyar !== this.#nyar) {
      // Nyår kom eller gick medan ett hus visas: några av dem ses då från ett annat håll (hus.ts)
      const forr = this.#hus && husvy(this.#hus, k.aspect, this.#nyar), nu = this.#hus && husvy(this.#hus, k.aspect, this.#v.nyar)
      this.#nyar = this.#v.nyar
      if (forr && nu && forr.fran.distanceTo(nu.fran) > 0.5) this.#flyg(this.#plats())
    }
    this.#gang.vinter = this.#v.vinter
    this.#visaRing()
    this.#granser(dt)
    this.#kollaTolvslaget()
    if (this.#vantar === 'tomte' && (this.#v.lage !== 'jul' || this.#v.nyar || this.#v.vinter)) this.#slappFoljd() // han kommer inte hit nu
    if (this.#vantar && this.#hitta(this.#vantar)?.finns()) this.folj(this.#vantar)
    if (this.#folj) {
      // Världen kan ha byggts om, och tomten flyger vidare
      const nu = this.#hitta(this.#folj.vem.id)
      if (!nu?.finns()) {
        const upp = this.#folj.vem.id === 'himlen'
        this.#slappFoljd(); this.#byt('fri')
        if (upp) this.#planaUt()
      } else {
        this.#folj.vem = nu
        // Mannen på 7 är någon annanstans när snön kommer eller går, och har en annan kamera
        const bytt = nu.id === 'skottare' && this.#folj.lage !== this.#v.lage
        if (bytt) { this.#folj.lage = this.#v.lage; void this.#gang.laddaVaggar(this.#v.lage) }
        if ((bytt || this.#folj.flyttad) && !this.#klipper) { this.#flyg({ ...this.#folj.start(), fov: k.fov }, true) }
      }
    }
    // Nissarna gömmer sig inte för en kamera som följer en av dem
    this.#v.liv?.foljer?.(this.#folj?.vem.id ?? (this.#hemat ? null : this.#smyg?.vem?.id) ?? null)
    const f = this.#flykt
    if (f && this.#folj) this.#folj.landning(f.b.fran, f.b.mot, dt)
    if (f) {
      f.t = Math.min(1, f.t + dt / f.sek)
      const u = f.kurva(f.t), mot = s.target
      this.#bage(f, u, k.position, mot)
      if (f.over) { const i = f.t * (f.over.length - 1), n = Math.floor(i); k.position.y += MathUtils.lerp(f.over[n], f.over[n + 1] ?? 0, i - n) }
      k.fov = MathUtils.lerp(f.a.fov, f.b.fov, u)
      k.updateProjectionMatrix()
      const rak = this.#tmp.copy(k.position)
      if (f.fritt) { if (f.t === 1) this.#flykt = null; return k.lookAt(mot) }
      this.#hall()
      // Den som går står nära väggar och under tak, där kameran annars lyfts: lyftet tonas in och ut
      this.#ogon = Math.max(f.fri * (1 - MathUtils.smoothstep(u, 0, 0.3)), this.#laget !== 'fri' ? MathUtils.smoothstep(u, 0.7, 1) : 0)
      if (this.#ogon) { k.position.lerp(rak, this.#ogon); k.lookAt(mot) }
      if (f.t === 1) this.#flykt = null
      return
    }
    // Den som tar över mitt i en åktur nära hus och häckar: lyftet kommer mjukt
    this.#ogon = this.#laget !== 'fri' ? 1 : Math.max(0, this.#ogon - dt / 1.6)
    const n = (t: Knapp) => { for (const v of this.#ned.values()) if (v === t) return 1; return 0 }
    if (this.#laget === 'gar') {
      if (this.#v.lage) void this.#gang.laddaVaggar(this.#v.lage)
      this.#gang.stega(dt, { fram: n('fram') - n('bak'), sida: n('sidah') - n('sidav'), vrid: n('hoger') - n('vanster'), spring: !!n('spring') }, k, !!this.#pek?.drag)
      return
    }
    if (this.#laget === 'tur') {
      const alla = this.#smyg && this.#v.liv?.foljbara
      if (this.#smyg && alla) this.#smyga(this.#smyg, alla, dt)
      else if (!this.#lugn.matches) { this.#tur.stega(dt, k.position, s.target); turblick(this.#tur.id, k.position, s.target, mjukBadaVagar(this.#upp)) }
      if (this.#v.nyar && !this.#smyg) {
        // Raketerna ska upp där den som åker tittar, och lågt nog för att smälla i bilden
        const d = this.#tmp.subVectors(s.target, k.position), halv = MathUtils.degToRad(k.fov / 2)
        tittarUpp(k.position.x, k.position.z, Math.atan2(d.x, d.z), Math.atan(Math.tan(halv) * k.aspect), TURLUGN, k.position.y, Math.asin(d.y / d.length()) + halv)
      }
      k.lookAt(s.target)
      return
    }
    const z = n('in') - n('ut')
    if (this.#folj) return this.#folj.stega(dt, z, !!this.#pek)
    if (z) s.dollyIn(Math.exp(-z * dt * 1.1)) // under 1 = närmare
    s.dampingFactor = 1 - Math.exp(-dt * 6)
    if (dt > 0) s.update()
    const flytt = begransaMal(this.#tmp.copy(s.target), this.#hogst).sub(s.target)
    s.target.add(flytt)
    k.position.add(flytt)
    if (!this.#ogon) return this.#hall()
    const fritt = this.#tmp.copy(k.position), del = MathUtils.smoothstep(this.#ogon, 0, 1)
    this.#hall()
    k.position.lerp(fritt, del)
    k.lookAt(s.target)
  }

  stoppa() {
    this.#byte++
    this.#v.liv?.foljer?.(null)
    for (const { sen } of this.#slapp.values()) clearTimeout(sen)
    this.#av.abort()
    this.#styr.dispose()
    this.#ring.removeFromParent()
    this.#ring.geometry.dispose()
    ;(this.#ring.material as MeshBasicNodeMaterial).dispose()
    document.documentElement.style.removeProperty('--pek')
  }

  #vyLaget = (): Laget => (this.#vy && !this.#hus ? 'tur' : 'fri')
  #byt(l: Laget) {
    this.#smyg = null
    this.#hemat = false
    if (l === 'tur') {
      const { id } = hittaVy(this.#vy, this.#v.lage)
      this.#tur = tur(turFor(id))
      this.#tur.borja(this.#v.nyar ? NYSTART[this.#tur.id] : 0)
      this.#klipper = false
      this.#klippaus = 0
      if (id === 'livet') { this.#smyg = new Smyg(this.#gang); this.#smyg.stilla = this.#lugn.matches }
    }
    if (l !== 'gar') this.#gang.stanna()
    this.#styr.enabled = l !== 'gar'
    if (l === this.#laget) return
    this.#laget = l
    this.val.andrat?.(l)
  }
  /** Smala skärmar behöver en högre bild för att man ska se något i sidled. */
  #gafov = () => (this.#k.aspect < 1 ? 74 : GAFOV)

  /** `fritt` = räkna ut lyftet efter husen som står i vägen, för korta flyttar tätt intill dem. */
  #flyg(b: Pose, fritt = false) {
    if (this.#lugn.matches) {
      this.#flykt = null
      this.#mal()
      const nr = ++this.#byte
      void this.#v.overtona(() => { if (nr === this.#byte) this.#satt(b) }, 0.4)
      return
    }
    if (this.#laget === 'tur') this.#upp = this.#v.nyar ? 1 : 0 // platsen den ska till är redan räknad med hela lyftet
    const a = this.#kopia({ fran: this.#k.position, mot: this.#mal(), fov: this.#k.fov })
    // Redan på plats i ögonhöjd: rikta bara om blicken, så att man kan börja gå direkt
    const nara = this.#laget === 'gar' && a.fran.distanceTo(b.fran) < 1.5
    if (nara) a.mot.sub(a.fran).setLength(b.mot.distanceTo(b.fran)).add(a.fran)
    const vag = a.fran.distanceTo(b.fran) + 0.5 * a.mot.distanceTo(b.mot)
    if (vag < 0.05) return this.#satt(b)
    // Högt redan? Då behövs mindre lyft.
    const lyft = Math.max(0, Math.min(34, (vag - 32) * 0.3) - 0.5 * Math.max(a.fran.y, b.fran.y))
    this.#flykt = { a, b, t: 0, sek: nara ? 0.4 : MathUtils.clamp(1.6 + vag * 0.115, 1.8, this.#laget === 'gar' ? 4.2 : 6.5), lyft, fri: this.#ogon, fritt, kurva: mjukBadaVagar }
    if (fritt) this.#lyftOver(this.#flykt)
    else if (this.#laget === 'fri' && this.#hus) this.#overTaken(this.#flykt)
    this.#stanna() // annars läggs farten från draget före åkningen på när den landat
  }
  /** Var kameran är när den kommit u på vägen: runt målet i stället för rakt, så att det blir en båge framför huset. `mot` blir punkten den ser på. */
  #bage({ a, b, lyft, fritt }: Flykt, u: number, ut: Vector3, mot: Vector3) {
    mot.lerpVectors(a.mot, b.mot, u)
    const p = this.#sf.setFromVector3(this.#tmp.subVectors(a.fran, a.mot)), r0 = p.radius, fi0 = p.phi, te0 = p.theta
    p.setFromVector3(this.#tmp.subVectors(b.fran, b.mot))
    p.set(r0 * (p.radius / r0) ** u, MathUtils.lerp(fi0, p.phi, u), te0 + (MathUtils.euclideanModulo(p.theta - te0 + Math.PI, 2 * Math.PI) - Math.PI) * u)
    ut.setFromSpherical(p)
    // Tätt intill ett hus går kameran rakt i stället, och vrider blicken medan den far: bågen kan gå in i väggen
    if (fritt) { mot.lerpVectors(a.fran, b.fran, u).sub(ut); ut.add(mot) } else ut.add(mot)
    ut.y += lyft * Math.sin(Math.PI * u) ** 2
  }
  /** Det minsta lyftet som tar kameran över husen på vägen. */
  #lyftOver(f: Flykt) {
    const p = new Vector3(), m = new Vector3(), N = 24
    let minst = Infinity, bast = 0
    for (f.lyft = 0; f.lyft < Math.min(minst, 10); f.lyft += 0.5) {
      let inne = 0
      for (let i = 1; i < N; i++) { this.#bage(f, i / N, p, m); if (underTak(p, 0.1)) inne++ }
      if (f.lyft + inne * 3 < minst) { minst = f.lyft + inne * 3; bast = f.lyft }
    }
    f.lyft = bast
  }
  /** Till många hus går vägen tätt över grannarnas tak. I stället för att knuffas upp när den är där stiger kameran i förväg och sjunker efteråt, så mjukt som tiden räcker till. */
  #overTaken(f: Flykt) {
    const N = 360, p = new Vector3(), m = new Vector3(), brist = Array.from({ length: N + 1 }, (_, i) => {
      this.#bage(f, f.kurva(i / N), p, m)
      const { y } = p
      return begransaKamera(p, this.#v.lage === 'jul').y - y
    })
    // Den som går, följer någon eller är i en åktur får stå närmare husen än så. Det lyftet kommer efter hand, som i uppdatera
    const redan = brist[0] * f.fri
    if (redan) brist.forEach((b, i) => { brist[i] = Math.max(0, b - redan * (1 - MathUtils.smoothstep(f.kurva(i / N), 0, 0.3))) })
    const forst = brist.findIndex((b) => b > 0.02), sist = N - [...brist].reverse().findIndex((b) => b > 0.02)
    if (forst < 0) return
    // Det högsta inom ett stycke runt omkring, och sedan medelvärdet av det: aldrig lägre än taken kräver, och utan kanter. Lyftet ska vara noll i början och slutet.
    // Antingen är stycket så kort att det räcker, eller så krymper det mot ändarna. Vilket som blir mjukast beror på var taken ligger
    let minst = Infinity
    for (const [stycke, krymper] of [[Math.min((0.9 / f.sek) * N, forst / 2, (N - sist) / 2), 0], ...[0.9, 0.6, 0.35].map((s) => [(s / f.sek) * N, 1])]) {
      const nara = (i: number, del: number) => Math.floor(krymper ? Math.min(stycke, i / del, (N - i) / del) : stycke), hogst = brist.map((_, i) => Math.max(...brist.slice(Math.max(0, i - nara(i, 2)), i + nara(i, 2) + 1)))
      const over = brist.map((_, i) => { const r = nara(i, 3); let s = 0, v = 0; for (let j = -r; j <= r; j++) { const w = 1 + Math.cos((Math.PI * j) / (r + 1)); s += w * (hogst[i + j] ?? 0); v += w } return s / v })
      let kast = 0
      for (let i = 8; i <= N; i += 4) kast = Math.max(kast, Math.abs(over[i] - 2 * over[i - 4] + over[i - 8]))
      if (kast < minst) { minst = kast; f.over = over }
    }
  }
  /** Punkten kameran ser på. Den som går har ingen, så då tas en rakt fram. */
  #mal() {
    const k = this.#k, s = this.#styr
    if (k.getWorldDirection(this.#tmp).dot(s.target.clone().sub(k.position).normalize()) < 0.999) s.target.copy(k.position).addScaledVector(this.#tmp, 6)
    return s.target
  }

  #kopia = (p: Pose): Pose => ({ fran: p.fran.clone(), mot: p.mot.clone(), fov: p.fov })

  #satt(p: Pose) {
    const s = this.#styr, k = this.#k
    this.#stanna()
    k.position.copy(p.fran)
    s.target.copy(p.mot)
    k.fov = p.fov
    k.updateProjectionMatrix()
    k.lookAt(p.mot)
  }

  /** Tar bort fart som finns kvar i OrbitControls. */
  #stanna() {
    this.#styr.enableDamping = false
    this.#styr.update()
    this.#styr.enableDamping = true
  }

  #hall() {
    begransaKamera(this.#k.position, this.#v.lage === 'jul')
    this.#k.lookAt(this.#styr.target)
  }

  /** Kameran som letar upp det som händer och flyger dit. */
  #smyga(g: Smyg, alla: readonly Foljbar[], dt: number) {
    const k = this.#k, mot = this.#styr.target
    this.#klippaus -= dt
    if (this.#klipper || (g.vem && !g.stega(dt, alla, k, mot)) || this.#klippaus > 0) return
    if (g.tolvslag && this.#vy !== 'livet') return this.#tillbaka(g)
    if (!g.nasta(alla, k)) { this.#klippaus = 2; return }
    if (this.#lugn.matches) this.#klipp(g, alla)
  }
  /** Den som bett om lugn får ett klipp i stället för en åkning. */
  #klipp(g: Smyg, alla: readonly Foljbar[]) {
    const k = this.#k, mot = this.#styr.target
    this.#klipper = true
    void this.#v.overtona(() => {
      this.#klipper = false
      if (this.#smyg !== g) return
      g.framme()
      g.stega(0, alla, k, mot)
      k.lookAt(mot)
    }, 0.7).catch(() => { this.#klipper = false })
  }

  // Nyår -------------------------------------------------------------------------------------------

  /** Räknar det ner, eller är det den första minuten på det nya året? */
  get #tolvtid() { const { skede, kvar } = tabla; return !!this.#v.nyar && kvar !== null && (skede === 'nedrakning' || skede === 'tolvslag') && kvar > -MINUT }
  /** Mindre än en dryg minut kvar till tolvslaget, eller det nya årets första minut: då skickas ingen iväg till ett hus av sig själv. */
  get nastanTolv() { return !!this.#v.nyar && tabla.kvar !== null && tabla.kvar < 62 && tabla.kvar > -MINUT }
  /** När det räknas ner flyger en kamera som rör sig själv till den bästa platsen för tolvslaget. Den som styr själv, går på gatan eller följer någon får vara i fred. */
  #kollaTolvslaget() {
    if (!this.#tolvtid) { this.#firat = false; return }
    const alla = this.#v.liv?.foljbara
    if (this.#firat || this.#laget !== 'tur' || this.#klipper || !alla) return
    this.#firat = true
    const g = this.#smyg ?? new Smyg(this.#gang)
    g.stilla = this.#lugn.matches
    if (!g.tolvslaget(alla, this.#k)) return
    this.#flykt = null
    this.#klippaus = 0
    this.#smyg = g
    this.#hemat = false
    if (this.#lugn.matches) this.#klipp(g, alla)
  }
  /** Nyår är slut för den som stod och tittade upp: blicken går ner till gatan igen. */
  #planaUt() {
    const k = this.#k, fran = begransaKamera(k.position.clone(), true), d = k.getWorldDirection(new Vector3()).setY(0).normalize()
    this.#flyg({ fran, mot: d.multiplyScalar(26).add(fran).setY(hojd(d.x, d.z) + 2), fov: k.aspect < 1 ? 60 : 45 })
  }
  /** Efter den första minuten går åkturen vidare där den var. */
  #tillbaka(g: Smyg) {
    if (this.#hemat) { this.#smyg = null; this.#hemat = false; return }
    const p = this.#plats()
    this.#tur.nu(p.fran, p.mot)
    turblick(this.#tur.id, p.fran, p.mot, mjukBadaVagar(this.#upp))
    if (this.#lugn.matches) { this.#smyg = null; return this.#flyg(p) }
    this.#hemat = true
    g.akTill(p.fran, p.mot, p.fov, this.#k)
  }
  /** På nyår får besökaren vrida blicken mot himlen, och åkturerna ser lite högre. Byts läget ändras det mjukt. */
  #granser(dt: number) {
    const { nyar } = this.#v, s = this.#styr, mot = (nu: number, mal: number, takt: number) => (dt ? nu + MathUtils.clamp(mal - nu, -dt * takt, dt * takt) : mal)
    // En åktur som står still för den som bett om lugn flyttas med ett klipp, i samma stund som läget byts
    if (this.#lugn.matches && this.#laget === 'tur' && !this.#smyg && !this.#flykt && this.#upp !== (nyar ? 1 : 0)) { this.#upp = nyar ? 1 : 0; this.#satt(this.#plats()) }
    this.#upp = mot(this.#upp, nyar ? 1 : 0, 0.3)
    this.#hogst = nyar ? MOTHOJD.nyar : mot(this.#hogst, MOTHOJD.annars, 8)
    if (this.#folj?.vem.id !== 'himlen') s.maxPolarAngle = nyar ? Math.PI / 2 + UPPAT.nyar : mot(s.maxPolarAngle, Math.PI / 2 + UPPAT.annars, 0.4)
  }

  /** Ett drag eller ett hack på hjulet: åkningen stannar. På väg till någon att följa: hoppa dit i stället för att tappa den. */
  #avbryt() {
    if (this.#folj && this.#flykt) { this.#flykt.t = Math.max(this.#flykt.t, 0.92); return }
    if (this.#vantar) this.#slappFoljd()
    this.#rord()
  }
  /** Besökaren tar över: åkningen eller turen stannar där den är. */
  #rord() {
    this.#byte++
    if (this.#flykt || this.#laget === 'tur') {
      const p = this.#kopia({ fran: this.#k.position, mot: this.#styr.target, fov: this.#k.fov })
      this.#flykt = null
      this.#satt(p)
    }
    if (this.#laget === 'tur') this.#byt('fri')
    if (this.#vy || this.#hus) {
      this.#vy = this.#hus = null
      this.val.rord?.()
    }
  }

  // Mus och finger -------------------------------------------------------------------------------

  #pekNed = (e: PointerEvent) => {
    this.#over = null
    if (this.#pek) { this.#fler = true; this.#pek.drag = true } // ett finger till: inget klick, OrbitControls zoomar och flyttar
    else {
      this.#fler = false
      if (e.button === 0) this.#pek = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, drag: false }
    }
    if (this.#folj && !this.#flykt) return // vrid runt den som följs
    if (this.#laget !== 'gar') return this.#avbryt()
    this.#gang.stanna()
    this.#v.duk.setPointerCapture(e.pointerId)
  }
  #pekFlytt = (e: PointerEvent) => {
    const p = this.#pek
    if (!p) { this.#over = e.pointerType === 'mouse' && !e.buttons ? { x: e.clientX, y: e.clientY } : null; return }
    if (e.pointerId !== p.id) return
    if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > KLICK.px) p.drag = true
    if (p.drag && this.#laget === 'gar' && !this.#flykt) {
      const r = (MathUtils.degToRad(this.#k.fov) / this.#v.duk.clientHeight) * 1.25
      this.#gang.dra((e.clientX - p.x) * r, (e.clientY - p.y) * r, this.#dt)
    }
    p.x = e.clientX; p.y = e.clientY
  }
  #pekUpp = (e: PointerEvent) => {
    const p = this.#pek
    if (p?.id !== e.pointerId) return
    this.#pek = null
    // Fingret går igenom guiden när man drar, men ett tryck på den ska inte flytta kameran
    const g = document.querySelector('.guide')?.getBoundingClientRect(), paGuiden = !!g && e.clientX > g.left && e.clientX < g.right && e.clientY > g.top && e.clientY < g.bottom
    if (e.type === 'pointerup' && !p.drag && !this.#fler && !paGuiden && e.timeStamp - p.t < KLICK.ms) this.#klick(e.clientX, e.clientY)
  }
  #hjul = (e: WheelEvent) => {
    if (this.#folj && !this.#flykt) return
    if (this.#laget !== 'gar') return this.#avbryt()
    e.preventDefault()
    if (this.#flykt || e.ctrlKey) return // ctrl: nyp på styrplattan
    // Rulla för att gå: ett hack på hjulet är ett par steg, en styrplatta skickar många små
    this.#rull -= e.deltaY * (e.deltaMode ? 33 : 1) * 0.022
    if (Math.abs(this.#rull) < 0.4) return
    const g = this.#gang, l = MathUtils.clamp(this.#rull, -2.2, 2.2), fran = g.mal ?? g
    this.#rull = 0
    const dx = fran.x + Math.sin(g.yaw) * l - g.x, dz = fran.z + Math.cos(g.yaw) * l - g.z, n = Math.min(1, 9 / Math.hypot(dx, dz))
    g.gaTill({ x: g.x + dx * n, z: g.z + dz * n })
  }

  #traff(x: number, y: number) {
    const r = this.#v.duk.getBoundingClientRect(), k = this.#k
    this.#tmp.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2, 0.5).unproject(k).sub(k.position).normalize()
    return traffa(k.position, this.#tmp)
  }
  /** Ett klick på gatan går dit. Ett klick på ett hus uppifrån går till framsidan av det. */
  #klick(x: number, y: number) {
    if (this.#flykt || this.#folj) return
    const t = this.#traff(x, y), k = this.#k
    if (!t) return
    if (this.#laget === 'gar') {
      if (t.langd < 45) return this.#gang.gaTill(t)
      this.#byt('fri') // långt bort: flyg dit
    }
    const h = t.hus ? husvy(t.hus, 1.78, this.#v.nyar) : null
    if (h) return this.gaPaGatan({ x: h.fran.x, z: h.fran.z, yaw: Math.atan2(h.mot.x - h.fran.x, h.mot.z - h.fran.z) })
    this.gaPaGatan({ x: t.x, z: t.z, yaw: Math.atan2(t.x - k.position.x, t.z - k.position.z) })
  }

  /** Ringen på marken visar vart ett klick går, och är kvar tills man kommit fram. */
  #skapaRing() {
    const m = new MeshBasicNodeMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false, fog: false })
    this.#ring = new Mesh(new RingGeometry(0.3, 0.4, 40).rotateX(-Math.PI / 2), m)
    this.#ring.renderOrder = 50
    this.#ring.visible = false
    this.#v.scen.add(this.#ring)
    void this.#v.varm([this.#ring])
  }
  #visaRing() {
    const o = this.#over, r = this.#ring, mal = this.#laget === 'gar' ? this.#gang.mal : null
    let p: { x: number; z: number } | null = null, langd = 0
    if (!this.#flykt && this.#laget !== 'tur' && !this.#folj) {
      if (o) { const t = this.#traff(o.x, o.y); if (t && !t.hus) { p = t; langd = t.langd } }
      if (!p && mal) { p = mal; langd = Math.hypot(mal.x - this.#k.position.x, mal.z - this.#k.position.z) }
    }
    r.visible = !!p
    if (!p) return
    r.position.set(p.x, hojd(p.x, p.z) + (this.#v.lage === 'jul' ? 0.12 : 0.04), p.z)
    r.scale.setScalar(Math.max(1, langd * 0.045))
  }

  // Tangenter ------------------------------------------------------------------------------------

  #tangent = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const namn = TANGENT[e.code] ?? (e.key === '+' || e.key === '=' ? 'in' : e.key === '-' ? 'ut' : undefined)
    // Piltangenter i menyer, växlar och rutor ska göra det de brukar.
    if (!namn || (e.target as Element | null)?.closest?.('select, input, textarea, dialog, [role=radiogroup], .karta')) return
    if (namn !== 'spring') e.preventDefault()
    if (this.#ned.get(e.code) === namn) return
    this.#ned.set(e.code, namn)
    this.#visaKnappar()
    this.#borjaMed(namn)
  }
  /** Gå-tangenterna tar en ner på gatan, var man än är. */
  #borjaMed(namn: Knapp) {
    if (this.#laget === 'gar') return
    if (namn === 'in' || namn === 'ut') { if (!this.#folj) this.#avbryt() }
    else if (namn !== 'spring') this.gaPaGatan()
  }
  #visaKnappar() { this.val.knappar?.(new Set(this.#ned.values())) }
}
