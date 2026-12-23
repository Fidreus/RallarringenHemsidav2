/** Upplevelsen "titta": kameraturen över gatan, fri kamera runt husen, åkningar mellan vyer, och att själv gå på gatan. */
import { MathUtils, Mesh, MeshBasicNodeMaterial, RingGeometry, Spherical, Vector3, type PerspectiveCamera } from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { hojd } from '../../varld/gata/hojd'
import type { Lage } from '../../varld/typer'
import type { Upplevelse, Varld } from '../../varld/varld'
import { GAFOV, Gang, narmasteGata, traffa } from './ga'
import { begransaKamera, begransaMal } from './hinder'
import { husvy } from './hus'
import { Tur } from './tur'
import { hittaVy, punkter, type Lagebild, type Vy, type VyId } from './vyer'

interface Pose { fran: Vector3; mot: Vector3; fov: number }
/** `lyft` = meter som kameran stiger på vägen, så att långa åkningar går över taken. */
interface Flykt { a: Pose; b: Pose; t: number; sek: number; lyft: number; /** Hur mycket kameran var fri från lyftet över hus och häckar när åkningen började, 0 till 1. */ fri: number; kurva(t: number): number }

const mjukBadaVagar = (t: number) => t * t * t * (t * (6 * t - 15) + 10)
/** Ett tryck som varar kortare och rör sig mindre än så är ett klick, annars är det ett drag. */
const KLICK = { ms: 400, px: 7 }
/** Så länge räknas en skärmknapp som nedtryckt, även om man bara nuddar den. Millisekunder. */
const STEG = 340

/** tur = kameran åker själv, fri = besökaren vrider kameran runt en punkt, gar = besökaren går på gatan. */
export type Laget = 'tur' | 'fri' | 'gar'
export type Knapp = 'fram' | 'bak' | 'vanster' | 'hoger' | 'sidav' | 'sidah' | 'spring' | 'in' | 'ut'
const TANGENT: Record<string, Knapp> = {
  KeyW: 'fram', ArrowUp: 'fram', KeyS: 'bak', ArrowDown: 'bak', KeyA: 'sidav', KeyD: 'sidah', ArrowLeft: 'vanster', ArrowRight: 'hoger',
  ShiftLeft: 'spring', ShiftRight: 'spring', NumpadAdd: 'in', NumpadSubtract: 'ut'
}

/** Rätt utsnitt för skärmens form, i världen. */
function pose(v: Vy, form: number): Pose {
  const l: Lagebild = form < 0.85 ? v.hog : v
  // Bredare än 16:9: samma lodräta vinkel. Smalare: behåll bredden så gott det går.
  const mall = form < 0.85 ? 0.52 : 16 / 9
  const fov = form >= mall ? l.fov : Math.min(66, MathUtils.radToDeg(2 * Math.atan((Math.tan(MathUtils.degToRad(l.fov / 2)) * mall) / form)))
  const [fran, mot] = punkter(v, l)
  return { fran, mot, fov }
}

/** Kamerans mål: ett hus på gatan, annars en av vyerna. */
const plats = (vy: VyId | null, hus: number | null, lage: Lage, form: number): Pose => (hus && husvy(hus, form)) || pose(hittaVy(vy, lage), form)

