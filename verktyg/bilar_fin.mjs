// Gör klart 66:ans Model 3 Performance utan Blender: ändrar i model3_hog.glb och model3_lag.glb där de ligger. Körs en gång på nybyggda filer.
//   node verktyg/bilar_fin.mjs      efter verktyg/blender/bygg.py och verktyg/bilar_fjarr.mjs, i den ordningen. Filer som redan är klara lämnas i fred.
// 1. Fälgarna: nästan svarta blad med ljusare, fräst kant, en smal ljus ring ytterst och lägre däckssidor. 2. Stänkskydd bakom framhjulen.
// 3. Huven och dess två veck, i bilar_huv.mjs. 4. Fronten, i bilar_front.mjs: skärmarna, huvens framkant och lyktorna rättas och stötfångaren byggs ny. 5. Hur skymd varje punkt på plåten är (springor, fickorna i fronten, under sidorna) räknas ut och läggs i lackens COLOR_0. Bara den röda lacken läser det.
// Fälgarnas nya färger och stänkskydden är märkta, så att vanligDetalj i src/varld/bilar/bil.ts kan ge grannens Model 3 dess vanliga fälgfärg tillbaka och ta bort skydden. Formen på huv och front delar de.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { boj, front } from './bilar_front.mjs'
import { huv, matHuv, NYFOG } from './bilar_huv.mjs'

const mapp = fileURLToPath(new URL('../public/tillgangar/modeller/bilar/', import.meta.url)), AXEL = 1.4375, NAV = 0.3365, R = 0.254
/** Färgerna (roten ur, 0..255, och råhet) som bygg.py ger fälgen och dess ring, och de nya. Samma tal står i bil.ts. */
const FALG = [67, 67, 69, 92], RING = [62, 62, 65, 61], BLAD = [36, 36, 38, 96], EGG = [122, 122, 125, 74], KANT = [104, 104, 107, 70], SKYDD = [35, 35, 34, 150]

function las(fil) {
  const b = readFileSync(fil), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n), nat = {}
  for (const nod of j.nodes.filter((q) => 'mesh' in q)) {
    const { attributes: a, indices } = j.meshes[nod.mesh].primitives[0], ut = { nod, S: nod.scale[0], material: j.materials[j.meshes[nod.mesh].primitives[0].material].name }
    const rad = (i, k, B, las) => { const A = j.accessors[i], v = j.bufferViews[A.bufferView], r = new Array(A.count * k); for (let q = 0; q < A.count; q++) for (let c = 0; c < k; c++) r[q * k + c] = bin[las]((v.byteOffset ?? 0) + (A.byteOffset ?? 0) + q * (v.byteStride ?? B * k) + c * B); return r }
    ut.p = rad(a.POSITION, 3, 2, 'readInt16LE').map((v) => (v / 32767) * ut.S); ut.n = rad(a.NORMAL, 3, 2, 'readInt16LE').map((v) => v / 32767)
    if ('COLOR_0' in a) ut.c = rad(a.COLOR_0, 4, 1, 'readUInt8')
    if ('TEXCOORD_0' in a) ut.uv = rad(a.TEXCOORD_0, 2, 1, 'readUInt8')
    ut.ix = j.accessors[indices].componentType === 5123 ? rad(indices, 1, 2, 'readUInt16LE') : rad(indices, 1, 4, 'readUInt32LE')
    nat[nod.name] = ut
  }
  return { j, nat }
}

