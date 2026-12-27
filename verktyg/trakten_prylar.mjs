/**
 * Gör data/trakten-prylar.json: träden, häckarna och allt annat längs vägarna utanför gatan.
 *
 *   node verktyg/trakten_prylar.mjs
 *
 * Underlaget är avläst i ägarens foton och står i data/matning/trakten-prylar-matt.json: rätta där. Här flyttas eller tas det bort som skulle stå på
 * banan (data/banor/stora.json), skogspartierna fylls med stammar och allt får ett kort format.
 * Höjder står inte i datan: de ges av marken när trakten byggs.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const rot = new URL('..', import.meta.url).pathname
const las = (f) => JSON.parse(readFileSync(f, 'utf8'))
const { omgivning: O, soder: S } = las(`${rot}data/matning/trakten-prylar-matt.json`), karta = las(`${rot}data/karta.json`), rand = las(`${rot}src/varld/gata/vaxter/skogsrand.json`), gata = las(`${rot}data/gata.json`)
const BANA = las(`${rot}data/banor/stora.json`).linje

const r1 = (v) => Math.round(v * 10) / 10
const slump = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const tillStracka = (a, b, x, z) => { const ux = b[0] - a[0], uz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1))); return { t, px: a[0] + ux * t, pz: a[1] + uz * t, d: Math.hypot(a[0] + ux * t - x, a[1] + uz * t - z) } }
/** Meter till körytans kant (negativt på banan) och närmaste punkt på mittlinjen. */
function tillBanan(x, z) {
  let bast = { kant: 1e9 }
  for (let i = 0; i < BANA.length; i++) {
    const a = BANA[i], b = BANA[(i + 1) % BANA.length]
    if (Math.abs(a[0] - x) > 60 || Math.abs(a[1] - z) > 60) continue
    const q = tillStracka(a, b, x, z), halv = a[2] + (b[2] - a[2]) * q.t, kant = q.d - halv
    if (kant < bast.kant) bast = { kant, d: q.d, halv, px: q.px, pz: q.pz, nx: b[1] - a[1], nz: a[0] - b[0] }
  }
  return bast
}
const HALV = { tertiary: 4.3, unclassified: 3, residential: 2.7, service: 2, cycleway: 1.5, path: 1.2, footway: 1.2, pedestrian: 1.5 }
const VAGAR = karta.vagar.filter((v) => HALV[v.slag]).map((v) => ({ linje: v.linje, halv: v.namn === 'Kungsgårdsvägen' ? 4.7 : HALV[v.slag] }))
// Stigarna som är uppmätta men inte finns i kartan, eller ligger fel där (trakten/vagar.ts och gata/tunnel.ts)
VAGAR.push({ linje: [[-143.6, 302.4], [-138, 304.5], [-130.6, 307.2]], halv: 1.5 }, { linje: [[-123.07, 245.47], [-118.5, 247.7], [-113, 251.5], [-109.5, 254.1]], halv: 1.3 }, { linje: [[-168, 226], [-158, 232], [-148, 239.3], [-142.53, 241.93]], halv: 1.3 })
/** Närmaste väg: meter till asfaltens kant och riktningen dit. */
function tillVag(x, z) {
  let bast = { kant: 1e9, n: [0, 1] }
  for (const v of VAGAR) for (let i = 1; i < v.linje.length; i++) { const q = tillStracka(v.linje[i - 1], v.linje[i], x, z), kant = q.d - v.halv; if (kant < bast.kant) bast = { kant, halv: v.halv, px: q.px, pz: q.pz, n: q.d > 0.05 ? [(q.px - x) / q.d, (q.pz - z) / q.d] : [0, 1] } }
  return bast
}
const inuti = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c }
const HUS = [...karta.byggnader.map((b) => b.kontur), ...S.hus.map((h) => h.kontur).filter(Boolean)]
const iHus = (x, z, m = 1) => HUS.some((p) => Math.abs(p[0][0] - x) < 90 && [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]].some(([a, b]) => inuti(p, x + a, z + b)))

