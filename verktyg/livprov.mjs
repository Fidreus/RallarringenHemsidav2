// Provar livet på gatan utan webbläsare: kör regin en timme låtsastid och kontrollerar att ingen går genom väggar, blir påkörd eller fastnar.
//   node verktyg/livprov.mjs [dag|jul] [sekunder] [lag|mellan|hog] [bilder per sekund]
// Slumpen är densamma varje gång, men en annan bildtakt ger en annan timme: prova gärna 24, 30, 47 och 60.
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..'), lage = process.argv[2] ?? 'jul', sek = Number(process.argv[3] ?? 3600), kval = process.argv[4] ?? 'mellan', DT = 1 / Number(process.argv[5] ?? 30)
const server = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
const { Regi } = await server.ssrLoadModule('/src/varld/liv/regi.ts'), { vaggarOchStolpar } = await server.ssrLoadModule('/src/varld/gata/vaggar.ts'), { vinkel } = await server.ssrLoadModule('/src/varld/liv/vagar.ts')
const { vaggar, stolpar, husytor } = vaggarOchStolpar(lage), fel = new Map(), jul = lage === 'jul'
const felet = (slag, text) => { const f = fel.get(slag) ?? fel.set(slag, { n: 0, ex: [] }).get(slag); f.n++; if (f.ex.length < 4) f.ex.push(text) }
let t0 = performance.now()
const R = new Regi(lage, kval), byggt = performance.now() - t0
const klocka = () => `${Math.floor(R.tid / 60)}:${String(Math.floor(R.tid % 60)).padStart(2, '0')}`, vid = (o) => `${klocka()} vid ${o.x.toFixed(1)},${o.z.toFixed(1)}`

// Väggar och stolpar i rutor om 4 m, räknade på nytt ur grunddata: regins eget fält får inte rätta sig självt
const rutor = new Map(), nyckel = (i, j) => (i + 500) * 1000 + j + 500, lagg = (x0, x1, z0, z1, o) => { for (let i = Math.floor((x0 - 1) / 4); i <= Math.floor((x1 + 1) / 4); i++) for (let j = Math.floor((z0 - 1) / 4); j <= Math.floor((z1 + 1) / 4); j++) { const k = nyckel(i, j); (rutor.get(k) ?? rutor.set(k, []).get(k)).push(o) } }
for (const w of vaggar) { const t = w.tjock ?? 0.05; lagg(Math.min(w.a[0], w.b[0]) - t, Math.max(w.a[0], w.b[0]) + t, Math.min(w.a[1], w.b[1]) - t, Math.max(w.a[1], w.b[1]) + t, { w, t }) }
for (const s of stolpar) lagg(s.x - s.r, s.x + s.r, s.z - s.r, s.z + s.r, { s })
for (const h of husytor) { const x = h.map((p) => p[0]), z = h.map((p) => p[1]); lagg(Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z), { h }) }
const inne = (f, x, z) => { let i = false; for (let a = 0, b = f.length - 1; a < f.length; b = a++) if (f[a][1] > z !== f[b][1] > z && x < ((f[b][0] - f[a][0]) * (z - f[a][1])) / (f[b][1] - f[a][1]) + f[a][0]) i = !i; return i }
function fritt(x, z) {
  let d = 9
  for (const { w, t, s, h } of rutor.get(nyckel(Math.floor(x / 4), Math.floor(z / 4))) ?? []) {
    if (h) { if (inne(h, x, z)) return -1; continue }
    if (s) { d = Math.min(d, Math.hypot(x - s.x, z - s.z) - s.r); continue }
    const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], u = Math.min(1, Math.max(0, ((x - w.a[0]) * ex + (z - w.a[1]) * ez) / (ex * ex + ez * ez || 1)))
    d = Math.min(d, Math.hypot(x - w.a[0] - ex * u, z - w.a[1] - ez * u) - t)
  }
  return d
}
/** Meter från punkten till bilens låda, negativt innanför. */
const lada = (b, x, z) => { const S = Math.sin(b.yaw), C = Math.cos(b.yaw), l = Math.abs((x - b.x) * S + (z - b.z) * C) - b.matt.langd / 2, t = Math.abs((x - b.x) * C - (z - b.z) * S) - b.matt.bredd / 2; return l > 0 && t > 0 ? Math.hypot(l, t) : Math.max(l, t) }
const kanter = (b, f) => { const S = Math.sin(b.yaw), C = Math.cos(b.yaw); for (const l of [-1, -0.5, 0, 0.5, 1]) for (const h of [-1, 1]) f(b.x + S * l * b.matt.langd / 2 + C * h * b.matt.bredd / 2, b.z + C * l * b.matt.langd / 2 - S * h * b.matt.bredd / 2) }

