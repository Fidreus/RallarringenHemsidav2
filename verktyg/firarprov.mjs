// Provar grannarna som firar på gräset (src/varld/liv/firare/festen.ts) utan webbläsare: ingen lämnar sin plats utom den som tänder, ingen är nära en låda som
// skjuter, ingen går genom träd eller stenar, ingen står i någon annan, och allt som ska hända händer. Också när fliken har sovit över tolvslaget.
//   node verktyg/firarprov.mjs [sekunder] [lag|mellan|hog] [bilder per sekund]
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..'), SEK = Number(process.argv[2] ?? 3600), NIVA = process.argv[3], TAKT = Number(process.argv[4] ?? 30)
const server = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: `${rot}/node_modules/.vite-firarprov` })
const { Fest, GEST, SAKERT, VAGEN, BORD, ELD, MARSCHALLER, LADPLATSER, RING } = await server.ssrLoadModule('/src/varld/liv/firare/festen.ts'), { Tabla, PROGRAM, REPRIS } = await server.ssrLoadModule('/src/varld/nyar/tabla.ts'), { FEST, AVFYRNING } = await server.ssrLoadModule('/src/varld/nyar/platser.ts')
const { skapaFalt, vinkel } = await server.ssrLoadModule('/src/varld/liv/vagar.ts'), { skapaBana } = await server.ssrLoadModule('/src/spel/gokart/bana.ts')
const fel = new Map(), cet = (s) => Date.parse(`${s}+01:00`), ANTAL = { lag: 4, mellan: 7, hog: 9 }
const felet = (slag, text) => { const f = fel.get(slag) ?? fel.set(slag, { n: 0, ex: [] }).get(slag); f.n++; if (f.ex.length < 4) f.ex.push(text) }, ska = (vad, ok) => { if (!ok) felet(vad, '') }
const falt = skapaFalt('jul'), namn = Object.keys(GEST).filter((k) => k !== 'antal')

// Platserna: fritt runt alla som står, runt bordet, elden, marschallerna och lådorna, och längs vägen
{
  const f = new Fest(9, new Tabla(1, () => cet('2026-12-30T20:00:00')))
  for (const p of f.folk) { ska(`${p.nr} står utanför festen`, Math.hypot(p.hem.x - FEST.x, p.hem.z - FEST.z) < FEST.r); if (falt.fritt(p.hem.x, p.hem.z) < 0.6) felet('står i något', `${p.nr} ${falt.fritt(p.hem.x, p.hem.z).toFixed(2)} m`) }
  for (const [vad, q, r] of [['bordet', BORD, 0.7], ['elden', ELD, 0.6], ...MARSCHALLER.map(([x, z], i) => [`marschall ${i}`, { x, z }, 0.35]), ...LADPLATSER.map((q, i) => [`låda ${i}`, q, 0.5])]) {
    if (falt.fritt(q.x, q.z) < r) felet('står i något', `${vad} ${falt.fritt(q.x, q.z).toFixed(2)} m`)
    for (const p of f.folk) if (Math.hypot(p.hem.x - q.x, p.hem.z - q.z) < r + 0.3) felet('för nära', `${p.nr} och ${vad} ${Math.hypot(p.hem.x - q.x, p.hem.z - q.z).toFixed(2)} m`)
  }
  for (const q of LADPLATSER) ska('en låda står utanför avfyrningen', Math.hypot(q.x - AVFYRNING.x, q.z - AVFYRNING.z) < AVFYRNING.r)
  for (let i = 1; i < VAGEN.length; i++) if (!falt.rakt(VAGEN[i - 1].x, VAGEN[i - 1].z, VAGEN[i].x, VAGEN[i].z, 0.6)) felet('vägen är inte fri', `del ${i}`)
}
// Gokartbanan får inte gå genom festen eller avfyrningen, och i fri körning står allt innanför staketet runt gräset
{
  const b = skapaBana('jul'), nara = (q) => Math.min(...b.punkter.map((p) => Math.hypot(p.x - q.x, p.z - q.z))), sida = (a, b, c) => Math.sign((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)), P = ([x, z]) => ({ x, z })
  const tillvagg = (v, q) => { const a = P(v.a), b = P(v.b), dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(q.x - a.x - dx * t, q.z - a.z - dz * t) }
  const f9 = new Fest(9, new Tabla(1, () => cet('2026-12-30T20:00:00')))
  for (const lage of ['lopp', 'fri']) for (const [vad, q, r] of [...f9.folk.map((p) => [`${p.nr}`, p.hem, 0.5]), ['bordet', BORD, 0.7], ['elden', ELD, 0.3], ...MARSCHALLER.map((m, i) => [`marschall ${i}`, P(m), 0.3]), ...LADPLATSER.map((q, i) => [`låda ${i}`, q, 0.5]), ...VAGEN.map((q, i) => [`vägen ${i}`, q, 0.6])]) for (const v of skapaBana('jul', lage).vaggar) {
    if (tillvagg(v, q) < r) felet('för nära staketet', `${lage} ${vad} ${tillvagg(v, q).toFixed(2)} m (${v.slag})`)
    if (sida(P(v.a), P(v.b), q) !== sida(P(v.a), P(v.b), RING) && sida(q, RING, P(v.a)) !== sida(q, RING, P(v.b))) felet('på banans sida av staketet', `${lage} ${vad} (${v.slag})`)
  }
  const f = nara(FEST), a = nara(AVFYRNING)
  console.log(`gokartbanans mittlinje: ${f.toFixed(1)} m från festen, ${a.toFixed(1)} m från avfyrningen`)
  ska('banan går genom festen', f > FEST.r + 4); ska('banan går genom avfyrningen', a > AVFYRNING.r + 4)
}

