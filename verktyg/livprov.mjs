// Provar livet på gatan utan webbläsare: kör regin en timme låtsastid och kontrollerar att ingen går genom väggar, blir påkörd eller fastnar.
//   node verktyg/livprov.mjs [dag|vinter|jul|nyar] [sekunder] [lag|mellan|hog] [bilder per sekund] [frö]
// Nyår börjar tjugo i tolv på nyårsafton, så att tolvslaget kommer mitt i, och efter en stund begärs en repris. Där provas också buset: hur ofta, alla sorter, och att inget skott kommer nära hus, folk, djur, bilar eller kameran.
// Grannarna på gräset går med, så att ingen springer in i den som ska tända. Sist kommer det som händer en flik i bakgrunden: sidan sover förbi tolvslaget, och lopp, repriser och omstarter avlöser varandra.
// I sommarvyn provas han på 7 med lövblåsen: att han inte går utanför taket, in i skorstenen eller på takfönstret, att röret och luften aldrig hoppar eller går genom något, och hur mycket av tomten och taket som luften når.
// Där provas också barnet på 12 som klipper gräset: att ingenting hamnar utanför mattan eller i något, att händerna når styret, att ingen katt kommer nära, att allt händer och hur mycket som blir klippt.
// Och han som tar sitt kaffe framför 66: att han går genom dörren när den är öppen, sitter mitt i stolen med fötterna stilla, är inne under ett lopp, och tar ett bloss ungefär var trettionde sekund.
// Till sist ett snöbollskrig (jul, vinter och nyår): ingen får vara kvar på slagfältet i triangeln.
// Vinter är som jul men utan nissar, så då provas att de andra klarar sig själva. Hararna och rådjuren har ett eget prov, viltprov.mjs.
// Slumpen är densamma varje gång, men en annan bildtakt eller ett annat frö ger en annan timme: prova gärna 24, 30, 47 och 60. Bildtakten 0 är ojämn, som en dator med mycket att göra.
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..'), vad = process.argv[2] ?? 'jul', nyar = vad === 'nyar', vinter = vad === 'vinter', lage = nyar || vinter ? 'jul' : vad, sek = Number(process.argv[3] ?? 3600), kval = process.argv[4] ?? 'mellan', TAKT = Number(process.argv[5] ?? 30), FRO = Number(process.argv[6] ?? 0)
// Egen cache: annars rensas den för en utvecklingsserver som är igång
const server = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: `${rot}/node_modules/.vite-livprov` })
const { Regi } = await server.ssrLoadModule('/src/varld/liv/regi.ts'), { motKanten } = await server.ssrLoadModule('/src/varld/gatukant.ts'), { vaggarOchStolpar } = await server.ssrLoadModule('/src/varld/gata/vaggar.ts'), { vinkel } = await server.ssrLoadModule('/src/varld/liv/vagar.ts')
const { vaggar, stolpar, husytor } = vaggarOchStolpar(lage), fel = new Map(), jul = lage === 'jul'
const felet = (slag, text) => { const f = fel.get(slag) ?? fel.set(slag, { n: 0, ex: [] }).get(slag); f.n++; if (f.ex.length < 4) f.ex.push(text) }
// Fordonens riktiga mått, som i världen
globalThis.self ??= globalThis; globalThis.window ??= globalThis
const F = await server.ssrLoadModule('/src/varld/liv/fordon/index.ts'), { KORANDE } = await server.ssrLoadModule('/src/varld/bilar/platser.ts'), { fordonsmatt } = await server.ssrLoadModule('/src/varld/bilar/matt.ts'), ctx = { lage, kvalitet: 'lag' }, matt = { v70: F.skapaV70(ctx).matt, lastare: F.skapaLastare(ctx).matt, ladcykel: F.skapaLadcykel(ctx).matt, besok: [...Array.from({ length: { lag: 2, mellan: 3, hog: 4 }[kval] }, (_, i) => F.skapaBesoksbil(ctx, i).matt), ...KORANDE[kval].map((g) => fordonsmatt(g.modell))] }
let t0 = performance.now()
const N = nyar ? await server.ssrLoadModule('/src/varld/liv/nyar.ts') : null, TB = nyar ? await server.ssrLoadModule('/src/varld/nyar/tabla.ts') : null, { FEST, AVFYRNING } = await server.ssrLoadModule('/src/varld/nyar/platser.ts'), { skapaFalt } = await server.ssrLoadModule('/src/varld/liv/vagar.ts'), { slump } = await server.ssrLoadModule('/src/varld/slump.ts')
let nu = Date.UTC(2026, 11, 31, 22, 40) // svensk tid 23.40
nu += (FRO % 7) * 41e3 // ett annat frö hamnar inte på samma sekund före tolvslaget
const tabla = nyar ? new TB.Tabla(20270101 + FRO, () => nu) : null, { Fest } = await server.ssrLoadModule('/src/varld/liv/firare/festen.ts'), fest = nyar ? new Fest({ lag: 4, mellan: 7, hog: 9 }[kval], tabla, 4711 + FRO) : null
/** Klockan, himlen och grannarna en bild framåt. */
const himlen = (dt) => { nu += dt * 1000; tabla.stega(dt); fest.stega(dt) }
t0 = performance.now()
const R = nyar ? new Regi(lage, kval, matt, skapaFalt(lage, N.GILLET), (r, i) => new N.Nyarsregi(r, i, tabla)) : new Regi(lage, kval, matt, undefined, null, !vinter), byggt = performance.now() - t0
for (const v of R.alla) for (let i = 0; i < FRO; i++) v.slump()
// Bildens längd. Ojämn: mest 60 i sekunden, med ryck på upp till en kvarts sekund. DS är medel av de fyra senaste: de som är långt bort flyttas bara var fjärde bild
let DT = 1 / (TAKT || 60), DS = DT
const ryck = slump(977 + FRO), senast = [DT, DT, DT, DT]
const bild = () => { if (TAKT) return; const u = ryck(); DT = u < 0.8 ? 1 / 60 : u < 0.93 ? 0.02 + ryck() * 0.05 : 0.07 + ryck() * 0.18; senast.shift(); senast.push(DT); DS = Math.max(DT / 4.4, (senast[0] + senast[1] + senast[2] + senast[3]) / 4) }
/** Kör så många sekunder. `f` får sekunderna hittills och bildens nummer. */
const kor = (s, f) => { if (TAKT) for (let i = 0; i < s / DT; i++) f(i * DT, i); else for (let t = 0, i = 0; t < s; t += DT, i++) { bild(); f(t, i) } }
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
/** Hjullastaren viks på mitten: bakvagnen, framvagnen och plogens två vingar (eller skopan), räknade här på nytt ur ledvinkeln och vingarnas vinklar. */
const LED = { led: 2.205, vinge: 1.97, djup: 0.6, skopa: 1.375, skopfram: 2.77 }, tungt = { ledvinkel: 0, spar: 0, vagg: 9, var: '', stopp: 0, jobb: 0 }
function vagnar(b) {
  const m = b.matt, S = Math.sin(b.yaw), C = Math.cos(b.yaw), a = b.yaw + b.k.styr, s = Math.sin(a), c = Math.cos(a), bak = m.hjulbas - m.fram, l = m.hjulbas - m.midja - bak, mx = b.x + S * l, mz = b.z + C * l, bakat = m.hjulbas - m.midja + 1.963
  const lada = (x, z, s, c, fran, till, b) => ({ x: x + (s * (fran + till)) / 2, z: z + (c * (fran + till)) / 2, s, c, l: (till - fran) / 2, b }), D = [lada(mx, mz, S, C, -bakat, 0, m.bredd / 2), lada(mx, mz, s, c, 0, m.midja + 0.8, m.bredd / 2)]
  if (!b.k.vingar) return [...D, lada(mx, mz, s, c, m.midja + 1.6, m.midja + LED.skopfram, LED.skopa)]
  const px = mx + s * (m.midja + LED.led), pz = mz + c * (m.midja + LED.led)
  return [...D, ...b.k.vingar.map((v, i) => { const w = a + (i ? -1 : 1) * (Math.PI / 2 - v); return lada(px, pz, Math.sin(w), Math.cos(w), 0, LED.vinge, LED.djup / 2) })]
}
const lador = (b) => (b.matt.midja ? vagnar(b) : [{ x: b.x, z: b.z, s: Math.sin(b.yaw), c: Math.cos(b.yaw), l: b.matt.langd / 2, b: b.matt.bredd / 2 }])
/** Meter från punkten till bilens lådor, negativt innanför. */
const lada = (b, x, z) => { let d = 99; for (const e of lador(b)) { const l = Math.abs((x - e.x) * e.s + (z - e.z) * e.c) - e.l, t = Math.abs((x - e.x) * e.c - (z - e.z) * e.s) - e.b; d = Math.min(d, l > 0 && t > 0 ? Math.hypot(l, t) : Math.max(l, t)) } return d }
const kanter = (b, f) => { for (const e of lador(b)) for (const l of [-1, -0.5, 0, 0.5, 1]) for (const h of [-1, 0, 1]) if (h || Math.abs(l) === 1) f(e.x + e.s * l * e.l + e.c * h * e.b, e.z + e.c * l * e.l - e.s * h * e.b) }

