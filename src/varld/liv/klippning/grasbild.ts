/**
 * Tuvorna, klövern och blommorna på mattan framför nr 12, ritade i en liten bild när världen byggs. Röd = hur mycket av punkten som täcks, grön = ljusheten,
 * blå = det som är gult (torra strån, prästkragens mitt). Allt ritas på svart, så grönt och blått delat med rött ger rätt ton också i halva kantpunkter.
 */
import { CanvasTexture, NoColorSpace } from 'three/webgpu'
import { slump } from '../../slump'

/** Bildens sida i den minsta storleken, och var varje del ligger: x, y uppifrån, bredd, höjd. De fyra första är tuvor. */
export const SIDA = 512
export const DELAR = { tuvor: [[0, 0, 256, 128], [256, 0, 256, 128], [0, 128, 256, 128], [256, 128, 256, 128]], kloverblad: [0, 256, 128, 128], klover: [128, 256, 128, 128], tusenskona: [256, 256, 128, 128], maskros: [384, 256, 128, 128], stra: [0, 384, 64, 128] } as const

/** `skala` = så många bildpunkter per punkt i DELAR. */
export function ritaBild(skala: number): CanvasTexture {
  const duk = document.createElement('canvas'), g = duk.getContext('2d')!, r = slump(912)
  duk.width = duk.height = SIDA * skala; g.scale(skala, skala)
  g.fillStyle = '#000'; g.fillRect(0, 0, SIDA, SIDA)
  const ton = (v: number, gul = 0) => { g.fillStyle = `rgb(255 ${Math.round(Math.min(1, v) * 255)} ${Math.round(gul * 255)})` }
  const ruta = ([x, y, b, h]: readonly number[], rita: () => void) => { g.save(); g.beginPath(); g.rect(x, y, b, h); g.clip(); g.translate(x, y); rita(); g.restore() }
  /** Ett strå från marken till spetsen, i två halvor med mittnerven emellan. */
  const stra = (x0: number, y0: number, x1: number, y1: number, b: number, v: number, gul: number) => {
    const mx = x0 + (x1 - x0) * 0.32, my = y0 + (y1 - y0) * 0.62
    for (const s of [-1, 1]) {
      ton(v * (s < 0 ? 0.84 : 1.08), gul)
      g.beginPath(); g.moveTo(x0 + s * b, y0); g.quadraticCurveTo(mx + s * b * 1.15, my, x1, y1); g.quadraticCurveTo(mx - s * 0.4, my, x0 - s * 0.4, y0); g.fill()
    }
  }
  DELAR.tuvor.forEach((d, nr) => ruta(d, () => {
    const [, , B, H] = d, n = 34 + nr * 2
    // De bakre stråna först, mörkare. Högst i mitten och utåt kanterna lutar de ut
    for (let i = 0; i < n; i++) {
      const fram = i / (n - 1), u = r(), x0 = B * (0.09 + 0.82 * u), ut = (u - 0.5) * 2, h = H * (0.98 - Math.abs(ut) * 0.12) * (fram < 0.45 ? 0.84 + r() * 0.16 : 0.52 + r() * 0.44), torr = r() < 0.07 ? 0.4 + r() * 0.5 : 0
      const x1 = Math.max(5, Math.min(B - 5, x0 + ut * B * 0.12 + (r() - 0.5) * B * 0.2))
      stra(x0, H + 2, x1, H - h + 2, 2.3 + r() * 1.4, 0.42 + 0.36 * fram + r() * 0.2, torr)
    }
    // Underväxten: fina korta strån. Det är den man ser när resten är klippt
    for (let i = 0; i < 62; i++) { const u = (i + r()) / 62, x0 = B * (0.05 + 0.9 * u), h = H * (0.17 + r() * 0.17); stra(x0, H + 2, Math.max(4, Math.min(B - 4, x0 + (r() - 0.5) * 16)), H - h, 1.3 + r() * 0.9, 0.62 + r() * 0.38, 0) }
  }))
  ruta(DELAR.kloverblad, () => {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, q = i ? 14 + 5.2 * i : 0, x = 64 + Math.cos(a) * q * 0.86, y = 64 + Math.sin(a) * q * 0.86, s = 9 + r() * 5, v0 = r() * 6.283, v = 0.56 + r() * 0.3
      for (let k = 0; k < 3; k++) {
        g.save(); g.translate(Math.min(104, Math.max(24, x)), Math.min(104, Math.max(24, y))); g.rotate(v0 + (k * 6.283) / 3)
        ton(v * (0.92 + k * 0.06)); g.beginPath(); g.ellipse(s * 0.72, 0, s * 0.74, s * 0.62, 0, 0, 6.3); g.fill()
        // Den ljusa vinkeln på bladet
        g.strokeStyle = `rgb(255 ${Math.round(Math.min(1, v * 1.35) * 255)} 0)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(s * 0.62, -s * 0.42); g.lineTo(s * 0.95, 0); g.lineTo(s * 0.62, s * 0.42); g.stroke()
        g.restore()
      }
    }
  })
  /** Kronblad runt mitten, i flera varv utifrån och in. */
  const krans = (varv: readonly (readonly [antal: number, radie: number, bredd: number, ton: number])[], gul = 0) => {
    for (const [n, R, b, v] of varv) for (let i = 0; i < n; i++) {
      const a = ((i + r() * 0.5) / n) * 6.283
      g.save(); g.translate(64, 64); g.rotate(a); ton(v * (0.88 + r() * 0.12), gul); g.beginPath(); g.ellipse(R * 0.55, 0, R * 0.47, b, 0, 0, 6.3); g.fill(); g.restore()
    }
  }
  const mitt = (R: number, v: number, gul: number) => { ton(v, gul); g.beginPath(); g.arc(64, 64, R, 0, 6.3); g.fill() }
  ruta(DELAR.klover, () => { mitt(40, 0.62, 0); krans([[17, 58, 6, 0.74], [15, 46, 6, 0.9], [11, 32, 6, 1], [6, 18, 5, 0.94]]) })
  ruta(DELAR.tusenskona, () => { krans([[17, 58, 5.6, 0.9], [15, 55, 5, 1]]); mitt(18, 0.78, 1); mitt(12, 1, 1) })
  ruta(DELAR.maskros, () => { mitt(44, 0.7, 0); krans([[26, 59, 4.4, 0.8], [22, 48, 4.4, 0.95], [15, 34, 4, 1], [9, 20, 4, 0.86]]) })
  ruta(DELAR.stra, () => { stra(30, 124, 38, 4, 9, 0.95, 0) })
  const t = new CanvasTexture(duk)
  t.colorSpace = NoColorSpace; t.anisotropy = 4
  return t
}
