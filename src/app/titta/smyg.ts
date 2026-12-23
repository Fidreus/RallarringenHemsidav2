/**
 * "Livet på gatan": en diskret kamera som letar upp det som händer. Den står still en bit bort, som en granne vid häcken, följer med blicken
 * och byter plats när det händer något roligare, när något skymmer eller när den sett klart.
 */
import { MathUtils, Vector3 } from 'three/webgpu'
import { hojd } from '../../varld/gata/hojd'
import type { Foljbar } from '../../varld/liv/typer'
import { narmasteGata, type Gang } from './ga'

/** Sekunder: kortaste och längsta tagning, och hur länge något får skymma. */
const KORTAST = 8, LANGST = [15, 24] as const, SKYMD = 1.3
const RIKTNINGAR = 18
/** Halva längden på det som är stort nog att skymma, meter. */
const LANGD: Partial<Record<Foljbar['id'], number>> = { v70: 2.4, traktor: 3.6, ladcykel: 1.2 }

export interface Tagning { vem: Foljbar; fran: Vector3; fov: number }

export class Smyg {
  vem: Foljbar | null = null
  #fran = new Vector3()
  #mot = new Vector3()
  #tmp = new Vector3()
  #t = 0
  #slut = 0
  #skymd = 0
  #kolla = 0
  /** När var och en visades senast, i vyns egen tid. */
  #sett = new Map<string, number>()
  #tid = 0
  constructor(private gang: Gang) {}

  #intresse = (f: Foljbar) => f.intresse?.() ?? 0.4
  /** Fri sikt förbi hus, häckar, granar och de andra bilarna på gatan? */
  #ser(alla: readonly Foljbar[], f: Foljbar, px: number, py: number, pz: number, x: number, y: number, z: number) {
    if (this.gang.fri(px, py, pz, x, y, z, true) < 1) return false
    for (const { finns, id, plats: b } of alla) {
      if (id === f.id || !(id in LANGD) || !finns()) continue
      const s = Math.sin(b.yaw), c = Math.cos(b.yaw), n = Math.ceil(Math.hypot(x - px, z - pz) / 0.5)
      for (let i = 1; i <= n; i++) { const u = i / n, dx = px + (x - px) * u - b.x, dz = pz + (z - pz) * u - b.z; if (Math.abs(dx * s + dz * c) < LANGD[id]! + 0.3 && Math.abs(dx * c - dz * s) < 1.3) return false }
    }
    return true
  }
  /** Vem som är roligast att titta på nu. Den som nyss visats får vänta. */
  #valj(alla: readonly Foljbar[]) {
    let bast: Foljbar | null = null, poang = -1
    for (const f of alla) {
      if (!f.finns()) continue
      const sedan = this.#tid - (this.#sett.get(f.id) ?? -200), p = this.#intresse(f) * MathUtils.smoothstep(sedan, 4, 70) + Math.random() * 0.12
      if (p > poang) { poang = p; bast = f }
    }
    return bast
  }

  /** Letar en plats med fri sikt. null = ingen syns från någonstans just nu. */
  nasta(alla: readonly Foljbar[], form: number): Tagning | null {
    for (let forsok = 0; forsok < 4; forsok++) {
      const f = this.#valj(alla)
      if (!f) return null
      this.#sett.set(f.id, this.#tid)
      const p = f.plats, luft = p.y - hojd(p.x, p.z) > 8, matt = MathUtils.clamp(f.hojd, 0.35, 2.4), r0 = luft ? 34 : 6.5 + matt * 3, r1 = luft ? 58 : 11 + matt * 4.5, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw)
      let bast = -Infinity
      const start = Math.random() * 2 * Math.PI
      for (let i = 0; i < RIKTNINGAR; i++) for (const andel of [0.15, 0.6, 1]) for (const h of [1.75, 3.4]) {
        const v = start + (i / RIKTNINGAR) * 2 * Math.PI, r = r0 + (r1 - r0) * andel, x = p.x + Math.sin(v) * r, z = p.z + Math.cos(v) * r
        if (!this.gang.ledig(x, z)) continue
        const y = hojd(x, z) + h
        if (!this.#ser(alla, f, p.x, p.y, p.z, x, y, z)) continue
        // Helst fri sikt också dit den är på väg, snett framifrån, lågt, och inte mitt på gatan
        const fram = this.gang.fri(p.x + fx * 5, p.y, p.z + fz * 5, x, y, z, true), g = narmasteGata(x, z), vinkel = Math.abs(Math.sin(v) * fx + Math.cos(v) * fz - 0.55)
        const s = fram * 1.2 - vinkel * 0.5 - (h > 2 ? 0.25 : 0) - (Math.hypot(g.x - x, g.z - z) < 2.6 ? 0.6 : 0) + Math.random() * 0.35
        if (s > bast) { bast = s; this.#fran.set(x, y, z) }
      }
      if (bast === -Infinity) continue
      this.vem = f
      this.#t = this.#skymd = 0
      this.#slut = LANGST[0] + Math.random() * (LANGST[1] - LANGST[0])
      this.#mot.set(p.x, p.y, p.z)
      return { vem: f, fran: this.#fran, fov: this.#fov(form) }
    }
    return null
  }
  /** Teleobjektiv: den som visas fyller ungefär en femtedel av bildens höjd. */
  #fov(form: number) {
    const f = this.vem!, r = this.#fran.distanceTo(this.#mot), hog = MathUtils.clamp(f.hojd * 4 + 0.9, 2.2, 9) * (f.id === 'tomte' ? 2.4 : 1)
    return MathUtils.clamp(MathUtils.radToDeg(2 * Math.atan(hog / 2 / r)) * (form < 1 ? 1.35 : 1), 11, 40)
  }

  /** Ställer kameran för bilden. true = dags för en ny tagning. */
  stega(dt: number, alla: readonly Foljbar[], fran: Vector3, mot: Vector3) {
    this.#tid += dt; this.#t += dt
    const f = alla.find((q) => q.id === this.vem?.id)
    if (!f?.finns()) return true
    this.vem = f
    const p = f.plats, langt = this.#tmp.set(p.x, p.y, p.z).distanceTo(this.#fran)
    this.#mot.lerp(this.#tmp, 1 - Math.exp(-dt * 2.6))
    // Den som filmar andas
    fran.copy(this.#fran)
    fran.x += Math.sin(this.#t * 0.31) * 0.06; fran.y += Math.sin(this.#t * 0.83) * 0.012
    mot.copy(this.#mot)
    mot.y += Math.sin(this.#t * 0.57 + 1) * 0.0012 * langt
    this.#kolla -= dt
    if (this.#kolla > 0) return false
    this.#kolla = 0.25
    this.#skymd = !this.#ser(alla, f, p.x, p.y, p.z, fran.x, fran.y, fran.z) ? this.#skymd + 0.25 : 0
    if (this.#skymd > SKYMD || langt > (f.id === 'tomte' ? 120 : 30)) return true
    if (this.#t < KORTAST) return false
    const nu = this.#intresse(f)
    return this.#t > this.#slut || (this.#t > KORTAST + 2 && alla.some((q) => q !== f && q.finns() && this.#intresse(q) > nu + 0.35 && this.#tid - (this.#sett.get(q.id) ?? -200) > 30))
  }
}
