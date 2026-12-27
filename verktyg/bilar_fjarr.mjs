// Bygger bilarna som de ser ut på håll: ur <modell>_lag.glb till en enda fil med 2 000 till 3 000 trianglar per bil.
//   node verktyg/bilar_fjarr.mjs [antal trianglar]     skriver public/tillgangar/modeller/bilar/fjarr.glb. Kör om när en bil byggts om.
//   Körs efter bilar_fin.mjs: Model 3 på håll är grannens, och görs av model3lr_lag.glb.
// 1. Allt som inte syns utifrån tas bort (kupén, hjulhusen, rutornas insidor). 2. Springor under en centimeter sys ihop, och lösa småbitar tas bort.
// 3. Rutor, lack och smådelar förenklas var för sig. 4. Hjulen blir enkla skivor med fälgens medelfärg, och en mörk kärna innanför plåten gör att det aldrig går att se rakt igenom.
// Ett material räcker: COLOR_0 = roten ur färgen + råhet, TEXCOORD_0 = metall och lack (bilens egen färg läggs i när världen byggs), TEXCOORD_1 = snö och frost.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { MeshoptSimplifier as M } from 'three/addons/libs/meshopt_simplifier.module.js'

const mapp = fileURLToPath(new URL('../public/tillgangar/modeller/bilar/', import.meta.url)), MODELLER = ['mini', 'xc60', 'passat', 'passatgte', 'model3', 'modelY'], ANTAL = Number(process.argv[2] ?? 1600)
/**
 * Det som är eget för Model 3. fil: grannens är en Long Range. utan: de svarta remsorna i huvens springa, som annars blir en bred kil på håll. lack: så många trianglar plåten får, så att nosen förblir jämn.
 * hal: mörk botten i luftintaget, som förenklingen annars öppnar så att marken syns igenom: [x, z] från mitten och utåt, och höjden nere och uppe.
 * snofritt: här ligger ingen snö fastän det är nära täcket, på nosen framför huven och inne i lyktorna.
 */
const EGET = { model3: {
  fil: 'model3lr', lack: 1500, hal: { linje: [[0, 2.25], [0.3, 2.235], [0.45, 2.195], [0.57, 2.125]], ner: 0.225, upp: 0.35 },
  utan: ([x, y, z], [r, , , ra]) => Math.round(r * 255) === 16 && Math.round(ra * 255) === 230 && z > 0.86 && y > 0.58 && Math.abs(x) < 0.82,
  snofritt: (x, y, z, lack) => (lack ? z > 2.215 || (z > 1.9 && y < 0.64) : z > 1.3)
} }
const TYP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, TAL = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, HELT = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }

/** Näten i en GLB: namn, läge i meter, normal, färg och uv som flyttal. */
function las(fil) {
  const b = readFileSync(fil), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n)
  const acc = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = TYP[a.componentType], k = TAL[a.type], o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), steg = v.byteStride ?? T.BYTES_PER_ELEMENT * k, ut = new Float64Array(a.count * k), d = a.normalized ? HELT[a.componentType] : 1
    const vy = new DataView(bin.buffer, bin.byteOffset), g = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType]
    for (let q = 0; q < a.count; q++) for (let c = 0; c < k; c++) ut[q * k + c] = vy[g](o + q * steg + c * T.BYTES_PER_ELEMENT, true) / d
    return ut
  }
  return Object.fromEntries(j.nodes.filter((q) => 'mesh' in q).map((q) => {
    const { attributes: a, indices } = j.meshes[q.mesh].primitives[0], s = q.scale?.[0] ?? 1
    return [q.name, { ix: acc(indices), p: acc(a.POSITION).map((v) => v * s), n: acc(a.NORMAL), c: a.COLOR_0 === undefined ? null : acc(a.COLOR_0), uv: a.TEXCOORD_0 === undefined ? null : acc(a.TEXCOORD_0) }]
  }))
}

