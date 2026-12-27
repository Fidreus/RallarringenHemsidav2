/** Banans ytor: bildkartan med skyltar och etiketter, halmtexturen och de gemensamma materialen. */
import { CanvasTexture, ClampToEdgeWrapping, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshStandardNodeMaterial, RepeatWrapping, RGBAFormat, SRGBColorSpace, UnsignedByteType, type Texture } from 'three/webgpu'
import { T, brus, brusTextur, type Nod } from '../../../varld/mark/brus'
import { SNOFARG, uNatt, uSno } from '../../../varld/miljo'
import { slump } from '../../../varld/slump'
import type { Kvalitet } from '../../../varld/typer'
import { KATT } from './katt'
import { METER, type Ruta } from './sakform'

export const FARG = { rod: 0x9c2b1b, gradd: 0xf7ead0, gul: 0xf0b02c, bla: 0x1f5c8f, gron: 0x2f7347, mork: 0x2a201a, tra: 0xb98a55, plywood: 0xd0a468, sliper: 0x3d2f25, kraft: 0xc39a68, orange: 0xe8551a }
const css = (f: number) => `#${f.toString(16).padStart(6, '0')}`

// --- Bildkartan ----------------------------------------------------------------------------------

const KB = 2048, KH = 1024
const PLATS = {
  skylt: [0, 0, 2048, 288], pil: [8, 304, 336, 240], polka: [360, 304, 240, 240], etikett: [616, 304, 336, 224], ramp: [968, 304, 480, 480],
  genvag: [616, 560, 336, 240], kartongA: [1464, 304, 288, 224], kartongB: [1768, 304, 272, 224], julpapper: [8, 560, 256, 256], klister: [1464, 544, 224, 160], schack: [280, 560, 320, 80], sigge: [1704, 544, 336, 240], hopp: [8, 832, 264, 188]
} as const
export type Bildnamn = keyof typeof PLATS
/** Rutan i uv. Två bildpunkter in, så att grannen inte läcker på håll. */
export const RUTA = Object.fromEntries(Object.entries(PLATS).map(([n, [x, y, b, h]]) => [n, [(x + 2) / KB, 1 - (y + h - 2) / KH, (x + b - 2) / KB, 1 - (y + 2) / KH] as Ruta])) as Record<Bildnamn, Ruta>
export const speglad = (r: Ruta): Ruta => [r[2], r[1], r[0], r[3]]

/** Hela typsnittets namn. Finns det inte laddat än ritas kartan om när det kommit. */
const SNITT = '"Familjen Grotesk Variable", "Familjen Grotesk", system-ui, sans-serif'