/** Skriver tillbaka i samma form som bygg.py: heltal i steg om 8 och 4 byte, läget skalat av noden. */
function skriv(fil, j, nat) {
  const bitar = [], J = { ...j, asset: { ...j.asset, extras: { klar: 1 } }, accessors: [], bufferViews: [], meshes: [], materials: [], nodes: [] }
  let langd = 0
  const vy = (buf, target, byteStride) => { const fyll = (4 - (langd % 4)) % 4; if (fyll) { bitar.push(Buffer.alloc(fyll)); langd += fyll } J.bufferViews.push({ buffer: 0, byteOffset: langd, byteLength: buf.length, target, ...(byteStride ? { byteStride } : {}) }); bitar.push(buf); langd += buf.length; return J.bufferViews.length - 1 }
  const barn = []
  for (const [namn, o] of Object.entries(nat)) {
    const antal = o.p.length / 3, S = Math.max(...o.p.reduce((s, v) => { const a = Math.abs(v); if (a > s[0]) s[0] = a; return s }, [0])) * 1.0001, p = Buffer.alloc(antal * 8), n = Buffer.alloc(antal * 8), mi = [1e9, 1e9, 1e9], ma = [-1e9, -1e9, -1e9]
    for (let i = 0; i < antal; i++) for (let c = 0; c < 3; c++) { const v = Math.round((o.p[i * 3 + c] / S) * 32767); p.writeInt16LE(v, i * 8 + c * 2); mi[c] = Math.min(mi[c], v); ma[c] = Math.max(ma[c], v); n.writeInt16LE(Math.round(Math.max(-1, Math.min(1, o.n[i * 3 + c])) * 32767), i * 8 + c * 2) }
    const acc = (a) => J.accessors.push({ ...a, count: a.count ?? antal }) - 1, attributes = { POSITION: acc({ bufferView: vy(p, 34962, 8), componentType: 5122, type: 'VEC3', normalized: true, min: mi, max: ma }), NORMAL: acc({ bufferView: vy(n, 34962, 8), componentType: 5122, type: 'VEC3', normalized: true }) }
    if (o.c) attributes.COLOR_0 = acc({ bufferView: vy(Buffer.from(o.c), 34962, 4), componentType: 5121, type: 'VEC4', normalized: true })
    if (o.uv) { const u = Buffer.alloc(antal * 4); for (let i = 0; i < antal; i++) { u[i * 4] = o.uv[i * 2]; u[i * 4 + 1] = o.uv[i * 2 + 1] } attributes.TEXCOORD_0 = acc({ bufferView: vy(u, 34962, 4), componentType: 5121, type: 'VEC2', normalized: true }) }
    const kort = antal < 65535, ix = Buffer.alloc(o.ix.length * (kort ? 2 : 4)); o.ix.forEach((v, i) => (kort ? ix.writeUInt16LE(v, i * 2) : ix.writeUInt32LE(v, i * 4)))
    J.meshes.push({ name: namn, primitives: [{ attributes, indices: acc({ bufferView: vy(ix, 34963), componentType: kort ? 5123 : 5125, type: 'SCALAR', count: o.ix.length }), material: J.materials.push({ name: o.material }) - 1 }] })
    barn.push(J.nodes.push({ ...o.nod, mesh: J.meshes.length - 1, scale: [S, S, S] }) - 1)
  }
  J.scenes = [{ nodes: [J.nodes.push({ name: j.nodes[j.scenes[0].nodes[0]].name, children: barn }) - 1] }]; J.scene = 0
  const bin = Buffer.concat([...bitar, Buffer.alloc((4 - (langd % 4)) % 4)]); J.buffers = [{ byteLength: bin.length }]
  let t = Buffer.from(JSON.stringify(J)); t = Buffer.concat([t, Buffer.alloc((4 - (t.length % 4)) % 4, 32)])
  const h = Buffer.alloc(20), k = Buffer.alloc(8); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + t.length + bin.length, 8); h.writeUInt32LE(t.length, 12); h.writeUInt32LE(0x4e4f534a, 16); k.writeUInt32LE(bin.length, 0); k.writeUInt32LE(0x004e4942, 4)
  writeFileSync(fil, Buffer.concat([h, t, k, bin]))
}