/** Så nära körytans kant får ingenting stå. */
const FRITT = 1.6
const flyttat = [], borta = []
/** Flyttar rakt ut från banan tills det är fritt. Null om det inte går med högst `mest` meter. */
function fritt(namn, x, z, r = 0.1, mest = 3, krav = FRITT) {
  let [a, b] = [x, z]
  for (let varv = 0; varv < 6; varv++) {
    const q = tillBanan(a, b)
    if (q.kant >= krav + r - 0.001) break
    let dx = a - q.px, dz = b - q.pz, l = Math.hypot(dx, dz)
    if (l < 0.05) { dx = q.nx; dz = q.nz; l = Math.hypot(dx, dz) }
    const ut = q.halv + krav + r + 0.02
    a = q.px + (dx / l) * ut; b = q.pz + (dz / l) * ut
  }
  const hur = Math.hypot(a - x, b - z)
  if (hur > mest || tillBanan(a, b).kant < krav + r - 0.05) { borta.push(`${namn} (${x}, ${z})`); return null }
  if (hur > 0.05) flyttat.push(`${namn} ${hur.toFixed(1)} m`)
  return [r1(a), r1(b)]
}
/** Det som avlästs mitt på en asfaltväg är fel i avläsningen eller kartan: ut till kanten. */
function avVagen(x, z, m = 0.3) {
  const v = tillVag(x, z)
  if (v.kant >= m) return [x, z]
  return [r1(v.px - v.n[0] * (v.halv + m)), r1(v.pz - v.n[1] * (v.halv + m))]
}
// Husen runt om som de byggs (data/trakten-hus.json), och infarterna framför garagen
const lada = (h, [x0, x1, z0, z1]) => { const [ox, oz, ax, az] = h.ram; return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([X, Z]) => [ox + X * az + Z * ax, oz - X * ax + Z * az]) }
const BYGGT = las(`${rot}data/trakten-hus.json`).hus, VAGGAR = BYGGT.flatMap((h) => h.delar.map((d) => lada(h, d.r))), INFART = BYGGT.filter((h) => /carport|garage/i.test(h.typ)).flatMap((h) => h.delar.map(({ r: [x0, x1, , z1] }) => lada(h, [x0, x1, z1, z1 + 9])))
const tillLador = (l, x, z) => Math.min(99, ...l.filter((p) => Math.hypot(p[0][0] - x, p[0][1] - z) < 40).map((p) => (inuti(p, x, z) ? 0 : Math.min(...p.map((a, i) => tillStracka(a, p[(i + 1) % 4], x, z).d)))))
/** Ett träd som fått kronan i en husvägg flyttas längs vägen, till luckan mellan husen. */
function franHus(namn, [x, z], r) {
  if (tillLador(VAGGAR, x, z) > r) return [x, z]
  const q = tillBanan(x, z), l = Math.hypot(q.nx, q.nz)
  for (let i = 1; i <= 14; i++) for (const t of [i / 2, -i / 2]) {
    const p = [r1(x - (q.nz / l) * t), r1(z + (q.nx / l) * t)]
    if (tillLador(VAGGAR, ...p) > r + 0.4 && tillLador(INFART, ...p) > 0.8 && tillBanan(...p).kant > FRITT - 0.1) { flyttat.push(`${namn} ${Math.abs(t)} m längs vägen, från husväggen`); return p }
  }
  console.log(`${namn} (${x}, ${z}) står kvar vid en husvägg`)
  return [x, z]
}
const motVag = (x, z) => { const q = tillBanan(x, z), v = tillVag(x, z); if (q.d < v.kant + (v.halv ?? 0) + 1) return [r2((q.px - x) / q.d), r2((q.pz - z) / q.d)]; return v.n.map(r2) }
const r2 = (v) => Math.round(v * 100) / 100 || 0

/** Det här verktyget ser bara kartans vägar. Där marken ritar bredare asfalt (korsningar, refuger) är stället avläst i den ritade marken: lyktor och tre träd flyttas, två tallar tas bort. */
const UR_ASFALTEN = { t28: [-22, -197.6], t29: [-32.6, -195.6], l26: [-69.1, -197.5], l50: [-159, -169.9], l64: [-170.8, 318.9], l73: [-85.2, 286.7], l82: [95.4, -68.6], t92: [-117.4, 250.4] }
const PA_ASFALT = [[-139.3, 302.5], [-136.6, 304.5]]
/** Lyktor vid cykelvägen bakom tomterna som i kartan står inne i häckarna. */
const UR_HACKEN = { l76: [4.94, 70.2], l77: [18.52, 47.12], l78: [31.92, 23.76], l81: [74.7, -52.3] }