function rita(k: CanvasRenderingContext2D) {
  const r = slump(71), i = (n: Bildnamn, gor: (b: number, h: number) => void) => { const [x, y, b, h] = PLATS[n]; k.save(); k.beginPath(); k.rect(x, y, b, h); k.clip(); k.translate(x, y); gor(b, h); k.restore() }
  const fyll = (f: string, x: number, y: number, b: number, h: number) => { k.fillStyle = f; k.fillRect(x, y, b, h) }
  const poly = (f: string, p: number[][]) => { k.fillStyle = f; k.beginPath(); p.forEach(([x, y], q) => (q ? k.lineTo(x, y) : k.moveTo(x, y))); k.closePath(); k.fill() }
  const text = (s: string, x: number, y: number, storlek: number, bredd: number, f: string, sparr = 0) => {
    k.font = `700 ${storlek}px ${SNITT}`; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillStyle = f
    if ('letterSpacing' in k) k.letterSpacing = `${sparr}px`
    const m = k.measureText(s).width, s1 = Math.min(1, bredd / m)
    k.save(); k.translate(x, y); k.scale(s1, 1); k.fillText(s, sparr / 2, 0); k.restore()
  }
  /** Målat trä: brädor, ådring och lite slitage. */
  const trayta = (b: number, h: number, bradd: number, styrka: number) => {
    for (let q = 0; q < (b * h) / 900; q++) { const y = r() * h, l = 40 + r() * 260; fyll(r() < 0.55 ? `rgba(30,12,4,${styrka * r()})` : `rgba(255,232,200,${styrka * 0.6 * r()})`, r() * b - 60, y, l, 0.8 + r() * 1.6) }
    if (bradd) for (let y = bradd; y < h - 2; y += bradd) { fyll('rgba(20,8,4,0.42)', 0, y - 1.5, b, 2.6); fyll('rgba(255,225,190,0.18)', 0, y + 1.4, b, 1.4) }
  }
  k.clearRect(0, 0, KB, KH)
  i('skylt', (b, h) => {
    fyll(css(FARG.rod), 0, 0, b, h)
    trayta(b, h, h / 4, 0.16)
    k.strokeStyle = css(FARG.gradd); k.lineWidth = 6; k.strokeRect(20, 20, b - 40, h - 40)
    // Schackrutor i ändarna
    for (const x0 of [36, b - 36 - 140]) for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) fyll((x + y) % 2 ? css(FARG.gradd) : css(FARG.mork), x0 + x * 35, 36 + y * 36, 35, 36)
    text('RALLARRALLYT', b / 2 + 6, h / 2 + 15, 216, 1560, 'rgba(40,10,4,0.55)', 14)
    text('RALLARRALLYT', b / 2, h / 2 + 8, 216, 1560, css(FARG.gradd), 14)
  })
  i('pil', (b, h) => {
    fyll(css(FARG.gradd), 0, 0, b, h)
    trayta(b, h, 0, 0.06)
    k.strokeStyle = css(FARG.rod); k.lineWidth = 10; k.strokeRect(14, 14, b - 28, h - 28)
    for (let q = 0; q < 3; q++) { const x = 56 + q * 78, v = 60; poly(css(q === 1 ? FARG.gul : FARG.rod), [[x, 44], [x + 40, 44], [x + 40 + v, h / 2], [x + 40, h - 44], [x, h - 44], [x + v, h / 2]]) }
  })
  // Vid rampen över triangeln: en bulle, och en pil som hoppar över halmen
  i('genvag', (b, h) => {
    fyll(css(FARG.gradd), 0, 0, b, h)
    trayta(b, h, 0, 0.06)
    k.strokeStyle = css(FARG.rod); k.lineWidth = 10; k.strokeRect(14, 14, b - 28, h - 28)
    k.lineCap = 'round'; k.lineJoin = 'round'
    const cx = 92, cy = 128
    k.fillStyle = '#b86f2c'; k.beginPath(); k.arc(cx, cy, 53, 0, 7); k.fill()
    k.strokeStyle = '#f0c27a'; k.lineWidth = 11; k.beginPath(); for (let a = 0; a < 15.5; a += 0.2) k.lineTo(cx + Math.cos(a) * (3 + a * 2.6), cy + Math.sin(a) * (3 + a * 2.6)); k.stroke()
    fyll(css(FARG.gul), 216, 162, 62, 40)
    k.strokeStyle = 'rgba(42,32,26,0.55)'; k.lineWidth = 4; for (const x of [236, 258]) { k.beginPath(); k.moveTo(x, 163); k.lineTo(x, 201); k.stroke() }
    k.strokeStyle = css(FARG.rod); k.lineWidth = 20; k.lineCap = 'butt'; k.beginPath(); k.moveTo(170, 200); k.quadraticCurveTo(178, 92, 262, 84); k.stroke()
    poly(css(FARG.rod), [[250, 44], [310, 86], [248, 126]])
  })
  // Varningen för Sigge, i god tid före de ställen där han brukar sätta sig
  i('sigge', (b, h) => {
    fyll(css(FARG.gul), 0, 0, b, h)
    trayta(b, h, 0, 0.05)
    k.strokeStyle = css(FARG.mork); k.lineWidth = 10; k.strokeRect(14, 14, b - 28, h - 28)
    k.save(); k.translate(b / 2 - 60, 24); k.scale(1.14, 1.14); k.fillStyle = css(FARG.mork); k.fill(new Path2D(KATT)); k.restore()
    text('Sigge!', b / 2, h - 65, 68, b - 60, css(FARG.mork))
  })
  // Före ett stort hopp: rampen, vägen under och bågen över
  i('hopp', (b, h) => {
    fyll(css(FARG.gul), 0, 0, b, h)
    trayta(b, h, 0, 0.05)
    k.strokeStyle = css(FARG.mork); k.lineWidth = 8; k.strokeRect(11, 11, b - 22, h - 22)
    const mark = 116
    poly(css(FARG.mork), [[30, mark], [98, mark - 40], [98, mark]])
    fyll(css(FARG.mork), 30, mark, 76, 7); fyll(css(FARG.mork), 176, mark, 58, 7)
    k.strokeStyle = css(FARG.rod); k.lineWidth = 11; k.beginPath(); k.moveTo(108, 66); k.quadraticCurveTo(156, 26, 196, 78); k.stroke()
    poly(css(FARG.rod), [[178, 80], [212, 62], [206, 106]])
    text('HOPP', b / 2, h - 37, 46, b - 60, css(FARG.mork), 4)
  })
  i('polka', (b, h) => { fyll(css(FARG.gradd), 0, 0, b, h); for (const y of [-h, 0, h]) poly('#b3261b', [[0, y + h * 0.5], [b, y - h * 0.5], [b, y], [0, y + h]]) })
  i('etikett', (b, h) => {
    fyll('#f6efe0', 0, 0, b, h)
    for (let q = -1; q < 24; q++) for (const y of [0, h - 16]) poly(q % 2 ? '#b3372a' : '#2b5f93', [[q * 16 + 5, y], [q * 16 + 16, y], [q * 16 + 11, y + 16], [q * 16, y + 16]])
    k.textAlign = 'left'
    text('TILL', 44, 52, 26, 60, '#7a6a58', 1)
    text('den som', 98, 96, 46, 150, css(FARG.mork)); text('hinner först', 124, 142, 46, 206, css(FARG.mork))
    fyll('#b9ab96', 22, 180, 190, 3)
    // Frimärke med en bulle
    fyll('#ffffff', b - 100, 28, 78, 92); fyll('#2f7347', b - 94, 34, 66, 80)
    k.strokeStyle = '#f0c27a'; k.lineWidth = 9; k.beginPath(); for (let a = 0; a < 15; a += 0.2) { const q = 2 + a * 1.75; k.lineTo(b - 61 + Math.cos(a) * q, 74 + Math.sin(a) * q) } k.stroke()
    k.strokeStyle = 'rgba(40,30,30,0.6)'; k.lineWidth = 3; k.beginPath(); k.arc(b - 116, 122, 32, 0, 7); k.stroke(); for (let q = 0; q < 3; q++) { k.beginPath(); k.moveTo(b - 80, 112 + q * 10); k.lineTo(b - 14, 108 + q * 10); k.stroke() }
  })
  i('ramp', (b, h) => {
    fyll(css(FARG.plywood), 0, 0, b, h)
    k.save(); k.rotate(Math.PI / 2); k.translate(0, -b); trayta(h, b, 0, 0.1); k.restore()
    for (let q = 0; q < 3; q++) { const y = 96 + q * 104; poly(css(q === 1 ? FARG.gradd : FARG.rod), [[60, y + 86], [b / 2, y], [b - 60, y + 86], [b - 60, y + 140], [b / 2, y + 54], [60, y + 140]]) }
    text('HOPP', b / 2, h - 34, 58, 200, css(FARG.mork), 8)
    for (let q = 0; q < 12; q++) fyll(q % 2 ? css(FARG.gradd) : css(FARG.rod), q * (b / 12), 0, b / 12 + 1, 36)
    for (let q = 0; q < 10; q++) { fyll('rgba(40,26,14,0.7)', 18, 50 + q * 45, 7, 7); fyll('rgba(40,26,14,0.7)', b - 25, 50 + q * 45, 7, 7) }
  })
  const kartong = (b: number, h: number, a: string, sub: string) => {
    fyll(css(FARG.kraft), 0, 0, b, h)
    trayta(b, h, 0, 0.05)
    text(a, b / 2, h * 0.42, 62, b - 40, 'rgba(52,32,18,0.9)', 2)
    text(sub, b / 2 - 24, h * 0.74, 26, b - 110, 'rgba(52,32,18,0.8)', 1)
    for (const x of [b - 58, b - 34]) { poly('rgba(52,32,18,0.85)', [[x, h * 0.64], [x + 10, h * 0.73], [x + 4, h * 0.73], [x + 4, h * 0.84], [x - 4, h * 0.84], [x - 4, h * 0.73], [x - 10, h * 0.73]]) }
  }
  i('kartongA', (b, h) => kartong(b, h, 'BRA ATT HA', 'låda 3 av 14'))
  i('kartongB', (b, h) => kartong(b, h, 'VINDEN', 'öppnas i vår'))
  i('julpapper', (b, h) => {
    fyll('#a81f1c', 0, 0, b, h)
    const stjarna = (x: number, y: number, q: number) => { k.strokeStyle = css(FARG.gradd); k.lineWidth = q * 0.2; k.lineCap = 'round'; for (let a = 0; a < 3; a++) { const v = (a * Math.PI) / 3 + 0.26; k.beginPath(); k.moveTo(x - Math.cos(v) * q, y - Math.sin(v) * q); k.lineTo(x + Math.cos(v) * q, y + Math.sin(v) * q); k.stroke() } }
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const px = x * 64 + (y % 2 ? 32 : 0), py = y * 64 + 16; stjarna(px, py, 14); if (!px) stjarna(b, py, 14); k.fillStyle = css(FARG.gul); k.beginPath(); k.arc(px + 32, py + 30, 4.5, 0, 7); k.fill() }
  })
  i('klister', (b, h) => { fyll('#f4f1e6', 0, 0, b, h); k.strokeStyle = '#2f7347'; k.lineWidth = 8; k.strokeRect(10, 10, b - 20, h - 20); text('INGET', b / 2, h * 0.36, 48, b - 60, '#2f7347', 2); text('ÄTBART', b / 2, h * 0.68, 48, b - 50, '#2f7347', 2) })
  i('schack', (b, h) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) fyll((x + y) % 2 ? css(FARG.gradd) : css(FARG.mork), (x * b) / 8, (y * h) / 2, b / 8, h / 2) })
}