// Fönstren så som husen är byggda, för nissarna som hoppar upp och hänger i blecket. 64, 66 och 68 ritas för sig (grannar/nara.ts) med öppningarnas egna matriser
const rutorna = [], { snodjup } = await server.ssrLoadModule('/src/spel/gokart/bild/snodjup.ts'), { formerna } = await server.ssrLoadModule('/src/varld/gata/husA/form.ts'), { punkt, riktning } = await server.ssrLoadModule('/src/varld/gata/husA/fasten.ts'), { oppningsfasten } = await server.ssrLoadModule('/src/varld/gata/husB/fasten.ts'), { hojd } = await server.ssrLoadModule('/src/varld/gata/hojd.ts')
for (const { h, op } of formerna()) for (const o of op) { const n = riktning(h, o.n); rutorna.push({ nr: h.nr, slag: o.form || o.fylld ? 'annat' : o.slag, p: punkt(h, o.p), n: [n[0], n[2]], b: o.b }) }
for (const o of oppningsfasten()) rutorna.push({ nr: o.nr, slag: o.form ? 'annat' : o.slag, p: o.underkant, n: o.normal, b: o.bredd })
{
  const { OPPNINGAR, oppningsMatris } = await server.ssrLoadModule('/src/varld/hus/matt.ts'), { husplan } = await server.ssrLoadModule('/src/varld/grannar/plan.ts'), { HUS66 } = await server.ssrLoadModule('/src/varld/plats.ts'), { HUSA } = await server.ssrLoadModule('/src/varld/gata/data.ts')
  const nya = { 64: { 'gavel-n-3': { mitt: -5.12, y: 0.73, b: 0.77 }, 'bak-1': { mitt: 8.65, b: 1.05 } }, 68: { kontor: { b: 1.3 }, 'bak-1': { mitt: 8.2, y: 0.75, b: 1.4 } } }, S = Math.sin(HUS66.rotY), C = Math.cos(HUS66.rotY)
  for (const nr of [64, 66, 68]) for (const q of OPPNINGAR) {
    const pl = nr === 66 ? { o: [HUS66.x, HUS66.z], ex: [C, -S], ez: [S, C], s: 1 } : husplan(60).a.find((h) => h.nr === nr).plats, o = { ...q, ...nya[nr]?.[q.id] }, e = oppningsMatris(o).elements, V = (x, z) => [x * pl.s * pl.ex[0] + z * pl.ez[0], x * pl.s * pl.ex[1] + z * pl.ez[1]], p = V(e[12], e[14])
    rutorna.push({ nr, slag: o.slag, p: [pl.o[0] + p[0], HUSA.find((h) => h.nr === nr).niva + e[13], pl.o[1] + p[1]], n: V(e[8], e[10]), b: o.b })
  }
}
const hang = new Map(), hangt = { alla: 0, hus: new Set(), fonster: new Set(), avbrutna: 0, missar: 0, lagst: 9, hogst: 0 }
/** Kollar en nisse i ett fönster: rätt sorts öppning, vantarna på blecket, ensam om det, och på marken innan den springer. */
function provaHang(v) {
  const h = v.hang, f = hang.get(v)
  if (!h?.igang) { if (f) { hang.delete(v); if (f.y > Math.max(0.12, 2.8 * DS)) felet('landade aldrig', `${v.namn} ${f.y.toFixed(2)} m upp ${vid(v)}`); if (f.f > 0.12 && f.f / (R.tid - f.nar) > 3) felet('landade för nära väggen', `${v.namn} ${f.f.toFixed(2)} m ${vid(v)}`) } return } // de som är långt bort räknas var fjärde bild: då är steget tillbaka från väggen inte klart i förra mätningen
  if (v.ror.fart > 0.001 || v.ror.hallning !== 'hanga') felet('springer i luften', `${v.namn} ${v.ror.hallning} ${v.ror.fart.toFixed(1)} m/s, ${h.y.toFixed(2)} m upp ${vid(v)}`)
  if (f && Math.hypot(v.x - f.x, v.z - f.z) > 0.001) felet('glider i fönstret', `${v.namn} ${vid(v)}`)
  if (f && Math.abs(h.y - f.y) > 5.5 * DS * 4.2) felet('rycker i fönstret', `${v.namn} ${(h.y - f.y).toFixed(2)} m ${vid(v)}`)
  if (!f) {
    const sx = Math.sin(h.yaw), sz = Math.cos(h.yaw), x = v.x + sx * (h.vagg - h.handD), z = v.z + sz * (h.vagg - h.handD), y = hojd(v.x, v.z) + snodjup(v.x, v.z) + h.handY
    hangt.alla++; hangt.lagst = Math.min(hangt.lagst, h.hojd); hangt.hogst = Math.max(hangt.hogst, h.hojd); if (h.miss) hangt.missar++
    let bast = null, d = 9
    for (const o of rutorna) { const dx = x - o.p[0], dz = z - o.p[2], ut = dx * o.n[0] + dz * o.n[1], langs = Math.abs(dx * o.n[1] - dz * o.n[0]), e = Math.abs(ut - h.handD) + Math.abs(y - o.p[1]) + Math.max(0, langs + 0.1 - o.b / 2); if (e < d) { d = e; bast = o } }
    if (d < 0.6) {
      hangt.hus.add(bast.nr); hangt.fonster.add(bast)
      if (bast.slag !== 'fonster') felet('fel sorts öppning', `${v.namn} i ${bast.slag} på ${bast.nr} ${vid(v)}`)
      else if (d > 0.09) felet('vantarna missar blecket', `${v.namn} ${(d * 100).toFixed(0)} cm fel på ${bast.nr} ${vid(v)}`)
    } else felet('inget fönster', `${v.namn} ${fritt(v.x + sx * h.vagg, v.z + sz * h.vagg).toFixed(2)} m från väggen ${vid(v)}`)
    if (h.hojd < 0.5 || h.hojd > 1.55) felet('fel höjd', `${v.namn} ${h.hojd.toFixed(2)} m ${vid(v)}`)
    for (const [o] of hang) if (o !== v && Math.hypot(o.x - v.x, o.z - v.z) < 0.7) felet('två i samma fönster', `${v.namn} och ${o.namn} ${vid(v)}`)
  } else if (h.radd && !f.radd) hangt.avbrutna++
  hang.set(v, { x: v.x, z: v.z, y: h.y, f: h.f, radd: h.radd, nar: f && f.f === h.f && f.y === h.y ? f.nar : R.tid })
}

// Framaxelns spår mot bakaxelns: var bakaxeln går fram ska framaxeln ha gått tre meter tidigare. Bakåt tvärtom. Sidledes förflyttningar räknas från det spår som lades senast
const lagt = []
let hall = 0
function provaSpar(b) {
  if (b.v < 0.05) return
  const m = b.matt, S = Math.sin(b.yaw), C = Math.cos(b.yaw), a = b.yaw + b.k.styr, r = m.hjulbas - m.fram, l = m.hjulbas - m.midja - r, bx = b.x - S * r, bz = b.z - C * r, fx = b.x + S * l + Math.sin(a) * m.midja, fz = b.z + C * l + Math.cos(a) * m.midja, nu = b.backar ? -1 : 1
  if (nu !== hall) { hall = nu; lagt.length = 0 }
  // Den axel som går först lägger spåret, den andra ska följa det
  const [x, z, X, Z] = nu > 0 ? [fx, fz, bx, bz] : [bx, bz, fx, fz]
  lagt.push([x, z]); if (lagt.length > 400) lagt.shift()
  let d = 9, start = true
  for (let i = 1; i < lagt.length; i++) { const [ax, az] = lagt[i - 1], ex = lagt[i][0] - ax, ez = lagt[i][1] - az, u = Math.min(1, Math.max(0, ((X - ax) * ex + (Z - az) * ez) / (ex * ex + ez * ez || 1))); const e = Math.hypot(X - ax - ex * u, Z - az - ez * u); if (e < d) { d = e; start = i === 1 && !u } }
  if (start) return // har inte hunnit fram till spårets början
  if (d > tungt.spar) { tungt.spar = d; tungt.sparvid = `${vid(b)} ${nu > 0 ? '' : 'bakåt'}` }
  if (d > 0.15) felet('hjulen spårar inte', `${(d * 100).toFixed(0)} cm ${vid(b)}`)
}