// --- Träd ---
const SLAG = { lövträd: 0, ek: 0, 'al och björk': 1, björk: 1, tall: 2, gran: 3, barrträd: 3, tuja: 4 }
const trad = [], skog = []
/** Träden vid cykelvägen i nordöst, som avlästes på fel sida om den: de står öster om. */
const OSTER = ['t110', 't111', 't112', 't113', 't114', 't115']
const osterom = (x, z) => { const q = tillBanan(x, z), l = Math.hypot(q.nx, q.nz) * Math.sign(q.nx || 1), ut = Math.max(q.d, 0.5); return q.d > 0.3 && (x - q.px) * (q.nx / l) + (z - q.pz) * (q.nz / l) > 0 ? [x, z] : [r1(q.px + (q.nx / l) * ut), r1(q.pz + (q.nz / l) * ut)] }
for (const t of O.trad) {
  if (t.finns_redan || t.id === 't30' || t.id === 't8') continue // t30 är det unga trädet mitt i hopplinjen, t8 tallen som redan står i data/gata.json
  const [a, b] = OSTER.includes(t.id) ? osterom(t.x, t.z) : avVagen(t.x, t.z, 0.4), p = fritt(`träd ${t.id}`, a, b, 0.15, OSTER.includes(t.id) ? 6 : 2.5)
  if (p) trad.push([...(UR_ASFALTEN[t.id] ?? franHus(`träd ${t.id}`, p, t.kronradie)), t.kronradie, t.hojd, SLAG[t.slag] ?? 0])
}
for (const q of S.trad) {
  for (const p of q.punkter ?? (q.punkt ? [q.punkt] : [])) {
    const liten = q.slag.startsWith('liten'), f = fritt(q.slag, ...p)
    if (f && !trad.some((t) => Math.hypot(t[0] - f[0], t[1] - f[1]) < 2)) trad.push([...f, liten ? 1.3 : 1.2, liten ? 4 : 3.5, liten ? 2 : 0])
  }
}
/** Skogspartierna: stammar i ett skevt rutnät. Nära banan blir de riktiga träd, längre in bara kort. */
const NARA_SKOG = 14
for (const [k, s] of O.skog.entries()) {
  const r = slump(900 + k), xs = s.poly.map((p) => p[0]), zs = s.poly.map((p) => p[1]), a = s.stamavstand_m
  const slag = Object.entries(s.slag)
  for (let x = Math.min(...xs); x < Math.max(...xs); x += a) for (let z = Math.min(...zs); z < Math.max(...zs); z += a) {
    const X = r1(x + r() * a * 0.8), Z = r1(z + r() * a * 0.8), H = r1(s.hojd[0] + (s.hojd[1] - s.hojd[0]) * r()), v = r()
    let q = v, namn = slag[0][0]
    for (const [n, andel] of slag) { namn = n; if ((q -= andel) <= 0) break }
    if (!inuti(s.poly, X, Z) || tillVag(X, Z).kant < 1.5 || tillBanan(X, Z).kant < 2.4 || iHus(X, Z, 2)) continue
    if (rand.some((e) => Math.hypot(e[1] - X, e[2] - Z) < 3) || trad.some((t) => Math.hypot(t[0] - X, t[1] - Z) < 3) || gata.gemensamt.trad.some((t) => Math.hypot(t.x - X, t.z - Z) < 4)) continue
    const busk = namn === 'buskar', h = busk ? r1(2 + 2 * r()) : H, sl = busk ? 0 : SLAG[namn] ?? 0
    if (tillBanan(X, Z).kant < NARA_SKOG && !busk) trad.push([X, Z, r1(h * (sl === 2 ? 0.2 : 0.24)), h, sl])
    else skog.push([X, Z, h, sl])
  }
}

