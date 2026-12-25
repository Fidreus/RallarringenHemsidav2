// Provar löven på nr 7 utan webbläsare: en påhittad lövblås går i rader över uppfarten, gräset och taket i fem låtsasminuter per bildtakt.
//   node verktyg/lovprov.mjs [antal löv] [minuter] [bildtakter, t.ex. 24,30,60,0] [frö]     0 = ojämn takt, som en dator med mycket att göra
// Kontrollerar att inget löv hamnar under mark eller tak, i väggar eller häckar, svävar stilla eller far iväg, att uppfarten blir ren, att löven på taket kommer ner och att nya kommer.
// Sist provas löven mot regins riktige man (regi.blas i liv/regi.ts), drygt två varv: då ska det yra om honom överallt, även andra varvet. LOV_REGI=sekunder, 0 hoppar över det.
// Utan antal provas så många som hög har (LOV.hog i liv/lov/sim.ts), och då ska det i snitt gå på under 0,3 ms per bild. Allt tar några minuter.
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..'), MINUTER = Number(process.argv[3] ?? 5), TAKTER = (process.argv[4] ?? '24,30,60,0').split(',').map(Number), FRO = Number(process.argv[5] ?? 7)
// Egen cache: annars rensas den för en utvecklingsserver som är igång
const server = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: `${rot}/node_modules/.vite-lovprov` })
globalThis.self ??= globalThis; globalThis.window ??= globalThis
const las = (f) => server.ssrLoadModule(`/src/varld/${f}`)
const { Lov, LOV } = await las('liv/lov/sim.ts'), { munstycke } = await las('liv/blas.ts'), { husram, husut } = await las('liv/vagar.ts'), { hojd } = await las('gata/hojd.ts'), { vaggarOchStolpar } = await las('gata/vaggar.ts'), F = await las('gata/husA/form.ts'), { slump } = await las('slump.ts'), { TOMTER, GEMENSAMT } = await las('gata/data.ts')
const ANTAL = Number(process.argv[2]) || LOV.hog
const H = husram(7), ute = husut(7), [ox, oz] = H(0, 0), [ax, az] = H(1, 0), ex = [ax - ox, az - oz], iRam = (x, z) => [(x - ox) * ex[0] + (z - oz) * ex[1], (z - oz) * ex[0] - (x - ox) * ex[1]]