let delad: { tex: CanvasTexture; kval: Kvalitet; lan: number } | null = null
/** Skyltar, etiketter och mönster i en enda textur. Banan och de lösa sakerna lånar samma, den sista som lämnar kastar den. */
export function lanaBildkarta(kval: Kvalitet): { tex: Texture; kasta(): void } {
  if (!delad || delad.kval !== kval) {
    const s = kval === 'lag' ? 0.5 : 1, duk = document.createElement('canvas'), k = duk.getContext('2d')!, tex = new CanvasTexture(duk), ny = (delad = { tex, kval, lan: 0 })
    duk.width = KB * s; duk.height = KH * s
    tex.colorSpace = SRGBColorSpace
    tex.wrapS = tex.wrapT = ClampToEdgeWrapping
    tex.anisotropy = 8
    const om = () => { k.setTransform(s, 0, 0, s, 0, 0); rita(k); tex.needsUpdate = true }, snitt = `700 100px ${SNITT.split(',')[0]}`
    om()
    if (!document.fonts.check(snitt)) document.fonts.load(snitt, 'RALLYÄ').then(() => { if (ny.lan) om() }, () => {})
  }
  const min = delad
  min.lan++
  let kvar = true
  return { tex: min.tex, kasta() { if (!kvar) return; kvar = false; if (!--min.lan) { min.tex.dispose(); if (delad === min) delad = null } } }
}