const GLAS = Math.fround(0.131), A = 10 // per hörn: normal, färg (roten ur), råhet, metall, lack, frost på rutan i jul
function samla(nat, utan) {
  const P = [], V = [], I = []
  const lagg = (o, egen, med = () => true) => {
    const bas = P.length / 3
    for (let i = 0; i < o.p.length / 3; i++) { P.push(o.p[i * 3], o.p[i * 3 + 1], o.p[i * 3 + 2]); V.push(o.n[i * 3], o.n[i * 3 + 1], o.n[i * 3 + 2], ...egen(i)) }
    for (let t = 0; t < o.ix.length; t += 3) if (med(o.ix[t])) I.push(bas + o.ix[t], bas + o.ix[t + 1], bas + o.ix[t + 2])
  }
  lagg(nat.lack, () => [0.5, 0.5, 0.5, 0.22, 0, 1, 0])
  const { p, c, uv } = nat.detalj, g = nat.glas.c
  // Lampornas insida lyser ljust i dagsljus, resten av smådelarna har sin egen färg
  const skylt = skyltar(nat)
  lagg(nat.detalj, (i) => [c[i * 4], c[i * 4 + 1], c[i * 4 + 2], Math.max(0.12, c[i * 4 + 3]), uv[i * 2], 0, 0], (i) => !skylt.some((s) => s.har(i)) && !vinge(nat.detalj, i) && !utan?.(p.subarray(i * 3, i * 3 + 3), c.subarray(i * 4, i * 4 + 4)))
  // Rutorna är täta på håll: kupén bakom är nästan svart. Lyktglasen utelämnas så att lamporna syns
  lagg(nat.glas, (i) => [GLAS, 0.14, 0.15, 0.1, 0, 0, g[i * 4 + 3] > 0.8 ? 0.45 : 0.15], (i) => g[i * 4 + 3] > 0.3 && g[i * 4] < 0.92 && !(g[i * 4] > g[i * 4 + 1] + 0.01))
  return { P: new Float32Array(P), V, I: new Uint32Array(I) }
}

/** Trianglarna som syns från något håll utifrån, prövat med djupbilder. Underifrån räknas inte. */
function synliga(P, I) {
  const n = I.length / 3, syns = new Uint8Array(n), UPPL = 0.012, B = 520, H = 520, djup = new Float32Array(B * H), vem = new Int32Array(B * H)
  for (const [hojd, antal] of [[2, 20], [16, 16], [34, 12], [60, 6], [89, 1]]) for (let a = 0; a < antal; a++) {
    const e = (hojd * Math.PI) / 180, v = ((a + 0.37) / antal) * Math.PI * 2, d = [Math.cos(e) * Math.sin(v), Math.sin(e), Math.cos(e) * Math.cos(v)], r = [Math.cos(v), 0, -Math.sin(v)], u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]]
    djup.fill(-1e9); vem.fill(-1)
    const Q = new Float32Array(P.length)
    for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1] - 0.7, z = P[i + 2]; Q[i] = (x * r[0] + z * r[2]) / UPPL + B / 2; Q[i + 1] = (x * u[0] + y * u[1] + z * u[2]) / UPPL + H / 2; Q[i + 2] = x * d[0] + y * d[1] + z * d[2] }
    for (let t = 0; t < n; t++) {
      const [i, j, k] = [I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3], area = (Q[j] - Q[i]) * (Q[k + 1] - Q[i + 1]) - (Q[k] - Q[i]) * (Q[j + 1] - Q[i + 1])
      if (Math.abs(area) < 1e-6) continue
      const x0 = Math.max(0, Math.ceil(Math.min(Q[i], Q[j], Q[k]))), x1 = Math.min(B - 1, Math.floor(Math.max(Q[i], Q[j], Q[k]))), y0 = Math.max(0, Math.ceil(Math.min(Q[i + 1], Q[j + 1], Q[k + 1]))), y1 = Math.min(H - 1, Math.floor(Math.max(Q[i + 1], Q[j + 1], Q[k + 1])))
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const w1 = ((x - Q[i]) * (Q[k + 1] - Q[i + 1]) - (Q[k] - Q[i]) * (y - Q[i + 1])) / area, w2 = ((Q[j] - Q[i]) * (y - Q[i + 1]) - (x - Q[i]) * (Q[j + 1] - Q[i + 1])) / area
        if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue
        const z = Q[i + 2] + w1 * (Q[j + 2] - Q[i + 2]) + w2 * (Q[k + 2] - Q[i + 2]), q = y * B + x
        if (z > djup[q]) { djup[q] = z; vem[q] = t }
      }
    }
    for (const t of vem) if (t >= 0) syns[t] = 1
    // Små trianglar som hamnat mellan bildpunkterna: mitten får ligga högst fem millimeter bakom
    for (let t = 0; t < n; t++) if (!syns[t]) {
      const [i, j, k] = [I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3], x = Math.round((Q[i] + Q[j] + Q[k]) / 3), y = Math.round((Q[i + 1] + Q[j + 1] + Q[k + 1]) / 3)
      if (x >= 0 && y >= 0 && x < B && y < H && (Q[i + 2] + Q[j + 2] + Q[k + 2]) / 3 > djup[y * B + x] - 0.005) syns[t] = 1
    }
  }
  return I.filter((_, i) => syns[(i / 3) | 0])
}

