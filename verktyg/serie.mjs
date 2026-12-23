// Tar många bilder av den färdiga sidan i en enda sidladdning. Mycket snabbare än foto.mjs, som bygger alla shaders på nytt varje gång.
// node verktyg/serie.mjs <mapp> "kvalitet=hog&tid=5" 960x540 <namn>:<lage>:<kam>[:<bilder>] ...
// kam: en vy (gatan, entre, uppfarten, ovan, granen), ref-dronare, ref-kvall eller x,y,z,mot x,y,z,bildvinkel i husramen. a>b åker från den ena till den andra.
// FOTO_SIDA=studio.html visar bara en del i taget: grund blir då t.ex. "modul=gata/husA&kvalitet=lag", och kam får även vara hus40, bak40, foto4 eller film-f067 (se studio.ts).
// FOTO_ADRESS väljer en annan server än port 5173, FOTO_TID längsta väntan i sekunder. FOTO_DELAR=1 skriver ut trianglar och ritanrop per del.
// Skriver ut det som går över budgeten i src/app/budget.ts.
// Varje bild sparas direkt som <mapp>/<namn>.png. Delar lås med foto.mjs: högst två webbläsare samtidigt.
import { createRequire } from 'node:module'
import { riktigaGranser } from './riktig.mjs'
import { closeSync, mkdirSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs'
const require = createRequire(import.meta.url)
let pw
try { pw = require('playwright') } catch { pw = require(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright') }
const [mapp, grund = '', matt = '960x540', ...tagningar] = process.argv.slice(2)
if (!tagningar.length) { console.error('node verktyg/serie.mjs mapp "kvalitet=hog" 960x540 namn:lage:kam[:bilder] ...'); process.exit(2) }
const [b, h] = matt.split('x').map(Number), lista = tagningar.map((t) => { const [namn, lage, kam, bilder] = t.split(':'); return { namn, lage, kam, bilder: Number(bilder ?? (/kvalitet=(lag|mellan)/.test(grund) ? 3 : 12)) } })
const lasmapp = new URL('../.foto/', import.meta.url).pathname
mkdirSync(lasmapp, { recursive: true })
mkdirSync(mapp, { recursive: true })
let las
for (; !las;) {
  for (const n of [1, 2]) {
    const f = `${lasmapp}las${n}`
    try { const fd = openSync(f, 'wx'); writeSync(fd, String(process.pid)); closeSync(fd); las = f; break } catch {
      try { const p = Number(readFileSync(f, 'utf8')); try { process.kill(p, 0) } catch { if (p) unlinkSync(f) } } catch {}
    }
  }
  if (!las) await new Promise((r) => setTimeout(r, 300))
}
const slapp = () => { try { unlinkSync(las) } catch {} }
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { slapp(); process.exit(1) })
let kod = 0
const lasare = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
try {
  const s = await lasare.newPage({ viewport: { width: b, height: h } }), grans = Number(process.env.FOTO_TID ?? 240) * 1000
  await s.addInitScript(riktigaGranser)
  s.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 600)) })
  s.on('pageerror', (e) => console.log('[pageerror]', String(e.stack ?? e).slice(0, 800)))
  const t = Date.now()
  await s.goto(`${process.env.FOTO_ADRESS ?? 'http://localhost:5173/'}${process.env.FOTO_SIDA ?? 'index.html'}?foto&ui=0${process.env.FOTO_SIDA ? '' : '&ram=66'}&bilder=1&lage=${lista[0].lage}&kam=${lista[0].kam}&${grund}`, { waitUntil: 'domcontentloaded' })
  await s.waitForFunction('window.__foto?.klar || window.__foto?.fel', null, { timeout: grans })
  const fel = await s.evaluate('window.__foto.fel')
  if (fel) throw new Error(fel)
  console.log(`laddad på ${(Date.now() - t) / 1000} s`)
  for (const o of lista) {
    const t1 = Date.now(), i = await s.evaluate((o) => window.__foto.ta(o), o)
    await s.screenshot({ path: `${mapp}/${o.namn}.png` })
    console.log(JSON.stringify({ bild: `${mapp}/${o.namn}.png`, sek: (Date.now() - t1) / 1000, ms: i.ms, trianglar: i.trianglar, anrop: i.anrop, program: i.program, bildminneMB: i.bildminne, fel: i.fel }))
    if (process.env.FOTO_DELAR) console.log(`  per del (trianglar/ritanrop): ${i.delar}\n  senaste skuggkartan: ${i.skugga || 'ingen'}`)
    if (i.over?.length) console.log(`  ÖVER BUDGET: ${i.over.join(', ')}`)
  }
} catch (e) { console.log('FEL', String(e.message).slice(0, 500)); kod = 1 } finally { await lasare.close(); slapp() }
process.exit(kod)