// --- Fälgarna ---------------------------------------------------------------------------------------------------------------------------
/** Bladens två kanter i grader på olika avstånd från navet, samma tal som falg_warp i verktyg/blender/delar.py. */
const X = [0.16, 0.26, 0.4, 0.57, 0.78, 1], FA = [50, 56, 54, 50, 43, 36], FB = [43, 35, 20, 9.5, 3.5, 0.5]
const pchip = (Y) => {
  const h = X.slice(1).map((x, i) => x - X[i]), d = h.map((q, i) => (Y[i + 1] - Y[i]) / q), m = Y.map((_, i) => { if (!i || i === Y.length - 1) return 0; const a = d[i - 1], b = d[i]; if (a * b <= 0) return 0; const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; return (w1 + w2) / (w1 / a + w2 / b) })
  const slut = (h0, h1, d0, d1) => { const v = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1); return v * d0 <= 0 ? 0 : d0 * d1 < 0 && Math.abs(v) > 3 * Math.abs(d0) ? 3 * d0 : v }, n = h.length
  m[0] = slut(h[0], h[1], d[0], d[1]); m[n] = slut(h[n - 1], h[n - 2], d[n - 1], d[n - 2])
  return (x) => { let i = 0; while (i < n - 1 && x > X[i + 1]) i++; const t = (x - X[i]) / h[i], u = 1 - t; return Y[i] * (1 + 2 * t) * u * u + m[i] * h[i] * t * u * u + Y[i + 1] * t * t * (3 - 2 * t) - m[i + 1] * h[i] * t * t * u }
}
const fa = pchip(FA), fb = pchip(FB)
/** Avståndet i meter till närmaste bladkant, plus inne på bladet. `vand` = hjulet är spegelvänt. */
function kantavstand(y, z, vand) {
  const r = Math.hypot(y, z), x = Math.max(0.16, Math.min(1, r / R)), a = (Math.atan2(y, vand * z) * 180) / Math.PI, u = (((a - 8 - fb(x)) % 72) + 72) % 72, w = fa(x) - fb(x)
  return ((u < w ? Math.min(u, w - u) : -Math.min(u - w, 72 - u)) * Math.PI * Math.max(r, 0.16 * R)) / 180
}
const lika = (c, i, F) => F.every((v, k) => c[i * 4 + k] === v), satt = (c, i, F) => F.forEach((v, k) => { c[i * 4 + k] = v })
function falgar(o) {
  const n = o.p.length / 3, hjul = {}
  for (let i = 0; i < n; i++) if (lika(o.c, i, FALG)) { const s = Math.sign(o.p[i * 3]), f = Math.sign(o.p[i * 3 + 2]); (hjul[`${s} ${f}`] ??= { s, f, v: [] }).v.push(i) }
  let egg = 0
  for (const { s, f, v } of Object.values(hjul)) {
    const lage = (i) => [o.p[i * 3 + 1] - NAV, o.p[i * 3 + 2] - f * AXEL]
    // Ryggen längs kanten ligger längst ut från bilen: det avslöjar åt vilket håll hjulet är vänt
    const hojd = (vand) => { let a = 0, na = 0, b = 0, nb = 0; for (const i of v) { const [y, z] = lage(i), r = Math.hypot(y, z) / R; if (r < 0.4 || r > 0.9) continue; const d = kantavstand(y, z, vand), h = o.p[i * 3] * s; if (d > 0.0028 && d < 0.0056) { a += h; na++ } else if (d > 0.0085 && d < 0.02) { b += h; nb++ } } return na && nb ? a / na - b / nb : -1 }
    const vand = hojd(1) > hojd(-1) ? 1 : -1
    for (const i of v) {
      const [y, z] = lage(i), r = Math.hypot(y, z) / R, d = kantavstand(y, z, vand), pa = d > -0.0006 && d < 0.0062 && r > 0.19 && r < 0.965 && o.n[i * 3] * s > 0.2
      satt(o.c, i, pa || (r > 0.95 && r < 0.972 && o.n[i * 3] * s > 0.2) ? EGG : BLAD); egg += pa
    }
    console.log('  hjul', s, f, 'vänt', vand, 'rygg', (hojd(vand) * 1000).toFixed(1), 'mm mot', (hojd(-vand) * 1000).toFixed(1))
  }
  for (let i = 0; i < n; i++) if (lika(o.c, i, RING)) satt(o.c, i, KANT)
  console.log('  hörn på eggen', egg)
  // Större fälg i samma däck: allt innanför fälgkanten växer, och däckssidan trycks ihop lika mycket
  const RINGR = 0.266, VAX = 1.034, DACK = 0.3365
  for (let i = 0; i < n; i++) {
    const x = Math.abs(o.p[i * 3]), f = Math.sign(o.p[i * 3 + 2]), y = o.p[i * 3 + 1] - NAV, z = o.p[i * 3 + 2] - f * AXEL, r = Math.hypot(y, z)
    if (x < 0.68 || x > 0.93 || r > DACK || r < 0.02 || ![BLAD, EGG, KANT, [36, 36, 36, 204], [36, 36, 36, 128]].some((F) => lika(o.c, i, F))) continue
    const k = r < RINGR ? VAX : (RINGR * VAX + ((r - RINGR) * (DACK - RINGR * VAX)) / (DACK - RINGR)) / r
    o.p[i * 3 + 1] = NAV + y * k; o.p[i * 3 + 2] = f * AXEL + z * k
  }
}

