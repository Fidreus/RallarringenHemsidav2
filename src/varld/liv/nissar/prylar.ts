/**
 * Raketerna och smällarna som nissarna busar med (bus.ts säger var de är): ett ritanrop för dem alla, med nissarnas material och en led var, och ett för stubinens gnistor, rök och sken.
 * När raketen har gått iväg ritar fyrverkerierna (varld/nyar) svansen, det här bara raketen själv. Byggs första gången nyår visas, och ritas bara medan något bus pågår.
 */
import type { Object3D } from 'three/webgpu'
import { uNatt, uTid } from '../../miljo'
import type { Kvalitet } from '../../typer'
import { bland, Form, kurva, ton, yta, type P3 } from './form'
import { ur } from './huvud'
import { mark, RAKET, SMALLARE, type Pryl } from './bus'
import type { Nisse } from './nisse'
import { LAMPA, PALETT, REGLAGE, Skelett } from './skelett'
import { FLINGA, GLITTER, MARK, RUND, Sken, Skock, type kroppsmaterial } from './yta'

/** Två raketer och två rader med smällare ryms samtidigt. */
const RAKETER = 2, SMALLARNA = 15, N = RAKETER + SMALLARNA
/** Gnistor i sekunden, och så många bitar i luften. */
const NIVA: Record<Kvalitet, { gnistor: number; ring: number }> = { hog: { gnistor: 110, ring: 440 }, mellan: { gnistor: 75, ring: 300 }, lag: { gnistor: 30, ring: 120 } }
const { sin, cos, PI, max, min, sqrt } = Math
/** Stubinen: från hylsan ut i luften, och tillbaka när den brinner upp. */
const RSTUB: readonly P3[] = [[0.02, RAKET.kropp, 0], [0.024, RAKET.kropp - 0.03, 0.006], [0.036, RAKET.kropp - 0.055, 0.016], [0.044, RAKET.kropp - 0.066, 0.03]]
const SSTUB: readonly P3[] = [[0, SMALLARE.langd, 0], [0.004, SMALLARE.langd + 0.022, 0.003], [0.014, SMALLARE.langd + 0.04, 0.004], [0.026, SMALLARE.langd + 0.048, 0]]

function form(fin: boolean) {
  const f = new Form(fin ? 1 : 0.6), n = (x: number) => f.delar(x, 5), tra = yta(0xc9a36a, 0.8), snore = yta(0x4c7a3a, 0.9), papp = yta(0x6d5a48, 0.9), guld = yta(0xe0b04a, 0.35, 10)
  for (let i = 0; i < RAKETER; i++) {
    const a = 1 + i * 2, k = RAKET.kropp, h = RAKET.hylsa, r = RAKET.radie, x = 0.02
    f.ror([[0, 0, 0], [0, k + 0.05, 0]], 0.0052, 5, { yta: tra, ben: i })
    // Hylsan: brun papp nertill, sedan lackat papper med ränder på snedden, och en strut överst
    f.ror([[x, k, 0], [x, k + 0.001, 0], [x, k + 0.022, 0], [x, k + 0.0221, 0], ...Array.from({ length: 9 }, (_, j): P3 => [x, k + 0.024 + ((h - 0.024) * j) / 8, 0])], (t) => (t < 0.05 ? 0.012 : t < 0.2 ? r * 0.93 : r), n(14), { axel: [1, 0, 0], ben: i, yta: (_t, v, p) => (p[1] < k + 0.0221 ? papp : ur(sin(v * 2 + (p[1] - k) * 62) > 0.1 ? a : a + 1, 1, 0.42)) })
    f.ror([[x, k + h, 0], [x, k + h + 0.001, 0], [x, k + h + 0.045, 0], [x, k + h + 0.078, 0]], (t) => [r, r * 1.16, r * 0.5, 0][Math.round(t * 3)], n(14), { axel: [1, 0, 0], ben: i, yta: ur(a + 1, 1, 0.4) })
    f.ror(kurva(RSTUB, 5), 0.0028, 4, { yta: snore, ben: i })
  }
  for (let i = RAKETER; i < N; i++) {
    const l = SMALLARE.langd, r = SMALLARE.radie, rod = yta(0xc21418, 0.45)
    f.ror([[0, 0, 0], [0, 0.0005, 0], [0, 0.016, 0], [0, 0.0165, 0], [0, l * 0.5, 0], [0, l - 0.0165, 0], [0, l - 0.016, 0], [0, l - 0.0005, 0], [0, l, 0]], (t) => (t < 0.05 || t > 0.95 ? 0.004 : r), n(9), { axel: [1, 0, 0], ben: i, yta: (t) => (t < 0.3 || t > 0.7 ? guld : ton(rod, 1)) })
    f.ror(kurva(SSTUB, 3), 0.0026, 3, { yta: snore, ben: i })
  }
  return f
}
const pt = new Float64Array(3), D = [0, 1, 0]
/** Spetsen på stubinen när `u` av den har brunnit. */
const spets = (p: Pryl, u: number): P3 => { const S = p.slag === 'raket' ? RSTUB : SSTUB, w = (1 - min(1, max(0, u))) * 3, i = min(2, Math.floor(w)), t = w - i; return [bland(S[i][0], S[i + 1][0], t), bland(S[i][1], S[i + 1][1], t), bland(S[i][2], S[i + 1][2], t)] }