// --- Facit, räknat för sig ur husets mått: löven får inte rätta sig själva ---
const f = F.formerna().find((q) => q.nr === 7), N = f.h.niva, { TAN, UT, H: FOT, DJ, B, Q } = F, uter = f.T.find((t) => t.slag === 'uterum'), forr = f.T.find((t) => t.slag === 'förråd')
const sadel = (t, u, k) => t.fot + ((t.nock - t.fot) / (k === 0 ? t.mitt - t.a : t.b - t.mitt)) * (k === 0 ? u - t.a : t.b - u), tak2 = (t, u) => Math.min(sadel(t, u, 0), sadel(t, u, 1))
const TAK = [
  { namn: 'huvudtaket', i: (X, Z) => X > -Q && X < B + Q && Z > -DJ - UT && Z < UT, h: (X, Z) => F.takhojd(Z) },
  { namn: 'frontespisen', i: (X, Z) => X > f.F.x0 && X < f.F.x1 && Z > f.F.z0 && Z < f.F.z1, h: (X) => tak2({ ...f.F, a: f.F.x0, b: f.F.x1 }, X) },
  { namn: 'garaget', i: (X, Z) => X > f.G.x0 && X < f.G.x1 && Z > f.G.z0 && Z < f.G.z1, h: (X, Z) => tak2({ ...f.G, a: f.G.z0, b: f.G.z1 }, Z) },
  { namn: 'uterummet', i: (X, Z) => X > uter.x0 && X < uter.x1 && Z > uter.z0 && Z < uter.z1, h: (X, Z) => tak2({ fot: uter.yn, nock: uter.nock, mitt: (uter.z0 + uter.z1) / 2, a: uter.z0, b: uter.z1 }, Z) },
  { namn: 'förrådet', i: (X, Z) => X > forr.x0 && X < forr.x1 && Z > forr.z0 && Z < forr.z1, h: (X, Z) => forr.yf + ((forr.yn + 0.05 - forr.yf) * (Z - forr.z0)) / (forr.z1 - forr.z0) }
]
const { vaggar, husytor } = vaggarOchStolpar('dag'), inne = (p, x, z) => { let i = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > z !== p[b][1] > z && x < ((p[b][0] - p[a][0]) * (z - p[a][1])) / (p[b][1] - p[a][1]) + p[a][0]) i = !i; return i }
// Rummen på 7 som de byggs i husA/bygg.ts, innanför väggarna: takfoten når utanför. Grannarnas hus ur kartan
const RUM = [[0, B, -DJ, 0], [0, f.U.b, 0, f.U.d], [f.G.xv, 0, f.G.zb, f.G.zf], [uter.x0, uter.x1 - 0.4, uter.z0 + 0.35, uter.z1 - 0.35], [forr.x0 + 0.2, forr.x1 - 0.15, forr.z0 + 0.25, -DJ]], rum = husytor.map((p) => p.map(([x, z]) => iRam(x, z))).filter((p) => p.some(([X, Z]) => X > -16 && X < 27 && Z > -24 && Z < 16) && !p.every(([X, Z]) => X > -4 && X < 14.5 && Z > -13 && Z < 3))
const iHus = (X, Z) => RUM.some(([a, b, c, d]) => X > a + 0.01 && X < b - 0.01 && Z > c + 0.01 && Z < d - 0.01) || rum.some((r) => inne(r, X, Z) && inne(r, X + 0.02, Z + 0.02) && inne(r, X - 0.02, Z - 0.02))
const nara16 = ([X, Z]) => X > -16 && X < 27 && Z > -24 && Z < 16, hackar = [...TOMTER.flatMap((t) => t.hackar), ...GEMENSAMT.hackar].flatMap((h) => h.linje.slice(1).map((q, i) => ({ a: iRam(...h.linje[i]), b: iRam(...q), t: Math.max(0.55, h.bredd ?? 1.2) / 2, h: h.hojd }))).filter((h) => nara16(h.a) || nara16(h.b)), iHack = (X, Z, m, over = 0) => hackar.some(({ a, b, t, h }) => { const ex = b[0] - a[0], ez = b[1] - a[1], u = ((X - a[0]) * ex + (Z - a[1]) * ez) / (ex * ex + ez * ez); return over < h + 0.12 && u > (m < 0 ? -0.05 : 0) && u < (m < 0 ? 1.05 : 1) && Math.hypot(X - a[0] - ex * u, Z - a[1] - ez * u) < t - m })
const stenar = stolpar7()
function stolpar7() { return vaggarOchStolpar('dag').stolpar.map((s) => [...iRam(s.x, s.z), s.r]).filter(nara16) }
const bod = [8.83, 12, -14, -12]
/** Vad ligger under punkten? Meter ner till närmaste tak eller mark, och vad det är. Taken får ha pannornas vågor och rännor en bit ner. */
function under(X, Z, y, g) {
  let d = y - g, vad = 'marken'
  for (const t of TAK) if (t.i(X, Z)) { const e = y - N - t.h(X, Z); if (e > -0.12 && e < d) { d = e; vad = t.namn } }
  return [d, vad]
}
const paTaket = (X, Z, y) => TAK.some((t) => t.i(X, Z) && y - N > t.h(X, Z) - 0.12)

