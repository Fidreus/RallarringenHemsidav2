/** Upplevelsen "titta": vrid runt huset, åk mellan färdiga vyer. */
import { MathUtils, Spherical, Vector3, type PerspectiveCamera } from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { HUS66, tillHus66, tillVarld } from '../../varld/plats'
import type { Upplevelse, Varld } from '../../varld/varld'
import { begransaKamera, begransaMal } from './hinder'
import { hittaVy, type Lagebild, type Vy, type VyId } from './vyer'

interface Pose { fran: Vector3; mot: Vector3; fov: number }
interface Flykt { a: Pose; b: Pose; t: number; sek: number; kurva(t: number): number }

const SIDLED = MathUtils.degToRad(84) // hur långt runt huset man kan gå åt varje håll från gatan sett
const mjukBadaVagar = (t: number) => t * t * t * (t * (6 * t - 15) + 10)
const mjukLandning = (t: number) => 1 - (1 - t) ** 2.6

/** Rätt utsnitt för skärmens form, i världen. */
function pose(v: Vy, form: number): Pose {
  const l: Lagebild = form < 0.85 ? v.hog : v
  // Bredare än 16:9: samma lodräta vinkel. Smalare: behåll bredden så gott det går.
  const mall = form < 0.85 ? 0.52 : 16 / 9
  const fov = form >= mall ? l.fov : Math.min(66, MathUtils.radToDeg(2 * Math.atan((Math.tan(MathUtils.degToRad(l.fov / 2)) * mall) / form)))
  return { fran: tillVarld(...l.fran), mot: tillVarld(...l.mot), fov }
}