// --- Nyår: varje skott från nissarna följs från tändningen till smällen, med egna mått ----------------------------------------------------
const bus = { nr: 0, skott: new Map(), smallar: [], minst: { hus: 99, folk: 99, djur: 99, nisse: 99, bil: 99, kamera: 99, hinder: 99, grannar: 99 }, tandaren: 99, vid: {}, langst: 0, repris: 0, still: 0, inne: null }, P = { x: 0, y: 0, z: 0 }
const husvagg = vaggar.filter((w) => w.slag === 'hus'), stilla2 = () => nyar && (tabla.skede === 'nedrakning' || tabla.skede === 'tolvslag')
const tillHus = (x, z) => { let d = 99; for (const w of husvagg) { const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], u = Math.min(1, Math.max(0, ((x - w.a[0]) * ex + (z - w.a[1]) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(x - w.a[0] - ex * u, z - w.a[1] - ez * u)) } return husytor.some((h) => inne(h, x, z)) ? -1 : d }
function provaNyar() {
  const matta = (vad, d, krav, o, q) => { if (d < bus.minst[vad]) { bus.minst[vad] = d; bus.vid[vad] = `${q.slag} ${vid(o)}` } if (d < krav) felet(`skott för nära ${vad}`, `${q.slag}${q.vag ? ' på sned' : ''} ${d.toFixed(2)} m ${vid(o)}`) }
  for (const q of tabla.igang) {
    if (!q.nr || q.fran !== 'nisse') continue
    const t = tabla.tid - q.start
    if (t > q.stig + DT) continue
    const forst = !bus.skott.has(q.nr)
    if (forst) { bus.skott.set(q.nr, q.slag); if (q.slag !== 'smallare' || R.tid - (bus.smallar.at(-1) ?? -99) > 4) { const g = R.tid - (bus.smallar.at(-1) ?? 0); if (!bus.varStill && R.tid > 60) bus.langst = Math.max(bus.langst, g); bus.smallar.push(R.tid); bus.varStill = false } }
    TB.lage(q, Math.min(t, q.stig), P)
    for (const p of fest.folk) matta('grannar', Math.hypot(p.x - P.x, p.z - P.z), 4, P, q)
    const upp = P.y - hojd(P.x, P.z)
    if (upp < -0.05) felet('skott under marken', `${q.slag} ${upp.toFixed(2)} m ${vid(P)}`)
    if (forst || upp < 6) {
      matta('hus', tillHus(P.x, P.z), q.vag ? 1.7 : 2.9, P, q); matta('hinder', fritt(P.x, P.z), q.vag ? 0.45 : q.slag === 'smallare' ? 0.15 : 0.7, P, q)
      for (const v of R.alla) if (v.syns && !v.inne) { const d = Math.hypot(v.x - P.x, v.z - P.z, v.y === null ? 0 : v.y - P.y); matta(v.hang ? 'nisse' : v.k.ogon > 1 ? 'folk' : 'djur', d, v.hang ? (q.slag === 'snopuff' && !q.vag ? 1.2 : q.vag ? 1.1 : 2.2) : 2.8, P, q) }
      for (const b of R.bilar) if (b.syns) matta('bil', lada(b, P.x, P.z), b.v > 0.3 ? 3 : 0.8, P, q)
      if (kam.y < 8 && R.tid - (kam.bytt ?? -9) > Math.max(2 * DT, t)) matta('kamera', Math.hypot(kam.x - P.x, kam.y - P.y, kam.z - P.z), 2.6, P, q)
      if (Math.hypot(P.x - FEST.x, P.z - FEST.z) < FEST.r + 2 || Math.hypot(P.x - AVFYRNING.x, P.z - AVFYRNING.z) < AVFYRNING.r + 2) felet('skott vid gillet', `${q.slag} ${vid(P)}`)
    }
  }
  for (const v of R.alla) if (v.syns && !v.inne && v.y === null) for (const f of [FEST, AVFYRNING]) if (Math.hypot(v.x - f.x, v.z - f.z) < f.r) felet('på gillets plats', `${v.namn} ${vid(v)}`)
  // Han som går bort och tänder ser sig inte för
  if (fest.arende) for (const v of R.alla) if (v.syns && !v.inne && v.y === null) { const d = Math.hypot(v.x - fest.arende.vem.x, v.z - fest.arende.vem.z) - v.k.r - 0.25; bus.tandaren = Math.min(bus.tandaren, d); if (d < 0.6) felet('i vägen för den som tänder', `${v.namn} ${d.toFixed(2)} m ${vid(v)}`) }
  for (const v of [R.vegas, R.katt12]) if (!v.inne || !v.syns || v.y === null) felet('katten är inte inne', `${v.namn} ${vid(v)}`)
  if (R.sigge.inne) bus.inne ??= R.tid; else if (R.tid > 60) felet('sigge är ute', vid(R.sigge))
  if (stilla2()) {
    bus.varStill = true; bus.still += DT
    if (bus.still > 5) { for (const b of R.bilar) if (b.syns && b.v > 0.1) felet('kör vid tolvslaget', `${b.namn} ${b.v.toFixed(1)} m/s ${vid(b)}`); if (R.skottare.ror.hallning === 'skottatak') felet('skottar taket vid tolvslaget', klocka()) }
  } else bus.still = 0
}

// --- Lövblåsen på 7, när det inte är snö: taket han går på, röret han sveper med, luften ur det och hur mycket av tomten den når, med husets egna mått ---------
const FO = await server.ssrLoadModule('/src/varld/gata/husA/form.ts'), VA = await server.ssrLoadModule('/src/varld/liv/vagar.ts'), { STRALE } = await server.ssrLoadModule('/src/varld/liv/blas.ts'), sju = formerna().find((f) => f.nr === 7), ram7 = VA.husram(7), [O7, OX, OZ] = [ram7(0, 0), ram7(1, 0), ram7(0, 1)]
for (const h of ['medurs', 'moturs']) { const k = VA.slingan(h); for (let i = 0; i < k.n; i++) if (motKanten(k.x[i], k.z[i]) > -0.6) { felet('cykelns väg går utanför gatan', `${h} ${k.x[i].toFixed(1)},${k.z[i].toFixed(1)}`); break } }
const i7 = (x, z) => [(x - O7[0]) * (OX[0] - O7[0]) + (z - O7[1]) * (OX[1] - O7[1]), (x - O7[0]) * (OZ[0] - O7[0]) + (z - O7[1]) * (OZ[1] - O7[1])]
/** Takets översida i världen, och hur långt innanför kanten punkten är: huvudtaket och frontespisens. Utanför är minus. */
const tak7 = (X, Z) => { const { F, h } = sju, inom = (x0, x1, z0, z1) => Math.min(X - x0, x1 - X, Z - z0, z1 - Z), a = inom(-FO.Q, FO.B + FO.Q, -FO.DJ - FO.UT, FO.UT), b = inom(F.x0, F.x1, F.z0, F.z1), ya = FO.takhojd(Z), yb = FO.H + FO.TAN * Math.min(X - F.x0, F.x1 - X); return { kant: Math.max(a, b, Z < FO.UT && Z > F.z0 ? Math.min(X - F.x0, FO.B + FO.Q - X, 9) : -9), y: h.niva + Math.max(a > 0 || b <= 0 ? ya : -9, b > 0 ? yb : -9) } }
const RUTA = 0.4, ytan = { mark: new Map(), tak: new Map() }, lov = { f: null, kant: 9, skorsten: 9, fonster: 9, under: 9, vagg: 9, svep: 0, till: 0 }
if (!jul) {
  // Det som går att gå på, räknat utåt från uppfarten, innanför häckarna
  const inom = (X, Z) => X > -6.1 && X < 19 && Z < (X < 0.2 ? 6 : 4.65) && Z > -16 && Z > -16 + (X - 13.3) * 0.42 && !(X > -3.95 && X < 0.05 && Z > -10.4 && Z < 0.2), ko = [[-7, 7]], n = (i, j) => i * 1000 + j
  for (let i; ko.length;) { const [a, b] = ko.pop(), X = a * RUTA, Z = b * RUTA, p = ram7(X, Z); if (ytan.mark.has(n(a, b)) || !inom(X, Z) || fritt(...p) < 0.05) continue; ytan.mark.set(n(a, b), { X, Z, x: p[0], z: p[1], ja: false }); for (i of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ko.push([a + i[0], b + i[1]]) }
  for (let a = -2; a < 28; a++) for (let b = -29; b < 9; b++) { const X = a * RUTA, Z = b * RUTA, t = tak7(X, Z); if (t.kant > 0) ytan.tak.set(n(a, b), { X, Z, y: t.y, ja: false }) }
}
function provaLov() {
  const v = R.skottare, B = R.blas, f = lov.f, [X, Z] = i7(v.x, v.z), paTaket = v.y !== null && v.gor === 'taket'
  if (jul) { if (B.styrka || v.ror.svep !== undefined || v.ror.hallning === 'blas') felet('blåser löv i snön', klocka()); return }
  if (!Number.isFinite(B.x + B.y + B.z + B.dx + B.dy + B.dz + B.styrka + v.ror.svep) || Math.abs(Math.hypot(B.dx, B.dy, B.dz) - 1) > 1e-6 || B.styrka < 0 || B.styrka > 1) felet('luften är trasig', klocka())
  if (paTaket) {
    const t = tak7(X, Z), vidStegen = Math.abs(X - 8.75) < 0.8 && Z > -0.4 && Z < 1.1
    if (!vidStegen) { lov.kant = Math.min(lov.kant, t.kant); if (t.kant < 0.6) felet('för nära takets kant', `${t.kant.toFixed(2)} m, X ${X.toFixed(2)} Z ${Z.toFixed(2)} ${klocka()}`) }
    // Nocken är rundad: där står han lite lägre än pannorna mitt under honom
    if ((v.y - t.y > 0.08 || v.y - t.y < -0.1) && !vidStegen) felet('inte på taket', `${(v.y - t.y).toFixed(2)} m fel, X ${X.toFixed(2)} Z ${Z.toFixed(2)} ${klocka()}`)
    for (const s of sju.skorsten) { const d = Math.hypot(X - s.x, Z - s.z); lov.skorsten = Math.min(lov.skorsten, d); if (d < 0.8) felet('i skorstenen', `${d.toFixed(2)} m ${klocka()}`) }
    for (const w of sju.h.tak.takfonster) { const d = Math.hypot(Math.max(0, Math.abs(X - w.X) - w.b / 2), Math.max(0, Math.abs(Z - w.Z) - (w.l / 2) * 0.79)); lov.fonster = Math.min(lov.fonster, d); if (d < 0.4) felet('på takfönstret', `${d.toFixed(2)} m ${klocka()}`) }
    const T = v.ror.tak
    if (T?.gir === undefined || T.kant === undefined || T.lutning < 0 || T.lutning > 0.72) felet('takets lutning saknas', `${JSON.stringify(T)} ${klocka()}`)
  } else if (v.y === null && v.ror.tak) felet('taket följer med ner', klocka())
  const y = v.y ?? hojd(v.x, v.z)
  // Är kameran långt bort flyttas han var fjärde bild, som alla andra
  const T = Math.hypot(v.x - kam.x, v.z - kam.z) + Math.max(0, kam.y - 20) > 118 ? DS * 4.4 : DT
  if (f) {
    const dy = Math.abs(y - f.y), ds = Math.abs(v.ror.svep - f.svep), db = Math.hypot(B.x - f.B.x, B.y - f.B.y, B.z - f.B.z), dg = Math.abs(B.styrka - f.B.styrka)
    if (dy > 1.4 * T + 0.03) felet('hoppar i höjd', `${dy.toFixed(3)} m på en bild, ${v.gor} ${klocka()}`)
    lov.svep = Math.max(lov.svep, ds / DT)
    if (ds > 5.5 * DT + 0.01) felet('röret hoppar', `${ds.toFixed(2)} rad ${klocka()}`)
    if (dg > 9 * DT + 0.01) felet('gasen hoppar', `${dg.toFixed(2)} ${klocka()}`)
    if (B.styrka > 0.05 && db > (3 + 1.4 * (5.5 + Math.abs(v.ror.svang))) * T + 0.03) felet('luften hoppar', `${db.toFixed(2)} m ${v.gor} ${klocka()}`)
  }
  const blaser = v.ror.hallning === 'blas'
  if (blaser || lov.nyss) lov.till = R.tid; else if (B.styrka > 0 && R.tid - lov.till > 0.5 + DT) felet('blåser fast han inte gör det', `${v.ror.hallning} ${klocka()}`)
  if (B.styrka > 0.05) {
    const [bX, bZ] = i7(B.x, B.z), t = tak7(bX, bZ), under = B.y - (v.y !== null && t.kant > 0 ? t.y : hojd(B.x, B.z))
    lov.under = Math.min(lov.under, under)
    if (under < 0.05) felet('röret under ytan', `${under.toFixed(2)} m, X ${bX.toFixed(2)} Z ${bZ.toFixed(2)} ${v.gor} ${klocka()}`)
    if (v.y === null) { const d = fritt(B.x, B.z); if (d < lov.vagg) { lov.vagg = d; lov.var = `X ${bX.toFixed(1)} Z ${bZ.toFixed(1)}` } if (d < -0.12) felet('röret i väggen', `${d.toFixed(2)} m, X ${bX.toFixed(2)} Z ${bZ.toFixed(2)} ${v.gor} ${klocka()}`) }
    // Det som luften når: fram till den första väggen, och på taket inte över en nock
    if (B.styrka > 0.5 && steg % 4 === 0) { const h = Math.hypot(B.dx, B.dz), [tX, tZ] = i7(B.x + B.dx / h, B.z + B.dz / h), ux = tX - bX, uz = tZ - bZ, langst = STRALE.langd * (paTaket ? h : 1), c = Math.cos(STRALE.vinkel); for (const q of (paTaket ? ytan.tak : ytan.mark).values()) { if (q.ja) continue; const a = q.X - bX, b = q.Z - bZ, l = Math.hypot(a, b); if (l > langst || a * ux + b * uz < l * c) continue; q.ja = [0.2, 0.4, 0.6, 0.8].every((u) => paTaket ? tak7(bX + a * u, bZ + b * u).y < t.y + (q.y - t.y) * u + 0.45 : fritt(B.x + (q.x - B.x) * u, B.z + (q.z - B.z) * u) > 0) } }
  }
  lov.nyss = blaser; lov.f = { y, svep: v.ror.svep, B: { ...B } }
}

// --- Gräsklippningen på 12, bara på sommaren: klipparen, styret och barnet mot mattans kant, elskåpen och väggarna, händerna, katterna och hur mycket som blir klippt ------------
const KM = await server.ssrLoadModule('/src/varld/liv/klippning/matt.ts'), K = KM.KLIPPARE, KRUTA = 0.05, [K0, KX, KZ] = [VA.ur12(0, 0), VA.ur12(1, 0), VA.ur12(0, 1)], i12 = (x, z) => [(x - K0[0]) * (KX[0] - K0[0]) + (z - K0[1]) * (KX[1] - K0[1]), (x - K0[0]) * (KZ[0] - K0[0]) + (z - K0[1]) * (KZ[1] - K0[1])]
const kla = { f: null, kant: 9, barn: 9, styre: 9, grepp: [9, 0], katt: 9, vantat: 0, gas: 0, tid: 0, varv: [], nu: null, sett: new Set(), gata: 9, sten: 9, fot: 9 }, KN = Math.ceil(10 / KRUTA)
/** Marken som den ritas: mattan i matt.ts måste stämma med den, annars klipper han plattor, grus eller gatan. Meter in från gatans kant, och om det är gräs. */
const { sdPoly } = await server.ssrLoadModule('/src/varld/triangel.ts'), MF = await server.ssrLoadModule('/src/varld/gata/mark/former.ts'), ritad = jul ? null : await MF.skapaKarta(kval, MF.NARA66, async () => {})
const tillStenen = (x, z) => -ritad.prov(MF.F.asfalt, ...MF.tillRam(x, z)), paGras = (x, z) => MF.gronska(x, z) > 0.4
/** Meter innanför mattans kant och utanför elskåpen, i ramen för nr 12. */
const paMattan = (X, Z) => {
  let d = -sdPoly(X, Z, KM.MATTA)
  for (const [x, z, b, e] of KM.SKAP) { const p = Math.abs(X - x) - b, q = Math.abs(Z - z) - e; d = Math.min(d, p > 0 && q > 0 ? Math.hypot(p, q) : Math.max(p, q)) }
  return d
}
/** Rutorna som kniven når när hela klipparen, styret och barnet bakom ryms på mattan, åt vilket håll den än står. */
const nas = new Uint8Array(jul ? 0 : KN * KN), kniven = (m, X, Z, r) => { for (let i = Math.max(0, Math.floor((X - r) / KRUTA)); i <= Math.min(KN - 1, (X + r) / KRUTA); i++) for (let j = Math.max(0, Math.floor((Z - r) / KRUTA)); j <= Math.min(KN - 1, (Z + r) / KRUTA); j++) if (Math.hypot((i + 0.5) * KRUTA - X, (j + 0.5) * KRUTA - Z) < r) m[i * KN + j] = 1 }
if (!jul) for (let X = 0.9; X < 9.9; X += 0.06) for (let Z = 0.4; Z < 6.3; Z += 0.06) for (let a = 0; a < 6.28; a += 0.262) {
  const s = Math.sin(a), c = Math.cos(a), i = (x, z) => paMattan(X + c * x + s * z, Z - s * x + c * z)
  if (i(0, -KM.BAKOM) > 0.2 && [[K.bredd / 2, K.nos], [K.bredd / 2, -0.2], [K.bredd / 2, -0.65], [K.styre.bredd / 2, K.styre.z]].every(([x, z]) => i(x, z) > 0 && i(-x, z) > 0)) { kniven(nas, X, Z, K.knivar); break }
}
// Kaffestunden framför 66
const { STEGET } = await server.ssrLoadModule('/src/varld/liv/kaffestund.ts'), { Njutning, BLOSS } = await server.ssrLoadModule('/src/varld/liv/manniska/njutning.ts'), { STOLAR } = await server.ssrLoadModule('/src/varld/tomt.ts'), { ur66 } = await server.ssrLoadModule('/src/varld/liv/vagar.ts')
const kaffe = { tid: 0, satt: 0, ute: 0, langst: 0, sedan: null, fel: 0 }, HUS66 = ur66(0, 0), UT66 = ur66(0, 1).map((v, i) => v - HUS66[i])
function provaKaffe(lopp = false) {
  const v = R.njutare, k = R.kaffe, s = v.ror.stol
  if (!k || lopp) { if (v.syns || (k && k.dorr)) felet('kaffet', lopp ? 'han är ute under loppet' : `han finns i ${vad}`); return }
  kaffe.tid += DT
  if (!v.syns) { if (k.dorr > 0) felet('kaffet', `dörren står öppen när han är inne ${klocka()}`); return }
  kaffe.ute += DT
  const Z = (v.x - HUS66[0]) * UT66[0] + (v.z - HUS66[1]) * UT66[1]
  if (Z > -0.45 && Z < 0.5 && k.dorr < 0.7) felet('kaffet', `han går genom dörren när den är öppen till ${k.dorr.toFixed(2)} ${vid(v)}`)
  if (Z > -0.2 && Z < 1.35 && v.stilla !== 'njut' && v.fard && v.y !== null && Math.abs(v.y - hojd(v.x, v.z) - 0.08) > 0.01) felet('kaffet', `han står inte på trappsteget ${vid(v)}`)
  if (v.stilla === 'njut') {
    const m = STEGET * (1 - s.nere), S = STOLAR[0], p = ur66(S.x + Math.sin(S.rot) * m, S.z + Math.cos(S.rot) * m), fel = Math.hypot(p[0] - v.x, p[1] - v.z)
    kaffe.fel = Math.max(kaffe.fel, fel)
    if (fel > 0.015) felet('kaffet', `fötterna glider ${(fel * 100).toFixed(1)} cm när han sätter sig ${klocka()}`)
    if (Math.abs(vinkel(v.yaw - 1.647 - S.rot)) > 0.04) felet('kaffet', `han sitter snett i stolen ${klocka()}`)
    if (s.nere === 1) { kaffe.satt += DT; kaffe.sedan ??= R.tid; kaffe.langst = Math.max(kaffe.langst, R.tid - kaffe.sedan) }
  } else kaffe.sedan = null
}
if (!jul) { // Rytmen: ett bloss ungefär var trettionde sekund, rök som kommer ut långsamt, och aldrig cigarren och koppen vid munnen samtidigt
  const N = new Njutning(slump(66 + FRO)), dt = 1 / 60, tider = []; let forra = 0, rok = 0, kortast = 99, klunkar = 0, l = 0
  N.borja(true)
  for (let t = 0; t < 1800; t += dt) {
    N.stega(dt, 1, false)
    if (N.bloss !== forra) { forra = N.bloss; tider.push(t) }
    if (N.ut > 0.02) rok += dt; else { if (rok) kortast = Math.min(kortast, rok); rok = 0 }
    if (N.lyft > 0 && !l) klunkar++
    l = N.lyft
    if (N.lyft > 0.02 && (N.upp > 0.02 || N.ut > 0.02)) { felet('kaffet', `dricker och röker samtidigt ${t.toFixed(0)} s in`); break }
  }
  const mellan = tider.slice(1).map((t, i) => t - tider[i]), snitt = mellan.reduce((a, b) => a + b, 0) / mellan.length
  kaffe.rytm = `ett bloss var ${snitt.toFixed(0)} s (${Math.min(...mellan).toFixed(0)} till ${Math.max(...mellan).toFixed(0)}), röken kommer ut på minst ${kortast.toFixed(1)} s, ${klunkar} klunkar på en halvtimme`
  if (Math.min(...mellan) < BLOSS[0] - 1 || Math.max(...mellan) > BLOSS[1] + 8 || Math.abs(snitt - 30) > 3 || kortast < 4 || klunkar < 30) felet('kaffet', kaffe.rytm)
}
function provaKlipp(lopp = false) {
  const v = R.klippare, k = R.klippning
  if (jul) { if (v.syns || k.syns || k.gar) felet('klipper gräs i snön', klocka()); return }
  const f = kla.f, p = { x: 0, y: 0, z: 0 }, i = (x, y, z) => { KM.paKlipparen(k, x, y, z, p); return paMattan(...i12(p.x, p.z)) }, [X, Z] = i12(v.x, v.z), T = Math.min(0.25, DT), var_ = () => `X ${X.toFixed(2)} Z ${Z.toFixed(2)} ${v.gor} ${klocka()}`
  if (!v.syns || !k.syns || !Number.isFinite(k.x + k.y + k.z + k.yaw + k.nick + k.rull + k.tipp + k.fart + k.gar + k.haller)) felet('klipparen är trasig', var_())
  // Nosen, hjulen och uppsamlaren är på mattan. Styret är en meter upp och lutar med marken: det får luta ut lite över kanten men inte nå något
  for (const x of [K.bredd / 2, -K.bredd / 2]) for (const z of [K.nos, K.bakhjul, -0.65]) { const d = i(x, 0.02, z); kla.kant = Math.min(kla.kant, d); if (d < -0.01) felet('klipparen utanför mattan', `${d.toFixed(3)} m, ${var_()}`) }
  for (const x of [-0.22, 0, 0.22]) { i(x, K.styre.y, K.styre.z); const d = fritt(p.x, p.z), e = R.falt.gata(p.x, p.z); kla.styre = Math.min(kla.styre, d); kla.gata = Math.min(kla.gata, e); if (d < 0.03 || e < 0.15) felet('styret i något', `${d.toFixed(2)} m, ${e.toFixed(2)} m från gatan, ${var_()}`) }
  for (const x of [K.spar, -K.spar]) for (const z of [K.framhjul, K.bakhjul]) { i(x, 0, z); kla.sten = Math.min(kla.sten, tillStenen(p.x, p.z)); if (!paGras(p.x, p.z)) felet('hjulen utanför gräset', `${tillStenen(p.x, p.z).toFixed(2)} m från asfalten, ${var_()}`) }
  kla.fot = Math.min(kla.fot, tillStenen(v.x, v.z)); if (!paGras(v.x, v.z)) felet('barnet utanför gräset', `${tillStenen(v.x, v.z).toFixed(2)} m från asfalten, ${var_()}`)
  const mitt = [p.x, p.z]; KM.paKlipparen(k, 0, K.styre.y, K.styre.z, p); mitt[0] = p.x; mitt[1] = p.z
  const in_ = paMattan(X, Z), dv = fritt(v.x, v.z), g = R.falt.gata(v.x, v.z)
  kla.barn = Math.min(kla.barn, in_); kla.gata = Math.min(kla.gata, g)
  if (in_ < 0.13 || dv < 0.18 || g < 0.4) felet('barnet utanför mattan', `${in_.toFixed(2)} m innanför, ${dv.toFixed(2)} m till en vägg, ${g.toFixed(2)} m till gatan, ${var_()}`)
  if (lopp && (v.gor !== 'loppet' || k.gar || k.haller || g < 2 || R.falt.gata(k.x, k.z) < 2)) felet('klipper under loppet', var_())
  const [A, B] = i12(k.x, k.z), hojden = Math.abs(k.y - hojd(k.x, k.z)); if (hojden > 0.04) felet('klipparen svävar', `${hojden.toFixed(2)} m ${var_()}`)
  if (k.haller > 0.02) { const d = Math.hypot(mitt[0] - v.x, mitt[1] - v.z), a = Math.abs(vinkel(Math.atan2(mitt[0] - v.x, mitt[1] - v.z) - v.yaw)); kla.grepp = [Math.min(kla.grepp[0], d), Math.max(kla.grepp[1], d)]; if (d < 0.26 || d > 0.42 || a > 0.35) felet('når inte styret', `${d.toFixed(3)} m, ${a.toFixed(2)} rad ${var_()}`); if (v.ror.hallning !== 'klipp') felet('håller i styret med fel hållning', `${v.ror.hallning} ${var_()}`) }
  else { // Den som har släppt går inte in i klipparen
    const x = v.x - k.x, z = v.z - k.z, l = x * Math.sin(k.yaw) + z * Math.cos(k.yaw), t = Math.abs(x * Math.cos(k.yaw) - z * Math.sin(k.yaw))
    const d = Math.hypot(Math.max(0, l - K.nos, K.styre.z - l), Math.max(0, t - K.bredd / 2)); if (d < 0.17) felet('barnet i klipparen', `${d.toFixed(2)} m ${var_()}`)
  }
  if (f) {
    const s = Math.hypot(k.x - f.x, k.z - f.z), w = Math.abs(vinkel(k.yaw - f.yaw)), b = Math.hypot(v.x - f.bx, v.z - f.bz), bw = Math.abs(vinkel(v.yaw - f.byaw))
    if (s > 1.5 * T + 0.004 || w > 1.35 * T + 0.01 || Math.abs(k.tipp - f.tipp) > 1.2 * T + 0.01) felet('klipparen hoppar', `${s.toFixed(3)} m, ${w.toFixed(3)} rad, tipp ${(k.tipp - f.tipp).toFixed(3)} ${var_()}`)
    if (b > 2.9 * T + 0.006 || bw > 5 * T + 0.02) felet('barnet hoppar', `${b.toFixed(3)} m, ${bw.toFixed(3)} rad ${var_()}`)
    if (Math.abs(k.haller - f.haller) > 2.3 * T + 0.01 || Math.abs(k.gar - f.gar) > 3.2 * T + 0.01) felet('greppet hoppar', var_())
    if (k.gar > 0 && k.haller < 1) felet('motorn går av sig själv', `${k.gar.toFixed(2)} ${var_()}`)
    if (s > 0.002 && k.haller < 1) felet('klipparen rullar av sig själv', `${s.toFixed(3)} m ${var_()}`)
    // Det som blir klippt, räknat för varje hel runda
    if (kla.nu && k.gar > 0.5 && k.tipp < 0.05) { const n = Math.ceil(s / 0.04) || 1; for (let j = 1; j <= n; j++) { const u = j / n, a = i12(f.x + (k.x - f.x) * u, f.z + (k.z - f.z) * u); kniven(kla.nu.m, a[0], a[1], K.knivar + 0.012) } }
  }
  kla.tid += T
  if (k.gar > 0.5) { kla.gas += T; if (kla.nu) kla.nu.tid += T }
  if (v.gor === 'väntar') kla.vantat += T
  // Katterna, medan den rullar
  if (k.gar > 0.3 && Math.abs(k.fart) > 0.1) for (const q of [R.sigge, R.katt12, R.vegas]) if (q.syns && q.y === null) { const d = Math.hypot(q.x - k.x, q.z - k.z); if (d < kla.katt) { kla.katt = d; kla.kattvid = `${q.namn} (${q.gor}) ${klocka()}` } if (d < 1.2) felet('för nära en katt', `${q.namn} (${q.gor}) ${d.toFixed(2)} m ${var_()}`) }
  const n = R.rakning, r = n['klipparen en runda'] ?? 0, klar = n['klipparen klar'] ?? 0
  if (kla.nu && klar > kla.nu.klar) { let a = 0, b = 0; for (let j = 0; j < nas.length; j++) if (nas[j]) { a++; b += kla.nu.m[j] } const andel = (100 * b) / a; kla.varv.push({ andel, tid: kla.nu.tid }); if (andel < 92) felet('klipper för lite', `${andel.toFixed(1)} procent ${klocka()}`); kla.nu = null }
  if (r > (kla.runda ?? 1)) kla.nu = { m: new Uint8Array(KN * KN), klar, tid: 0 }
  kla.runda = r
  kla.f = { x: k.x, z: k.z, yaw: k.yaw, tipp: k.tipp, haller: k.haller, gar: k.gar, bx: v.x, bz: v.z, byaw: v.yaw }
}

// Kameran går runt som en besökare: högt upp, nere på gatan, och bredvid nissarna
const kam = { x: 104, y: 58, z: -168 }, forra = new Map(), stilla = new Map(), minst = { bilbil: 9, bildjur: 9, varandra: 9, vagg: 9, bilvagg: 9 }, forsta = {}, sagda = new Map(), kort = {}
const missar = new Map()
R.logg = (vad, v) => { if (v) { const k = `${vad} ${v.namn} ${v.x.toFixed(0)},${v.z.toFixed(0)} -> ${v.malPunkt.x.toFixed(0)},${v.malPunkt.z.toFixed(0)} (${v.gor})`; missar.set(k, (missar.get(k) ?? 0) + 1) } }
let tid = 0, varst = 0, steg = 0, over = 0
for (; R.tid < sek; steg++) {
  bild()
  const m = Math.floor(R.tid / 60) % 6
  if (m < 2) { kam.x = 104 - R.tid % 120; kam.y = 45; kam.z = -120 + R.tid % 120 } else if (m === 2 || !jul || vinter) { kam.x = -46; kam.y = 1.7; kam.z = 10 } else if (R.tid % 60 < DT * 1.5) { const n = R.nissar[Math.floor(R.tid / 60) % R.nissar.length]; kam.x = n.x + 2; kam.y = 1.4; kam.z = n.z + 2; kam.bytt = R.tid }
  if (nyar) { if (!bus.repris && R.tid > sek * 0.82) { bus.repris = R.tid; tabla.repris() } himlen(DT) }
  const a = performance.now()
  R.stega(DT, kam)
  const b = performance.now() - a
  tid += b; varst = Math.max(varst, b); if (b > 4) over++
  for (const v of R.alla) {
    if (!v.syns) { forra.delete(v); stilla.delete(v); continue }
    if (v.hang) provaHang(v)
    if (!Number.isFinite(v.x + v.z + v.yaw + v.ror.fart + v.ror.svang + v.ror.blick[0] + v.ror.blick[1])) { felet('ogiltigt tal', `${v.namn} ${klocka()}`); break }
    const f = forra.get(v)
    // Långt bort flyttas de var fjärde bild, och de som trängs knuffas isär upp till nio centimeter på den tiden vid 30 bilder i sekunden. Med ojämn takt syns klivet av stegen på 7 (två meter i sekunden) i ett enda ryck
    if (f) { const s = Math.hypot(v.x - f.x, v.z - f.z), hogst = Math.max(v.ror.fart, f.fart, TAKT ? 0.6 : 2) * DS * 4.4 + 0.09 * Math.max(1, DS * 30); if (s > hogst) felet('hopp', `${v.namn} ${s.toFixed(2)} m ${vid(v)} (${v.gor})`); const w = Math.abs(vinkel(v.yaw - f.yaw)); if (w > 5.6 * DS * 4) felet('snurr', `${v.namn} ${w.toFixed(1)} rad ${vid(v)}`) }
    const F = f ?? forra.set(v, {}).get(v); F.x = v.x; F.z = v.z; F.yaw = v.yaw; F.fart = v.ror.fart
    if (v.y !== null || v.rakt) { stilla.delete(v); continue }
    if (steg % 3 === 0) {
      const d = fritt(v.x, v.z)
      if (d < minst.vagg) minst.vagg = d
      if (d < v.k.r * 0.75) felet('i väggen', `${v.namn} ${d.toFixed(2)} m ${vid(v)} (${v.gor})`)
      for (const o of R.alla) if (o !== v && o.syns && o.y === null) { const h = o.hang, f = h?.igang ? h.f : 0, e = Math.min(Math.hypot(o.x - v.x, o.z - v.z), f ? Math.hypot(o.x + Math.sin(h.yaw) * f - v.x, o.z + Math.cos(h.yaw) * f - v.z) : 9) - o.k.r - v.k.r; if (e < minst.varandra) minst.varandra = e; if (e < -0.15) felet('i varandra', `${v.namn} och ${o.namn} ${e.toFixed(2)} m ${vid(v)}`) }
    }
    for (const q of R.bilar) if (q.syns) { const e = lada(q, v.x, v.z) - v.k.r * 0.6; if (q.v > 0.3) { if (e < minst.bildjur) { minst.bildjur = e; kort.bildjur = `${v.namn} (${v.gor}) och ${q.namn} ${q.v.toFixed(1)} m/s ${vid(v)}` } if (e < 0.05) felet('påkörd', `${v.namn} (${v.gor}) av ${q.namn} ${q.v.toFixed(1)} m/s ${vid(v)}`) } else if (e < -0.12) felet('i bilen', `${v.namn} i ${q.namn} ${e.toFixed(2)} ${vid(v)}`) }
    // Fastnat: ska någonstans men kommer ingenstans
    const s = stilla.get(v) ?? stilla.set(v, { x: v.x, z: v.z, t: R.tid }).get(v)
    if (v.framme || v.vantar || v.paus > R.tid || Math.hypot(v.x - s.x, v.z - s.z) > 0.4) { s.x = v.x; s.z = v.z; s.t = R.tid } else if (R.tid - s.t > 12) { felet('fastnat', `${v.namn} ${vid(v)} (${v.gor}) på väg till ${v.malPunkt.x.toFixed(1)},${v.malPunkt.z.toFixed(1)}`); s.t = R.tid }
  }
  if (nyar) provaNyar()
  provaLov(); provaKlipp(); provaKaffe()
  if (R.katt12.syns && R.katt12.gor === 'uppfarten' && R.katt12.ror.hallning === 'sitt' && motKanten(R.katt12.x, R.katt12.z) < 0.2) felet('katten på 12 sitter ute på gatan', vid(R.katt12))
  let rullar = 0
  for (const b of R.bilar) {
    if (!b.syns) { forra.delete(b); stilla.delete(b); if (b === R.lastare) lagt.length = 0; continue }
    if (b.igang) rullar++
    else if (R.besok.includes(b) && b.syns) for (const e of lador(b)) for (const u of [-1, 1]) for (const h of [-1, 1]) { const ute = -motKanten(e.x + e.s * u * e.l + e.c * h * e.b, e.z + e.c * u * e.l - e.s * h * e.b); if (ute > 0.02) felet('besöket står ute på gatan', `${ute.toFixed(2)} m ${vid(b)}`) }
    const f = forra.get(b)
    if (f) { const s = Math.hypot(b.x - f.x, b.z - f.z); if (s > (Math.max(b.v, f.v) + 0.8) * DT * 1.35 + 0.02) felet('bilen hoppar', `${b.namn} ${s.toFixed(2)} m ${vid(b)}`); const w = Math.abs(vinkel(b.yaw - f.yaw)); if (w > Math.max(0.05, (TAKT ? 1 : 0.75) * DT)) felet('bilen vrider sig', `${b.namn} ${w.toFixed(2)} rad ${vid(b)}`) }
    const F = f ?? forra.set(b, {}).get(b); F.x = b.x; F.z = b.z; F.yaw = b.yaw; F.v = b.v
    if (steg % 3) continue
    for (const o of R.bilar) if (o !== b && o.syns) kanter(o, (x, z) => { const e = lada(b, x, z); if (e < minst.bilbil) { minst.bilbil = e; kort.bilbil = `${b.namn} och ${o.namn} ${vid(b)}` } if (e < 0.12) felet('krock', `${b.namn} och ${o.namn} ${e.toFixed(2)} m ${vid(b)}`) })
    if (b.x > -112 && b.z < 90) kanter(b, (x, z) => { const e = fritt(x, z); if (e < minst.bilvagg) { minst.bilvagg = e; kort.bilvagg = `${b.namn} ${vid(b)}` } if (e < 0.05) felet('bilen i väggen', `${b.namn} ${e.toFixed(2)} m ${vid(b)}`) })
    if (b === R.lastare) {
      tungt.ledvinkel = Math.max(tungt.ledvinkel, Math.abs(b.k.styr))
      if (Math.abs(b.k.styr) > (40 * Math.PI) / 180) felet('viker sig för mycket', `${(b.k.styr * 57.3).toFixed(0)} grader ${vid(b)}`)
      if (b.x > -112) kanter(b, (x, z) => { const e = fritt(x, z); if (e < tungt.vagg) { tungt.vagg = e; tungt.var = vid(b) } })
      provaSpar(b)
    }
    const s = stilla.get(b) ?? stilla.set(b, { t: R.tid }).get(b)
    if (!b.igang || b.v > 0.05 || stilla2()) s.t = R.tid; else if (R.tid - s.t > (b.stoppadAv === R.lastare || b.stoppadAv?.namn === 'lastare' ? 45 : 60)) { felet('bilen står still', `${b.namn} ${vid(b)} för ${b.stoppadAv?.namn ?? 'ingen'}. ${R.bilar.filter((q) => q.syns && q.igang && q !== b).map((q) => `${q.namn} vid ${q.x.toFixed(1)},${q.z.toFixed(1)} ${q.backar ? 'backar' : 'kör'} ${q.v.toFixed(1)} m/s för ${q.stoppadAv?.namn ?? 'ingen'}, sidan ${q.sidan.ut}`)}`); s.t = R.tid }
  }
  if (rullar > 2) felet('för många bilar i rörelse', klocka())
  if (nyar && R.tid < 60) {
    if (steg < 3) { forsta.sigge = Math.hypot(R.sigge.x + 24.9, R.sigge.z - 17.2) < 0.5 && !R.sigge.inne; forsta.vegas = !!R.vegas.inne; forsta.lastare = R.lastare.syns && !R.lastare.igang && R.forare.syns && R.forare.gor === 'fika' && R.forare.avst(R.lastare) < 9 && lada(R.lastare, R.forare.x, R.forare.z) > 0.3 }
    if (R.skottare.gor === 'uppfarten') forsta.skottare ??= R.tid
    if (tabla.igang.some((q) => q.nr && q.fran === 'nisse')) forsta.nissar ??= R.tid
  } else if (R.tid < 60) {
    if (steg < 3) { forsta.sigge = Math.hypot(R.sigge.x + 24.9, R.sigge.z - 17.2) < 0.5 && R.falt.gata(R.sigge.x, R.sigge.z) < -2; forsta.vegas = R.vegas.syns && Math.hypot(R.vegas.x + 47, R.vegas.z - 32) < 1.5 }
    if (R.tid < 40 && R.lastare.syns && R.lastare.x > -112) forsta.lastare ??= R.tid
    if (R.skottare.gor === 'uppfarten') forsta.skottare ??= R.tid
    if (R.nissar.filter((n) => n.ror.fart > 1.5).length > 1) forsta.nissar ??= R.tid
  }
}
const n = R.rakning, h = sek / 3600, krav = (namn, minst) => { if ((n[namn] ?? 0) < minst * h) felet('för sällan', `${namn}: ${n[namn] ?? 0}, ska vara minst ${Math.ceil(minst * h)}`) }
if (nyar) {
  for (const [k, m] of [['bus', 60], ['bus raket', 9], ['bus sned', 9], ['bus rad', 9], ['bus snopuff', 9], ['bus hjarta', 4], ['raket rakt upp', 8], ['raket på sned', 7], ['smällare i rad', 7], ['smällare i drivan', 7], ['hjärtraket', 3], ['nisse full av snö', 7], ['nisse jublar', 60], ['nisse framme', 60], ['nisse hänger', 30], ['nisse tittar upp', 15], ['vegas följer en smäll', 60], ['katt12 följer en smäll', 60], ['johnny tittar upp', 40], ['7 tittar upp', 8], ['7 uppfarten', 5], ['lastaren fikat', 1], ['besöksbil', 3]]) krav(k, m)
  if (n['sigge i fönstret'] !== 1) felet('sigge kommer hem', `${n['sigge i fönstret'] ?? 0} gånger`)
  if (sek >= 3000 && (n['nisse firar tolvslaget'] ?? 0) < R.nissar.length * 2) felet('tolvslaget', `bara ${n['nisse firar tolvslaget'] ?? 0} nissar firade`)
  if (bus.langst > 75) felet('för långt mellan busen', `${bus.langst.toFixed(0)} s`)
  if ((n['bus avbrutet'] ?? 0) > (n.bus ?? 0) * 0.2) felet('för många avbrutna bus', `${n['bus avbrutet']} av ${n.bus}`)
} else for (const [k, m] of [['sigge på vägen', 20], ['sigge stoppar', 5], ['sigge hälsar på', 6], ['sigge hemma', 3], ['katt12 på trappan', 8], ['katt12 smyger', jul ? 6 : 4], ['vegas vaktar', 15], ['vegas går rundan', 2], ['vegas utflykter', 12], ['v70 hem', 3], ['lastaren fikat', 3], ['lådcykeln en runda', 3], ['besöksbil', 18], ['besök parkerar', 2]]) krav(k, m)
if (!jul) for (const [k, m] of [['klipparen en runda', 5], ['klipparen vinkar', 10], ['klipparen ser sig om', 6], ['klipparen sitter i gräset', 12], ['klipparen sitter fast', 5], ['klipparen jublar', 8], ['klipparen springer ett varv', 5], ['klipparen ser en bil', 15], ['katt undan klipparen', 5]]) krav(k, m)
if (!jul) for (const [k, m] of [['kaffe går ut', 4], ['kaffe sätter sig', 4], ['kaffe går in', 3]]) krav(k, m)
if (!jul) for (const k of ['7 uppfarten', '7 gången', '7 taket', '7 baksidan', '7 gräsmattan']) krav(k, 8)
if (vinter && (R.nissar.length || Object.keys(n).some((k) => /nisse/.test(k)))) felet('nissar i vintervyn', `${R.nissar.length} stycken`)
if (jul && !nyar) for (const [k, m] of [['lastaren plogat uppfarten', 3], ['7 uppfarten', 8], ['7 taket', 8], ...(vinter ? [] : [['nisse hänger', kval === 'lag' ? 80 : 120], ['nisse antecknar vad den såg', kval === 'lag' ? 60 : 90], ['nisse framme', 200], ['nisse gömmer sig', 20], ['nisse antecknar', 100], ['nisse vinkar', 40]])]) krav(k, m)
if (!nyar && (n['vegas till 64'] ?? 0) * 2 < (n['vegas utflykter'] ?? 0)) felet('vegas', `bara ${n['vegas till 64']} av ${n['vegas utflykter']} utflykter till 64`)
const andel = (m) => { let n = 0; for (const q of m.values()) if (q.ja) n++; return (100 * n) / m.size }
if (!jul && sek >= 600) for (const [k, m] of Object.entries(ytan)) if (andel(m) < 85) felet('blåser inte hela tomten', `${k} ${andel(m).toFixed(0)} procent`)
for (const k of ['sigge', 'vegas', 'lastare', 'skottare', ...(jul && !vinter ? ['nissar'] : [])]) if (!forsta[k]) felet('första minuten', `${k} saknas`)
if (sek >= 600) { // Ett lopp mitt i allt: ingen på gatan, och sedan tillbaka
  const kvar = { x: R.klippning.x, z: R.klippning.z, klippte: R.klippning.gar > 0.5 }; kla.nu = null
  R.sattLopp(true); fest?.lopp(true); kla.f = null
  kor(90, () => { if (nyar) himlen(DT); R.stega(DT, kam); if (nyar) { for (const q of tabla.igang) if (q.nr && q.fran === 'nisse' && !bus.skott.has(q.nr)) { bus.skott.set(q.nr, q.slag); if (R.falt.gata(q.x, q.z) < 3) felet('bus på banan', `${q.slag} ${vid(q)}`) } } provaKlipp(true); provaKaffe(true); if (R.bilar.some((b) => b.syns)) felet('lopp', 'en bil är kvar'); for (const v of R.alla) if (v.syns && v.y === null && R.falt.gata(v.x, v.z) < 1.4) felet('lopp', `${v.namn} ${R.falt.gata(v.x, v.z).toFixed(1)} m från gatan ${vid(v)}`) })
  R.sattLopp(false); fest?.lopp(false); kla.f = null
  if (kvar.klippte && Math.hypot(kvar.x - R.klippning.x, kvar.z - R.klippning.z) > 0.05) felet('rundan tappade bort sig efter loppet', klocka())
  kor(30, (_, i) => { const d = DT * (i % 7 ? 1 : 7); if (nyar) himlen(d); R.stega(d, kam) })
}
if (sek >= 600 && jul) { // Och ett snöbollskrig: triangeln är spelets, och ingen är kvar innanför gränsen
  const { korridor } = await server.ssrLoadModule('/src/spel/snokrig/runtom.ts'), { sattKorridor } = await server.ssrLoadModule('/src/varld/liv/vagar.ts')
  sattKorridor(korridor); R.sattLopp(true); fest?.lopp(true); kla.f = null
  // De första tjugo sekunderna hinner de ut, sedan får ingen vara där
  let tid = 0, kvar = 0
  kor(90, (t) => { if (nyar) himlen(DT); R.stega(DT, kam); if (R.bilar.some((b) => b.syns)) felet('snöbollskriget', 'en bil är kvar'); if (R.sigge.syns) felet('snöbollskriget', 'regins Sigge är kvar'); if (t > 20) for (const v of R.alla) if (v.syns && v.y === null && korridor(v.x, v.z) < 0) felet('snöbollskriget', `${v.namn} på slagfältet ${vid(v)}`) })
  sattKorridor(null); R.sattLopp(false); fest?.lopp(false); kla.f = null
  kor(30, () => { if (nyar) himlen(DT); R.stega(DT, kam) })
}
if (nyar && sek >= 600) { // Tio minuter med kameran på en nisse: då är det den och kompisarna som busar, så att den som tittar får se det
  const sedda = new Set(), t1 = R.tid; let sist = t1, langst = 0
  R.foljs = 'nisse'
  kor(600, (t) => {
    const v = R.foljdNisse(), r = t < 300 ? 3.8 : 5.6, x = v.x + Math.sin(R.tid * 0.05) * r, z = v.z + Math.cos(R.tid * 0.05) * r // så långt bort är kameran i folj.ts och i smyg.ts
    kam.x += (x - kam.x) * Math.min(1, DT); kam.z += (z - kam.z) * Math.min(1, DT); kam.y = hojd(kam.x, kam.z) + 1.6; kam.sx = v.x - kam.x; kam.sz = v.z - kam.z; kam.bytt ??= -9
    if (Math.hypot(x - kam.x, z - kam.z) > 9) kam.bytt = R.tid
    himlen(DT); R.stega(DT, kam); provaNyar()
    for (const b of R.nyar.bus) if (b.fas === 'stubin' && !sedda.has(b) && b.lag.medlemmar.includes(R.foljdNisse())) { sedda.add(b); langst = Math.max(langst, R.tid - sist); sist = R.tid }
  })
  langst = Math.max(langst, R.tid - sist); R.foljs = null
  bus.foljd = `${sedda.size} gånger på tio minuter när man följer en nisse, längst ${langst.toFixed(0)} s emellan`
  if (sedda.size < 10) felet('den man följer busar för sällan', `${sedda.size} gånger`)
  if (langst > 90) felet('den man följer busar för sällan', `${langst.toFixed(0)} s emellan`)
}
if (nyar && sek >= 600) { // Fliken har sovit, klockan har ställts om, ett lopp har börjat och slutat: ingen får stå kvar i något som inte pågår längre
  const u = slump(31 + FRO), T0 = Date.UTC(2026, 11, 31, 23), legat = new Map()
  let nasta = R.tid, lopp = false, vad = ''
  R.foljs = null; kam.x = -46; kam.y = 1.7; kam.z = 10
  kor(900, () => {
    if (R.tid > nasta) {
      const w = u(); nasta = R.tid + (u() < 0.3 ? 2 * u() : 4 + 36 * u())
      if (lopp || w < 0.25) { lopp = !lopp; vad = lopp ? 'loppet börjar' : 'loppet slutar'; R.sattLopp(lopp); fest.lopp(lopp); if (lopp) tabla.avboj('folket') }
      else if (w < 0.4) { if (tabla.arRepris) tabla.stoppaRepris(); else tabla.repris(); vad = 'repris av eller på' }
      else if (w < 0.55) { R.borja(); fest.borja(); vad = 'nyår väljs igen' }
      else if (w < 0.75) { nu += 3.6e6 * 2 * u() * u(); vad = 'sidan har sovit' }
      else { const s = [-3e5, -20, -9, -2, 1, 30, 190, 199, 205][Math.floor(u() * 9)]; tabla.stoppaRepris(); nu = T0 + s * 1000; vad = `klockan är ${s} s från tolv` }
    }
    himlen(DT); R.stega(DT, kam)
    const N = R.nyar, agda = new Set(N.bus.flatMap((b) => b.prylar))
    if (N.bus.length > 2) felet('för många bus', `${vad} ${klocka()}`)
    for (const p of N.prylar) if ((p.syns || p.bar >= 0 || p.nr) && !agda.has(p)) felet('en raket blev kvar', `${vad} ${klocka()}`)
    for (const v of R.nissar) {
      const b = N.busMed(v), k = `${v.gor} ${v.ror.hallning} ${v.x.toFixed(1)},${v.z.toFixed(1)}`, s = legat.get(v)
      if (!v.syns || !v.manus) felet('nissen har inget att göra', `${v.namn} ${vad} ${vid(v)}`)
      if ((v.ror.bar || v.ror.hand || v.ror.hallning === 'huka') && !b) felet('håller i ett bus som är över', `${v.namn} ${v.gor} ${vad} ${vid(v)}`)
      if (s?.k !== k) legat.set(v, { k, t: R.tid }); else if (R.tid - s.t > 90) { felet('har stelnat', `${v.namn} ${v.gor} ${vad} ${vid(v)}`); s.t = R.tid }
    }
    for (const v of [R.vegas, R.katt12]) if (!v.inne || !v.syns || v.y === null) felet('katten är inte inne', `${v.namn} ${vad} ${vid(v)}`)
  })
}
console.log(`${vad}, ${kval}: ${(sek / 60).toFixed(0)} min på ${((performance.now() - t0) / 1000).toFixed(0)} s. Bygget ${byggt.toFixed(0)} ms. Regin ${(tid / steg).toFixed(3)} ms per bild i snitt, längst ${varst.toFixed(1)} ms, ${over} av ${steg} över 4 ms. ${R.sokare.sokningar} sökningar, ${(R.sokare.rutor / Math.max(1, R.sokare.sokningar)).toFixed(0)} rutor var.`)
console.log(`Minsta avstånd: ${Object.entries(minst).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}\n  ${Object.values(kort).join('\n  ')}`)
if (jul && !vinter) console.log(`I fönstren: ${hangt.alla} hopp (${(hangt.alla / Math.max(1, sek / 60)).toFixed(1)} i minuten, ${hangt.missar} missade första gången, ${hangt.avbrutna} avbrutna) i ${hangt.fonster.size} olika fönster på ${hangt.hus.size} hus, blecket ${hangt.lagst.toFixed(2)} till ${hangt.hogst.toFixed(2)} m upp`)
else console.log(`Lövblåsen på 7: luften når ${andel(ytan.mark).toFixed(0)} procent av ${(ytan.mark.size * RUTA * RUTA).toFixed(0)} m² mark och ${andel(ytan.tak).toFixed(0)} procent av taket. Närmast takets kant ${lov.kant.toFixed(2)} m, skorstenen ${lov.skorsten.toFixed(2)} m, takfönstret ${lov.fonster.toFixed(2)} m. Röret högst ${lov.svep.toFixed(1)} rad/s och minst ${(lov.under * 100).toFixed(0)} cm över ytan, ${lov.vagg.toFixed(2)} m från närmaste vägg eller häck (${lov.var})`)
if (!jul) console.log(`Kaffet framför 66: ute ${((kaffe.ute / kaffe.tid) * 100).toFixed(0)} procent av tiden, sitter ${((kaffe.satt / kaffe.tid) * 100).toFixed(0)} och som längst ${(kaffe.langst / 60).toFixed(1)} minuter. Fötterna glider högst ${(kaffe.fel * 1000).toFixed(1)} mm. ${kaffe.rytm}`)
if (!jul) console.log(`Gräset på 12: ${kla.varv.length} hela rundor, klippt ${Math.min(...kla.varv.map((q) => q.andel)).toFixed(1)} till ${Math.max(...kla.varv.map((q) => q.andel)).toFixed(1)} procent av ${(nas.reduce((a, b) => a + b, 0) * KRUTA * KRUTA).toFixed(1)} m² på ${(kla.varv.reduce((a, q) => a + q.tid, 0) / Math.max(1, kla.varv.length)).toFixed(0)} s med motorn på (den går ${((100 * kla.gas) / kla.tid).toFixed(0)} procent av tiden). Klipparen minst ${(kla.kant * 100).toFixed(1)} cm innanför kanten, styret ${kla.styre.toFixed(2)} m från närmaste vägg, barnets mitt ${kla.barn.toFixed(2)} m innanför kanten och ${kla.gata.toFixed(2)} m från gatan. Hjulen minst ${kla.sten.toFixed(2)} m och fötterna ${kla.fot.toFixed(2)} m från asfalten som den ritas. Till styret ${kla.grepp.map((q) => q.toFixed(3)).join(' till ')} m. Närmaste katt ${kla.katt.toFixed(2)} m, ${kla.kattvid ?? ''}, väntat ${kla.vantat.toFixed(0)} s på dem`)
console.log(`Hjullastaren: ledvinkeln högst ${(tungt.ledvinkel * 57.3).toFixed(1)} grader, hjulen spårar på ${(tungt.spar * 100).toFixed(1)} cm när (${tungt.sparvid ?? ''}), närmast en vägg ${tungt.vagg.toFixed(2)} m ${tungt.var}`)
if (nyar) {
  const g = bus.smallar.slice(1).map((t, i) => t - bus.smallar[i]).sort((a, b) => a - b), slag = {}
  for (const s of bus.skott.values()) slag[s] = (slag[s] ?? 0) + 1
  console.log(`Buset: ${bus.smallar.length} gånger, i mitten ${g[g.length >> 1]?.toFixed(0)} s emellan, tio procent under ${g[Math.floor(g.length * 0.1)]?.toFixed(0)} s och tio över ${g[Math.floor(g.length * 0.9)]?.toFixed(0)} s, längst ${bus.langst.toFixed(0)} s. Sigge inne efter ${bus.inne?.toFixed(1)} s. ${Object.entries(slag).map(([k, v]) => `${k} ${v}`).join(', ')}`)
  if (bus.foljd) console.log(`Och ${bus.foljd}.`)
  console.log(`Den som tänder på gräset: ingen närmare än ${bus.tandaren.toFixed(2)} m.`)
  console.log(`Skotten närmast: ${Object.entries(bus.minst).map(([k, v]) => `${k} ${v.toFixed(2)} (${bus.vid[k] ?? ''})`).join(', ')}`)
}
console.log('Första minuten:', JSON.stringify(forsta))
console.log(Object.entries(n).map(([k, v]) => `${k} ${v}`).sort().join(', '))
for (const [k, m] of missar) if (m > 60) felet('hittar inte ut', `${k} x${m}`)
if (missar.size) console.log('Missar: ' + [...missar].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${k} x${n}`).join('; '))
console.log(fel.size ? [...fel].map(([k, f]) => `FEL ${k}: ${f.n} gånger\n    ${f.ex.join('\n    ')}`).join('\n') : 'Inga fel.')
await server.close(); process.exit(fel.size ? 1 : 0)
