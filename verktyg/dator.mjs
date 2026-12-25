// Kontrollerar att den här datorn går att arbeta på: programmen, webbläsaren, grafikkortet, och hur gatan flyter i den riktiga sidan.
// node verktyg/dator.mjs [snabb]     snabb hoppar över sidan. Startar en egen server, eller använder den i FOTO_ADRESS. Slutkod 1 när något måste åtgärdas.
import { existsSync, readFileSync } from 'node:fs'
import { availableParallelism, cpus, platform, release, totalmem } from 'node:os'
import { fileURLToPath } from 'node:url'
import { SAMTIDIGT, taLas } from './las.mjs'
import { riktigaGranser } from './riktig.mjs'
const rot = fileURLToPath(new URL('..', import.meta.url)), snabb = process.argv.includes('snabb')
let fel = 0
const rad = (slag, text) => console.log(`${slag.padEnd(5)} ${text}`), bra = (t) => rad('OK', t), info = (t) => rad('INFO', t), daligt = (t) => { fel++; rad('FEL', t) }

info(`${platform()} ${release()}, ${cpus()[0]?.model.trim() ?? 'okänd processor'}, ${availableParallelism()} kärnor, ${Math.round(totalmem() / 2 ** 30)} GB minne`)
const [stor, liten] = process.versions.node.split('.').map(Number)
if (stor > 22 || (stor === 22 && liten >= 12) || (stor === 20 && liten >= 19)) bra(`Node ${process.versions.node}`); else daligt(`Node ${process.versions.node} är för gammal. Det behövs 22.12 eller nyare`)
const paket = (n) => JSON.parse(readFileSync(`${rot}node_modules/${n}/package.json`, 'utf8')).version, las = JSON.parse(readFileSync(`${rot}package-lock.json`, 'utf8')).packages
const gamla = ['three', 'react', 'vite', 'typescript'].filter((n) => !existsSync(`${rot}node_modules/${n}`) || paket(n) !== las[`node_modules/${n}`]?.version)
if (gamla.length) { daligt(`Projektets paket saknas eller är gamla (${gamla.join(', ')}). Kör: npm ci`); process.exit(1) }
bra('Projektets paket är hämtade')

const { startaLasare } = await import('./lasare.mjs')
const slapp = await taLas()
let lasare, server
try {
  lasare = await startaLasare(['--disable-gpu-vsync', '--disable-frame-rate-limit']) // utan tak, så att det syns hur mycket kortet orkar
  bra(`Webbläsaren startar (Chromium ${lasare.version()})`)
  if (lasare.kort) bra(`Grafikkortet ritar: ${lasare.kort}`); else info('Processorn ritar. Allt fungerar, men varje bild tar lång tid. Har datorn ett grafikkort: uppdatera dess drivrutin och kör GRAFIK=kort för att se vad som är fel')
  info(`Högst ${SAMTIDIGT} webbläsare åt gången (SAMTIDIGT=antal ändrar)`)
  if (!snabb) {
    let adress = process.env.FOTO_ADRESS
    if (!adress) { const { createServer } = await import('vite'); server = await createServer({ root: rot, logLevel: 'silent', server: { port: 5199, strictPort: false, hmr: false } }); await server.listen(); adress = server.resolvedUrls.local[0] }
    const [bredd, hojd] = lasare.kort ? [1920, 1080] : [640, 360], TID = lasare.kort ? 120_000 : 400_000
    // WebGPU är ett tillval som ingen besökare får av sig själv, så det som inte går där är bara en upplysning
    const prova = async (kvalitet, webgpu) => {
      const namn = `${{ lag: 'Låg', mellan: 'Mellan', hog: 'Hög' }[kvalitet]}${webgpu ? ' med WebGPU' : ''}`, s = await lasare.newPage({ viewport: { width: bredd, height: hojd } }), klagat = []
      try {
        s.setDefaultTimeout(TID); await s.addInitScript(riktigaGranser)
        s.on('pageerror', (e) => klagat.push(String(e).slice(0, 200))); s.on('console', (m) => { if (m.type() === 'error') klagat.push(m.text().slice(0, 200)) })
        if (webgpu) { await s.goto(adress); if (!(await s.evaluate(async () => { const a = await navigator.gpu?.requestAdapter(); return !!a && !a.info?.isFallbackAdapter }))) { info('WebGPU finns inte i den här webbläsaren. Sidan använder WebGL 2, så det gör inget'); return } }
        const t = Date.now()
        await s.goto(`${adress}?prov&ui=0&lage=jul&vy=gatan&kvalitet=${kvalitet}${webgpu ? '&webgpu' : ''}`)
        await s.waitForFunction(() => window.__varld); const laddad = (Date.now() - t) / 1000
        await s.waitForTimeout(lasare.kort ? 6000 : 500) // det som byggs i bakgrunden efter start
        const m = await s.evaluate((ms) => new Promise((r) => { const T = []; let t0; const f = (t) => { t0 ??= t; T.push(t); if (t - t0 < ms) requestAnimationFrame(f); else { const d = T.slice(1).map((x, i) => x - T[i]).sort((a, b) => a - b); r({ takt: (d.length * 1000) / (t - t0), varst: d[Math.floor(d.length * 0.99)] ?? 0 }) } }; requestAnimationFrame(f) }), lasare.kort ? 6000 : 4000)
        ;(!klagat.length ? bra : webgpu ? info : daligt)(`${namn}, ${bredd}x${hojd}: gatan laddad på ${laddad.toFixed(0)} s, sedan ${m.takt.toFixed(m.takt < 10 ? 1 : 0)} bilder/s (en av hundra tar ${m.varst.toFixed(0)} ms eller mer)${klagat.length ? `. Konsolen: ${[...new Set(klagat)].slice(0, 3).join(' | ')}` : ''}`)
      } catch (e) { (webgpu ? info : daligt)(`${namn}: ${String(e.message ?? e).split('\n')[0]}${klagat.length ? ` | ${klagat[0]}` : ''}`) } finally { await s.close() }
    }
    if (lasare.kort) { for (const k of ['lag', 'mellan', 'hog']) await prova(k); await prova('mellan', true) } else await prova('lag')
  }
} catch (e) {
  const t = String(e.message ?? e)
  daligt(/Executable doesn't exist|playwright install/.test(t) ? 'Webbläsaren är inte hämtad. Kör: npm run verktyg' : t)
} finally { await lasare?.close(); await server?.close(); slapp() }
console.log(fel ? `\n${fel} sak${fel > 1 ? 'er' : ''} att åtgärda.` : '\nAllt är redo.')
process.exit(fel ? 1 : 0)