/** Flyttar varje hörn till närmaste redan använda punkt inom en centimeter, så att skarvar och springor mellan plåtarna försvinner. */
function sy(P, I, inom = 0.011) {
  const rutor = new Map(), ny = P.slice(), klar = new Set(), id = (x, y, z) => `${x},${y},${z}`
  for (const i of I) {
    if (klar.has(i)) continue
    klar.add(i)
    const [x, y, z] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], c = [x, y, z].map((v) => Math.floor(v / inom))
    let bast = inom, till = null
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) for (const q of rutor.get(id(c[0] + a, c[1] + b, c[2] + d)) ?? []) { const l = Math.hypot(q[0] - x, q[1] - y, q[2] - z); if (l < bast) { bast = l; till = q } }
    if (till) ny.set(till, i * 3)
    else { const k = id(...c), q = [x, y, z]; rutor.has(k) ? rutor.get(k).push(q) : rutor.set(k, [q]) }
  }
  return ny
}

/** Hur mycket snö som ligger på varje hörn: 1 under bilens eget snötäcke. */
function snokarta(sno) {
  const R = 0.05, m = new Map()
  for (const i of new Set(sno.ix)) { const x = Math.round(sno.p[i * 3] / R), z = Math.round(sno.p[i * 3 + 2] / R), y = sno.p[i * 3 + 1]; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = `${x + a},${z + b}`; m.set(k, Math.max(m.get(k) ?? -9, y)) } }
  return (x, y, z) => { const h = m.get(`${Math.round(x / R)},${Math.round(z / R)}`); return h !== undefined && y > h - 0.1 ? 1 : 0 }
}