// Kameran går runt som en besökare: högt upp, nere på gatan, och bredvid nissarna
const kam = { x: 104, y: 58, z: -168 }, forra = new Map(), stilla = new Map(), matt = { bilbil: 9, bildjur: 9, varandra: 9, vagg: 9, bilvagg: 9 }, forsta = {}, sagda = new Map(), kort = {}
const missar = new Map()
R.logg = (vad, v) => { if (v) { const k = `${vad} ${v.namn} ${v.x.toFixed(0)},${v.z.toFixed(0)} -> ${v.malPunkt.x.toFixed(0)},${v.malPunkt.z.toFixed(0)} (${v.gor})`; missar.set(k, (missar.get(k) ?? 0) + 1) } }
let tid = 0, varst = 0, steg = 0, over = 0
for (; R.tid < sek; steg++) {
  const m = Math.floor(R.tid / 60) % 6
  if (m < 2) { kam.x = 104 - R.tid % 120; kam.y = 45; kam.z = -120 + R.tid % 120 } else if (m === 2 || !jul) { kam.x = -46; kam.y = 1.7; kam.z = 10 } else if (R.tid % 60 < DT * 1.5) { const n = R.nissar[Math.floor(R.tid / 60) % R.nissar.length]; kam.x = n.x + 2; kam.y = 1.4; kam.z = n.z + 2 }
  const a = performance.now()
  R.stega(DT, kam)
  const b = performance.now() - a
  tid += b; varst = Math.max(varst, b); if (b > 4) over++
  for (const v of R.alla) {
    if (!v.syns) { forra.delete(v); stilla.delete(v); continue }
    if (!Number.isFinite(v.x + v.z + v.yaw + v.ror.fart + v.ror.svang + v.ror.blick[0] + v.ror.blick[1])) { felet('ogiltigt tal', `${v.namn} ${klocka()}`); break }
    const f = forra.get(v)
    // Långt bort flyttas de var fjärde bild
    if (f) { const s = Math.hypot(v.x - f.x, v.z - f.z), hogst = Math.max(v.ror.fart, f.fart, 0.6) * DT * 4.4 + 0.09; if (s > hogst) felet('hopp', `${v.namn} ${s.toFixed(2)} m ${vid(v)} (${v.gor})`); const w = Math.abs(vinkel(v.yaw - f.yaw)); if (w > 5.6 * DT * 4) felet('snurr', `${v.namn} ${w.toFixed(1)} rad ${vid(v)}`) }
    const F = f ?? forra.set(v, {}).get(v); F.x = v.x; F.z = v.z; F.yaw = v.yaw; F.fart = v.ror.fart
    if (v.y !== null || v.rakt) { stilla.delete(v); continue }
    if (steg % 3 === 0) {
      const d = fritt(v.x, v.z)
      if (d < matt.vagg) matt.vagg = d
      if (d < v.k.r * 0.75) felet('i väggen', `${v.namn} ${d.toFixed(2)} m ${vid(v)} (${v.gor})`)
      for (const o of R.alla) if (o !== v && o.syns && o.y === null) { const e = Math.hypot(o.x - v.x, o.z - v.z) - o.k.r - v.k.r; if (e < matt.varandra) matt.varandra = e; if (e < -0.15) felet('i varandra', `${v.namn} och ${o.namn} ${e.toFixed(2)} m ${vid(v)}`) }
    }
    for (const q of R.bilar) if (q.syns) { const e = lada(q, v.x, v.z) - v.k.r * 0.6; if (q.v > 0.3) { if (e < matt.bildjur) { matt.bildjur = e; kort.bildjur = `${v.namn} (${v.gor}) och ${q.namn} ${q.v.toFixed(1)} m/s ${vid(v)}` } if (e < 0.05) felet('påkörd', `${v.namn} (${v.gor}) av ${q.namn} ${q.v.toFixed(1)} m/s ${vid(v)}`) } else if (e < -0.12) felet('i bilen', `${v.namn} i ${q.namn} ${e.toFixed(2)} ${vid(v)}`) }
    // Fastnat: ska någonstans men kommer ingenstans
    const s = stilla.get(v) ?? stilla.set(v, { x: v.x, z: v.z, t: R.tid }).get(v)
    if (v.framme || v.vantar || Math.hypot(v.x - s.x, v.z - s.z) > 0.4) { s.x = v.x; s.z = v.z; s.t = R.tid } else if (R.tid - s.t > 12) { felet('fastnat', `${v.namn} ${vid(v)} (${v.gor}) på väg till ${v.malPunkt.x.toFixed(1)},${v.malPunkt.z.toFixed(1)}`); s.t = R.tid }
  }
  let rullar = 0
  for (const b of R.bilar) {
    if (!b.syns) { forra.delete(b); stilla.delete(b); continue }
    if (b.igang) rullar++
    const f = forra.get(b)
    if (f) { const s = Math.hypot(b.x - f.x, b.z - f.z); if (s > (Math.max(b.v, f.v) + 0.8) * DT * 1.35 + 0.02) felet('bilen hoppar', `${b.namn} ${s.toFixed(2)} m ${vid(b)}`); const w = Math.abs(vinkel(b.yaw - f.yaw)); if (w > 0.05) felet('bilen vrider sig', `${b.namn} ${w.toFixed(2)} rad ${vid(b)}`) }
    const F = f ?? forra.set(b, {}).get(b); F.x = b.x; F.z = b.z; F.yaw = b.yaw; F.v = b.v
    if (steg % 3) continue
    for (const o of R.bilar) if (o !== b && o.syns) kanter(o, (x, z) => { const e = lada(b, x, z); if (e < matt.bilbil) { matt.bilbil = e; kort.bilbil = `${b.namn} och ${o.namn} ${vid(b)}` } if (e < 0.12) felet('krock', `${b.namn} och ${o.namn} ${e.toFixed(2)} m ${vid(b)}`) })
    if (b.x > -112 && b.z < 90) kanter(b, (x, z) => { const e = fritt(x, z); if (e < matt.bilvagg) { matt.bilvagg = e; kort.bilvagg = `${b.namn} ${vid(b)}` } if (e < 0.05) felet('bilen i väggen', `${b.namn} ${e.toFixed(2)} m ${vid(b)}`) })
    const s = stilla.get(b) ?? stilla.set(b, { t: R.tid }).get(b)
    if (!b.igang || b.v > 0.05) s.t = R.tid; else if (R.tid - s.t > 60) { felet('bilen står still', `${b.namn} ${vid(b)} för ${b.stoppadAv?.namn ?? 'ingen'}. ${R.bilar.filter((q) => q.syns && q.igang && q !== b).map((q) => `${q.namn} vid ${q.x.toFixed(1)},${q.z.toFixed(1)} ${q.backar ? 'backar' : 'kör'} ${q.v.toFixed(1)} m/s för ${q.stoppadAv?.namn ?? 'ingen'}, sidan ${q.sidan.ut}`)}`); s.t = R.tid }
  }
  if (rullar > 2) felet('för många bilar i rörelse', klocka())
  if (R.tid < 60) {
    if (steg < 3) { forsta.sigge = Math.hypot(R.sigge.x + 24.9, R.sigge.z - 17.2) < 0.5 && R.falt.gata(R.sigge.x, R.sigge.z) < -2.4; forsta.vegas = R.vegas.syns && Math.hypot(R.vegas.x + 47, R.vegas.z - 32) < 1.5 }
    if (R.tid < 40 && R.traktor.syns && R.traktor.x > -112) forsta.traktor ??= R.tid
    if (R.skottare.gor === 'uppfarten') forsta.skottare ??= R.tid
    if (R.nissar.filter((n) => n.ror.fart > 1.5).length > 1) forsta.nissar ??= R.tid
  }
}
const n = R.rakning, h = sek / 3600, krav = (namn, minst) => { if ((n[namn] ?? 0) < minst * h) felet('för sällan', `${namn}: ${n[namn] ?? 0}, ska vara minst ${Math.ceil(minst * h)}`) }
for (const [k, m] of [['sigge på vägen', 20], ['sigge stoppar', 5], ['sigge hälsar på', 6], ['sigge hemma', 3], ['katt14 på trappan', 8], ['katt14 smyger', 6], ['vegas vaktar', 15], ['vegas går rundan', 2], ['vegas utflykter', 12], ['v70 hem', 3], ['traktorn fikat', 3], ['lådcykeln en runda', 3], ['besöksbil', 18], ['besök parkerar', 2]]) krav(k, m)
if (jul) for (const [k, m] of [['nisse framme', 200], ['nisse gömmer sig', 20], ['nisse antecknar', 100], ['nisse vinkar', 40], ['7 uppfarten', 8], ['7 taket', 8]]) krav(k, m)
if ((n['vegas till 64'] ?? 0) * 2 < (n['vegas utflykter'] ?? 0)) felet('vegas', `bara ${n['vegas till 64']} av ${n['vegas utflykter']} utflykter till 64`)
for (const k of ['sigge', 'vegas', 'traktor', ...(jul ? ['skottare', 'nissar'] : [])]) if (!forsta[k]) felet('första minuten', `${k} saknas`)
if (sek >= 600) { // Ett lopp mitt i allt: ingen på gatan, och sedan tillbaka
  R.sattLopp(true)
  for (let i = 0; i < 90 / DT; i++) { R.stega(DT, kam); if (R.bilar.some((b) => b.syns)) felet('lopp', 'en bil är kvar'); for (const v of R.alla) if (v.syns && v.y === null && R.falt.gata(v.x, v.z) < 1.4) felet('lopp', `${v.namn} ${R.falt.gata(v.x, v.z).toFixed(1)} m från gatan ${vid(v)}`) }
  R.sattLopp(false)
  for (let i = 0; i < 30 / DT; i++) R.stega(DT * (i % 7 ? 1 : 7), kam)
}
console.log(`${lage}, ${kval}: ${(sek / 60).toFixed(0)} min på ${((performance.now() - t0) / 1000).toFixed(0)} s. Bygget ${byggt.toFixed(0)} ms. Regin ${(tid / steg).toFixed(3)} ms per bild i snitt, längst ${varst.toFixed(1)} ms, ${over} av ${steg} över 4 ms. ${R.sokare.sokningar} sökningar, ${(R.sokare.rutor / Math.max(1, R.sokare.sokningar)).toFixed(0)} rutor var.`)
console.log(`Minsta avstånd: ${Object.entries(matt).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}\n  ${Object.values(kort).join('\n  ')}`)
console.log('Första minuten:', JSON.stringify(forsta))
console.log(Object.entries(n).map(([k, v]) => `${k} ${v}`).sort().join(', '))
if (missar.size) console.log('Missar: ' + [...missar].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${k} x${n}`).join('; '))
console.log(fel.size ? [...fel].map(([k, f]) => `FEL ${k}: ${f.n} gånger\n    ${f.ex.join('\n    ')}`).join('\n') : 'Inga fel.')
await server.close(); process.exit(fel.size ? 1 : 0)