export class Prylar {
  readonly #kropp: Skock
  readonly #sken: Sken
  readonly #sk = new Skelett(Array.from({ length: N }, () => [0, 0, 0] as P3))
  /** Leden som varje sak har fått, och hur stor den är: den växer fram ur fickan. */
  readonly #led: Int8Array
  readonly #stor: Float32Array
  readonly #gick: Uint8Array
  readonly #tagna = new Uint8Array(N)
  readonly #takt: number
  #gnista = 0
  #rok = 0
  #yr = 0
  #s = 1
  constructor(kval: Kvalitet, m: ReturnType<typeof kroppsmaterial>, antal: number) {
    const hog = kval === 'hog'
    this.#kropp = new Skock(form(kval !== 'lag').klar(), m, 'nisseprylar', hog); this.#sken = new Sken(6, NIVA[kval].ring, 'stubinljus', hog, true); this.#takt = NIVA[kval].gnistor
    this.#led = new Int8Array(antal).fill(-1); this.#stor = new Float32Array(antal); this.#gick = new Uint8Array(antal)
    const b = this.#kropp.ben
    for (let i = 0; i < N; i++) this.#gom(i)
    this.#sk.skriv(b, 0); b[LAMPA * 4 + 1] = -99
    this.gom()
  }
  get objekt(): Object3D[] { return [this.#kropp.mesh, this.#sken.mesh] }
  gom() { this.#kropp.mesh.visible = this.#sken.mesh.visible = false; this.#led.fill(-1); this.#tagna.fill(0); this.#stor.fill(0) }
  #gom(i: number) { this.#sk.lem(i, 0, -99, 0, 0, -1, 0, 0, 0, 1, 0.0001) }
  #slump() { this.#s = (this.#s * 16807) % 2147483647; return this.#s / 2147483647 }

  uppdatera(dt: number, l: readonly Pryl[], nissar: readonly Nisse[], kamera: { x: number; y: number; z: number }) {
    const { mesh } = this.#kropp, K = this.#sk, S = this.#sken, b = this.#kropp.ben, natt = uNatt.value, r = () => this.#slump()
    let syns = false, brinner = 0
    for (const n of nissar) n.glod[3] = 0
    if (mesh.visible) this.#kropp.borja()
    for (let i = 0; i < l.length; i++) {
      const p = l[i], ra = p.slag === 'raket'
      let q = this.#led[i]
      if (!p.syns) { if (q >= 0) { this.#gom(q); this.#tagna[q] = 0; this.#led[i] = -1 } this.#stor[i] = this.#gick[i] = 0; continue }
      if (q < 0) {
        for (q = ra ? 0 : RAKETER; q < (ra ? RAKETER : N) && this.#tagna[q]; q++);
        if (q >= (ra ? RAKETER : N)) continue
        this.#tagna[q] = 1; this.#led[i] = q
        if (ra) for (let k = 0; k < 2; k++) { const f = k ? p.farg2 : p.farg, o = (PALETT + q * 2 + k) * 4; b[o] = 0.02 + f[0] * 0.75; b[o + 1] = 0.02 + f[1] * 0.75; b[o + 2] = 0.02 + f[2] * 0.75; b[o + 3] = 0 }
      }
      syns = true
      const s = (this.#stor[i] = min(1, this.#stor[i] + dt / 0.3)), y0 = mark(p.x, p.z), sl = sin(p.lut)
      let x = p.x, y = p.y, z = p.z, fx = sin(p.yaw), fz = cos(p.yaw)
      D[0] = sl * fx; D[1] = cos(p.lut); D[2] = sl * fz
      if (ra) {
        // I snön: pinnen en bit ner. På väg: mitten av hylsan ligger i skottets bana
        const m = p.mitt * (RAKET.kropp + RAKET.hylsa * 0.5) + (1 - p.mitt) * RAKET.ner * (1 - 0.7 * min(1, p.lut)); x -= D[0] * m; y -= D[1] * m; z -= D[2] * m
      } else if (p.lut > 0.8 && !p.nr && p.stubin < 0.5) y += SMALLARE.radie * 0.7
      const n = p.bar >= 0 && p.ner < 1 ? nissar[p.bar] : null
      if (n) {
        // I handen: raketen snett bakåt över axeln när det går undan, rakt upp när den smyger, och ner i snön när `ner` går mot 1
        const G = n.grepp, a = p.ner * p.ner * (3 - 2 * p.ner), sx = sin(G[3]), cx = cos(G[3]), bak = ra ? 0.16 + 0.5 * G[4] : -0.5, ut = ra ? 0.14 + 0.16 * G[4] : 0.6, hx = -sx * bak - cx * ut, hz = -cx * bak + sx * ut, l0 = 1 / sqrt(1 + hx * hx + hz * hz), grepp = (ra ? RAKET.grepp : SMALLARE.langd * 0.45) * n.s
        const dx = bland(hx * l0, D[0], a), dy = bland(l0, D[1], a), dz = bland(hz * l0, D[2], a), d = 1 / (sqrt(dx * dx + dy * dy + dz * dz) || 1)
        D[0] = dx * d; D[1] = dy * d; D[2] = dz * d
        x = bland(G[0] - hx * l0 * grepp, x, a); y = bland(G[1] - l0 * grepp, y, a) + (ra ? 0 : sin(a * PI) * 0.03); z = bland(G[2] - hz * l0 * grepp, z, a)
        if (!n.syns) { this.#gom(q); continue }
        fx = sx; fz = cx
      }
      K.lem(q, x, y, z, -D[0], -D[1], -D[2], fx, sl > 0.7 ? 1 : 0, fz, s)
      // Den far iväg: snö som yr upp där den stod, och längs marken om den går på sned
      if (p.nr && !this.#gick[i]) { this.#gick[i] = 1; if (ra) for (let k = 0; k < (this.#takt > 30 ? 16 : 8); k++) { const a = r() * PI * 2, v = 0.5 + r() * 0.9, w = 0.3 - 0.17 * natt; S.ny(p.x + sin(a) * 0.05, y0 + 0.03, p.z + cos(a) * 0.05, sin(a) * v, 0.3 + r() * 0.7, cos(a) * v, 0.6 + r() * 0.5, w * 0.72, w * 0.82, w, 0.5, 0.014, 0.05 + r() * 0.04, FLINGA, r() * 6) } }
      if (p.nr && ra && p.y - y0 < 0.9 && p.lut > 0.6) {
        this.#yr += dt * this.#takt * 0.9
        for (; this.#yr > 1; this.#yr--) { const w = 0.34 - 0.19 * natt, u = r() - 0.5; S.ny(p.x - D[0] * 0.3 + u * 0.1, y0 + 0.02, p.z - D[2] * 0.3 - u * 0.1, -D[0] * 0.8 + D[2] * u * 2.4, 0.5 + r() * 0.8, -D[2] * 0.8 - D[0] * u * 2.4, 0.5 + r() * 0.6, w * 0.72, w * 0.82, w, 0.5, 0.014, 0.07 + r() * 0.05, FLINGA, r() * 6) }
      }
      if (!(p.stubin > 0) && !p.tand) continue
      // Tändstickans låga, och sedan stubinen som fräser
      const [sx, sy, sz] = spets(p, p.stubin)
      K.punkt(q, sx, sy, sz, pt)
      const f = 0.78 + 0.16 * sin(uTid.value * 23.7 + i * 3) * sin(uTid.value * 41) + 0.12 * (r() - 0.5), far = ra && p.nr > 0, sned = far && p.lut > 0.6, styrka = (far ? 1.9 : p.stubin > 0 ? 1.25 : 0.8) * f, X = pt[0], Y = pt[1], Z = pt[2]
      if (brinner < 2) {
        const o = brinner * 3, d = 0.07 / max(0.5, sqrt((kamera.x - X) ** 2 + (kamera.y - Y) ** 2 + (kamera.z - Z) ** 2)), over = max(0, Y - mark(X, Z)), h = far ? max(0, 1 - over / 5) / (1 + over * over * 1.4) : max(0, 1 - over / 0.9)
        // En vit kärna, och en gloria som är svag nog att inte skäras av av snön
        S.satt(o, X, Y, Z, 3.4 * styrka, 2.2 * styrka, 1.1 * styrka, 0, far ? 0.06 : p.stubin > 0 ? 0.042 : 0.026, 0, RUND)
        S.satt(o + 2, X + (kamera.x - X) * d, Y + (kamera.y - Y) * d, Z + (kamera.z - Z) * d, 0.42 * styrka, 0.2 * styrka, 0.066 * styrka, 0, far ? 0.42 : p.stubin > 0 ? 0.2 : 0.13, 0, RUND)
        S.golv(o, mark(X, Z) - 0.09); S.golv(o + 2, mark(X, Z))
        // Pölen på snön: starkast rakt under lågan, och bredare när hela raketen brinner
        // Den följer lutningen: låg den platt stack snön upp genom den och skar av skenet i en rak kant
        { const R = far ? 3.4 : 1.7, w = 0.8 * styrka * h * natt, e = R * 0.45, v = mark(X - e, Z), g = mark(X + e, Z), u = mark(X, Z - e), k = mark(X, Z + e); S.satt(o + 1, X, max(mark(X, Z), (v + g + u + k) / 4) + 0.03, Z, w, w * 0.52, w * 0.19, 0, R, R, MARK); S.luta(o + 1, max(-0.35, min(0.35, (g - v) / (2 * e))), max(-0.35, min(0.35, (k - u) / (2 * e)))) }
        if (!brinner) { const L = LAMPA * 4; b[L] = X; b[L + 1] = Y; b[L + 2] = Z; b[L + 3] = 0.045 * styrka }
        brinner++
      }
      for (const n of nissar) { const d = n.syns ? (n.mx - X) ** 2 + (n.mz - Z) ** 2 : 9; if (d < 0.5 && 0.1 * styrka > n.glod[3]) { n.glod[0] = X; n.glod[1] = Y; n.glod[2] = Z; n.glod[3] = 0.1 * styrka * (1 - d * 1.6) } }
      if (!(p.stubin > 0)) continue
      // På sned längs marken sprutar gnistorna bakåt, så att man ser vart den tog vägen
      this.#gnista += dt * this.#takt * (sned ? 3 : 1)
      if (sned) for (; this.#gnista > 1; this.#gnista--) { const a = r() * PI * 2, v = r() * 0.55, u = r(), k = 1.6 + r() * 1.6, bak = 0.9 + r() * 2.6; S.ny(X + D[0] * u * 0.25, Y + D[1] * u * 0.25, Z + D[2] * u * 0.25, sin(a) * v - D[0] * bak, 0.1 + r() * 0.8, cos(a) * v - D[2] * bak, 0.35 + r() * 0.6, 2.4 * k, 1.2 * k, 0.4 * k, 0, 0.026, 0.008, GLITTER, r() * 6) }
      for (; this.#gnista > 1; this.#gnista--) { const a = r() * PI * 2, v = 0.25 + r() * 0.75, k = 1.2 + r(); S.ny(X, Y, Z, sin(a) * v, 0.1 + r() * 0.9, cos(a) * v, 0.2 + r() * 0.36, 2.2 * k, 1.15 * k, 0.38 * k, 0, 0.017, 0.006, GLITTER, r() * 6) }
      this.#rok += dt * 7
      for (; this.#rok > 1; this.#rok--) S.ny(X, Y + 0.02, Z, 0.12 + (r() - 0.5) * 0.12, 0.3 + r() * 0.15, 0.05 + (r() - 0.5) * 0.12, 1.3 + r() * 0.7, 0.03, 0.028, 0.028, 0.2, 0.025, 0.17 + r() * 0.08, RUND, r())
    }
    for (let i = brinner * 3; i < 6; i++) S.satt(i, 0, -99, 0, 0, 0, 0, 0, 0, 0, RUND)
    if (!brinner) b[LAMPA * 4 + 3] = 0
    if ((mesh.visible = syns)) { K.skriv(b, 0); b[REGLAGE * 4] = 0; b[REGLAGE * 4 + 1] = 0; b[REGLAGE * 4 + 2] = 0.05; b[REGLAGE * 4 + 3] = 0 }
    if ((S.mesh.visible = syns || S.lever)) S.skicka()
  }
  kasta() { this.#kropp.kasta(); this.#sken.kasta() }
}