/** Kolfibervingen på 66:ans Model 3 Performance. En vanlig har ingen. */
const vinge = ({ p, c }, i) => Math.abs(c[i * 4] * 255 - 32) < 0.6 && Math.abs(c[i * 4 + 3] * 255 - 51) < 0.6 && p[i * 3 + 1] > 0.95 && p[i * 3 + 2] < -2.15
/** Registreringsskyltarna fram och bak som hela vita rutor. `har` säger om ett hörn hör till skylten (ytan, ramen eller det som sitter på den). */
function skyltar(nat) {
  const { p, c, uv } = nat.detalj
  return [1, -1].map((s) => {
    const vita = []
    for (let i = 0; i < p.length / 3; i++) if ([0, 1, 2].every((k) => c[i * 4 + k] > 0.8) && uv[i * 2] < 0.1 && uv[i * 2 + 1] < 0.1 && p[i * 3 + 1] < 1 && Math.abs(p[i * 3]) < 0.3 && p[i * 3 + 2] * s > 1.5) vita.push([...p.subarray(i * 3, i * 3 + 3)])
    const horn = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => vita.reduce((x, y) => (y[0] * a + y[1] * b > x[0] * a + x[1] * b ? y : x), [0, b > 0 ? -9 : 9, 0])), z = horn[0][2]
    const ner = horn[0][1], upp = horn[2][1]
    return { s, horn, har: (i) => Math.abs(p[i * 3]) < 0.29 && p[i * 3 + 1] > ner - 0.025 && p[i * 3 + 1] < upp + 0.025 && Math.abs(p[i * 3 + 2] - z) < 0.05 }
  })
}
/** Hjulens mitt, radie och utsida, ur däckens hörn. Gummit känns igen på färgen. */
function hjul(nat) {
  const { p, c } = nat.detalj, l = []
  for (const s of [1, -1]) {
    let ner = 9, upp = 0, z0 = 9, z1 = -9, ut = 0
    for (let i = 0; i < p.length / 3; i++) if (Math.round(c[i * 4] * 255) === 36 && Math.round(c[i * 4 + 3] * 255) === 204 && p[i * 3 + 2] * s > 0) { const [x, y, z] = p.subarray(i * 3, i * 3 + 3); ner = Math.min(ner, y); upp = Math.max(upp, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); ut = Math.max(ut, Math.abs(x)) }
    l.push({ z: (z0 + z1) / 2, r: (upp - ner) / 2, ut })
  }
  return l
}
/** Delar upp i sammanhängande bitar och tar bort dem som är mindre än `minst` meter. */
function utanSmatt(P, I, minst) {
  const far = new Map(), id = (i) => `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`, rot = (k) => { while (far.get(k) !== k) { far.set(k, far.get(far.get(k))); k = far.get(k) } return k }, k = Array.from(I, id), lada = new Map()
  for (const q of k) if (!far.has(q)) far.set(q, q)
  for (let t = 0; t < I.length; t += 3) { const a = rot(k[t]); far.set(rot(k[t + 1]), a); far.set(rot(k[t + 2]), a) }
  I.forEach((i, n) => { const r = rot(k[n]), l = lada.get(r) ?? [9, 9, 9, -9, -9, -9]; for (let c = 0; c < 3; c++) { l[c] = Math.min(l[c], P[i * 3 + c]); l[c + 3] = Math.max(l[c + 3], P[i * 3 + c]) } lada.set(r, l) })
  return I.filter((_, n) => { const l = lada.get(rot(k[n - (n % 3)])); return Math.hypot(l[3] - l[0], l[4] - l[1], l[5] - l[2]) > minst })
}
/** Enkla hjul och den mörka kärnan, som egna hörn sist i listorna. */
function enkelt(nat, axlar, p, v, ix, hal) {
  const horn = (x, y, z, n, egen) => { p.push(x, y, z); v.push(...n, ...egen); return p.length / 3 - 1 }, d = nat.detalj, SV = 12
  const gummi = [0.14, 0.14, 0.14, 0.85, 0, 0, 0], mork = [0.09, 0.09, 0.09, 0.9, 0, 0, 0]
  for (const { z, r, ut } of axlar) {
    // Fälgens medelfärg, som ögat ser den på håll
    let yta = 0
    const f = [0, 0, 0, 0, 0], vid = (i) => Math.hypot(d.p[i * 3 + 1] - r, d.p[i * 3 + 2] - z)
    for (let t = 0; t < d.ix.length; t += 3) {
      const [a, b, c] = d.ix.subarray(t, t + 3)
      if (d.p[a * 3] < ut - 0.12 || d.n[a * 3] < 0.4 || Math.max(vid(a), vid(b), vid(c)) > r * 0.76) continue
      const s = Math.abs((d.p[b * 3 + 1] - d.p[a * 3 + 1]) * (d.p[c * 3 + 2] - d.p[a * 3 + 2]) - (d.p[c * 3 + 1] - d.p[a * 3 + 1]) * (d.p[b * 3 + 2] - d.p[a * 3 + 2]))
      yta += s
      for (let k = 0; k < 3; k++) f[k] += s * d.c[a * 4 + k] ** 2
      f[3] += s * d.c[a * 4 + 3]; f[4] += s * d.uv[a * 2]
    }
    // Mellan ekrarna är det mörkt: hur stor del av skivan som täcks avgör
    const tackt = Math.min(1, yta / 2 / (Math.PI * (r * 0.76) ** 2)), falg = yta ? [...[0, 1, 2].map((k) => Math.sqrt((f[k] / yta) * tackt + 0.006 * (1 - tackt))), f[3] / yta, (f[4] / yta) * tackt, 0, 0] : gummi
    for (const s of [1, -1]) {
      const ring = (x, rr, n, e) => Array.from({ length: SV }, (_, i) => { const a = (i / SV) * Math.PI * 2; return horn(s * x, r + Math.cos(a) * rr, z + Math.sin(a) * rr, n(Math.cos(a), Math.sin(a)), e) }), utat = () => [s, 0, 0], runt = (c, q) => [0, c, q], tri = (a, b, c) => (s > 0 ? ix.push(a, c, b) : ix.push(a, b, c))
      const inre = ring(ut - 0.22, r, runt, gummi), yttre = ring(ut - 0.015, r, runt, gummi), sida = ring(ut, r * 0.97, utat, gummi), kant = ring(ut, r * 0.76, utat, gummi), platt = ring(ut, r * 0.76, utat, falg)
      for (let i = 0; i < SV; i++) { const j = (i + 1) % SV; tri(inre[i], yttre[i], inre[j]); tri(yttre[i], yttre[j], inre[j]); tri(yttre[i], yttre[j], sida[i]); tri(sida[i], yttre[j], sida[j]); tri(sida[i], kant[i], sida[j]); tri(kant[i], kant[j], sida[j]); if (i > 1) tri(platt[0], platt[i], platt[i - 1]) }
    }
  }
  for (const { s, horn: h } of skyltar(nat)) { const [a, b, c, e] = h.map(([x, y, z]) => horn(x, y, z + s * 0.012, [0, 0, s], [0.87, 0.88, 0.87, 0.34, 0, 0, 0])); s > 0 ? ix.push(a, b, c, a, c, e) : ix.push(a, c, b, a, e, c) }
  if (hal) { const h = [...hal.linje.slice(1).map(([x, z]) => [-x, z]).reverse(), ...hal.linje].map(([x, z]) => [hal.ner, hal.upp].map((y) => horn(x, y, z, [0, 0, 1], mork))); for (let i = 1; i < h.length; i++) ix.push(h[i - 1][0], h[i][0], h[i - 1][1], h[i - 1][1], h[i][0], h[i][1]) }
  // Kärnan: några snitt längs bilen, en bit innanför plåten. Det lägsta och smalaste inom en kvarts meter räknas, så att den inte sticker upp där huven lutar
  const snitt = [], fack = new Map()
  let bak = 9, fram = -9
  for (const o of [nat.lack, nat.glas, nat.detalj]) for (let i = 0; i < o.p.length; i += 3) {
    const [x, y, z] = o.p.subarray(i, i + 3), k = Math.round(z * 12), q = fack.get(k) ?? { bred: 0, topp: 0 }
    if (o === nat.lack) { bak = Math.min(bak, z); fram = Math.max(fram, z) }
    if (y < 0.75 && y > 0.4 && o !== nat.detalj) q.bred = Math.max(q.bred, Math.abs(x))
    if (Math.abs(x) < 0.4) q.topp = Math.max(q.topp, y)
    fack.set(k, q)
  }
  for (const t of [0.05, 0.13, 0.26, 0.42, 0.6, 0.78, 0.88, 0.95]) {
    const z = bak + (fram - bak) * t
    let bred = 9, topp = 9
    for (let k = Math.round((z - 0.25) * 12); k <= Math.round((z + 0.25) * 12); k++) { const q = fack.get(k); if (q?.bred > 0.1) bred = Math.min(bred, q.bred); if (q?.topp > 0.3) topp = Math.min(topp, q.topp) }
    const b = Math.max(0.3, Math.min(0.95, bred) - 0.12 - (axlar.some((q) => Math.abs(q.z - z) < q.r + 0.05) ? 0.16 : 0)), h = Math.max(0.5, topp - 0.11), m = Math.min(0.72, h - 0.08), q = [[-b, 0.24], [-b, m], [-b * 0.55, h], [b * 0.55, h], [b, m], [b, 0.24]]
    snitt.push(q.map(([x, y]) => horn(x, y, z, [Math.sign(x) * 0.7, 0.7, 0], mork)))
  }
  for (let i = 1; i < snitt.length; i++) for (let j = 1; j < 6; j++) { const [a, b, c, e] = [snitt[i - 1][j - 1], snitt[i - 1][j], snitt[i][j - 1], snitt[i][j]]; ix.push(a, c, b, b, c, e) }
  for (const [q, vand] of [[snitt[0], 0], [snitt.at(-1), 1]]) for (let i = 2; i < 6; i++) vand ? ix.push(q[0], q[i], q[i - 1]) : ix.push(q[0], q[i - 1], q[i])
}