for (let i = trad.length - 1; i >= 0; i--) if (PA_ASFALT.some(([x, z]) => Math.hypot(trad[i][0] - x, trad[i][1] - z) < 0.2)) trad.splice(i, 1)

// --- Häckar och räcken: kapas där de skulle gå in på banan ---
function kapa(linje, krav, hal = []) {
  const bitar = []
  let bit = []
  const slut = () => { if (bit.length > 1) bitar.push(bit); bit = [] }
  for (let i = 1; i < linje.length; i++) {
    const a = linje[i - 1], b = linje[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5)
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n, horn = k === 0 || k === n
      if (tillBanan(x, z).kant < krav || hal.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1)) { slut(); continue }
      // Bara hörnen och bitarnas ändar sparas
      const sista = bit.at(-1), p = [r1(x), r1(z)]
      if (sista?.tills) bit.pop()
      bit.push(!bit.length || horn ? p : Object.assign(p, { tills: true }))
    }
  }
  slut()
  return bitar.map((l) => l.map(([x, z]) => [x, z])).filter((l) => l.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0) > 1.2)
}
const hackar = [], racken = [], buskar = []
for (const h of O.hackar) {
  if (h.id === 'h1' || h.id === 'h2' || h.id === 'h19') continue // tomthäckarna som redan står i data/gata.json
  const s = h.id === 'h16' || h.id === 'h17' ? 'sly' : h.vintergron ? 'gron' : /mörkröd|vinröd/.test(h.slag) ? 'rod' : /brun/.test(h.slag) ? 'brun' : 'lov'
  if (s === 'sly') { const [a, b] = h.linje; for (let x = a[0]; x <= b[0]; x += 1.8) buskar.push([r1(x), r1(a[1] + Math.sin(x * 2.3)), 1.5, h.hojd]); continue }
  // Två häckar som står nära på riktigt: h11 slutar tidigare än avläst, h21 har foten på z -74 (avläst -73, men så långt går den ritade asfalten). De får gå ända till körytans kant
  const linje = h.id === 'h11' ? [...h.linje.slice(0, -1), [-49.4, -235.2]] : h.id === 'h21' ? h.linje.map(([x]) => [x, -74 - h.bredd / 2]) : h.linje
  for (const l of kapa(linje, (h.id === 'h11' || h.id === 'h21' ? 0 : FRITT) + h.bredd / 2)) hackar.push({ l, h: h.hojd, b: h.bredd, s })
}
// De två stora runda i norra rondellen är på fotona låga träd med kort stam och kupolformad krona
for (const b of O.buskar) if (b.hojd >= 5) trad.push([b.x, b.z, b.radie, b.hojd, 0])
else { const p = fritt(`buske ${b.id}`, b.x, b.z, b.radie * 0.5); if (p) buskar.push([...p, b.radie, b.hojd]) }
// Planken och vägräckena vid de två tunnlarna (r1 till r3, r12, r13) hör till dem: RACKEN i gata/tunnel.ts
const RACKE = { r4: 'ror', r5: 'vitt', r6: 'mur', r7: 'mur', r8: 'mur', r9: 'mur', r10: 'mur', r11: 'mur', r14: 'tra', r15: 'svart', r16: 'ror' }
for (const q of O.staket_och_racken) if (RACKE[q.id]) // Räcket r4 har en öppning där stigen går igenom
for (const l of kapa(q.linje, FRITT, q.id === 'r4' ? [[-165, -159, -203.5, -198]] : [])) racken.push({ l, h: q.hojd, s: RACKE[q.id] })

// --- Lyktor ---
const LYKTA = (s) => (/gatlykta/.test(s) ? 1 : /hög|med arm/.test(s) ? 2 : /cykel/.test(s) ? 3 : /^vägbelysning$/.test(s) ? 2 : 0)
const lyktor = []
for (const l of O.lyktstolpar) {
  if (l.finns_redan || gata.gemensamt.lyktstolpar.some((p) => Math.hypot(p[0] - l.x, p[1] - l.z) < 3)) continue
  // Lyktorna längs cykelvägen bakom tomterna står verkligen så här nära: de flyttas inte, bara ut ur häckarna, till kanten mellan häcken och asfalten
  const [a, b] = avVagen(l.x, l.z), p = UR_ASFALTEN[l.id] ?? UR_HACKEN[l.id] ?? (/^l(70|7[4-9]|80)$/.test(l.id) ? [r1(l.x), r1(l.z)] : fritt(`lykta ${l.id}`, a, b, 0.12, 4))
  if (p) lyktor.push([...p, l.hojd, LYKTA(l.slag), ...motVag(...p)])
}