// --- Han som blåser ---
const lagg = [], gang = (vad, X0, Z0, X1, Z1, v, svep = 0.75) => lagg.push({ vad, X0, Z0, X1, Z1, v, svep, t: Math.hypot(X1 - X0, Z1 - Z0) / v })
// Först längs porten: raderna ut mot gatan börjar en bit därifrån, och det som ligger närmast väggen når de aldrig
gang('uppfarten', -0.5, 0.75, -4.6, 0.75, 1.3, 0.35)
for (let varv = 0; varv < 2; varv++) for (let X = -5.4; X <= -0.6; X += 1.05) gang('uppfarten', X, 0.2, X, 5.6, 1.3, 0.55)
for (const Z of [-4.3, -6.1]) for (let X = 0.4; X <= 10; X += 1.2) gang('taket', X, Z, X, Z < -5.2 ? -10.4 : -0.4, 1.1, 0.5)
for (let X = -3.2; X <= -1; X += 1.1) { gang('taket', X, -4.6, X, -0.4, 1.1, 0.5); gang('taket', X, -5.3, X, -9.6, 1.1, 0.5) }
for (let Z = -1.4; Z <= 2.8; Z += 1.1) { gang('taket', 3.4, Z, 6.6, Z, 1.1, 0.5); gang('taket', 2.9, Z, -0.3, Z, 1.1, 0.5) }
for (let Z = -14.2; Z <= -11; Z += 1.1) gang('baksidan', -4.5, Z, 16.5, Z, 1.5)
for (let X = 15; X <= 18.4; X += 1) gang('gräsmattan', X, -12, X, 2, 1.5)
for (let Z = 0.7; Z <= 4.2; Z += 1) gang('framsidan', 5.2, Z, 16, Z, 1.4)
const VARV = lagg.reduce((s, q) => s + q.t + 0.8, 0)
const lokal = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 }, blas = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, styrka: 0 }
/** Blåsen t sekunder in: går fram längs raden och sveper. Mellan raderna är den av. */
function han(t) {
  let s = t % VARV, q = lagg[0]
  for (q of lagg) { if (s < q.t + 0.8) break; s -= q.t + 0.8 }
  const u = Math.min(1, s / q.t), X = q.X0 + (q.X1 - q.X0) * u, Z = q.Z0 + (q.Z1 - q.Z0) * u, yaw = ute + Math.atan2(q.X1 - q.X0, q.Z1 - q.Z0), [x, z] = H(X, Z)
  let y = hojd(x, z), lx = 0, lz = 0
  if (q.vad === 'taket') {
    let topp = -9, t0 = null; for (const k of TAK) if (k.i(X, Z) && k.h(X, Z) > topp) { topp = k.h(X, Z); t0 = k }
    y = N + topp
    const e = 0.05, fX = (t0.h(X - e, Z) - t0.h(X + e, Z)) / (2 * e), fZ = (t0.h(X, Z - e) - t0.h(X, Z + e)) / (2 * e), gir = ute + Math.atan2(fX, fZ), l = Math.hypot(fX, fZ); lx = l * Math.sin(gir - yaw); lz = l * Math.cos(gir - yaw)
  }
  munstycke(Math.sin(t * 5.2) * q.svep, lx, lz, lokal)
  const S = Math.sin(yaw), C = Math.cos(yaw)
  Object.assign(blas, { x: x + lokal.x * C + lokal.z * S, y: y + lokal.y, z: z - lokal.x * S + lokal.z * C, dx: lokal.dx * C + lokal.dz * S, dy: lokal.dy, dz: -lokal.dx * S + lokal.dz * C, styrka: s < q.t ? 1 : 0 })
  return q.vad
}

