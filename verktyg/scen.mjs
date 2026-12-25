// Bilder av den riktiga sidan där ett eget litet program styr kameran, tiden och livet på gatan. För serier och sådant som serie.mjs inte når.
// node verktyg/scen.mjs <mapp> <scen.mjs> [lag|mellan|hog, flera med komma] [BxH]     FOTO_ADRESS väljer server, FOTO_TID längsta tiden i sekunder.
// Scenen exporterar lage (dag, jul eller nyar) och en funktion som får verktygen:
//   export const lage = 'dag'
//   export default async (a) => {
//     await a.liv(40)                                   // låter livet på gatan gå 40 sekunder
//     await a.kam('m:-34,2.2,33,-32,0.6,38,45'); await a.bild('gatan')
//   }
// a.kam(vy): namnet på en av sidans vyer, eller x,y,z,mot x,y,z,bildvinkel i världen. m: före räknar höjderna från marken, tur:langs:12 är tolv sekunder in i en åktur.
// a.bild(namn, [bilder], [steg]) sparar <mapp>/<namn>.png. a.klocka('2026-12-31T23:59:50') ställer sidans klocka, a.tabla(sek) låter fyrverkerierna gå.
// a.s är Playwrights sida, a.ev(funktion, …) kör något i den: window.__h har v (Varld), tabla, klocka och hojd.
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { startaLasare } from './lasare.mjs'
import { taLas } from './las.mjs'
import { riktigaGranser } from './riktig.mjs'
const [mapp, fil, kvaler = 'mellan', matt = '960x540'] = process.argv.slice(2), [b, h] = matt.split('x').map(Number), bas = process.env.FOTO_ADRESS ?? 'http://localhost:5173/'
if (!fil) { console.error('node verktyg/scen.mjs mapp scen.mjs [kvalitet] [BxH]'); process.exit(2) }
mkdirSync(mapp, { recursive: true })
const slapp = await taLas(), scen = await import(pathToFileURL(resolve(fil)).href)
setTimeout(() => { console.log('FEL det tog för lång tid'); process.exit(1) }, Number(process.env.FOTO_TID ?? 560) * 1000).unref()
const lasare = await startaLasare()
let kod = 0
try {
  for (const kval of kvaler.split(',')) {
    const s = await lasare.newPage({ viewport: { width: b, height: h } }), t0 = Date.now()
    await s.addInitScript(riktigaGranser); await s.addInitScript(() => performance.setResourceTimingBufferSize(9000))
    s.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 600)) })
    s.on('pageerror', (e) => { kod = 1; console.log('[pageerror]', String(e.stack ?? e).slice(0, 800)) })
    await s.goto(`${bas}index.html?foto&prov&ui=0&bilder=1&tid=5&kam=gatan&lage=${scen.lage ?? 'dag'}&kvalitet=${kval}`, { waitUntil: 'domcontentloaded' })
    await s.waitForFunction('window.__foto?.klar || window.__foto?.fel', null, { timeout: 400_000 })
    const fel = await s.evaluate('window.__foto.fel'); if (fel) throw new Error(fel)
    console.log(`${kval}: laddad på ${((Date.now() - t0) / 1000).toFixed(0)} s`)
    await s.evaluate(async () => {
      const hamtade = performance.getEntriesByType('resource').map((e) => e.name), mod = (f) => import(/* @vite-ignore */ hamtade.findLast((n) => n.includes(f)) ?? f) // samma exemplar som sidan själv
      const { tabla } = await mod('/src/varld/nyar/tabla.ts'), { klocka } = await mod('/src/varld/nyar/klocka.ts'), { hojd } = await mod('/src/varld/gata/hojd.ts'), { tur } = await mod('/src/app/titta/tur.ts')
      const v = window.__varld, W = (window.__h = { v, tabla, klocka, hojd, nu: Date.parse('2026-12-30T20:00:00+01:00'), liv: 1000 })
      klocka.nu = () => W.nu
      W.kam = async (k) => {
        const m = /^tur:(\w+):([\d.]+)$/.exec(k), c = v.kamera
        if (m) { const p = c.position.clone(), q = p.clone(); tur(m[1]).till(Number(m[2]), p, q); v.sattUpplevelse(null); c.position.copy(p); c.lookAt(q); c.fov = { hela: 48, langs: 58, taken: 52, granen: 54 }[m[1]]; c.updateProjectionMatrix(); return }
        if (k.startsWith('m:')) { const t = k.slice(2).split(',').map(Number); t[1] += hojd(t[0], t[2]); t[4] += hojd(t[3], t[5]); k = t.join() }
        v.steg = () => {}; try { await window.__foto.ta({ kam: k, bilder: 1 }) } finally { delete v.steg } // världen står still medan kameran ställs
      }
      W.ut = async (n, dt) => { for (let i = 0; i < n; i++) { W.nu += dt * 1000; v.steg(dt); if (i < n - 1) await new Promise((r) => setTimeout(r)) } return v.duk.toDataURL('image/png').slice(22) }
    })
    const ev = (f, ...x) => s.evaluate(f, ...x)
    await scen.default({
      s, kval, b, h, ev,
      kam: (k) => ev((k) => window.__h.kam(k), k),
      klocka: (t) => ev((t) => { window.__h.nu = Date.parse(t + '+01:00') }, t),
      liv: (sek, dt = 1 / 30) => ev(([sek, dt]) => { const W = window.__h; for (let t = 0; t < sek; t += dt) W.v.liv.uppdatera(dt, (W.liv += dt), W.v.kamera) }, [sek, dt]),
      tabla: (sek, dt = 1 / 30) => ev(([sek, dt]) => { const W = window.__h; for (let t = 0; t < sek; t += dt) { W.nu += dt * 1000; W.tabla.stega(dt) } }, [sek, dt]),
      async bild(namn, n = kval === 'hog' ? 8 : 2, dt = 1 / 60) {
        writeFileSync(`${mapp}/${kvaler.includes(',') ? `${kval}-` : ''}${namn}.png`, Buffer.from(await ev(([n, dt]) => window.__h.ut(n, dt), [n, dt]), 'base64')); console.log(`${namn}.png`)
      }
    })
    await s.close()
  }
} catch (e) { console.log('FEL', String(e.stack ?? e).slice(0, 1200)); kod = 1 } finally { await lasare.close(); slapp() }
process.exit(kod)
