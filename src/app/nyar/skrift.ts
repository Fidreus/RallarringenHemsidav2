/**
 * Siffrorna i nedräkningen och "Gott nytt år", skrivna i luften med ett tomtebloss: ljuset drar ett streck efter sig som sprakar och svalnar.
 * Tecknen är ett enda streck vardera, i en ruta som är 100 hög. Ren räkning och en vanlig 2D-duk, så att det går att prova utan världen.
 */
import { slump } from '../../varld/slump'

/** Bredd och streck. Bara M, L och C med hela koordinater: då räcker en liten läsare. */
const TECKEN: Record<string, readonly [number, string]> = {
  0: [58, 'M31 4 C13 4 6 26 6 50 C6 75 13 96 29 96 C45 96 52 74 52 50 C52 26 46 4 30 4'],
  1: [40, 'M10 23 C18 19 25 12 29 4 L29 96'],
  2: [58, 'M8 27 C9 12 18 4 30 4 C43 4 51 13 51 25 C51 46 26 64 7 95 L53 95'],
  3: [56, 'M8 17 C13 8 20 4 29 4 C41 4 48 12 48 24 C48 37 39 46 24 47 C41 47 51 56 51 71 C51 87 41 96 27 96 C17 96 9 91 5 81'],
  4: [62, 'M42 96 L42 4 C32 26 20 46 5 68 L57 68'],
  5: [57, 'M49 5 L15 5 L11 45 C17 38 24 35 31 35 C44 35 52 47 52 64 C52 83 42 96 27 96 C17 96 9 91 5 82'],
  6: [58, 'M44 5 C22 20 6 43 6 68 C6 86 15 96 29 96 C43 96 52 85 52 69 C52 53 43 43 31 43 C19 43 9 51 7 64'],
  7: [54, 'M5 5 L50 5 C35 32 25 62 21 96'],
  8: [58, 'M30 47 C17 42 10 35 10 24 C10 12 18 4 29 4 C40 4 48 12 48 24 C48 35 41 42 29 47 C14 53 6 60 6 74 C6 88 15 96 29 96 C43 96 52 88 52 74 C52 60 43 52 30 47'],
  9: [57, 'M50 35 C48 48 40 57 28 57 C15 57 6 46 6 31 C6 15 15 4 28 4 C42 4 51 15 51 34 C51 60 39 82 18 96'],
  G: [74, 'M62 20 C55 9 46 4 36 4 C17 4 6 23 6 50 C6 78 18 96 37 96 C54 96 65 82 65 56 L40 56'],
  o: [52, 'M27 38 C13 38 6 50 6 67 C6 85 13 96 26 96 C39 96 46 85 46 67 C46 50 39 38 25 38'],
  t: [36, 'M15 14 L15 78 C15 90 20 96 32 94 M3 40 L31 40'],
  n: [49, 'M8 39 L8 96 L8 62 C10 46 18 38 27 38 C38 38 42 46 42 58 L42 96'],
  y: [46, 'M5 39 L24 86 M43 39 L22 96 C18 110 13 117 4 117'],
  å: [51, 'M42 46 C37 40 31 38 25 38 C12 38 5 50 5 67 C5 85 12 96 24 96 C34 96 42 86 42 70 L42 39 L42 96 M32 17 C32 11 29 8 24 8 C19 8 16 12 16 17 C16 22 19 26 24 26 C29 26 32 22 32 17'],
  r: [35, 'M8 39 L8 96 L8 64 C10 47 18 38 32 40'],
  ' ': [30, '']
}

/** Ett streck i luften: punkter [x, y, längd dit], där ny = blosset flyttas utan att lysa. */
interface Streck { p: Float32Array; ny: Uint8Array; langd: number; bredd: number; /** Korta gnistor som stod ut från strecket när det skrevs: [längd dit, x, y, dx, dy, styrka]. */ gnistor: Float32Array }
const minne = new Map<string, Streck>()

/** Mellan två tecken flyttas blosset snabbt. Räknas som så här stor del av vägen. */
const LYFT = 0.25