// --- Huven ------------------------------------------------------------------------------------------------------------------------------
/** Sänker en mjuk dal längs varje veck. Allt på huven (plåt, springor, snö) flyttas lika mycket, och normalerna följer med. */
function veck(o) {
  const mjuk = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
  const dal = (x, z) => { const m = NYFOG(z) - 0.035, d = Math.abs(x) - m; return -0.0085 * mjuk(0.93, 1.2, z) * mjuk(2.2, 1.85, z) * (d < 0 ? mjuk(-0.2, 0, d) : mjuk(0.085, 0, d)) }
  for (let i = 0; i < o.p.length; i += 3) {
    const [x, y, z] = o.p.slice(i, i + 3); if (z < 0.9 || z > 2.25 || Math.abs(x) > 0.72) continue
    const v = mjuk(0.60, 0.66, y); if (!v) continue
    const e = 0.004, dx = ((dal(x + e, z) - dal(x - e, z)) / (2 * e)) * v, dz = ((dal(x, z + e) - dal(x, z - e)) / (2 * e)) * v, n = [o.n[i] - dx * o.n[i + 1], o.n[i + 1], o.n[i + 2] - dz * o.n[i + 1]], l = Math.hypot(...n)
    o.p[i + 1] = y + dal(x, z) * v; for (let c = 0; c < 3; c++) o.n[i + c] = n[c] / l
  }
}

// --- Stänkskydden -----------------------------------------------------------------------------------------------------------------------
/** En tunn svart platta tvärs bakom framhjulet, rundad i nederkanten och lite bakåtlutad. */
function skydd(o) {
  for (const s of [1, -1]) {
    const inn = 0.735, ut = 0.902, topp = 0.34, bott = 0.118, r = 0.045, z0 = AXEL - 0.395, tjock = 0.006
    const rund = (cx, cy, a0, a1) => Array.from({ length: 6 }, (_, k) => { const a = ((a0 + ((a1 - a0) * k) / 5) * Math.PI) / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] })
    const kontur = [[inn, topp], [inn, bott + r], ...rund(inn + r, bott + r, 180, 270).slice(1), ...rund(ut - r, bott + r, 270, 360), [ut, bott + r + 0.05], [ut - 0.012, topp]]
    const lage = ([x, y], bak) => [s * x, y, z0 - 0.02 - (topp - y) * 0.16 - 0.018 * ((x - inn) / (ut - inn)) ** 2 - (bak ? tjock : 0)], lagg = (p, n) => { o.p.push(...p); o.n.push(...n); o.c.push(...SKYDD); o.uv.push(0, 0); return o.p.length / 3 - 1 }
    for (const bak of [false, true]) {
      const i = kontur.map((k) => lagg(lage(k, bak), [0, bak ? -0.16 : 0.16, bak ? -0.987 : 0.987]))
      for (let k = 1; k < i.length - 1; k++) { const t = [i[0], i[k], i[k + 1]]; o.ix.push(...(bak === s > 0 ? [t[0], t[2], t[1]] : t)) }
    }
    kontur.forEach((k, q) => {
      const m = kontur[(q + 1) % kontur.length], dx = m[0] - k[0], dy = m[1] - k[1], l = Math.hypot(dx, dy) || 1, n = [(s * dy) / l, -dx / l, 0], [a, b, c, d] = [lagg(lage(k, false), n), lagg(lage(m, false), n), lagg(lage(m, true), n), lagg(lage(k, true), n)]
      o.ix.push(...(s > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d]))
    })
  }
}

