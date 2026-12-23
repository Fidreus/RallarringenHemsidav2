// Fotograferar studion eller appen i headless Chromium (WebGL 2, mjukvara).
// node verktyg/foto.mjs ut.png "studio.html?modul=hus&kam=ref-dronare&lage=dag" [bredd] [höjd]
// Kräver att dev-servern kör på port 5173, eller på adressen i FOTO_ADRESS. Max två webbläsare samtidigt (lås i .foto/).
import { createRequire } from 'node:module'
import { riktigaGranser } from './riktig.mjs'
import { closeSync, mkdirSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs'
const require = createRequire(import.meta.url)
let pw
try { pw = require('playwright') } catch { pw = require(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright') }
const [ut, vag, b = '960', h = '540'] = process.argv.slice(2)
if (!ut || !vag) { console.error('node verktyg/foto.mjs ut.png "studio.html?modul=…" [bredd] [höjd]'); process.exit(2) }
const mapp = new URL('../.foto/', import.meta.url).pathname
mkdirSync(mapp, { recursive: true })
let las
const lever = (p) => { try { process.kill(p, 0); return true } catch { return false } }
for (let i = 0; !las; i++) {
  for (const n of [1, 2]) {
    const f = `${mapp}las${n}`
    try { const fd = openSync(f, 'wx'); writeSync(fd, String(process.pid)); closeSync(fd); las = f; break } catch {
      try { const p = Number(readFileSync(f, 'utf8')); if (p && !lever(p)) unlinkSync(f) } catch {}
    }
  }
  if (!las) await new Promise((r) => setTimeout(r, 300))
}
let kod = 0
const slapp = () => { try { unlinkSync(las) } catch {} }
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { slapp(); process.exit(1) })
const lasare = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
try {
  const s = await lasare.newPage({ viewport: { width: +b, height: +h } })
  await s.addInitScript(riktigaGranser)
  s.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 600)) })
  s.on('pageerror', (e) => console.log('[pageerror]', String(e.stack ?? e).slice(0, 800)))
  const t = Date.now()
  await s.goto(`${process.env.FOTO_ADRESS ?? 'http://localhost:5173/'}${vag}${vag.includes('?') ? '&' : '?'}foto`, { waitUntil: 'domcontentloaded' })
  await s.waitForFunction('window.__foto?.klar', null, { timeout: Number(process.env.FOTO_TID ?? 110) * 1000 })
  const f = await s.evaluate('window.__foto')
  if (f.fel) { console.log('FEL', f.fel); kod = 1 }
  await s.screenshot({ path: ut })
  console.log(JSON.stringify({ ut, sek: (Date.now() - t) / 1000, ...f.info }))
} catch (e) { console.log('FEL', e.message.slice(0, 400)); kod = 1 } finally { await lasare.close(); slapp() }
process.exit(kod)
