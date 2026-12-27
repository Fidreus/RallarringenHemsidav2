/**
 * Banan i miniatyr, ritad ur `Bana`. Vägen ritas en gång, vagnarna varje bild. I fri körning visas hela gatan med sidogator.
 * En lång bana ryms inte i rutan, för då flyter vägarna ihop: där visas ett utsnitt som följer den egna karten, med norr uppåt.
 */
import { KATT } from '../bild/katt'
import { FORARE, type Bana, type Kart, type Lopp } from '../typer'

/** Längre banor än så här visas som utsnitt, meter. */
const LANG = 800

export class Minikarta {
  #c: CanvasRenderingContext2D
  #vag = document.createElement('canvas')
  #skala = 1
  #dx = 0
  #dz = 0
  #p = 1 // bildpunkter per css-punkt
  #farg = { kant: '', tusch: '', marke: '' }
  #sokt = -1
  #klocka = 0
  #katt = new Path2D(KATT)
  /** Var den färdiga vägen ligger i förhållande till koordinaterna, när bara ett utsnitt syns. null = hela banan i rutan. */
  #utsnitt: { dx: number; dz: number } | null = null

  constructor(private duk: HTMLCanvasElement) { this.#c = duk.getContext('2d')! }

  stall(lopp: Lopp) {
    const b = this.duk.clientWidth, h = this.duk.clientHeight
    if (!b || !h) return
    const p = (this.#p = Math.min(2.5, devicePixelRatio || 1)), v = this.#vag, st = getComputedStyle(this.duk)
    this.#farg = { kant: st.getPropertyValue('--rr-kontur').trim(), tusch: st.getPropertyValue('--rr-hud').trim(), marke: st.getPropertyValue('--rr-marke').trim() }
    this.duk.width = v.width = Math.round(b * p)
    this.duk.height = v.height = Math.round(h * p)
    const fri = lopp.val.lage === 'fri', kant = fri ? 9 : 0
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    const med = (x: number, z: number) => { x0 = Math.min(x0, x - kant); x1 = Math.max(x1, x + kant); z0 = Math.min(z0, z - kant); z1 = Math.max(z1, z + kant) }
    for (const q of lopp.bana.punkter) med(q.x, q.z)
    if (fri) for (const g of lopp.bana.gomda) med(g[0], g[1])
    const lucka = (fri ? 5 : 11) * p, lang = lopp.bana.langd > LANG
    this.duk.toggleAttribute('data-utsnitt', lang)
    if (lang) {
      // Punkter per meter efter rutans bredd: 1,2 på en stor skärm och 0,86 i en telefon. Hela banan ritas en gång, och rutan flyttas över den
      this.#skala = Math.min(1.2, Math.max(0.86, 0.86 + ((b - 84) / 106) * 0.34)) * p
      this.#dx = lucka - x0 * this.#skala
      v.width = Math.ceil((x1 - x0) * this.#skala + 2 * lucka)
      v.height = Math.ceil((z1 - z0) * this.#skala + 2 * lucka)
    } else {
      this.#skala = Math.min((v.width - 2 * lucka) / (x1 - x0), (v.height - 2 * lucka) / (z1 - z0))
      this.#dx = v.width - lucka - x1 * this.#skala // mot högerkanten
    }
    this.#dz = lucka - z0 * this.#skala
    this.#utsnitt = lang ? { dx: this.#dx, dz: this.#dz } : null
    const c = v.getContext('2d')!
    if (fri && !lang) return this.#gatan(lopp, c)
    c.lineJoin = c.lineCap = 'round'
    const vag = new Path2D()
    for (const q of lopp.bana.punkter) vag.lineTo(this.#x(q.x), this.#z(q.z))
    vag.closePath()
    this.#vagen(c, vag)
    if (lang) this.#over(c, lopp.bana)
    // Mållinjen tvärs över vägen
    const m = lopp.bana.punkter[0], x = this.#x(m.x), z = this.#z(m.z)
    for (const [farg, lang, bred] of [[this.#farg.tusch, 10, 6], [this.#farg.kant, 8.5, 3]] as const) {
      c.strokeStyle = farg
      c.lineWidth = bred * p
      c.beginPath()
      c.moveTo(x - m.tz * lang * p, z + m.tx * lang * p)
      c.lineTo(x + m.tz * lang * p, z - m.tx * lang * p)
      c.stroke()
    }
  }

  /** Kant, väg och mittstreck. `fran` = var i strecken stycket börjar, `rund` = runda ändar. */
  #vagen(c: CanvasRenderingContext2D, vag: Path2D, fran = 0, rund = true) {
    const p = this.#p
    for (const [farg, bred] of [[this.#farg.kant, 15], [this.#farg.tusch, 9.5], [this.#farg.kant, 1.2]] as const) {
      c.strokeStyle = farg
      c.lineWidth = bred * p
      c.lineCap = rund && bred > 2 ? 'round' : 'butt'
      if (bred < 2) { c.globalAlpha = 0.75; c.setLineDash([4 * p, 5 * p]); c.lineDashOffset = fran }
      c.stroke(vag)
    }
    c.globalAlpha = 1
    c.setLineDash([])
    c.lineDashOffset = 0
  }

  /** Där banan korsar sig själv ritas den övre vägen en gång till, över den undre. */
  #over(c: CanvasRenderingContext2D, bana: Bana) {
    const P = bana.punkter, n = P.length, hojd = (i: number) => P[i].y ?? bana.hojd(P[i].x, P[i].z)
    /** Vilken sida om sträckan a-b punkten ligger på. */
    const sida = (a: number, b: number, q: number) => (P[b].x - P[a].x) * (P[q].z - P[a].z) - (P[b].z - P[a].z) * (P[q].x - P[a].x)
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      const a = P[i], b = P[j]
      if (Math.abs(a.x - b.x) > 12 || Math.abs(a.z - b.z) > 12) continue
      const i2 = (i + 1) % n, j2 = (j + 1) % n
      if (j2 === i || sida(i, i2, j) > 0 === sida(i, i2, j2) > 0 || sida(j, j2, i) > 0 === sida(j, j2, i2) > 0) continue
      const uppe = hojd(i) > hojd(j) ? i : j, vag = new Path2D()
      // Så långt åt varje håll att den undre vägens kant är passerad också när de korsas snett
      const steg = Math.max(1, Math.round((16 * this.#p) / this.#skala / (bana.langd / n)))
      for (let k = -steg; k <= steg + 1; k++) { const q = P[(uppe + k + n) % n]; vag.lineTo(this.#x(q.x), this.#z(q.z)) }
      this.#vagen(c, vag, P[(uppe - steg + n) % n].s * this.#skala, false)
    }
  }

  /** All asfalt, avläst punkt för punkt. Kanten blir samma form förskjuten åt åtta håll. */
  #gatan(lopp: Lopp, c: CanvasRenderingContext2D) {
    const p = this.#p, steg = 0.8 * p, m = document.createElement('canvas'), { width, height } = this.#vag
    m.width = Math.ceil(width / steg)
    m.height = Math.ceil(height / steg)
    const mc = m.getContext('2d')!
    for (let j = 0; j < m.height; j++) for (let i = 0; i < m.width; i++) {
      if (lopp.bana.underlag((i * steg - this.#dx) / this.#skala, (j * steg - this.#dz) / this.#skala) === 'asfalt') mc.fillRect(i, j, 1, 1)
    }
    mc.globalCompositeOperation = 'source-in'
    for (const farg of [this.#farg.kant, this.#farg.tusch]) {
      mc.fillStyle = farg
      mc.fillRect(0, 0, m.width, m.height)
      const ut = farg === this.#farg.kant ? 2.6 * p : 0.9 * p
      for (let k = 0; k < 8; k++) c.drawImage(m, Math.cos((k * Math.PI) / 4) * ut, Math.sin((k * Math.PI) / 4) * ut, width, height)
    }
  }

  /** Ringar in en gömd bulle, -1 = ingen. */
  sok(nr: number) { this.#sokt = nr }
  /** Var på kartan en plats ligger, i ord. */
  hall(x: number, z: number) {
    const u = this.#x(x) / this.duk.width, v = this.#z(z) / this.duk.height, sida = u < 0.36 ? 'till vänster' : u > 0.64 ? 'till höger' : ''
    return v < 0.36 ? `högst upp ${sida}`.trim() : v > 0.64 ? `längst ner ${sida}`.trim() : sida || 'i mitten'
  }

  #x = (x: number) => x * this.#skala + this.#dx
  #z = (z: number) => z * this.#skala + this.#dz

  rita(lopp: Lopp, jag: Kart) {
    const c = this.#c
    if (!this.#vag.width || !this.#farg.kant) return
    c.clearRect(0, 0, this.duk.width, this.duk.height)
    const u = this.#utsnitt
    if (u) {
      // Jag mitt i rutan
      this.#dx = this.duk.width / 2 - jag.x * this.#skala
      this.#dz = this.duk.height / 2 - jag.z * this.#skala
      c.drawImage(this.#vag, this.#dx - u.dx, this.#dz - u.dz)
    } else c.drawImage(this.#vag, 0, 0)
    if (lopp.val.lage === 'fri') {
      const g = lopp.bana.gomda
      for (let i = 0; i < g.length; i++) if (lopp.hittade[i]) this.#prick(g[i][0], g[i][1], 2.6, '#e8a33d', 1)
      if (this.#sokt >= 0 && !lopp.hittade[this.#sokt]) this.#ring(g[this.#sokt])
    }
    if (lopp.spokeLage) this.#prick(lopp.spokeLage.x, lopp.spokeLage.z, 4, this.#farg.kant, 0.7)
    for (const f of lopp.foremal) if (f.slag === 'klippare') this.#prick(f.x, f.z, 2.6, '#e07b2c', 1)
    for (let i = lopp.ordning.length - 1; i >= 0; i--) { const k = lopp.karts[lopp.ordning[i]]; if (k !== jag) this.#prick(k.x, k.z, 4.4, FORARE[k.forare].farg, 1) }
    if (lopp.sigge?.ute) this.#sigge(lopp.sigge.x, lopp.sigge.z)
    // Jag: större, med nos
    const p = this.#p
    c.save()
    // Den som kört utanför kartan syns i kanten.
    c.translate(Math.max(12 * p, Math.min(this.duk.width - 12 * p, this.#x(jag.x))), Math.max(12 * p, Math.min(this.duk.height - 12 * p, this.#z(jag.z))))
    c.rotate(-jag.rikt)
    c.beginPath()
    c.moveTo(0, -12 * p)
    c.lineTo(8 * p, 7.5 * p)
    c.lineTo(0, 4 * p)
    c.lineTo(-8 * p, 7.5 * p)
    c.closePath()
    c.lineJoin = 'round'
    c.lineWidth = 5 * p
    c.strokeStyle = this.#farg.kant
    c.stroke()
    c.fillStyle = this.#farg.marke
    c.fill()
    c.restore()
  }

  /** Sigge när han är ute på vägen: en gul prick med hans skugga i. */
  #sigge(x: number, z: number) {
    const c = this.#c, p = this.#p, r = 8.5
    this.#prick(x, z, r, '#f0b02c', 1)
    c.save()
    c.translate(this.#x(x) - 0.52 * r * 1.4 * p, this.#z(z) - 0.5 * r * 1.4 * p)
    c.scale((r * 1.4 * p) / 100, (r * 1.4 * p) / 100)
    c.fillStyle = '#2a201a'
    c.fill(this.#katt)
    c.restore()
  }

  /** En ring på ungefär 25 meter, lite vid sidan av så att den inte pekar ut platsen exakt. */
  #ring([x, z]: readonly [number, number]) {
    const c = this.#c, p = this.#p
    this.#klocka = (this.#klocka + 0.05) % 6.283
    c.globalAlpha = 0.65 + 0.35 * Math.sin(this.#klocka)
    c.beginPath()
    c.arc(this.#x(x + 5 * Math.sin(x)), this.#z(z + 5 * Math.cos(z)), Math.max(9 * p, 25 * this.#skala), 0, 7)
    c.strokeStyle = this.#farg.kant; c.lineWidth = 5 * p; c.stroke()
    c.strokeStyle = '#e8a33d'; c.lineWidth = 2.5 * p; c.stroke()
    c.globalAlpha = 1
  }

  #prick(x: number, z: number, r: number, farg: string, alfa: number) {
    const c = this.#c, p = this.#p
    c.globalAlpha = alfa
    c.beginPath()
    c.arc(this.#x(x), this.#z(z), (r + 1.8) * p, 0, 7)
    c.fillStyle = this.#farg.kant
    c.fill()
    c.beginPath()
    c.arc(this.#x(x), this.#z(z), r * p, 0, 7)
    c.fillStyle = farg
    c.fill()
    c.globalAlpha = 1
  }
}