function streck(tecken: string): Streck {
  const fanns = minne.get(tecken)
  if (fanns) return fanns
  const [bredd, vag] = TECKEN[tecken] ?? TECKEN[' '], p: number[] = [], ny: number[] = []
  let x = 0, y = 0, l = 0
  const till = (nx: number, ny_: number, hopp = false) => { l += Math.hypot(nx - x, ny_ - y) * (hopp ? (p.length ? LYFT : 0) : 1); x = nx; y = ny_; p.push(x, y, l); ny.push(hopp ? 1 : 0) }
  for (const [, k, tal] of vag.matchAll(/([MLC])([^MLC]*)/g)) {
    const t = tal.trim().split(/\s+/).map(Number)
    if (k === 'M') till(t[0], t[1], true)
    else if (k === 'L') { const x0 = x, y0 = y, n = Math.max(1, Math.round(Math.hypot(t[0] - x, t[1] - y) / 5)); for (let i = 1; i <= n; i++) till(x0 + ((t[0] - x0) * i) / n, y0 + ((t[1] - y0) * i) / n) }
    else for (let q = 0; q < t.length; q += 6) {
      const x0 = x, y0 = y, n = 14
      for (let i = 1; i <= n; i++) { const u = i / n, v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u; till(a * x0 + b * t[q] + c * t[q + 2] + d * t[q + 4], a * y0 + b * t[q + 1] + c * t[q + 3] + d * t[q + 5]) }
    }
  }
  const r = slump(tecken.charCodeAt(0) * 131), g: number[] = []
  for (let i = 1; i < ny.length; i++) if (!ny[i]) {
    const a = (i - 1) * 3, b = i * 3
    for (let k = 0; k < 7; k++) { const u = r(), v = r() * 6.2832, d = 3.5 + 13 * r() ** 2.6; g.push(p[a + 2] + (p[b + 2] - p[a + 2]) * u, p[a] + (p[b] - p[a]) * u, p[a + 1] + (p[b + 1] - p[a + 1]) * u, Math.cos(v) * d, Math.sin(v) * d, 0.25 + 0.75 * r()) }
  }
  const s = { p: Float32Array.from(p), ny: Uint8Array.from(ny), langd: l, bredd, gnistor: Float32Array.from(g) }
  minne.set(tecken, s)
  return s
}

/** En rad text på duken. `skala` = bildpunkter per ruthöjd / 100. */
export interface Rad { tecken: { s: Streck; x: number; fran: number }[]; langd: number; bredd: number }
const GLUGG = 9
/** Allt som skrivs i ett svep. `fran` är hur långt blosset har kommit när tecknet börjar. */
export function rad(text: string): Rad {
  let x = 0, fran = 0
  const tecken = [...text].map((t) => { const s = streck(t), ut = { s, x, fran }; x += s.bredd + GLUGG; fran += s.langd + (s.langd ? 22 : 0); return ut })
  return { tecken, langd: fran, bredd: x - GLUGG }
}

/** Bredd och styrka för lagren under strecket, bredast först. De ritas på en liten duk som förstoras, så att de flyter ihop utan steg: ett skuggfilter hade varit tungt över en bild som rör sig. */
const LITEN = 7
const MORKT = [[44, 0.07], [37, 0.08], [31, 0.09], [25, 0.11], [20, 0.13], [15, 0.17], [11, 0.2]] as const
const SKEN = [[30, 0.035], [24, 0.045], [19, 0.06], [15, 0.09], [11.5, 0.14], [8.8, 0.22]] as const