export function stallVy(k: PerspectiveCamera, id: VyId | null, form: number) {
  const p = pose(hittaVy(id, 'jul'), form)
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
  #ned = new Set<string>()
  #av = new AbortController()
  #lugn = matchMedia('(prefers-reduced-motion: reduce)')
  #form = 0
  #sf = new Spherical()
  #tmp = new Vector3()

  /** `rord` anropas när användaren själv börjar flytta kameran. */
  constructor(private val: { vy: VyId; inledning: boolean; rord?(): void }) { this.#vy = val.vy }

  starta(v: Varld) {
    this.#v = v
    const k = (this.#k = v.kamera), duk = v.duk, s = (this.#styr = new OrbitControls(k, duk))
    s.enableDamping = true
    s.rotateSpeed = 0.55
    s.zoomSpeed = 0.8
    s.panSpeed = 0.8
    s.minDistance = 1.6
    s.maxDistance = 38
    s.minPolarAngle = 0.25
    s.maxPolarAngle = Math.PI / 2 + 0.2
    s.minAzimuthAngle = HUS66.rotY - SIDLED
    s.maxAzimuthAngle = HUS66.rotY + SIDLED
    this.#form = k.aspect
    const mal = pose(hittaVy(this.#vy, v.lage), k.aspect)
    this.#satt(mal)
    if (this.val.inledning && !this.#lugn.matches) {
      // Börja lite längre bort och åt sidan, på väg in mot mitten av gatan, och landa långsamt i vyn.
      const a = this.#kopia(mal)
      this.#sf.setFromVector3(a.fran.sub(a.mot))
      const at = MathUtils.euclideanModulo(this.#sf.theta - HUS66.rotY + Math.PI, 2 * Math.PI) - Math.PI < 0 ? 1 : -1
      this.#sf.set(this.#sf.radius * 1.3, this.#sf.phi - 0.1, this.#sf.theta + 0.42 * at)
      a.fran.setFromSpherical(this.#sf).add(a.mot)
      this.#satt(a)
      this.#flykt = { a, b: mal, t: 0, sek: 11, kurva: mjukLandning }
    }
    // Före OrbitControls egna lyssnare, så att draget som avbryter en åkning också vrider.
    const o = { signal: this.#av.signal, capture: true }
    duk.addEventListener('pointerdown', () => this.#rord(), o)
    duk.addEventListener('wheel', () => this.#rord(), { ...o, passive: true })
    window.addEventListener('keydown', this.#tangent, { signal: this.#av.signal })
    window.addEventListener('keyup', (e) => this.#ned.delete(e.key), { signal: this.#av.signal })
    window.addEventListener('blur', () => this.#ned.clear(), { signal: this.#av.signal })
  }

  get vy() { return this.#vy }

  gaTill(id: VyId) {
    this.#vy = id
    const b = pose(hittaVy(id, this.#v.lage), this.#k.aspect)
    if (this.#lugn.matches) {
      this.#flykt = null
      void this.#v.overtona(() => this.#satt(b), 0.4)
      return
    }
    const a = this.#kopia({ fran: this.#k.position, mot: this.#styr.target, fov: this.#k.fov })
    const vag = a.fran.distanceTo(b.fran) + 0.5 * a.mot.distanceTo(b.mot)
    if (vag < 0.05) return this.#satt(b)
    this.#flykt = { a, b, t: 0, sek: MathUtils.clamp(1.6 + vag * 0.115, 1.8, 5), kurva: mjukBadaVagar }
  }

  uppdatera(dt: number) {
    const k = this.#k, s = this.#styr
    if (Math.abs(k.aspect - this.#form) > 0.01) {
      // Skärmen har vridits eller ändrat form: ta om utsnittet, om en vy är vald.
      this.#form = k.aspect
      if (this.#vy) {
        const p = pose(hittaVy(this.#vy, this.#v.lage), k.aspect)
        if (this.#flykt) this.#flykt.b = p
        else this.#satt(p)
      }
    }
    const f = this.#flykt
    if (f) {
      f.t = Math.min(1, f.t + dt / f.sek)
      const u = f.kurva(f.t), mot = s.target.lerpVectors(f.a.mot, f.b.mot, u)
      // Vrid runt målet i stället för att gå rakt: vägen blir en båge framför huset.
      const p = this.#sf.setFromVector3(this.#tmp.subVectors(f.a.fran, f.a.mot)), r0 = p.radius, fi0 = p.phi, te0 = p.theta
      this.#sf.setFromVector3(this.#tmp.subVectors(f.b.fran, f.b.mot))
      this.#sf.set(r0 * (p.radius / r0) ** u, MathUtils.lerp(fi0, p.phi, u), MathUtils.lerp(te0, p.theta, u))
      k.position.setFromSpherical(this.#sf).add(mot)
      k.fov = MathUtils.lerp(f.a.fov, f.b.fov, u)
      k.updateProjectionMatrix()
      this.#hall()
      if (f.t === 1) this.#flykt = null
      return
    }
    this.#tangenter(dt)
    s.dampingFactor = 1 - Math.exp(-dt * 6)
    if (dt > 0) s.update()
    const mal = begransaMal(tillHus66(s.target)), flytt = tillVarld(mal.x, mal.y, mal.z).sub(s.target)
    s.target.add(flytt)
    k.position.add(flytt)
    this.#hall()
  }

  stoppa() {
    this.#av.abort()
    this.#styr.dispose()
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
    const p = begransaKamera(tillHus66(this.#k.position), this.#v.lage === 'jul')
    this.#k.position.copy(tillVarld(p.x, p.y, p.z))
    this.#k.lookAt(this.#styr.target)
  }

  #rord() {
    if (this.#flykt) {
      const p = this.#kopia({ fran: this.#k.position, mot: this.#styr.target, fov: this.#k.fov })
      this.#flykt = null
      this.#satt(p)
    }
    if (this.#vy) {
      this.#vy = null
      this.val.rord?.()
    }
  }

  #tangent = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !/^(Arrow(Left|Right|Up|Down)|[+\-=])$/.test(e.key)) return
    // Piltangenter i menyer, växlar och rutor ska göra det de brukar.
    if ((e.target as Element | null)?.closest?.('select, input, textarea, dialog, [role=radiogroup]')) return
    e.preventDefault()
    this.#ned.add(e.key)
    this.#rord()
  }

  #tangenter(dt: number) {
    if (!this.#ned.size) return
    const n = (t: string) => (this.#ned.has(t) ? 1 : 0), s = this.#styr, x = n('ArrowRight') - n('ArrowLeft'), y = n('ArrowUp') - n('ArrowDown')
    const z = Math.max(n('+'), n('=')) - n('-')
    if (x) s.rotateLeft(-x * dt * 0.9)
    if (y) s.rotateUp(y * dt * 0.6)
    if (z) s.dollyIn(Math.exp(-z * dt * 1.1)) // under 1 = närmare
  }
}
