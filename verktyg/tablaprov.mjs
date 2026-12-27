// Provar tablån på nyår (src/varld/nyar/tabla.ts) utan webbläsare: nedräkningen, tolvslaget, reprisen, datumen, var raketerna startar och att skenet aldrig blinkar farligt.
//   node verktyg/tablaprov.mjs
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const server = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: `${rot}/node_modules/.vite-tablaprov` })
const { Tabla, FLEST, PROGRAM, REPRIS, program, lage, smaller, hojd } = { ...(await server.ssrLoadModule('/src/varld/nyar/tabla.ts')), ...(await server.ssrLoadModule('/src/varld/gata/hojd.ts')) }, { Sken, SMALLHOJD } = await server.ssrLoadModule('/src/varld/nyar/sken.ts'), { packa, axeln, RADER } = await server.ssrLoadModule('/src/varld/nyar/former.ts'), { TRADGARDAR, RUNTOM, LANGTBORT } = await server.ssrLoadModule('/src/varld/nyar/ramper.ts'), { AVFYRNING, FEST } = await server.ssrLoadModule('/src/varld/nyar/platser.ts'), { arNyar, narmasteTolvslag, nyttAr } = await server.ssrLoadModule('/src/varld/nyar/klocka.ts'), { slump } = await server.ssrLoadModule('/src/varld/slump.ts')
const fel = [], ska = (vad, ok) => { if (!ok) fel.push(vad) }, cet = (s) => Date.parse(`${s}+01:00`)
/** Kör en tablå med egen klocka. `se` anropas efter varje steg. */
function kor(start, sek, dt = 1 / 30, se = () => {}, fore = () => {}) {
  let nu = cet(start)
  const t = new Tabla(5, () => nu), rakna = { flest: 0, skott: 0, small: 0, skeden: [], full: 0 }
  fore(t)
  const skjut = t.skjut.bind(t)
  t.skjut = (b, om) => { const n = skjut(b, om); if (n) rakna.skott++; else if (!om) rakna.full++; return n }
  for (let s = 0; s < sek; s += dt) {
    nu += dt * 1000; t.stega(dt)
    rakna.flest = Math.max(rakna.flest, t.igang.filter((q) => q.nr).length)
    for (const q of t.smallar) if (q.tid > t.tid - dt * 0.5) rakna.small++
    if (rakna.skeden.at(-1) !== t.skede) rakna.skeden.push(t.skede)
    se(t, s)
  }
  return { t, rakna }
}
// Datumen: 29 december till och med 1 januari, svensk tid
for (const [d, vill] of [['2026-12-28T23:59:59', false], ['2026-12-29T00:00:01', true], ['2026-12-31T12:00:00', true], ['2027-01-01T23:59:00', true], ['2027-01-02T00:00:01', false], ['2026-07-01T12:00:00', false]]) ska(`${d} ${vill ? 'är inte' : 'är'} nyår`, arNyar(cet(d)) === vill)
ska('fel år', nyttAr(narmasteTolvslag(cet('2026-12-30T12:00:00'))) === 2027 && nyttAr(narmasteTolvslag(cet('2027-01-01T12:00:00'))) === 2027)
// Tolvslaget efter klockan
{
  let vid0 = null
  const { t, rakna } = kor('2026-12-31T23:59:30', 300, 1 / 30, (t, s) => { if (vid0 === null && t.skede === 'tolvslag') vid0 = s })
  ska(`tolvslaget kom ${vid0} s efter 23.59.30`, Math.abs(vid0 - 30) < 0.1)
  ska(`skedena blev ${rakna.skeden}`, rakna.skeden.join() === 'vanlig,nedrakning,tolvslag,efter')
  ska(`för få skott: ${rakna.skott}`, rakna.skott > 150)
  ska(`luften var full ${rakna.full} gånger`, rakna.full < rakna.skott * 0.05)
  ska(`${rakna.flest} samtidigt`, rakna.flest <= FLEST)
  ska('året', t.ar === 2027)
  console.log(`tolvslaget: ${rakna.skott} skott, ${rakna.small} smällar, som mest ${rakna.flest} samtidigt, fullt ${rakna.full} gånger`)
}
// En svag mobil ritar färre samtidigt (TAK i varld/nyar/index.ts), men nästan inget av programmet får falla bort
for (const tak of [30, 36]) {
  const { rakna } = kor('2026-12-31T23:59:58', PROGRAM + 5, 1 / 30, undefined, (t) => { t.tak = tak })
  ska(`med högst ${tak} samtidigt faller ${rakna.full} av ${rakna.skott} bort`, rakna.full < rakna.skott * 0.02)
}
// Varje slag blir riktiga tal till shadern, och alla skott ryms i den minsta uniformbuffert som WebGL 2 lovar
{
  const t = kor('2026-12-30T20:00:00', 1).t, tal = new Float32Array(RADER * 4)
  for (const slag of ['pion', 'krysantemum', 'palm', 'vide', 'ring', 'knaster', 'hjarta', 'komet', 'fontan', 'smallare', 'snopuff']) for (const vag of [undefined, [0, 1, 0, 3, 2, 0, 6, 1, 4]]) {
    const nr = t.skjut({ slag, x: 3, z: -4, vag, fran: 'nisse' }), q = t.igang.find((s) => s.nr === nr)
    packa(q, axeln(q, 20, 5), lage, tal.fill(NaN), 0)
    ska(`${slag} ger tal som inte är tal`, tal.every(Number.isFinite))
    q.nr = 0
  }
  ska(`${FLEST} skott tar ${FLEST * RADER * 16} byte`, FLEST * RADER * 16 <= 16384)
}
// Reprisen går när som helst, och tar slut av sig själv
{
  let bort = null
  const { rakna } = kor('2026-12-29T18:00:00', REPRIS + PROGRAM + 60, 1 / 30, (t, s) => { if (bort === null && s > 5 && !t.arRepris) bort = s }, (t) => t.repris())
  ska(`reprisens skeden: ${rakna.skeden}`, rakna.skeden.join() === 'vanlig,nedrakning,tolvslag,efter,vanlig')
  ska(`reprisen slutade efter ${bort} s`, bort > REPRIS + PROGRAM && bort < REPRIS + PROGRAM + 15)
}
// Ett vanligt kvarter: det smäller lagom ofta, och alltid något inom rimlig tid
for (const dt of [1 / 60, 1 / 24, 0.25]) {
  let sist = 0, langst = 0
  const { rakna } = kor('2026-12-30T20:00:00', 1200, dt, (t) => { if (t.smallar.length) sist = Math.max(sist, t.smallar.at(-1).tid); langst = Math.max(langst, t.tid - sist) })
  ska(`${(rakna.small / 20).toFixed(1)} smällar i minuten vid ${dt.toFixed(3)} s per bild`, rakna.small / 20 > 3 && rakna.small / 20 < 14)
  ska(`tyst i ${langst.toFixed(0)} s`, langst < 60)
}
// Varje skott som ska smälla smäller exakt en gång, hur fort eller ojämnt bilderna än kommer
{
  const hack = slump(7), takter = [24, 30, 60, 90, 120, 144].map((n) => [`${n} bilder i sekunden`, () => 1 / n])
  for (const [vad, steg] of [...takter, ['ojämn takt', () => (hack() < 0.03 ? 0.25 : 0.004 + hack() * hack() * 0.06)], ['ett steg i sekunden', () => 1]]) {
    let nu = cet('2026-12-31T23:59:50')
    const t = new Tabla(5, () => nu), vantat = new Map(), smallt = new Map(), skjut = t.skjut.bind(t), r = slump(3)
    t.skjut = (b, om) => { const nr = skjut(b, om); if (nr) { const q = t.igang.find((q) => q.nr === nr); if (smaller(q.slag)) vantat.set(nr, q.start + q.stig) } return nr }
    for (let s = 0, sist = 0, tyst = false; s < PROGRAM + 40;) {
      const dt = steg()
      s += dt; nu += dt * 1000; t.stega(dt)
      // Nissarnas smällare också, med stubiner i jämna tal: de landar mitt på gränsen mellan två bilder
      if (!tyst && s - sist > 0.5) { sist = s; t.skjut({ slag: r() < 0.5 ? 'smallare' : 'snopuff', x: 3, z: 3, fran: 'nisse', stig: [0.5, 1, 1.5, 2][Math.floor(r() * 4)] }) }
      if (s > PROGRAM + 20) { tyst = true; t.mangd = 0 }
      for (const q of t.smallar) if (q.tid === t.tid) smallt.set(q.nr, [...(smallt.get(q.nr) ?? []), q.tid - dt])
    }
    const kvar = new Set(t.igang.map((q) => q.nr)), missade = [...vantat].filter(([nr]) => !smallt.has(nr) && !kvar.has(nr)).length, dubbla = [...smallt.values()].filter((l) => l.length > 1).length, fore = [...smallt].filter(([nr, [fran]]) => fran > vantat.get(nr) + 1e-6).length
    ska(`${vad}: ${missade} av ${vantat.size} skott smällde aldrig, ${dubbla} smällde flera gånger och ${fore} för sent`, vantat.size > 300 && !missade && !dubbla && !fore)
  }
}
// Den som pausat eller haft fliken dold mitt i tolvslaget får inte allt den missat i samma ögonblick
{
  let nu = cet('2026-12-31T23:59:58')
  const t = new Tabla(5, () => nu), skjut = t.skjut.bind(t)
  let skott = 0
  t.skjut = (b, om) => { const nr = skjut(b, om); if (nr) skott++; return nr }
  const ga = (sek) => { for (let s = 0; s < sek; s += 1 / 30) { nu += 1000 / 30; t.stega(1 / 30) } }
  ga(20); skott = 0
  nu += 30e3; t.stega(1 / 30)
  ska(`${skott} skott på en gång efter ett uppehåll`, skott <= 12)
  skott = 0; ga(20)
  ska(`bara ${skott} skott på tjugo sekunder efter ett uppehåll`, skott > 25)
}
// Programmet är likadant för alla, och inget smäller nere bland husen
{
  const a = JSON.stringify(program()), p = program(), q = { x: 0, y: 0, z: 0 }
  ska('programmet skiljer sig mellan två', a === JSON.stringify(program()))
  ska('något smäller för lågt', p.every(({ s }) => !smaller(s.slag) || s.my > 25))
  const { t } = kor('2026-12-30T20:00:00', 60)
  t.skjut({ slag: 'pion', x: 0, z: 0, fran: 'nisse', vag: [0, 1, 0, 3, 2, 0, 6, 1, 4, 9, 1, 4], stig: 2 })
  const s = t.igang.find((s) => s.vag); lage(s, 2, q)
  ska('den sneda raketen slutar fel', Math.hypot(q.x - 9, q.y - 1, q.z - 4) < 1e-6 && s.mx === 9)
}
// Ingen raket startar i ett hus, i en bod, under ett träd eller på gatan, och inga bomber slår ut nere bland taken
{
  const json = (f) => JSON.parse(readFileSync(`${rot}/data/${f}.json`, 'utf8')), karta = json('gatukarta'), gata = json('gata')
  const strack = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) }
  const inne = (x, z, p) => p.reduce((c, a, i) => { const b = p[(i + 1) % p.length]; return (a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !c : c }, false)
  const till = (x, z, p) => (inne(x, z, p) ? 0 : Math.min(...p.map((a, i) => strack(x, z, a, p[(i + 1) % p.length]))))
  const bodar = gata.tomter.flatMap((t) => t.bodar ?? []), trad = [...gata.tomter.flatMap((t) => t.trad ?? []), ...gata.gemensamt.trad]
  const fritt = (vad, x, z) => {
    const hus = Math.min(...karta.hus.map((h) => till(x, z, h.form))), bod = Math.min(...bodar.map((b) => till(x, z, b.poly))), vag = Math.min(...karta.vagar.flatMap((v) => v.slice(1).map((b, i) => strack(x, z, v[i], b)))), krona = Math.min(...trad.map((t) => Math.hypot(t.x - x, t.z - z) - t.kronradie))
    ska(`${vad} (${x.toFixed(0)}, ${z.toFixed(0)}) ligger ${hus.toFixed(1)} m från ett hus, ${bod.toFixed(1)} från en bod, ${vag.toFixed(1)} från gatans mitt och ${krona.toFixed(1)} från en krona`, hus > 4 && bod > 1.5 && vag > 8 && krona > 0.5)
  }
  for (const [x, z] of TRADGARDAR) fritt('trädgården', x, z)
  for (const [x, z] of [...RUNTOM, ...LANGTBORT]) fritt('kvarteret', x, z)
  // Vyn över hela gatan är det första besökaren ser: dit når ingen bomb
  const { HELA } = await server.ssrLoadModule('/src/app/titta/tur.ts')
  for (const [x, z] of [...TRADGARDAR, ...RUNTOM, ...LANGTBORT]) ska(`(${x}, ${z}) smäller ${Math.hypot(x - HELA.fran[0], z - HELA.fran[2]).toFixed(0)} m från vyn över hela gatan`, Math.hypot(x - HELA.fran[0], z - HELA.fran[2]) > 85)
  const egna = program().map((q) => q.s)
  for (const s of egna) { fritt('programmet', s.x, s.z); if (smaller(s.slag)) ska(`${s.slag} når ner till ${(s.my - s.storlek - hojd(s.mx, s.mz)).toFixed(0)} m över marken`, s.storlek === undefined || s.my - s.storlek - hojd(s.mx, s.mz) > 12) }
  ska('någon skjuter mitt bland grannarna', egna.every((s) => Math.hypot(s.x - FEST.x, s.z - FEST.z) > FEST.r + 8))
  ska('mitten är tom', egna.filter((s) => Math.hypot(s.x - AVFYRNING.x, s.z - AVFYRNING.z) < AVFYRNING.r).length > 100)
  const slut = egna.filter((s) => s.slag === 'vide' && s.farg?.[0] === 1).length
  ska(`bara ${slut} tårpilar i guld`, slut > 10)
}
// Skenet över snön: aldrig fler än tre blixtar på en sekund, varken under det stora fyrverkeriet eller en tät kväll, på någon plats eller nivå. En blixt är tio procent upp och ner igen (WCAG 2.3.1)
{
  const PLATSER = [[-31, -1], [-50, 30], [0, -40], [-70, 90], [70, -100], [-90, -20]]
  for (const [vad, start, sek, stora, dt, lugn = false] of [['tolvslaget', '2026-12-31T23:59:58', PROGRAM + 12, 2, 1 / 60], ['tolvslaget i hog', '2026-12-31T23:59:58', PROGRAM + 12, 3, 1 / 60], ['tolvslaget på en långsam mobil', '2026-12-31T23:59:58', PROGRAM + 12, 2, 1 / 20], ['tolvslaget för den som vill ha lugnt', '2026-12-31T23:59:58', PROGRAM + 12, 2, 1 / 60, true], ['natten efter', '2027-01-01T00:05:00', 600, 2, 1 / 30]]) {
    const sken = new Sken(stora, lugn), bana = PLATSER.map(() => ({ lagst: 9, hogst: 0, upp: true, blixtar: [], flest: 0 })), st = { hogst: 0, hopp: 0 }
    let forra = null
    kor(start, sek, dt, (t) => {
      sken.stega(t, 0, 0)
      PLATSER.forEach(([x, z], i) => {
        let y = 0.045
        const h = hojd(x, z)
        for (const l of sken.lampor.slice(0, -1)) { const dy = l.y - h, d = Math.hypot(l.x - x, dy, l.z - z); y += (0.27 * dy / d ** 3) * (0.2126 * l.r + 0.7152 * l.g + 0.0722 * l.b) }
        y = Math.min(1, y * 1.25)
        const b = bana[i]
        st.hogst = Math.max(st.hogst, y)
        if (!i && forra !== null) st.hopp = Math.max(st.hopp, (y - forra) * (1 / 30) / dt)
        if (!i) forra = y
        if (b.upp) { b.hogst = Math.max(b.hogst, y); if (y < b.hogst - 0.1) { b.upp = false; b.lagst = y; b.blixtar.push(t.tid); while (b.blixtar[0] < t.tid - 1) b.blixtar.shift(); b.flest = Math.max(b.flest, b.blixtar.length) } }
        else { b.lagst = Math.min(b.lagst, y); if (y > b.lagst + 0.1) { b.upp = true; b.hogst = y } }
      })
    }, (t) => { if (lugn) t.mangd = 0.5 })
    const flest = Math.max(...bana.map((b) => b.flest))
    ska(`${vad}: ${flest} blixtar på en sekund`, flest <= 3)
    ska(`${vad}: snön blir ${st.hogst.toFixed(2)}`, st.hogst > 0.12 && st.hogst < 0.85)
    if (lugn) ska(`${vad}: skenet stiger ${st.hopp.toFixed(3)} på en trettiondel`, st.hopp < 0.05)
    ska(`${vad}: skenet hoppar ${st.hopp.toFixed(2)} på en trettiondel`, st.hopp < 0.2)
    console.log(`skenet, ${vad}: som mest ${flest} blixtar på en sekund, ljusaste snön ${st.hogst.toFixed(2)}, brantast ${st.hopp.toFixed(3)} på en trettiondels sekund`)
  }
}
// Raketen som far iväg på sned lyser, har svans och slutar i en snöpuff. Och det som väntar på att skjutas från gräset går att avboka
{
  const vag = Array.from({ length: 21 }, (_, i) => [-20 + i * 0.7, 0.5, 5 + Math.sin(i)]).flat(), sken = new Sken(3), ljus = [], rader = new Float32Array(RADER * 4)
  let nr = 0
  const { t } = kor('2026-12-30T20:00:00', 2.3, 1 / 30, (t) => { sken.stega(t, -20, 10); ljus.push(sken.lampor.at(-1).r) }, (t) => { t.mangd = 0; nr = t.skjut({ slag: 'snopuff', fran: 'nisse', x: -20, z: 5, y: 0.5, vag, stig: 2.4, storlek: 1.7 }) })
  packa(t.igang.find((q) => q.nr === nr), [0, 1, 0], lage, rader, 0)
  ska(`den sneda raketen lyser ${Math.max(...ljus).toFixed(2)}`, Math.max(...ljus) > 3)
  ska('den sneda raketen har ingen svans', rader[11 * 4 + 3] > 0)
  const { rakna } = kor('2026-12-30T20:00:00', 6, 1 / 30, (t, s) => { if (s < 0.02) t.avboj('folket') }, (t) => { t.mangd = 0; for (let i = 0; i < 5; i++) t.skjut({ slag: 'pion', fran: 'folket', x: -30, z: 5, stig: 1 }, 1 + i * 0.3) })
  ska(`${rakna.small} skott kom fast de var avbokade`, rakna.small === 0)
}
// En matta av smällare alldeles intill kameran: samma gräns för det lilla ljuset vid marken
{
  const sken = new Sken(2), b = { lagst: 9, hogst: 0, upp: true, blixtar: [], flest: 0 }
  kor('2026-12-30T20:00:00', 12, 1 / 60, (t, s) => {
    if (s > 1 && Math.floor(s * 9) !== Math.floor((s - 1 / 60) * 9)) t.skjut({ slag: 'smallare', x: 2, z: 0, fran: 'nisse', stig: 0.3 })
    sken.stega(t, 0, 0)
    const l = sken.lampor.at(-1), y = Math.min(1, 0.05 + (0.27 * SMALLHOJD / 1.5 ** 3) * l.g)
    if (b.upp) { b.hogst = Math.max(b.hogst, y); if (y < b.hogst - 0.1) { b.upp = false; b.lagst = y; b.blixtar.push(t.tid); while (b.blixtar[0] < t.tid - 1) b.blixtar.shift(); b.flest = Math.max(b.flest, b.blixtar.length) } }
    else { b.lagst = Math.min(b.lagst, y); if (y > b.lagst + 0.1) { b.upp = true; b.hogst = y } }
  }, (t) => { t.mangd = 0 })
  ska(`smällarna i snön: ${b.flest} blixtar på en sekund`, b.flest > 0 && b.flest <= 3)
}
// Gokartens bana utanför gatan: ingen raket startar närmare den än 30 meter, varken i tolvslaget, runt om eller vid målet
{
  const { raketplats } = await server.ssrLoadModule('/src/spel/gokart/nyar.ts'), { TRAKTHINDER } = await server.ssrLoadModule('/src/varld/trakten/hinder.ts'), { inne } = await server.ssrLoadModule('/src/spel/gokart/banor/gemensamt.ts'), { skapaBana } = await server.ssrLoadModule('/src/spel/gokart/bana.ts')
  // Den som flyttas hamnar aldrig i ett hus
  const stora = raketplats(skapaBana('jul', 'lopp', true, 'stora'))
  for (const [x, z] of [...TRADGARDAR, ...RUNTOM, ...LANGTBORT, ...program().map(({ s }) => [s.x, s.z])]) { const q = stora(x, z); if (q.x !== x || q.z !== z) ska(`raketen från ${x.toFixed(0)}, ${z.toFixed(0)} flyttas in i ett hus`, !TRAKTHINDER.hus.some((k) => inne(q.x, q.z, k))) }
  const punkter = Array.from({ length: 900 }, (_, i) => { const v = (i / 900) * Math.PI * 2; return { x: -30 + Math.cos(v) * 110 + Math.cos(v * 5) * 30, z: -40 + Math.sin(v) * 190 } }), avst = (x, z) => Math.min(...punkter.map((p) => Math.hypot(p.x - x, p.z - z)))
  let skott = 0, flyttade = 0, narmast = 1e9
  const las = new Set()
  kor('2026-12-31T23:59:30', 330, 1 / 20, (t, s) => {
    if (Math.floor(s / 40) !== Math.floor((s - 1 / 20) / 40)) t.salut(-30 + 110 * Math.cos(s), -40 + 190 * Math.sin(s), 1)
    for (const q of t.igang) if (q.nr && !las.has(q.nr) && q.slag !== 'fontan') { las.add(q.nr); skott++; narmast = Math.min(narmast, avst(q.x, q.z)); ska(`raketen från ${q.x.toFixed(0)}, ${q.z.toFixed(0)} startar under marken`, Math.abs(q.y - hojd(q.x, q.z)) < 0.5) }
  }, (t) => { const f = raketplats({ punkter }); t.flytta = (x, z) => { const q = f(x, z); if (q.x !== x || q.z !== z) flyttade++; return q } })
  ska(`en raket startar ${narmast.toFixed(1)} m från banan`, narmast >= 30)
  ska(`för få skott att pröva (${skott}, ${flyttade} flyttade)`, skott > 200 && flyttade > 50)
}
await server.close()
console.log(fel.length ? `FEL:\n  ${fel.join('\n  ')}` : 'Inga fel')
process.exit(fel.length ? 1 : 0)