/** Gnistorna som flyger från blosset just nu. Ett fast antal som återanvänds. */
class Gnistor {
  #d = new Float32Array(110 * 6) // x, y, vx, vy, ålder, livslängd
  #i = 0
  ny(x: number, y: number, h: number) {
    const v = Math.random() * 6.2832, f = h * (0.5 + 2.4 * Math.random() ** 2)
    this.#d.set([x, y, Math.cos(v) * f, Math.sin(v) * f - h * 0.3, 0, 0.12 + 0.34 * Math.random()], this.#i * 6)
    this.#i = (this.#i + 1) % 110
  }
  rita(c: CanvasRenderingContext2D, dt: number, h: number) {
    const d = this.#d
    c.lineWidth = Math.max(1, h * 0.011)
    for (let i = 0; i < d.length; i += 6) {
      if (d[i + 4] >= d[i + 5]) continue
      d[i + 4] += dt; d[i + 3] += h * 3.2 * dt
      const br = Math.exp(-dt * 3.5); d[i + 2] *= br; d[i + 3] *= br
      const x = d[i], y = d[i + 1]
      d[i] += d[i + 2] * dt; d[i + 1] += d[i + 3] * dt
      const u = 1 - d[i + 4] / d[i + 5]
      if (u <= 0) continue
      c.strokeStyle = `rgba(255,${Math.round(150 + 90 * u)},${Math.round(60 + 140 * u * u)},${(0.95 * u).toFixed(3)})`
      c.beginPath(); c.moveTo(x - d[i + 2] * 0.02, y - d[i + 3] * 0.02); c.lineTo(d[i] + 0.01, d[i + 1]); c.stroke()
    }
  }
  tom() { this.#d.fill(0) }
}

export interface Ritning { rad: Rad; /** Vänsterkant och överkant på duken, och höjden på en siffra. */ x: number; y: number; h: number; /** 0 till 1: hur mycket som är skrivet. */ skrivet: number; /** 0 till 1: hur starkt det lyser. */ glod: number }

export class Skrift {
  #c: CanvasRenderingContext2D
  #gnistor = new Gnistor()
  #blink = slump(7)
  #liten = document.createElement('canvas').getContext('2d')!
  constructor(readonly duk: HTMLCanvasElement, /** Den som bett om mindre rörelse får stilla ljus utan sprak. */ readonly lugn: boolean) { this.#c = duk.getContext('2d')! }

  rita(rader: Ritning[], dt: number) {
    const c = this.#c, tathet = this.duk.width / Math.max(1, this.duk.clientWidth)
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.globalAlpha = 1
    c.clearRect(0, 0, this.duk.width, this.duk.height)
    const m = this.#liten, mw = Math.ceil(this.duk.width / LITEN), mh = Math.ceil(this.duk.height / LITEN)
    if (m.canvas.width !== mw || m.canvas.height !== mh) { m.canvas.width = mw; m.canvas.height = mh }
    c.lineCap = c.lineJoin = m.lineCap = m.lineJoin = 'round'
    c.imageSmoothingQuality = 'high'
    let h = 0
    for (const r of rader) {
      if (r.glod <= 0.002) continue
      const k = (r.h / 100) * tathet, x = r.x * tathet, y = r.y * tathet, nu = r.skrivet * r.rad.langd
      h = Math.max(h, r.h * tathet)
      const vag = new Path2D()
      let spets: [number, number] | null = null
      for (const { s, x: tx, fran } of r.rad.tecken) {
        const l = nu - fran, { p, ny } = s
        if (l <= 0 || !p.length) continue
        for (let i = 0; i < ny.length; i++) {
          const a = i * 3, px = x + (tx + p[a]) * k, py = y + p[a + 1] * k
          if (ny[i]) { if (p[a + 2] > l) break; vag.moveTo(px, py); continue }
          if (p[a + 2] <= l) { vag.lineTo(px, py); continue }
          const u = (l - p[a - 1]) / (p[a + 2] - p[a - 1])
          spets = [x + (tx + p[a - 3] + (p[a] - p[a - 3]) * u) * k, y + (p[a - 2] + (p[a + 1] - p[a - 2]) * u) * k]
          vag.lineTo(...spets)
          break
        }
      }
      // Mörk rand under, så att det syns också mot en smäll. Sedan skenet, strecket och den vita kärnan
      const drag = (farg: string, bredd: number, styrka: number, d = c) => { d.globalAlpha = styrka; d.strokeStyle = farg; d.lineWidth = Math.max(1, bredd * k); d.stroke(vag) }
      m.setTransform(1, 0, 0, 1, 0, 0)
      m.clearRect(0, 0, mw, mh)
      m.setTransform(1 / LITEN, 0, 0, 1 / LITEN, 0, 0)
      for (const [bredd, styrka] of MORKT) drag('#060a16', bredd, styrka, m)
      for (const [bredd, styrka] of SKEN) drag('#ff9b33', bredd, styrka, m)
      c.globalAlpha = r.glod
      c.drawImage(m.canvas, 0, 0, mw * LITEN, mh * LITEN)
      // Sprakandet runt strecket. Det svalnar till glöd när blosset gått vidare
      c.lineWidth = Math.max(0.8, 0.62 * k)
      for (const { s, x: tx, fran } of r.rad.tecken) {
        const l = nu - fran, g = s.gnistor
        if (l <= 0) continue
        for (let i = 0; i < g.length; i += 6) {
          if (g[i] > l) break
          const het = Math.exp(-(l - g[i]) / 260), a = g[i + 5] * (this.lugn ? 0.5 : 0.35 + 0.65 * this.#blink()) * (0.4 + 0.6 * het) * r.glod
          if (a < 0.05) continue
          c.globalAlpha = a; c.strokeStyle = het > 0.6 ? '#fff0c4' : '#ffb652'
          const gx = x + (tx + g[i + 1]) * k, gy = y + g[i + 2] * k, d = 0.55 + 0.45 * het
          c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + g[i + 3] * k * d, gy + g[i + 4] * k * d); c.stroke()
        }
      }
      drag('#ffc062', 6.6, 0.5 * r.glod); drag('#ffd98f', 4.9, 0.85 * r.glod); drag('#fffaf0', 2.9, r.glod)
      if (spets && !this.lugn && r.skrivet < 1) {
        const [sx, sy] = spets, stor = 24 * k * (0.85 + 0.3 * Math.random()), sken = c.createRadialGradient(sx, sy, 0, sx, sy, stor)
        sken.addColorStop(0, 'rgba(255,255,250,1)'); sken.addColorStop(0.16, 'rgba(255,240,200,.85)'); sken.addColorStop(0.45, 'rgba(255,178,70,.28)'); sken.addColorStop(1, 'rgba(255,140,40,0)')
        c.globalAlpha = r.glod; c.fillStyle = sken
        c.beginPath(); c.arc(sx, sy, stor, 0, 7); c.fill()
        for (let i = 0; i < 5; i++) this.#gnistor.ny(sx, sy, r.h * tathet)
      }
    }
    c.globalAlpha = 1
    if (!this.lugn && h) this.#gnistor.rita(c, Math.min(0.05, dt), h)
  }
  rensa() { this.#gnistor.tom(); this.#c.setTransform(1, 0, 0, 1, 0, 0); this.#c.clearRect(0, 0, this.duk.width, this.duk.height) }
}