// --- Mittrefugens låga stolpar. De står på refugen mitt i vägen, så här räcker det att de inte är på körytan ---
const stolpar = []
{
  const L = S.vag.mittrefug.linje, { avstand, z_fran, z_till, hojd } = S.vag.mittrefug.stolpar
  let kvar = 0
  for (let i = 1; i < L.length; i++) {
    const a = L[i - 1], b = L[i], l = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (; kvar < l; kvar += avstand) { const x = r1(a[0] + ((b[0] - a[0]) * kvar) / l), z = r1(a[1] + ((b[1] - a[1]) * kvar) / l); if (z >= z_fran && z <= z_till && tillBanan(x, z).kant > 0.35) stolpar.push([x, z, hojd]) }
    kvar -= l
  }
}

const stenar = []
for (const s of O.stenar) {
  if (s.bredd > 5) { const r = slump(13); for (let i = 0; i < 9; i++) stenar.push([r1(s.x + (r() - 0.5) * 8), r1(s.z + (r() - 0.5) * 8), r1(0.7 + r()), r1(0.6 + r())]); continue }
  const p = fritt(`sten ${s.id}`, s.x, s.z, s.bredd / 2)
  if (p) stenar.push([...p, r1(s.bredd / 2), s.hojd])
}

// --- Skyltar: slaget, läget och framsidans riktning, mot den som kommer körande ---
const SKYLT = { k1: 'rondell', k2: '30', k3: '30', k5: 'cykel', k6: 'cykel', k7: 'pil', k8: 'pil', k9: 'pil', k10: 'vajning', k11: 'riktning', k12: 'vagvisare', k13: '30', k14: 'tavla', k15: 'pil', k16: 'cykel' } // k4 och k17 är blå skyltar som ingen vet vad de visar: de ritas inte
const skyltar = []
/** k1 avlästes nere vid stigen, men i fotot från tunneln står den uppe vid vägen: väjningsplikt och rondell, på höger sida före korsningen. En likadan står i norra benet. */
const RATTPLATS = { k1: [-122.5, -148.2] }
O.skyltar.push({ id: 'k1n', x: -165.4, z: -181.5 }); SKYLT.k1n = 'rondell'
/** Framsidan där den inte är längs banan: i Sverige står skylten till höger och vänds mot den som kommer. */
const FRAM = { k1: [0.99, 0.12], k1n: [0.05, -1], k6: [0.6, 0.8], k7: [0.99, 0.12], k9: [0.1, -0.99], k11: [-1, 0.05], k13: [-0.28, -0.96], k15: [0.39, -0.92] }
/** Framsidan längs banan, åt det håll den går. */
function mot(x, z) { const q = tillBanan(x, z); if (q.kant < 12) { const l = Math.hypot(q.nx, q.nz); return [r2(q.nz / l), r2(-q.nx / l)].map((v) => r2(-v)) } const n = tillVag(x, z).n; return [r2(n[1]), r2(-n[0])] }
for (const k of O.skyltar) {
  const p = SKYLT[k.id] && fritt(`skylt ${k.id}`, ...(RATTPLATS[k.id] ?? [k.x, k.z]), 0.3, 4.5)
  if (p) skyltar.push([...p, SKYLT[k.id], ...(FRAM[k.id] ?? mot(...p))])
}
// Tavlan vid hållplatsen vänder framsidan norrut, mot den som kommer på den sidan av vägen
skyltar.find((s) => s[2] === 'tavla').splice(3, 2, 0.36, -0.93)
// Övergångsställenas skyltar vid rondellens ben och vid z 300: en på var sida, till höger för den som kommer. Lägena är valda i den ritade marken, i gräset bredvid cykelvägarna
const OVERGANGAR = {
  N: [[-182.5, 365.7, 0.38, -0.93], [-168.7, 368.2, -0.38, 0.93]], V: [[-210.3, 374.6, 0.91, 0.41], [-213.4, 388.5, -0.91, -0.41]],
  S: [[-200.8, 414.6, 0.34, -0.94], [-187.9, 420.6, -0.34, 0.94]], O: [[-155.3, 392.2, 1, 0.04], [-158, 406.5, -1, -0.04]], z300: [[-154.8, 297.8, 0.34, -0.94], [-143.9, 299.7, -0.34, 0.94]]
}
for (const [namn, l] of Object.entries(OVERGANGAR)) for (const [x, z, nx, nz] of l) { const p = fritt(`övergång ${namn}`, x, z, 0.3, 4); if (p) skyltar.push([...p, 'overgang', nx, nz]) }