/** Halm: rg = lutning, b = strånas färg, a = djup. Kaklar, strån längs u. Rutan motsvarar en halv meter. */
export function halmtextur(kval: Kvalitet) {
  const N = kval === 'lag' ? 128 : 256, r = slump(5150), h = new Float32Array(N * N), f = new Float32Array(N * N), d = new Uint8Array(N * N * 4), s = N / 256
  for (let q = 0; q < 2600; q++) {
    const x0 = r() * N, y0 = r() * N, l = (24 + r() * 90) * s, v = (r() - 0.5) * (r() < 0.15 ? 1.6 : 0.42), topp = (q / 2600) * 0.75 + r() * 0.25, br = (1.1 + r() * 1.5) * s, ton = 0.25 + r() * 0.75
    for (let t = 0; t < l; t += 0.7) {
      const x = x0 + Math.cos(v) * t, y = y0 + Math.sin(v) * t
      for (let w = -Math.ceil(br); w <= Math.ceil(br); w++) {
        const a = 1 - (w / (br + 0.3)) ** 2
        if (a <= 0) continue
        const i = ((Math.round(y + w) + N * 4) % N) * N + ((Math.round(x) + N * 4) % N), hj = topp * 0.8 + 0.2 * Math.sqrt(a)
        if (hj > h[i]) { h[i] = hj; f[i] = ton * (0.8 + 0.2 * a) }
      }
    }
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = h[y * N + ((x + N - 1) % N)] - h[y * N + ((x + 1) % N)], dy = h[((y + N - 1) % N) * N + x] - h[((y + 1) % N) * N + x]
    d[i * 4] = 128 + 127 * Math.max(-1, Math.min(1, dx * 2.2)); d[i * 4 + 1] = 128 + 127 * Math.max(-1, Math.min(1, dy * 2.2)); d[i * 4 + 2] = 255 * f[i]; d[i * 4 + 3] = 255 * h[i]
  }
  const t = new DataTexture(d, N, N, RGBAFormat, UnsignedByteType)
  t.wrapS = t.wrapT = RepeatWrapping
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

// --- Materialen ----------------------------------------------------------------------------------

/** Snö på det som vetter uppåt. Billigare än `medSno`: en texturläsning i stället för två brusfunktioner. */
function sno(m: MeshStandardNodeMaterial, styrka: Nod | number) {
  const p = T.positionWorld, b = brus(p.xz.add(p.y.mul(0.7)), 0.8), mask = T.smoothstep(0.42, 0.78, T.normalWorldGeometry.y.add(b.z.sub(0.5).mul(0.5))).mul(uSno).mul(styrka).toVar()
  m.colorNode = T.mix(m.colorNode as Nod, T.color(SNOFARG), mask)
  m.roughnessNode = T.mix(m.roughnessNode as Nod, 0.85, mask)
  if (m.metalnessNode) m.metalnessNode = (m.metalnessNode as Nod).mul(mask.oneMinus())
  if (m.emissiveNode) m.emissiveNode = (m.emissiveNode as Nod).mul(mask.oneMinus())
}

/** Allt byggt med `Form`: färg och yta per hörn, bilder ur kartan, ådring i trä och fibrer i papper. */
export function sakmaterial(karta: Texture, o: { sno?: number; /** x, y, z = lampa 1 till 3, w = 1 när de är gröna */ lampor?: Nod; /** Blinket på Sigges skyltar, 0 till 1 */ blink?: Nod; skiftning?: number } = {}) {
  const m = new MeshStandardNodeMaterial(), uv = T.uv(), y = T.attribute('yta', 'vec3'), f = T.attribute('color', 'vec4'), ritad = T.step(METER / 2, uv.x).toVar(), mu = uv.sub(METER)
  const tra = T.step(f.w.sub(1).abs(), 0.1).toVar(), papper = T.step(1.9, f.w).toVar()
  const d = T.texture(brusTextur(), T.mix(mu.mul(1.7), mu.mul(T.vec2(0.33, 3.1)), tra)).toVar(), korn = d.z.mul(0.55).add(d.w.mul(0.45)).sub(0.5).mul(ritad.oneMinus()).toVar()
  let farg: Nod = f.rgb.mul(korn.mul(tra.mul(0.95).add(papper.mul(0.16)).add(0.05)).add(1)).mul(T.mix(T.vec3(1), T.texture(karta, uv).rgb, ritad)).toVar()
  if (o.skiftning) farg = farg.mul(T.varying(T.hash(T.instanceIndex.add(7))).sub(0.5).mul(o.skiftning).add(1))
  m.colorNode = farg
  m.roughnessNode = y.x.add(korn.mul(tra.add(papper).mul(0.35))).clamp(0.04, 1)
  m.metalnessNode = y.y.max(0)
  const knottrig = tra.mul(0.3).add(papper.mul(0.35)).mul(ritad.oneMinus())
  m.normalNode = T.normalize(T.normalViewGeometry.add(T.vec3(d.w.sub(0.5), d.z.sub(0.5), 0).mul(knottrig)))
  let glod: Nod = farg.mul(y.z.max(0).mul(T.step(y.z, 9)).mul(uNatt).add(y.z.negate().max(0)))
  if (o.lampor) {
    const nr = (n: number) => T.step(y.z.sub(10 + n).abs(), 0.1)
    // Starkast mitt i glaset. Ljusare än så här blir rött och grönt vitt i tonkurvan
    glod = glod.add(T.mix(T.vec3(2.1, 0.02, 0.01), T.vec3(0.02, 1.5, 0.2), o.lampor.w).mul(T.normalViewGeometry.z.max(0).pow(6).mul(1.1).add(0.5)).mul(nr(0).mul(o.lampor.x).add(nr(1).mul(o.lampor.y)).add(nr(2).mul(o.lampor.z))))
  }
  if (o.blink) glod = glod.add(T.vec3(3.2, 1.25, 0.12).mul(T.normalViewGeometry.z.max(0).pow(3).mul(0.8).add(0.35)).mul(T.step(y.z.sub(13).abs(), 0.1)).mul(o.blink))
  m.emissiveNode = glod
  if (o.sno) sno(m, y.y.add(1).clamp().mul(o.sno))
  return m
}

/** Halm med strån. Hörnfärgen tonar, så att snören och skuggor kan ligga i geometrin. */
export function halmmaterial(tex: Texture) {
  const m = new MeshStandardNodeMaterial({ metalness: 0 }), uv = T.uv().sub(METER), f = T.attribute('color', 'vec4'), n = T.varying(T.hash(T.instanceIndex.add(3)))
  const s = T.texture(tex, uv.mul(1.9).add(n.mul(7))).toVar(), stort = brus(uv.add(n.mul(3)), 1.7), strå = f.w.oneMinus()
  const halm = T.mix(T.vec3(0.34, 0.21, 0.065), T.vec3(0.88, 0.68, 0.31), s.z.mul(0.75).add(stort.y.mul(0.25))).mul(s.w.mul(0.95).add(0.18)).mul(n.mul(0.22).add(0.9))
  // Två balsnören runt om, med en skugga där de skär in
  const lx = T.abs(T.abs(T.positionGeometry.x).sub(0.23)), snore = T.smoothstep(0.009, 0.006, lx).mul(strå), skara = T.smoothstep(0.035, 0.006, lx).mul(0.45).mul(strå)
  m.colorNode = T.mix(T.mix(f.rgb, halm.mul(f.rgb), strå).mul(skara.oneMinus()), T.vec3(0.06, 0.2, 0.42), snore)
  m.roughnessNode = T.float(0.82)
  m.normalNode = T.normalize(T.normalViewGeometry.add(T.vec3(s.x.sub(0.5), s.y.sub(0.5), 0).mul(1.25).mul(strå)))
  // Snön ligger som en mjuk kudde: ovansidan lyfts lite
  m.positionNode = T.positionLocal.add(T.vec3(0, T.smoothstep(0.4, 0.95, T.normalLocal.y).mul(uSno).mul(0.05), 0))
  sno(m, 0.97)
  return m
}

/** Tunt tyg och papper: syns från båda håll. */
export const tvasidig = <M extends MeshStandardNodeMaterial>(m: M) => { m.side = DoubleSide; return m }

/**
 * För instansade saker som rör sig. Tidsfiltret på hög räknar bara modellens och kamerans rörelse (Rorelse i ljus/bildkedja.ts),
 * så allt som flyttas per instans fick släp efter sig. Här läggs instansens egen rörelse till.
 */
export function foljRorelse<M extends MeshStandardNodeMaterial>(m: M, kval: Kvalitet) {
  if (kval !== 'hog') return m
  const velocity = T.Fn((b: Nod) => {
    const fart = b.renderer.getMRT()?.get('velocity')
    if (!fart?.previousModelWorldMatrix) return T.vec4(0)
    const da = (p: Nod) => { const c = fart.previousProjectionMatrix.mul(fart.previousCameraViewMatrix.mul(fart.previousModelWorldMatrix.mul(T.vec4(p, 1)))); return c.xy.div(c.w) }
    return T.vec4(fart.xy.add(da(T.positionLocal)).sub(da(T.positionPrevious)), 0, 1) // alfa 1 = skriv, se Rorelse
  })()
  m.mrtNode = T.mrt({ velocity })
  return m
}
