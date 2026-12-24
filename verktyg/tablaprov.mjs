// Provar tablån på nyår (src/varld/nyar/tabla.ts) utan webbläsare: nedräkningen, tolvslaget, reprisen och datumen.
//   node verktyg/tablaprov.mjs
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const server = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: `${rot}/node_modules/.vite-tablaprov` })
const { Tabla, FLEST, PROGRAM, REPRIS, program, lage } = await server.ssrLoadModule('/src/varld/nyar/tabla.ts'), { arNyar, narmasteTolvslag, nyttAr } = await server.ssrLoadModule('/src/varld/nyar/klocka.ts')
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
// Programmet är likadant för alla, och inget smäller nere bland husen
{
  const a = JSON.stringify(program()), p = program(), q = { x: 0, y: 0, z: 0 }
  ska('programmet skiljer sig mellan två', a === JSON.stringify(program()))
  ska('något smäller för lågt', p.every(({ s }) => s.my > 25))
  const { t } = kor('2026-12-30T20:00:00', 60)
  t.skjut({ slag: 'pion', x: 0, z: 0, fran: 'nisse', vag: [0, 1, 0, 3, 2, 0, 6, 1, 4, 9, 1, 4], stig: 2 })
  const s = t.igang.find((s) => s.vag); lage(s, 2, q)
  ska('den sneda raketen slutar fel', Math.hypot(q.x - 9, q.y - 1, q.z - 4) < 1e-6 && s.mx === 9)
}
await server.close()
console.log(fel.length ? `FEL:\n  ${fel.join('\n  ')}` : 'Inga fel')
process.exit(fel.length ? 1 : 0)