// --- Hur skymd plåten är ------------------------------------------------------------------------------------------------------------------
/** Djupbilder från många håll: andelen av himlen (och till hälften marken) som varje hörn ser. */
function skymning(lack, hinder, antal = 128) {
  const UPPL = 0.007, B = 760, n = lack.p.length / 3, ser = new Float64Array(n), av = new Float64Array(n), djup = new Float32Array(B * B)
  for (let k = 0; k < antal; k++) {
    const y = 1 - (2 * (k + 0.5)) / antal, q = Math.sqrt(1 - y * y), v = k * 2.399963, d = [Math.cos(v) * q, y, Math.sin(v) * q], h = Math.hypot(d[0], d[2]) || 1, r = [d[2] / h, 0, -d[0] / h], u = [d[1] * r[2], d[2] * r[0] - d[0] * r[2], -d[1] * r[0]], vikt = y > 0 ? 1 : 0.45
    const till = (x, y, z) => [(x * r[0] + z * r[2]) / UPPL + B / 2, (x * u[0] + (y - 0.7) * u[1] + z * u[2]) / UPPL + B / 2, x * d[0] + y * d[1] + z * d[2]]
    djup.fill(-1e9)
    for (const o of hinder) {
      const Q = new Float32Array(o.p.length); for (let i = 0; i < Q.length; i += 3) Q.set(till(o.p[i], o.p[i + 1], o.p[i + 2]), i)
      for (let t = 0; t < o.ix.length; t += 3) {
        const [i, j, m] = [o.ix[t] * 3, o.ix[t + 1] * 3, o.ix[t + 2] * 3], yta = (Q[j] - Q[i]) * (Q[m + 1] - Q[i + 1]) - (Q[m] - Q[i]) * (Q[j + 1] - Q[i + 1])
        if (Math.abs(yta) < 1e-6) continue
        const x0 = Math.max(0, Math.ceil(Math.min(Q[i], Q[j], Q[m]))), x1 = Math.min(B - 1, Math.floor(Math.max(Q[i], Q[j], Q[m]))), y0 = Math.max(0, Math.ceil(Math.min(Q[i + 1], Q[j + 1], Q[m + 1]))), y1 = Math.min(B - 1, Math.floor(Math.max(Q[i + 1], Q[j + 1], Q[m + 1])))
        for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
          const a = ((px - Q[i]) * (Q[m + 1] - Q[i + 1]) - (Q[m] - Q[i]) * (py - Q[i + 1])) / yta, b = ((Q[j] - Q[i]) * (py - Q[i + 1]) - (px - Q[i]) * (Q[j + 1] - Q[i + 1])) / yta
          if (a < 0 || b < 0 || a + b > 1) continue
          const z = Q[i + 2] + a * (Q[j + 2] - Q[i + 2]) + b * (Q[m + 2] - Q[i + 2]); if (z > djup[py * B + px]) djup[py * B + px] = z
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const c = lack.n[i * 3] * d[0] + lack.n[i * 3 + 1] * d[1] + lack.n[i * 3 + 2] * d[2]; if (c < 0.05) continue
      const [x, y, z] = till(lack.p[i * 3] + lack.n[i * 3] * 0.007, lack.p[i * 3 + 1] + lack.n[i * 3 + 1] * 0.007, lack.p[i * 3 + 2] + lack.n[i * 3 + 2] * 0.007), px = Math.round(x), py = Math.round(y)
      av[i] += c * vikt; if (px < 0 || py < 0 || px >= B || py >= B || djup[py * B + px] < z + 0.006) ser[i] += c * vikt
    }
  }
  return Array.from({ length: n }, (_, i) => (av[i] ? ser[i] / av[i] : 1))
}

let W = null, karta = null // fronten flyttas likadant i båda nivåerna, uträknat på den höga
const filer = ['hog', 'lag'].map((niva) => { const fil = `${mapp}model3_${niva}.glb`; return { niva, fil, ...las(fil) } }), klara = filer.filter((f) => f.j.asset.extras?.klar)
if (klara.length === 1) throw new Error(`bara model3_${klara[0].niva}.glb är klar. Båda måste vara orörda när fronten räknas ut: hämta tillbaka dem med git show c7a1edf:<fil>`)
if (klara.length) console.log('model3: redan klar')
for (const { niva, fil, j, nat } of klara.length ? [] : filer) {
  console.log(`model3_${niva}`)
  falgar(nat.detalj); skydd(nat.detalj)
  karta ??= matHuv(nat); huv(nat, karta)
  for (const namn of ['lack', 'detalj', 'sno']) veck(nat[namn])
  W ??= boj(nat, karta); front(nat, W, niva === 'hog')
  const ao = skymning(nat.lack, [nat.lack, nat.detalj])
  nat.lack.c = ao.flatMap((v) => [Math.round(v * 255), 255, 255, 255])
  console.log('  plåten ser i medeltal', (ao.reduce((s, v) => s + v, 0) / ao.length).toFixed(2), 'av omgivningen')
  skriv(fil, j, nat)
}