/** Kör en kväll. `se(fest, tabla, s)` efter varje steg. */
function kor(start, sek, antal, dt, se = () => {}, fore = () => {}) {
  let nu = cet(start)
  const T = new Tabla(5, () => nu), F = new Fest(antal, T), har = new Set(), handelser = new Set(), forra = F.folk.map((p) => ({ x: p.x, z: p.z, yaw: p.yaw })), m = { nara: 99, vagg: 99, varandra: 99, borta: 0, tartor: 0, fontaner: 0, skalar: 0, bloss: 0, senast: '', tandare: new Set(), ljus: 9 }, tanda = new Set()
  fore(F, T)
  for (let s = 0; s < sek; s += dt) {
    nu += dt * 1000; T.stega(dt); F.stega(dt)
    const tid = `${start.slice(11)}+${s.toFixed(1)}`
    for (const p of F.folk) {
      if (!Number.isFinite(p.x + p.z + p.yaw + p.fart + p.svang + p.blick[0] + p.blick[1])) { felet('ogiltigt tal', `${p.nr} ${tid}`); return { F, T, har, handelser, m } }
      const f = forra[p.nr], d = Math.hypot(p.x - f.x, p.z - f.z), v = Math.abs(vinkel(p.yaw - f.yaw)), ute = F.arende?.vem === p
      if (d > 3.3 * dt + 0.012 && !F.hoppat) felet('hopp', `${p.nr} ${d.toFixed(2)} m ${tid} ${F.arende?.steg ?? ''}`)
      if (v > 3.4 * dt + 0.01 && !F.hoppat) felet('snurr', `${p.nr} ${v.toFixed(2)} rad ${tid}`)
      f.x = p.x; f.z = p.z; f.yaw = p.yaw
      const bort = Math.hypot(p.x - p.hem.x, p.z - p.hem.z)
      if (!ute) { m.borta = Math.max(m.borta, bort); if (bort > 0.5) felet('lämnar sin plats', `${p.nr} ${bort.toFixed(2)} m ${tid}`) }
      const fri = falt.fritt(p.x, p.z); m.vagg = Math.min(m.vagg, fri); if (fri < 0.4) felet('går genom något', `${p.nr} ${fri.toFixed(2)} m vid ${p.x.toFixed(1)},${p.z.toFixed(1)} ${tid}`)
      for (const q of [BORD, ELD]) { const e = Math.hypot(p.x - q.x, p.z - q.z); if (e < 0.6) felet('i bordet eller elden', `${p.nr} ${e.toFixed(2)} m ${tid}`) }
      for (const [x, z] of MARSCHALLER) { const e = Math.hypot(p.x - x, p.z - z); m.ljus = Math.min(m.ljus, e); if (e < 0.35) felet('trampar på en marschall', `${p.nr} ${e.toFixed(2)} m ${tid}`) }
      for (const o of F.folk) if (o.nr > p.nr) { const e = Math.hypot(o.x - p.x, o.z - p.z); m.varandra = Math.min(m.varandra, e); if (e < 0.38) felet('i varandra', `${p.nr} och ${o.nr} ${e.toFixed(2)} m ${tid}`) }
      for (const l of F.lador) if (l.tand >= 0 && F.tid >= l.fran && F.tid < l.till) { const e = Math.hypot(p.x - l.x, p.z - l.z); m.nara = Math.min(m.nara, e); if (e < SAKERT) felet('för nära en låda som skjuter', `${p.nr} ${e.toFixed(1)} m ${tid}`) }
      p.g.forEach((w, i) => { if (w > 0.5) har.add(namn[i]); if (!(w >= 0 && w <= 1)) felet('gest utanför 0 till 1', `${namn[i]} ${w}`) })
      if (p.bloss > 0) m.bloss += dt
    }
    F.hoppat = false
    // Under det stora programmet är alla på gräset
    if (T.skede === 'tolvslag') for (const p of F.folk) if (Math.hypot(p.x - FEST.x, p.z - FEST.z) > FEST.r) felet('inte på gräset vid tolvslaget', `${p.nr} ${tid}`)
    for (const l of F.lador) if (l.tand >= 0 && !tanda.has(l.tand)) { tanda.add(l.tand); m.tandare.add(F.arende?.vem.nr); m[l.slag === 'tarta' ? 'tartor' : 'fontaner']++ }
    if (F.handelse !== m.senast) { if (F.handelse === 'skal') m.skalar++; m.senast = F.handelse }
    handelser.add(F.handelse)
    const i = F.intresse(); if (!(i >= 0.6 && i <= 1) || !F.gor()) felet('intresse eller text saknas', `${i} ${F.gor()}`)
    const sov = se(F, T, s) // svarar den med ett tal har sidan sovit så många sekunder
    if (sov > 0) { nu += sov * 1000; F.hoppat = true }
  }
  return { F, T, har, handelser, m }
}
for (const niva of NIVA ? [NIVA] : ['lag', 'mellan', 'hog']) {
  const n = ANTAL[niva], rad = (k) => `${k.m.tartor} tårtor, ${k.m.fontaner} fontäner, ${k.m.skalar} skålar, tomtebloss ${(k.m.bloss / SEK).toFixed(1)} i snitt. Som minst ${k.m.varandra.toFixed(2)} m mellan två, ${k.m.vagg.toFixed(2)} m till ett hinder, ${k.m.ljus.toFixed(2)} m till en marschall, ${k.m.nara.toFixed(1)} m till en låda som skjuter`
  // En vanlig timme
  const v = kor('2026-12-30T19:00:00', SEK, n, 1 / TAKT)
  console.log(`${niva}, vanlig kväll: ${rad(v)}`)
  if (SEK >= 1800) {
    ska(`${niva}: ${v.m.tartor} tårtor och ${v.m.fontaner} fontäner på en timme`, v.m.tartor > 5 && v.m.fontaner > 2); ska(`${niva}: ${v.m.skalar} skålar`, v.m.skalar > 15); ska(`${niva}: bara ${v.m.tandare.size} tänder`, v.m.tandare.size === (n > 4 ? 2 : 1))
    for (const g of ['prata', 'fickor', 'frusen', 'glas', 'bloss', 'peka', 'oron', 'skal', 'dricka', 'bara', 'tand', 'boj', 'skratt', 'nick', ...(n > 8 ? ['krok'] : [])]) ska(`${niva}: ingen ${g} på en timme`, v.har.has(g))
  }
  for (const h of ['pratar', 'skal', 'bloss', 'tander', 'tittar']) ska(`${niva}: aldrig ${h}`, SEK < 1800 || v.handelser.has(h))
  // Nyårsafton över tolvslaget, och en repris när som helst: också när han som tänder är som längst bort
  const t = kor('2026-12-31T23:50:00', 1200, n, 1 / TAKT)
  for (const g of ['rakna', 'jubel', 'hopp', 'kram']) ska(`${niva}: ingen ${g} vid tolvslaget`, t.har.has(g))
  for (const h of ['raknar', 'tolvslag']) ska(`${niva}: aldrig ${h}`, t.handelser.has(h))
  for (const vid of ['hamta', 'dit', 'stall', 'tand', 'hem']) {
    let klar = false, borta = null
    const k = kor('2026-12-30T21:00:00', 420, n, 1 / TAKT, (F, T, s) => { if (!klar && F.arende?.steg === vid && F.arende.t > 0.4 && (vid !== 'dit' || F.arende.vem.z < -14)) { klar = true; T.repris() } if (klar && T.skede === 'tolvslag' && borta === null) borta = Math.max(...F.folk.map((p) => Math.hypot(p.x - p.hem.x, p.z - p.hem.z))) })
    ska(`${niva}: reprisen kom aldrig medan han höll på med ${vid}`, klar); ska(`${niva}: ${borta?.toFixed(1)} m från sin plats när klockan slog, avbruten i ${vid}`, borta !== null && borta < 1.5); ska(`${niva}: reprisen tog inte slut`, !k.T.arRepris && 420 > REPRIS + PROGRAM + 60)
  }
  // Ett lopp mitt i alltihop: han står på sin plats direkt, och ingen går någonstans så länge det pågår
  let lopp = 0
  kor('2026-12-30T21:00:00', 400, n, 1 / TAKT, (F, T, s) => { if (!lopp && F.arende?.steg === 'dit' && F.arende.t > 4) { lopp = s; F.lopp(true); F.hoppat = true } if (lopp && s < lopp + 180 && s > lopp && F.arende) felet('går iväg i ett lopp', `${s}`); if (lopp && s > lopp + 180) F.lopp(false) })
  ska(`${niva}: loppet började aldrig`, lopp > 0)
  // Fliken sover medan han är ute, och vaknar en halv minut in i tolvslaget: då står han hos de andra och springer inte omkring under det stora fyrverkeriet
  let somnade = 0, langst = 0
  kor('2026-12-31T23:40:00', 900, n, 1 / TAKT, (F, T, s) => { if (!somnade && F.arende?.steg === 'dit' && F.arende.vem.z < -12 && (T.kvar ?? 999) > 80) { somnade = s; return T.kvar + 30 } if (somnade && T.skede === 'tolvslag') for (const p of F.folk) langst = Math.max(langst, Math.hypot(p.x - p.hem.x, p.z - p.hem.z)) })
  ska(`${niva}: han var aldrig ute när sidan skulle somna`, somnade > 0); ska(`${niva}: ${langst.toFixed(1)} m från sin plats när sidan vaknade mitt i tolvslaget`, langst < 0.6)
}
await server.close()
console.log(fel.size ? `FEL:\n${[...fel].map(([k, f]) => `  ${k}${f.n > 1 ? ` (${f.n} gånger)` : ''}${f.ex.filter(Boolean).length ? `: ${f.ex.join(', ')}` : ''}`).join('\n')}` : 'Inga fel')
process.exit(fel.size ? 1 : 0)
