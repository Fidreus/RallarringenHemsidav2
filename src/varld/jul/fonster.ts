// Adventsstjärna och elljusstakar innanför fönstren.
import { BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, Matrix4, Mesh, MeshStandardNodeMaterial, SRGBColorSpace } from 'three/webgpu'
import { attribute, color, float, texture, uv, vec3 } from 'three/tsl'
import { oppningsMatris, type Oppning } from '../hus/matt'
import { uNatt } from '../miljo'
import { Bygge, v3, type Yta } from './bygge'
import type { Lampa } from './lampor'

/** Mönster för en halv stjärnspets: u = från mitten ut i spetsen, v = från åsen till vecket. Vitt = hål, grått = papper. */
function monster() {
  const c = document.createElement('canvas'), B = 512, H = 256; c.width = B; c.height = H
  const x = c.getContext('2d')!
  x.fillStyle = '#5c5c5c'; x.fillRect(0, 0, B, H)
  // Fibrer i papperet
  for (let k = 0; k < 1400; k++) { const a = Math.sin(k * 12.9898) * 43758.5453, f = a - Math.floor(a), b = Math.sin(k * 78.233) * 12543.123, g = b - Math.floor(b); x.strokeStyle = `rgba(${k % 2 ? '255,255,255' : '0,0,0'},0.05)`; x.beginPath(); x.moveTo(f * B, g * H); x.lineTo(f * B + Math.cos(k) * 22, g * H + Math.sin(k * 1.7) * 14); x.stroke() }
  // Dubbelt papper där spetsarna limmats: mörkare rand längs åsen och vecket
  x.fillStyle = 'rgba(0,0,0,0.42)'; x.fillRect(0, 0, B, 9); x.fillRect(0, H - 15, B, 15)
  x.fillStyle = '#ffffff'
  const hal = (u: number, v: number, r: number) => { x.beginPath(); x.ellipse(u * B, v * H, r, r * 1.25, 0, 0, 7); x.fill() }
  // Rader av hål som följer åsen, droppar och en liten sol nära mitten
  for (let k = 0; k < 13; k++) hal(0.2 + k * 0.054, 0.13, 4.6 - k * 0.12)
  for (let k = 0; k < 7; k++) hal(0.22 + k * 0.05, 0.82, 4.4)
  for (let k = 0; k < 6; k++) { x.save(); x.translate((0.27 + k * 0.095) * B, 0.4 * H); x.beginPath(); x.moveTo(-17, 0); x.quadraticCurveTo(0, -17, 17, 0); x.quadraticCurveTo(0, 17, -17, 0); x.fill(); x.restore(); hal(0.32 + k * 0.095, 0.28, 3.4); hal(0.32 + k * 0.095, 0.56, 3.4) }
  for (let k = 0; k < 8; k++) { const a = k * 0.785; hal(0.13 + Math.cos(a) * 0.045, 0.5 + Math.sin(a) * 0.15, 4) }
  hal(0.13, 0.5, 7)
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8
  return t
}

/** Stjärna med veckade spetsar fram och bak. */
function stjarnform(n: number, R: number, inre: number, djup: number, m: Matrix4, slag: number, ut: { p: number[]; n: number[]; u: number[]; s: number[] }) {
  const a = v3(0, 0, 0), b = v3(0, 0, 0), N = v3(0, 0, 0), F = 6
  for (const sida of [1, -1]) for (let k = 0; k < n; k++) for (const e of [-1, 1]) {
    const v0 = Math.PI / 2 + (k / n) * Math.PI * 2, v1 = v0 + (e * Math.PI) / n
    const C = v3(0, 0, djup * sida), T = v3(Math.cos(v0) * R, Math.sin(v0) * R, 0), V = v3(Math.cos(v1) * inre, Math.sin(v1) * inre, 0)
    ;[C, T, V].forEach((q) => q.applyMatrix4(m))
    N.crossVectors(a.subVectors(T, C), b.subVectors(V, C)).normalize(); const vand = e * sida > 0; if (!vand) N.negate()
    const pt = (i: number, j: number) => { const g = C.clone().lerp(T, i / F), h = C.clone().lerp(V, Math.min(1, i / F)).lerp(T, 0); return [g.lerp(h.copy(V).lerp(T, i / F), j), i / F, j] as const }
    // Rutnät mellan åsen (C-T) och vecket (V-T), så att ljuset kan falla av mot spetsen
    for (let i = 0; i < F; i++) {
      const q = [pt(i, 0), pt(i + 1, 0), pt(i + 1, 1), pt(i, 1)], ord = vand ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
      for (const o of ord) { const [P, u, w] = q[o]; ut.p.push(P.x, P.y, P.z); ut.n.push(N.x, N.y, N.z); ut.u.push(u, w); ut.s.push(slag) }
    }
  }
}