let antalFel = 0
/** Kör simuleringen och kontrollerar varje löv. styr(t, dt) ställer blåsen och svarar med var han är. */
function prova(namn, sekunder, takt, styr) {
  const S = new Lov(ANTAL, FRO), D = S.data, fel = new Map(), felet = (slag, text) => { const q = fel.get(slag) ?? fel.set(slag, { n: 0, ex: [] }).get(slag); q.n++; if (q.ex.length < 3) q.ex.push(text) }, ryck = slump(977 + FRO)
  const forr = new Float32Array(ANTAL * 3), langd = new Float32Array(ANTAL), full = new Float32Array(ANTAL), still = new Float64Array(ANTAL), tider = [], uppfart = [], pa = { tak: 0, mark: 0 }, taken = new Uint8Array(ANTAL)
  let t = 0, bild = 0, nerifran = 0, nya = 0, borta = new Uint8Array(ANTAL), hogst = 0, bort = 0, flest = 0, tyst = 0, lagst = 9, snabbast = 0, vad = '', forrVad = '', fore = 0, rorSumma = 0, snitt = 0, djupast = 0
  const rakna = () => { let u = 0, k = 0, fri = 0; for (let i = 0; i < ANTAL; i++) { if (D[i * 8 + 3] < 0.02) continue; const [X, Z] = iRam(D[i * 8], D[i * 8 + 2]); if (X > -5.9 && X < -0.3 && Z > 0.3 && Z < 6 && D[i * 8 + 1] < 1) { u++; if (Z > 1.6) fri++ } if (paTaket(X, Z, D[i * 8 + 1])) k++ } return [u, k, fri] }
  const start = rakna(), hogen = () => { let n = 0, h = 0; for (let i = 0; i < ANTAL; i++) { const [X, Z] = iRam(D[i * 8], D[i * 8 + 2]); if (Math.hypot(X - 17.6, Z - 3.4) < 1.5 && S.under[i * 4] < 0.6) { n++; h = Math.max(h, S.under[i * 4]) } } return [n, h] }
  let hogMest = [0, 0]
  /** Hur många som yr i luften nära munstycket medan han blåser, per del av tomten och varv. */
  const yr = new Map(); let varv = 1, yrNu = null
  while (t < sekunder) {
    let dt = 1 / (takt || 60)
    if (!takt) { const u = ryck(); dt = u < 0.8 ? 1 / 60 : u < 0.93 ? 0.02 + ryck() * 0.05 : 0.07 + ryck() * 0.18 }
    t += dt; vad = styr(t, dt)
    // Hur mycket som ligger kvar på uppfarten när den har blåsts
    if (vad !== forrVad && vad === 'uppfarten' && forrVad) varv++
    yrNu = null; if (blas.styrka > 0.6 && vad) { const k = `${vad} ${varv}`; yrNu = yr.get(k) ?? yr.set(k, { n: 0, bilder: 0 }).get(k); yrNu.bilder++ }
    if (vad !== forrVad) { if (vad === 'uppfarten') fore = rakna(); else if (forrVad === 'uppfarten') { uppfart.push([fore[0], null, fore[2], null]); tyst = t + 1.5 } forrVad = vad }
    if (tyst && t > tyst) { tyst = 0; const u = uppfart[uppfart.length - 1], q = rakna(); u[1] = q[0]; u[3] = q[2] }
    const t0 = performance.now(), rorde = S.stega(dt, vad === null ? { ...blas, styrka: 0 } : blas), ms = performance.now() - t0
    if (blas.styrka > 0) tider.push(ms)
    flest = Math.max(flest, S.rorliga); rorSumma += S.rorliga; bild++
    for (let i = 0; i < ANTAL; i++) {
      const o = i * 8, x = D[o], y = D[o + 1], z = D[o + 2], s = D[o + 3], p = i * 3
      if (!Number.isFinite(x + y + z + s + D[o + 4] + D[o + 5] + D[o + 6] + D[o + 7])) { felet('NaN', `löv ${i} ${t.toFixed(1)} s`); continue }
      const flytt = Math.hypot(x - forr[p], y - forr[p + 1], z - forr[p + 2])
      if (flytt > 1e-5 && !rorde) felet('flyttat utan att säga till', `löv ${i}`)
      if (s <= 0.001) { borta[i] = 1; langd[i] = 0; still[i] = t; forr[p] = x; forr[p + 1] = y; forr[p + 2] = z; continue }
      const ny = borta[i] || (Math.min(langd[i], s) < full[i] * 0.6 && flytt > 0.5); langd[i] = s; full[i] = Math.max(full[i], s); // i en lång bild kan det hinna försvinna och komma ner som nytt
      if (ny) { nya++; borta[i] = 0; taken[i] = 0 }
      if (bild > 1 && !ny) { snabbast = Math.max(snabbast, flytt / dt); if (flytt > 24 * dt + 0.12) felet('hoppar', `löv ${i} ${flytt.toFixed(2)} m på ${(dt * 1000).toFixed(0)} ms, ${t.toFixed(1)} s, ram ${iRam(x, z).map((v) => v.toFixed(2))} y ${y.toFixed(2)} från ${iRam(forr[p], forr[p + 2]).map((v) => v.toFixed(2))} y ${forr[p + 1].toFixed(2)}`) }
      if (flytt > 1e-4) still[i] = t
      if (yrNu && still[i] === t && S.under[i * 4] > 0.2 && Math.hypot(x - blas.x, z - blas.z) < 5) yrNu.n++
      forr[p] = x; forr[p + 1] = y; forr[p + 2] = z
      const q = Math.abs(D[o + 4] ** 2 + D[o + 5] ** 2 + D[o + 6] ** 2 + D[o + 7] ** 2 - 1); if (q > 1e-3) felet('vridningen är ingen kvaternion', `löv ${i}`)
      if ((i + bild) % 4 && still[i] !== t) continue // de som ligger still kollas var fjärde bild
      const [X, Z] = iRam(x, z), g = hojd(x, z), [d, under_] = under(X, Z, y, g), var_ = `löv ${i} ram ${X.toFixed(2)},${Z.toFixed(2)} y ${y.toFixed(2)} vid ${t.toFixed(1)} s`
      djupast = Math.min(djupast, under_ === 'marken' ? d : d + 0.075)
      if (d < (under_ === 'marken' ? -0.02 : kanten(X, Z) ? -0.097 : -0.042)) felet('under ' + (under_ === 'marken' ? 'marken' : 'taket'), `${under_} ${d.toFixed(3)} ${var_}`) // pannans dalar går 22 mm under takets plan, hängrännan 75
      const uppe = under_ !== 'marken' || paTaket(X, Z, y)
      if (!uppe && y < g + 2 && iHus(X, Z)) felet('inne i ett hus', var_)
      if (y < g + 1.1 && iHack(X, Z, 0.06)) felet('i en häck', var_)
      const tomt = Math.hypot(Math.max(0, -6.3 - X, X - 20), Math.max(0, -16 - Z, Z - 6.3)); bort = Math.max(bort, tomt); if (tomt > 25) felet('för långt bort', var_)
      hogst = Math.max(hogst, y)
      if (t - still[i] > 0.6 && d > (under_ === 'marken' ? 0.09 : 0.05) && y > g + 0.09) {
        // Högre upp får det ligga i en hög, ovanpå en häck eller en mur, på boden, och på pannornas kullar
        const hog = under_ === 'marken' && d < 0.36 && S.under[i * 4] < 0.36 && d - 0.09 < grannar(X, Z, i) * 0.02, ovan = iHack(X, Z, -0.1, d), bd = X > bod[0] - 0.3 && X < bod[1] + 0.3 && Z > bod[2] - 0.3 && Z < bod[3] + 0.3, sten = d < 0.62 && stenar.some(([a, b, r]) => Math.hypot(X - a, Z - b) < r), mur = vaggar.some((v) => { if (v.slag !== 'mur') return false; const [a, b] = [iRam(...v.a), iRam(...v.b)], ex = b[0] - a[0], ez = b[1] - a[1], u = Math.min(1, Math.max(0, ((X - a[0]) * ex + (Z - a[1]) * ez) / (ex * ex + ez * ez))); return Math.hypot(X - a[0] - ex * u, Z - a[1] - ez * u) < 0.2 }) && d < 0.8
        const ranna = d < 0.055 + 0.04
        if (!(hog || ovan || bd || mur || sten || (under_ !== 'marken' && ranna) || nara(X, Z, y))) felet('svävar stilla', `${d.toFixed(2)} m över ${under_} ${var_}`)
      }
      // Räknar de som blåstes ner från taket
      if (uppe) taken[i] = 1; else if (taken[i] && y < g + 0.12) { taken[i] = 0; nerifran++ }
    }
    if (bild % 60 === 0) { const h = hogen(); if (h[0] > hogMest[0]) hogMest = h }
  }
  function grannar(X, Z, i) { let n = 0; for (let j = 0; j < ANTAL; j++) if (j !== i && D[j * 8 + 3] > 0) { const [a, b] = iRam(D[j * 8], D[j * 8 + 2]); if (Math.hypot(a - X, b - Z) < 0.45) n++ } return n }
  /** Ytterst på taket, där rännan börjar. */
  function kanten(X, Z) { return TAK.some((t) => t.i(X, Z) && !(t.i(X + 0.04, Z) && t.i(X - 0.04, Z) && t.i(X, Z + 0.04) && t.i(X, Z - 0.04))) }
  /** I en hängränna: strax utanför takfoten och en bit under den. */
  function nara(X, Z, y) { for (const t of TAK) for (const [a, b] of [[0.14, 0], [-0.14, 0], [0, 0.14], [0, -0.14]]) if (!t.i(X, Z) && t.i(X + a, Z + b)) { const d = y - N - t.h(X + a, Z + b); if (d > -0.26 && d < 0.06) return true } return false }
  tider.sort((a, b) => a - b); snitt = tider.reduce((a, b) => a + b, 0) / (tider.length || 1)
  const slut = rakna(), kvar = uppfart.filter((q) => q[1] !== null && q[0] > 5).map(([a, b]) => b / a)
  if (vad !== undefined && namn.startsWith('prov')) {
    if (!kvar.length) felet('uppfarten blåstes aldrig', ''); else if (kvar[0] > 0.25) felet('uppfarten är inte ren', `${Math.round(kvar[0] * 100)} % kvar`)
    if (nerifran < ANTAL * 0.05) felet('löven kommer inte ner från taket', `${nerifran}`)
    if (sekunder >= 240 && nya < ANTAL * 0.2) felet('för få nya', `${nya}`)
  }
  if (namn === 'regin') {
    // Den första raden efter pausen börjar tom, därför räknas snittet. Så här få löv i luften syns inte från kameran som följer honom
    for (const [k, q] of yr) if (q.bilder > 240 && q.n / q.bilder < ANTAL * 0.005) felet('för få löv i luften', `${k}: ${(q.n / q.bilder).toFixed(1)}`)
    for (const [i, q] of kvar.entries()) if (q > 0.35) felet('uppfarten är inte ren', `varv ${i + 1}: ${Math.round(q * 100)} % kvar`)
  }
  console.log(`\n${namn}: ${ANTAL} löv, ${(sekunder / 60).toFixed(1)} min, ${takt ? takt + ' bilder/s' : 'ojämn takt'}`)
  console.log(`  uppfarten före och efter: ${uppfart.map((q) => `${q[0]} → ${q[1]} (längre än 1,6 m från porten ${q[2]} → ${q[3]})`).join(', ')}  på taket från början ${start[1]}, sist ${slut[1]}, ner från taket ${nerifran}, nya ${nya}`)
  console.log(`  rörliga som mest ${flest}, i snitt ${(rorSumma / bild).toFixed(0)}. Högst ${hogst.toFixed(1)} m, längst från tomten ${bort.toFixed(1)} m, snabbast ${snabbast.toFixed(1)} m/s, djupast ${(djupast * 100).toFixed(1)} cm. Hörnet: som mest ${hogMest[0]} löv, ${(hogMest[1] * 100).toFixed(0)} cm högt`)
  console.log(`  i luften nära munstycket: ${[...yr].filter(([, q]) => q.bilder > 90).map(([k, q]) => `${k} ${(q.n / q.bilder).toFixed(0)}`).join(', ')}`)
  console.log(`  medan han blåser: ${snitt.toFixed(3)} ms per bild i snitt, median ${tider[tider.length >> 1]?.toFixed(3)}, 99 av 100 under ${tider[Math.floor(tider.length * 0.99)]?.toFixed(3)}`)
  if (!fel.size) console.log('  OK')
  for (const [k, q] of fel) { antalFel++; console.log(`  FEL ${k}: ${q.n} gånger. ${q.ex.join(' | ')}`) }
}
const t0 = performance.now(); { const l = new Lov(ANTAL, FRO); console.log(`byggs på ${(performance.now() - t0).toFixed(0)} ms, ${l.antal} löv`) }
for (const takt of TAKTER) prova('prov', MINUTER * 60, takt, (t) => han(t))

if (process.env.LOV_REGI !== '0') {
  const { Regi } = await las('liv/regi.ts'), R = new Regi('dag', 'mellan')
  if (!R.blas) console.log('\nregi.blas finns inte än: löven är bara provade mot den påhittade blåsen')
  else {
    const kam = { x: 0, y: 60, z: 0 }, tysta = { ...R.blas, styrka: 0 }
    prova('regin', Number(process.env.LOV_REGI ?? 700), 30, (t, dt) => { R.stega(dt, kam); Object.assign(blas, R.blas ?? tysta); return R.skottare.gor })
  }
}
await server.close()
process.exit(antalFel ? 1 : 0)