export function stallVy(k: PerspectiveCamera, id: VyId | null, hus: number | null, form: number) {
  const p = plats(id, hus, 'jul', form)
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
  #tur = new Tur()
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
    knappar?(ned: ReadonlySet<Knapp>): void
  }) { this.#vy = val.vy; this.#hus = val.hus }

  starta(v: Varld) {
    this.#v = v
    const k = (this.#k = v.kamera), duk = v.duk, s = (this.#styr = new OrbitControls(k, duk))
    s.enableDamping = true
    s.rotateSpeed = 0.55
    s.zoomSpeed = 0.8
    s.panSpeed = 0.8
    s.minDistance = 1.6
    s.maxDistance = 260
    s.minPolarAngle = 0.25
    s.maxPolarAngle = Math.PI / 2 + 0.2
    this.#form = k.aspect
    this.#satt(plats(this.#vy, this.#hus, v.lage, k.aspect))
    this.#byt(this.#vyLaget())
    this.val.andrat?.(this.#laget)
    this.#skapaRing()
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
    this.#vy = vy
    this.#hus = hus
    this.#byt(this.#vyLaget())
    this.#flyg(plats(vy, hus, this.#v.lage, this.#k.aspect))
  }

  /** Ner på gatan. Utan plats: där kameran är, om den redan är nära marken, annars på gatan mitt i bilden. */
  gaPaGatan(plats?: { x: number; z: number; yaw: number }) {
    if (this.#laget === 'gar') return
    const k = this.#k, mot = this.#styr.target, g = this.#gang, bort = { x: mot.x - k.position.x, z: mot.z - k.position.z }
    let p = plats
    if (!p) {
      const yaw = Math.atan2(bort.x, bort.z)
      if (k.position.y - hojd(k.position.x, k.position.z) < 5) p = { x: k.position.x, z: k.position.z, yaw }
      else {
        const n = narmasteGata(mot.x, mot.z)
        // Längs gatan, åt det håll man redan tittar
        p = { x: n.x, z: n.z, yaw: Math.cos(n.yaw - yaw) < 0 ? n.yaw + Math.PI : n.yaw }
      }
    }
    this.#rord()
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

  /** Ställer kameraturen u varv in på slingan. För verktygen. */
  turTill(u: number) { this.#flykt = null; this.#byt('tur'); this.#tur.till(u, this.#k.position, this.#styr.target); this.#k.lookAt(this.#styr.target) }
  get laget() { return this.#laget }

  uppdatera(dt: number) {
    const k = this.#k, s = this.#styr
    this.#dt = dt
    if (Math.abs(k.aspect - this.#form) > 0.01) {
      // Skärmen har vridits eller ändrat form: ta om utsnittet, om en vy är vald.
      this.#form = k.aspect
      if (this.#laget === 'gar') { if (this.#flykt) this.#flykt.b.fov = this.#gafov(); else { k.fov = this.#gafov(); k.updateProjectionMatrix() } } else if (this.#vy || this.#hus) {
        const p = plats(this.#vy, this.#hus, this.#v.lage, k.aspect)
        if (this.#flykt) this.#flykt.b = p
        else if (this.#laget === 'tur') { k.fov = p.fov; k.updateProjectionMatrix() } else this.#satt(p)
      }
    }
    this.#visaRing()
    const f = this.#flykt
    if (f) {
      f.t = Math.min(1, f.t + dt / f.sek)
      const u = f.kurva(f.t), mot = s.target.lerpVectors(f.a.mot, f.b.mot, u)
      // Vrid runt målet i stället för att gå rakt: vägen blir en båge framför huset.
      const p = this.#sf.setFromVector3(this.#tmp.subVectors(f.a.fran, f.a.mot)), r0 = p.radius, fi0 = p.phi, te0 = p.theta
      this.#sf.setFromVector3(this.#tmp.subVectors(f.b.fran, f.b.mot))
      this.#sf.set(r0 * (p.radius / r0) ** u, MathUtils.lerp(fi0, p.phi, u), te0 + (MathUtils.euclideanModulo(p.theta - te0 + Math.PI, 2 * Math.PI) - Math.PI) * u)
      k.position.setFromSpherical(this.#sf).add(mot)
      k.position.y += f.lyft * Math.sin(Math.PI * u) ** 2
      k.fov = MathUtils.lerp(f.a.fov, f.b.fov, u)
      k.updateProjectionMatrix()
      const rak = this.#tmp.copy(k.position)
      this.#hall()
      // Den som går står nära väggar och under tak, där kameran annars lyfts: lyftet tonas in och ut
      this.#ogon = Math.max(f.fri * (1 - MathUtils.smoothstep(u, 0, 0.3)), this.#laget === 'gar' ? MathUtils.smoothstep(u, 0.7, 1) : 0)
      if (this.#ogon) { k.position.lerp(rak, this.#ogon); k.lookAt(mot) }
      if (f.t === 1) this.#flykt = null
      return
    }
    this.#ogon = this.#laget === 'gar' ? 1 : 0
    const n = (t: Knapp) => { for (const v of this.#ned.values()) if (v === t) return 1; return 0 }
    if (this.#laget === 'gar') {
      if (this.#v.lage) void this.#gang.laddaVaggar(this.#v.lage)
      this.#gang.stega(dt, { fram: n('fram') - n('bak'), sida: n('sidah') - n('sidav'), vrid: n('hoger') - n('vanster'), spring: !!n('spring') }, k, !!this.#pek?.drag)
      return
    }
    if (this.#laget === 'tur') {
      if (!this.#lugn.matches) this.#tur.stega(dt, k.position, s.target)
      k.lookAt(s.target)
      return
    }
    const z = n('in') - n('ut')
    if (z) s.dollyIn(Math.exp(-z * dt * 1.1)) // under 1 = närmare
    s.dampingFactor = 1 - Math.exp(-dt * 6)
    if (dt > 0) s.update()
    const flytt = begransaMal(this.#tmp.copy(s.target)).sub(s.target)
    s.target.add(flytt)
    k.position.add(flytt)
    this.#hall()
  }

  stoppa() {
    this.#byte++
    for (const { sen } of this.#slapp.values()) clearTimeout(sen)
    this.#av.abort()
    this.#styr.dispose()
    this.#ring.removeFromParent()
    this.#ring.geometry.dispose()
    ;(this.#ring.material as MeshBasicNodeMaterial).dispose()
    document.documentElement.style.removeProperty('--pek')
  }

  #vyLaget = (): Laget => (this.#vy === 'hela' && !this.#hus ? 'tur' : 'fri')
  #byt(l: Laget) {
    if (l === 'tur') this.#tur.borja()
    if (l !== 'gar') this.#gang.stanna()
    this.#styr.enabled = l !== 'gar'
    if (l === this.#laget) return
    this.#laget = l
    this.val.andrat?.(l)
  }
  /** Smala skärmar behöver en högre bild för att man ska se något i sidled. */
  #gafov = () => (this.#k.aspect < 1 ? 74 : GAFOV)

  #flyg(b: Pose) {
    if (this.#lugn.matches) {
      this.#flykt = null
      this.#mal()
      const nr = ++this.#byte
      void this.#v.overtona(() => { if (nr === this.#byte) this.#satt(b) }, 0.4)
      return
    }
    const a = this.#kopia({ fran: this.#k.position, mot: this.#mal(), fov: this.#k.fov })
    // Redan på plats i ögonhöjd: rikta bara om blicken, så att man kan börja gå direkt
    const nara = this.#laget === 'gar' && a.fran.distanceTo(b.fran) < 1.5
    if (nara) a.mot.sub(a.fran).setLength(b.mot.distanceTo(b.fran)).add(a.fran)
    const vag = a.fran.distanceTo(b.fran) + 0.5 * a.mot.distanceTo(b.mot)
    if (vag < 0.05) return this.#satt(b)
    // Högt redan? Då behövs mindre lyft.
    const lyft = Math.max(0, Math.min(34, (vag - 32) * 0.3) - 0.5 * Math.max(a.fran.y, b.fran.y))
    this.#flykt = { a, b, t: 0, sek: nara ? 0.4 : MathUtils.clamp(1.6 + vag * 0.115, 1.8, this.#laget === 'gar' ? 4.2 : 6.5), lyft, fri: this.#ogon, kurva: mjukBadaVagar }
    this.#stanna() // annars läggs farten från draget före åkningen på när den landat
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
    if (this.#laget !== 'gar') return this.#rord()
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
    if (e.type === 'pointerup' && !p.drag && !this.#fler && e.timeStamp - p.t < KLICK.ms) this.#klick(e.clientX, e.clientY)
  }
  #hjul = (e: WheelEvent) => {
    if (this.#laget !== 'gar') return this.#rord()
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
    if (this.#flykt) return
    const t = this.#traff(x, y), k = this.#k
    if (!t) return
    if (this.#laget === 'gar') {
      if (t.langd < 45) return this.#gang.gaTill(t)
      this.#byt('fri') // långt bort: flyg dit
    }
    const h = t.hus ? husvy(t.hus, 1.78) : null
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
    if (!this.#flykt && this.#laget !== 'tur') {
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
    if (namn === 'in' || namn === 'ut') this.#rord()
    else if (namn !== 'spring') this.gaPaGatan()
  }
  #visaKnappar() { this.val.knappar?.(new Set(this.#ned.values())) }
}