/** Alla stjärnor i ett anrop. slag 0 = papper med hål, 1 = tät, lysande toppstjärna. */
export function stjarnor(lista: { m: Matrix4; n: number; R: number; inre: number; djup: number; slag: number }[]) {
  const ut = { p: [] as number[], n: [] as number[], u: [] as number[], s: [] as number[] }
  for (const l of lista) stjarnform(l.n, l.R, l.inre, l.djup, l.m, l.slag, ut)
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(ut.p, 3)); g.setAttribute('normal', new Float32BufferAttribute(ut.n, 3)); g.setAttribute('uv', new Float32BufferAttribute(ut.u, 2)); g.setAttribute('slag', new Float32BufferAttribute(ut.s, 1)); g.computeBoundingSphere()
  const m = new MeshStandardNodeMaterial({ side: DoubleSide, roughness: 0.85 }), tx = monster(), t = texture(tx, uv()).r, s = attribute('slag', 'float'), u = uv().x, v = uv().y
  const papper = t.sub(0.107).max(float(0)), av = float(1).div(u.mul(u).mul(7).add(0.8)) // lampan sitter i mitten
  m.colorNode = color(0x9c8a72)
  const pap = vec3(1, 0.5, 0.2).mul(t.mul(6).min(float(1))).mul(av).mul(2.5).add(vec3(1, 0.74, 0.44).mul(papper).mul(av.mul(0.6).add(0.4)).mul(6))
  const tat = vec3(1, 0.62, 0.27).mul(float(1).sub(v).saturate().pow(1.5).mul(2.1).add(0.55)).mul(av.mul(0.5).add(0.75))
  m.emissiveNode = pap.mul(float(1).sub(s)).add(tat.mul(s)).mul(uNatt)
  return { mesh: new Mesh(g, m), textur: tx }
}

// Rummens ljus når inte hit, så ytorna får en egen svag ton av lampljus.
const VIT: Yta = { farg: 0xf0e2c8, grov: 0.5, glod: 0.7 }

/** Elljusstake med sju ljus i ett fönster. dx = från fönstrets mitt, bank = fönsterbänkens höjd över karmens underkant. */
export function ljusstake(op: Oppning, dx: number, saker: Bygge, lampor: Lampa[], rnd: () => number, o: { trad?: Yta; z?: number; bredd?: number } = {}) {
  const M = oppningsMatris(op).multiply(new Matrix4().makeTranslation(dx, 0.035, o.z ?? -0.215)), tra = o.trad ?? VIT, d = (o.bredd ?? 0.4) / 6, P = (x: number, y: number, z = 0) => v3(x, y, z).applyMatrix4(M)
  const fot = 0.105, hojd = (k: number) => fot + 0.02 + (3 - Math.abs(k)) * 0.046, lada = (b: number, h: number, l: number, m: Matrix4) => saker.lada(b, h, l, m.premultiply(M), tra)
  // Bred fot, ståndare och två sluttande armar i vinkel
  lada(0.2, 0.014, 0.085, new Matrix4().makeTranslation(0, 0.007, 0)); lada(0.15, 0.012, 0.06, new Matrix4().makeTranslation(0, 0.02, 0))
  lada(0.022, fot + 0.12, 0.022, new Matrix4().makeTranslation(0, (fot + 0.12) / 2 + 0.02, 0)); lada(d * 5.4, 0.014, 0.018, new Matrix4().makeTranslation(0, fot + 0.012, 0))
  for (const e of [-1, 1]) { const L = Math.hypot(d * 3, 0.138), v = Math.atan2(0.138, d * 3); lada(L + 0.03, 0.02, 0.024, new Matrix4().makeRotationZ(-e * v).setPosition(e * d * 1.5, fot + 0.069 - 0.006, 0)) }
  for (let k = -3; k <= 3; k++) {
    const y = hojd(k), x = k * d
    saker.svarv(v3(0, 0, 0), [[0.006, y - 0.012], [0.012, y - 0.006], [0.0155, y + 0.004], [0.0135, y + 0.005]], 10, tra, new Matrix4().makeTranslation(x, 0, 0).premultiply(M))
    saker.svarv(v3(0, 0, 0), [[0.0064, y], [0.0064, y + 0.06]], 9, { farg: 0xf3ecdc, grov: 0.4, glod: 0.45 }, new Matrix4().makeTranslation(x, 0, 0).premultiply(M))
    saker.svarv(v3(0, 0, 0), [[0.0064, y + 0.06], [0.0068, y + 0.076], [0.004, y + 0.079], [0, y + 0.079]], 9, { farg: 0xf6dcae, grov: 0.4, glod: 1.5 }, new Matrix4().makeTranslation(x, 0, 0).premultiply(M))
    lampor.push({ p: P(x, y + 0.077), d: v3(0, 1, 0), r: 0.0072, l: 0.032, styrka: 2.1 + rnd() * 0.3, sockel: 'ingen', glod: 0.07 })
  }
}