// --- Hållplatsernas kurer, cykelställ och annat ---
const annat = []
const lagg = (slag, x, z, v, namn = slag, r = 0.6, mest = 4) => { const p = fritt(namn, x, z, r, mest); if (p) annat.push([slag, ...p, r2(v)]) }
const vinkel = (x, z) => { const n = motVag(x, z); return Math.atan2(n[1], n[0]) }
{
  const H = S.vag.hallplatser
  // Kurerna öppnar sig mot vägen
  const mittlinje = S.vag.mittrefug.linje, motMitten = (x, z) => { let b = mittlinje[0]; for (const p of mittlinje) if (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(b[0] - x, b[1] - z)) b = p; return Math.atan2(b[1] - z, b[0] - x) }
  H.vast.kurer.forEach(([x, z], i) => lagg(i ? 'kur' : 'storkur', x, z, motMitten(x, z), 'kur', i ? 1.3 : 2))
  for (const [x, z] of H.ost.kurer) lagg('kur', x, z, motMitten(x, z), 'kur', 1.3)
  for (const [x, z] of H.vast.cykelstall) lagg('cykelstall', x, z, motMitten(x, z), 'cykelställ', 1)
}
const FOREMAL = { f1: 'mal', f2: 'mal', f3: 'pingis', f4: 'sittplats', f5: 'bank', f6: 'brevlador', f7: 'brevlador', f8: 'elskap', f9: 'cykelstall', f10: 'cykelstall', f11: 'papperskorg', f12: 'bod', f13: 'stam' }
for (const f of O.foremal) if (FOREMAL[f.id]) lagg(FOREMAL[f.id], f.x, f.z, f.vetter === 'söder' ? Math.PI / 2 : f.vetter === 'norr' ? -Math.PI / 2 : vinkel(f.x, f.z), `föremål ${f.id}`, f.id === 'f12' ? 1.2 : 0.4)

const ut = { _om: 'Träden, häckarna och allt längs vägarna utanför gatan. Gjord av verktyg/trakten_prylar.mjs: ändra inte för hand. trad = [x, z, kronradie, höjd, slag (0 löv, 1 björk, 2 tall, 3 gran, 4 tuja)], skog = [x, z, höjd, slag], lyktor = [x, z, höjd, slag (0 park, 1 gata, 2 väg, 3 cykelväg), riktningen mot vägen], buskar och stenar = [x, z, radie, höjd], skyltar = [x, z, slag, framsidans riktning], annat = [slag, x, z, vinkeln från x mot z].', trad, skog, hackar, buskar, racken, lyktor, stolpar, stenar, skyltar, annat }
const rader = Object.entries(ut).map(([k, v]) => `${JSON.stringify(k)}: ${Array.isArray(v) ? `[\n${v.map((e) => JSON.stringify(e)).join(',\n')}\n]` : JSON.stringify(v)}`)
writeFileSync(`${rot}data/trakten-prylar.json`, `{\n${rader.join(',\n')}\n}\n`)
console.log(Object.entries(ut).slice(1).map(([k, v]) => `${k} ${v.length}`).join(', '))
console.log(`flyttat ${flyttat.length}: ${flyttat.join('; ')}\nborta ${borta.length}: ${borta.join('; ')}`)
