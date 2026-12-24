// Räknar hur många texturer varje shader använder och stoppar det som inte går att rita på en vanlig dator eller telefon (se riktig.mjs).
// node verktyg/granser.mjs [hog mellan lag]     PROV_ADRESS väljer en annan server än port 5173, DUMPA=mapp sparar shaders som går över.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { taLas } from './las.mjs'
import { riktigaGranser } from './riktig.mjs'
const require = createRequire(import.meta.url)
let pw
try { pw = require('playwright') } catch { pw = require(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright') }
const GRANS = 16, nivaer = process.argv.slice(2), adress = process.env.PROV_ADRESS ?? 'http://localhost:5173/'
await taLas()
const b = await pw.chromium.launch()
let over = 0
for (const kvalitet of nivaer.length ? nivaer : ['hog', 'mellan', 'lag']) {
  const s = await b.newPage({ viewport: { width: 320, height: 180 } })
  s.setDefaultTimeout(600000)
  await s.addInitScript(riktigaGranser)
  s.on('pageerror', (e) => console.log('FEL', String(e).slice(0, 300)))
  await s.goto(`${adress}index.html?prov&ui=0&kvalitet=${kvalitet}&lage=dag`)
  await s.waitForFunction(() => window.__varld)
  const matt = await s.evaluate(async () => { await window.__varld.sattLage('jul'); await window.__varld.sattLage('jul', true); await new Promise((r) => setTimeout(r, 1500)); return window.__shaders }), { lage, fel } = await s.evaluate(() => ({ lage: window.__varld.nyar ? 'nyar' : window.__varld.lage, fel: window.__varld.info.fel }))
  // En del som inte gick att bygga har inga shaders att räkna: då säger ett grönt prov ingenting
  if (lage !== 'nyar' || fel.length) { over++; console.log(`${kvalitet}: FEL världen står i ${lage}${fel.length ? `, och de här delarna är trasiga: ${fel.join(', ')}` : ''}`) }
  matt.sort((x, y) => y.frag - x.frag)
  const for_ = matt.filter((m) => m.frag > GRANS || m.vert > GRANS)
  over += for_.length
  console.log(`${kvalitet}: ${matt.length} shaders, flest texturer ${matt.slice(0, 10).map((m) => m.frag).join(' ')}, i hörnen högst ${Math.max(...matt.map((m) => m.vert))}, mellan stegen högst ${Math.max(...matt.map((m) => m.mellan))}. Över gränsen: ${for_.length}`)
  if (process.env.DUMPA) for_.forEach((m, i) => writeFileSync(`${process.env.DUMPA}/${kvalitet}-${i}-${m.frag}.glsl`, m.kod))
  await s.close()
}
await b.close()
process.exit(over ? 1 : 0)