await M.ready
const bitar = [], vyer = [], acc = [], mesh = [], noder = [{ name: 'fjarr', children: [] }]
let bytes = 0
const lagg = (a, mal, steg) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), fyll = (4 - (b.length % 4)) % 4; vyer.push({ buffer: 0, byteOffset: bytes, byteLength: b.length, target: mal, ...(steg ? { byteStride: steg } : {}) }); bitar.push(b, Buffer.alloc(fyll)); bytes += b.length + fyll; return vyer.length - 1 }
for (const namn of MODELLER) {
  const eget = EGET[namn] ?? {}
  const nat = las(`${mapp}${eget.fil ?? namn}_lag.glb`), { P, V, I } = samla(nat, eget.utan), axlar = hjul(nat)
  const ihjul = (i) => axlar.some((q) => Math.abs(P[i * 3]) > q.ut - 0.3 && Math.hypot(P[i * 3 + 1] - q.r, P[i * 3 + 2] - q.z) < q.r + 0.006), hela = synliga(P, I), utan = hela.filter((_, n) => { const t = n - (n % 3); return !(ihjul(hela[t]) && ihjul(hela[t + 1]) && ihjul(hela[t + 2])) })
  const Q = sy(P, utan), syns = utanSmatt(Q, utan, 0.09), sno = snokarta(nat.sno)
  // Hörn som är lika i allt delas, annars vet förenklingen inte vad som sitter ihop
  const lika = new Map(), p = [], v = []
  const horn = (i) => {
    const a = V.slice(i * (A), i * A + A), k = [...Q.subarray(i * 3, i * 3 + 3), ...a.map((x, q) => (q < 3 ? Math.round(x * 5) : Math.round(x * 60)))].join()
    if (!lika.has(k)) { lika.set(k, p.length / 3); p.push(...Q.subarray(i * 3, i * 3 + 3)); v.push(...a) }
    return lika.get(k)
  }
  let ix = []
  for (let t = 0; t < syns.length; t += 3) { const [a, b, c] = [horn(syns[t]), horn(syns[t + 1]), horn(syns[t + 2])], s = (i, j) => p[i * 3] === p[j * 3] && p[i * 3 + 1] === p[j * 3 + 1] && p[i * 3 + 2] === p[j * 3 + 2]; if (!s(a, b) && !s(b, c) && !s(a, c)) ix.push(a, b, c) }
  const pf0 = new Float32Array(p), vf0 = new Float32Array(v), fore = ix.length / 3, vikt = [0.25, 0.25, 0.25, 0.6, 0.6, 0.6, 0.1, 0.1, 0.8, 0.2]
  const extra = { p: [], v: [], ix: [] }
  enkelt(nat, axlar, extra.p, extra.v, extra.ix, eget.hal)
  // Rutor, lack och smådelar var för sig, annars äter de upp varandra i skarvarna. Rutorna först, sedan delar de andra på resten
  const slag = (i) => (vf0[i * A + 8] > 0.5 ? 'lack' : vf0[i * A + 3] === GLAS ? 'glas' : 'detalj'), del = { glas: [], lack: [], detalj: [] }, kvar = []
  let fel = 0, rest = ANTAL - extra.ix.length / 3
  for (let t = 0; t < ix.length; t += 3) del[slag(ix[t])].push(ix[t], ix[t + 1], ix[t + 2])
  for (const [namnet, andel, hogst] of [['glas', 0.16, 0.012], ['lack', 0.6, 0.02], ['detalj', 1, 0.04]]) {
    let r = new Uint32Array(del[namnet])
    const mal = Math.min(Math.max(0, namnet === 'lack' && eget.lack || Math.round(rest * andel)) * 3, r.length)
    for (const [flaggor, grans] of [[[], hogst / 3], [['Permissive'], hogst / 2], [['Permissive', 'Prune'], hogst]]) { const [b, e] = M.simplifyWithAttributes(r, pf0, 3, vf0, A, vikt, null, mal, grans, flaggor); r = b; fel = Math.max(fel, e); if (r.length <= mal * 1.05) break }
    kvar.push(...r); rest -= r.length / 3
  }
  const pf = Float32Array.from([...pf0, ...extra.p]), vf = Float32Array.from([...vf0, ...extra.v]), r = [...kvar, ...extra.ix.map((i) => i + pf0.length / 3)]
  const anv = [...new Set(r)], om = new Map(anv.map((q, i) => [q, i])), S = Math.max(...anv.flatMap((i) => [Math.abs(pf[i * 3]), Math.abs(pf[i * 3 + 1]), Math.abs(pf[i * 3 + 2])])) * 1.0001, N = anv.length
  const lp = new Int16Array(N * 4), ln = new Int8Array(N * 4), lc = new Uint8Array(N * 4), lu = new Uint8Array(N * 4), b8 = (x) => Math.max(0, Math.min(255, Math.round(x * 255)))
  const snor = anv.map((i) => { const [x, y, z] = pf.subarray(i * 3, i * 3 + 3); return vf[i * A + 1] > 0.6 && !eget.snofritt?.(x, y, z, vf[i * A + 8] > 0.5) ? sno(x, y, z) : 0 })
  // Där plåten har en skarp kant finns samma punkt flera gånger: ligger det ingen snö på den ena gör det inte det på den andra, annars öppnas en glipa när snön lyfts
  if (EGET[namn]) { const minst = new Map(), id = (i) => pf.subarray(i * 3, i * 3 + 3).join(); anv.forEach((i, k) => minst.set(id(i), Math.min(minst.get(id(i)) ?? 1, snor[k]))); anv.forEach((i, k) => { snor[k] = minst.get(id(i)) }) }
  anv.forEach((i, k) => {
    const [nx, ny, nz, cr, cg, cb, ra, me, la, fr] = vf.subarray(i * A, i * A + A), [x, y, z] = pf.subarray(i * 3, i * 3 + 3)
    lp.set([x, y, z].map((q) => Math.round((q / S) * 32767)), k * 4); ln.set([nx, ny, nz].map((q) => Math.round(q * 127)), k * 4); lc.set([cr, cg, cb, ra].map(b8), k * 4); lu.set([b8(me), b8(la), b8(snor[k]), b8(fr)], k * 4)
  })
  const min = [0, 1, 2].map((c) => Math.min(...anv.map((_, k) => lp[k * 4 + c]))), max = [0, 1, 2].map((c) => Math.max(...anv.map((_, k) => lp[k * 4 + c]))), nya = (o) => acc.push(o) - 1, uv = lagg(lu, 34962, 4)
  const at = { POSITION: nya({ bufferView: lagg(lp, 34962, 8), componentType: 5122, normalized: true, count: N, type: 'VEC3', min, max }), NORMAL: nya({ bufferView: lagg(ln, 34962, 4), componentType: 5120, normalized: true, count: N, type: 'VEC3' }), COLOR_0: nya({ bufferView: lagg(lc, 34962, 4), componentType: 5121, normalized: true, count: N, type: 'VEC4' }), TEXCOORD_0: nya({ bufferView: uv, componentType: 5121, normalized: true, count: N, type: 'VEC2' }), TEXCOORD_1: nya({ bufferView: uv, byteOffset: 2, componentType: 5121, normalized: true, count: N, type: 'VEC2' }) }
  mesh.push({ name: namn, primitives: [{ attributes: at, material: 0, indices: nya({ bufferView: lagg(Uint16Array.from(r.map((q) => om.get(q))), 34963), componentType: 5123, count: r.length, type: 'SCALAR' }) }] })
  noder[0].children.push(noder.push({ name: namn, mesh: mesh.length - 1, scale: [S, S, S] }) - 1)
  // En ännu enklare, sluten kropp som bara syns i skuggkartorna
  const sk = nat.skuggkropp, sp = new Float32Array(sk.p), [si] = M.simplify(new Uint32Array(sk.ix), sp, 3, Math.min(sk.ix.length, 1500), 0.04, ['Permissive']), sa = [...new Set(si)], so = new Map(sa.map((q, i) => [q, i])), sl = new Int16Array(sa.length * 4)
  sa.forEach((i, k) => sl.set([sp[i * 3], sp[i * 3 + 1], sp[i * 3 + 2]].map((q) => Math.round((q / S) * 32767)), k * 4))
  mesh.push({ name: `${namn}_skugga`, primitives: [{ attributes: { POSITION: nya({ bufferView: lagg(sl, 34962, 8), componentType: 5122, normalized: true, count: sa.length, type: 'VEC3', min: [0, 1, 2].map((c) => Math.min(...sa.map((_, k) => sl[k * 4 + c]))), max: [0, 1, 2].map((c) => Math.max(...sa.map((_, k) => sl[k * 4 + c]))) }) }, material: 0, indices: nya({ bufferView: lagg(Uint16Array.from(si, (q) => so.get(q)), 34963), componentType: 5123, count: si.length, type: 'SCALAR' }) }] })
  noder[0].children.push(noder.push({ name: `${namn}_skugga`, mesh: mesh.length - 1, scale: [S, S, S] }) - 1)
  console.log(`${namn}: ${I.length / 3} trianglar, ${syns.length / 3} syns utifrån, ${fore} hopsydda, ${r.length / 3} kvar med ${N} hörn, skuggan ${si.length / 3}, fel ${(fel * M.getScale(pf0, 3) * 1000).toFixed(0)} mm`)
}
const j = Buffer.from(JSON.stringify({ asset: { version: '2.0', generator: 'rallarringen/bilar_fjarr.mjs' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: [0] }], nodes: noder, meshes: mesh, materials: [{ name: 'fjarr' }], accessors: acc, bufferViews: vyer, buffers: [{ byteLength: bytes }] })), json = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]), huvud = Buffer.alloc(20), mitt = Buffer.alloc(8)
huvud.writeUInt32LE(0x46546c67, 0); huvud.writeUInt32LE(2, 4); huvud.writeUInt32LE(28 + json.length + bytes, 8); huvud.writeUInt32LE(json.length, 12); huvud.writeUInt32LE(0x4e4f534a, 16); mitt.writeUInt32LE(bytes, 0); mitt.writeUInt32LE(0x004e4942, 4)
writeFileSync(`${mapp}fjarr.glb`, Buffer.concat([huvud, json, mitt, ...bitar]))
console.log(`fjarr.glb ${Math.round((28 + json.length + bytes) / 1000)} kB`)
