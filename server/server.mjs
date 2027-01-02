// Visar den byggda sidan, svarar på /api/topplista och räknar besöken (statistik.mjs), på samma adress. Bara Node, inga paket. Hur den driftsätts står i docs/DRIFT.md.
//   DATA=/tmp/prov node server/server.mjs
//
// DATA            mappen där listorna sparas. Måste sättas
// DIST            den byggda sidan. Standard: dist bredvid server/
// PORT            standard 8080. 0 = en ledig port, den skrivs ut
// LITA_PA_PROXY   cloudflare, traefik eller tomt: var besökarens adress står. Se besokare.mjs
// SKOTSEL         uttaget (en fil) som topp.mjs pratar med. Standard: /tmp/rallarringen.sock
// HALSOPORT       en egen port för Dockers hälsoprov, som bara nås inifrån containern. Tomt = ingen
// PER_MINUT       så många rader tas emot av alla besökare tillsammans på en minut. Standard: 120
// PER_DYGN        och på ett dygn. Standard: 3000. Gränserna för var och en står i besokare.mjs
// STATISTIK       den hemliga adressen till statistiken. Tomt = servern hittar på en, och adress.mjs visar den. av = ingen statistik
import { chmod, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { besoksgranser, granser, nyagranser, PROXYER, skapaPlatser, skapaSparr, varifran } from './besokare.mjs'
import { laddaFiler, sakerhet } from './filer.mjs'
import { skapaLager } from './lager.mjs'
import { granska, LISTOR } from './regler.mjs'
import { skapaStatistik } from './statistik.mjs'

const { DATA, PORT = '8080', LITA_PA_PROXY: PROXY = '', SKOTSEL = '/tmp/rallarringen.sock', HALSOPORT, PER_MINUT, PER_DYGN, STATISTIK } = process.env
const DIST = process.env.DIST ?? fileURLToPath(new URL('../dist', import.meta.url))
/** En rad är ungefär 200 byte. Det som är för stort läses färdigt upp till en gräns, så att den som skickar hinner se svaret. */
const STORST = 2048, SLANG = 1 << 20
/** Ett helt besök med allt det gjorde. */
const STORST_BESOK = 8192
/** Så länge väntar servern på resten av raden, i ms. */
const SKICKTID = 5000
/** Så ofta skrivs statistiken ner, i ms. Topplistan skrivs direkt. */
const SKRIVTID = 30_000

const avbryt = (text) => { console.error(text); process.exit(1) }
if (!DATA) avbryt('Sätt DATA till mappen där topplistan ska sparas.')
if (!PROXYER.includes(PROXY)) avbryt(`LITA_PA_PROXY ska vara cloudflare, traefik eller tomt, inte "${PROXY}".`)

let filer
try { filer = laddaFiler(DIST) } catch (e) { avbryt(`Sidan går inte att läsa. ${e.message}`) }
const lager = skapaLager(DATA), sparr = skapaSparr(granser(Number(PER_MINUT) || undefined, Number(PER_DYGN) || undefined)), platser = skapaPlatser()
const statistik = skapaStatistik(DATA, { val: STATISTIK }), besokssparr = skapaSparr(besoksgranser), nyasparr = skapaSparr(nyagranser)

/** Ett fel som den som frågar ska få veta. */
const nej = (kod, fel, mer) => Object.assign(new Error(fel), { kod, mer })

function svaraJson(svar, kod, v, mer) {
  const text = JSON.stringify(v)
  svar.writeHead(kod, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(text), ...mer }).end(svar.req.method === 'HEAD' ? undefined : text)
}

/** Läser det som skickas som text. */
function lasKropp(fraga, storst = STORST) {
  return new Promise((klar, fel) => {
    const bitar = [], forStor = () => fel(nej(413, 'för stort')), klocka = setTimeout(() => fel(nej(408, 'det tog för lång tid')), SKICKTID)
    let langd = 0
    fraga.on('close', () => clearTimeout(klocka))
    if (Number(fraga.headers['content-length']) > SLANG) return forStor()
    fraga.on('data', (b) => { langd += b.length; if (langd <= storst) bitar.push(b); else if (langd > SLANG) { fraga.pause(); forStor() } })
    fraga.on('end', () => {
      clearTimeout(klocka)
      if (langd > storst) return forStor()
      try { klar(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(bitar))) } catch { fel(nej(400, 'inte utf-8')) }
    })
    fraga.on('error', fel)
  })
}

/** Stoppar den som skickar för ofta. `kvar` = så många sekunder är det tills den får skicka igen. */
const ofta = (kvar) => { if (kvar) throw nej(429, 'för många på kort tid', { 'Retry-After': String(kvar) }) }

/** Det som skickas in, om den som skickar får det (se `ofta`). Räknas innan det är läst: annars kan den som skickar halva rader hålla kvar hur många anslutningar som helst. */
async function taEmot(fraga, svar, kvar, storst) {
  ofta(kvar)
  const text = await lasKropp(fraga, storst)
  if (svar.shouldKeepAlive) svar.removeHeader('Connection') // allt är läst, så anslutningen går att använda igen
  try { return JSON.parse(text) } catch { throw nej(400, 'inte json') }
}

async function topplista(fraga, svar, lista, hall) {
  if (!['GET', 'HEAD', 'POST'].includes(fraga.method)) throw nej(405, 'bara GET och POST', { Allow: 'GET, HEAD, POST' })
  if (!LISTOR.includes(lista)) throw nej(400, 'den listan finns inte')
  if (fraga.method !== 'POST') return svaraJson(svar, 200, { rader: await lager.hamta(lista) })
  const { rad, fel } = granska(lista, await taEmot(fraga, svar, sparr(hall)))
  if (fel) throw nej(422, `raden duger inte: ${fel}`)
  svaraJson(svar, 200, await lager.lagg(lista, rad))
}

/** Ett besök till statistiken. Går det inte att räkna just nu får sidan veta det, men den säger aldrig något till besökaren. */
async function besok(fraga, svar, hall) {
  if (!statistik) throw nej(404, 'finns inte')
  if (fraga.method !== 'POST') throw nej(405, 'bara POST', { Allow: 'POST' })
  if ((fraga.headers['sec-fetch-site'] ?? 'same-origin') !== 'same-origin') throw nej(403, 'bara från sidan')
  const v = await taEmot(fraga, svar, besokssparr(hall), STORST_BESOK)
  const fel = await statistik.tagEmot(v, { vem: `${hall} ${fraga.headers['user-agent']}`, egen: fraga.headers.host, nyttBesok: () => ofta(nyasparr(hall)) }).catch((e) => {
    if (e.kod) throw e
    if (!e.code) console.error(`Statistiken: ${e.message}`) // går filerna inte att använda säger statistik.mjs till själv, en gång
    throw nej(503, 'försök igen senare')
  })
  if (fel) throw nej(422, `besöket duger inte: ${fel}`)
  svar.writeHead(204, { 'Cache-Control': 'no-store' }).end()
}

/** Sidan med siffrorna. Ger false om adressen inte är den hemliga, så att svaret blir precis som för vilken annan adress som helst. Den hemliga skrivs aldrig i loggen. */
async function siffrorna(fraga, svar, vag, sok) {
  const [, adress, resten = ''] = /^\/([^/]*)(\/.*)?$/s.exec(vag) ?? []
  if (!statistik?.arAdressen(adress ?? '') || !['', '/', '/siffror'].includes(resten)) return false
  const huvuden = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' }
  try {
    if (resten === '/') svar.writeHead(302, { ...huvuden, Location: `/${adress}`, 'Content-Length': 0 }).end()
    else if (resten) {
      const dagar = Number(new URLSearchParams(sok).get('dagar') ?? 30)
      if (![1, 7, 30, 365].includes(dagar)) svaraJson(svar, 400, { fel: 'dagar ska vara 1, 7, 30 eller 365' }, huvuden)
      else svaraJson(svar, 200, await statistik.siffror(dagar), huvuden)
    } else {
      const html = await readFile(new URL('statistik.html', import.meta.url))
      svar.writeHead(200, { ...sakerhet(html.toString()), ...huvuden, 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': html.length }).end(fraga.method === 'HEAD' ? undefined : html)
    }
  } catch (e) {
    console.error(`Statistiksidan: ${e.message}`)
    throw nej(500, 'något gick fel, försök igen senare')
  }
  return true
}

const server = createServer({ connectionsCheckingInterval: 5000 }, async (fraga, svar) => {
  const [vag, sok = ''] = fraga.url.split(/\?(.*)/s)
  for (const [n, v] of Object.entries(filer.huvuden)) svar.setHeader(n, v)
  // Den som skickar något som inte har lästs klart får sitt svar, och sedan läggs det på
  if (Number(fraga.headers['content-length']) > 0 || fraga.headers['transfer-encoding']) svar.setHeader('Connection', 'close')
  try {
    const hall = varifran(fraga, PROXY), lamnaPlats = platser(hall)
    if (!lamnaPlats) throw nej(429, 'för många på en gång', { 'Retry-After': '5', Connection: 'close' })
    svar.on('close', lamnaPlats)
    if (vag === '/api/topplista') await topplista(fraga, svar, new URLSearchParams(sok).get('lista'), hall)
    else if (vag === '/api/besok') await besok(fraga, svar, hall)
    else if (vag.startsWith('/api/')) throw nej(404, 'finns inte')
    else if (!['GET', 'HEAD'].includes(fraga.method)) throw nej(405, 'bara GET', { Allow: 'GET, HEAD' })
    // Sidan ska synas även om listan inte går att spara, så svaret är alltid 200. koll.mjs läser vad som står
    else if (vag === '/halsa') svaraJson(svar, 200, { sidan: 'ok', listan: (await lager.garAttSkriva()) ? 'ok' : 'går inte att spara' })
    else if (!(await siffrorna(fraga, svar, vag, sok))) filer.svara(fraga, svar, vag)
  } catch (e) {
    if (svar.headersSent || svar.destroyed) return void svar.destroy()
    if (!e.kod && fraga.destroyed && !fraga.complete) return // den som skickade la på
    if (!e.kod) console.error(`${fraga.method} ${vag}: ${e.message}`)
    svaraJson(svar, e.kod ?? 500, { fel: e.kod ? e.message : 'något gick fel, försök igen senare' }, e.mer)
  }
})
// Den som inte skickar klart i tid får 408
server.headersTimeout = 10_000
server.requestTimeout = 15_000
server.timeout = 60_000
// Traefik sparar sina anslutningar i 90 sekunder. Den som lägger på först ska vara Traefik, annars blir ett och annat svar 502
server.keepAliveTimeout = 120_000
server.maxConnections = 1000

/** Skötseln: topp.mjs och adress.mjs ber den här servern om allt som ändras, så att bara en skriver i filerna. Uttaget är en fil i containern och nås inte från nätet. */
const skotsel = createServer(async (fraga, svar) => {
  try {
    if (fraga.url === '/adress') {
      if (!statistik) throw nej(404, 'statistiken är av. Det bestäms av STATISTIK i .env')
      if (fraga.method === 'POST') await statistik.bytAdress()
      if (!statistik.adress()) throw nej(503, 'adressen går inte att spara än. Varför står i loggen')
      return svaraJson(svar, 200, { adress: statistik.adress() })
    }
    if (fraga.method === 'GET') return svaraJson(svar, 200, Object.fromEntries(await Promise.all(LISTOR.map(async (l) => [l, await lager.alla(l)]))))
    const { id, sammaNamnSom } = JSON.parse(await lasKropp(fraga, SLANG))
    if (Array.isArray(id)) return svaraJson(svar, 200, await lager.taBort((r) => id.includes(r.id)))
    const denna = (await Promise.all(LISTOR.map(lager.alla))).flat().find((r) => r.id === sammaNamnSom)
    if (denna && !denna.namn) throw nej(400, 'raden är från en hemlig förare. De har inget namn, så de tas bort en och en med id')
    svaraJson(svar, 200, denna ? await lager.taBort((r) => r.namn === denna.namn) : [])
  } catch (e) { svaraJson(svar, e.kod ?? 500, { fel: e.message }) }
})

// Porten först. Är den upptagen går det redan en server här, och då får den här inte röra listorna eller uttaget
await new Promise((klar) => server.on('error', (e) => avbryt(`Servern kommer inte igång: ${e.message}`)).listen(Number(PORT), klar))
const fel = await lager.oppna()
if (fel.length) console.error(`Topplistan går inte att använda än: ${fel.join(', ')}\nMappen måste gå att skriva i för den som kör servern (användare ${process.getuid?.()}, grupp ${process.getgid?.()}). Sidan visas ändå.`)
await rm(SKOTSEL, { force: true }).catch(() => {})
await new Promise((klar) => skotsel.on('error', (e) => { console.error(`Skötseln går inte att använda: ${e.message}`); klar() }).listen(SKOTSEL, () => chmod(SKOTSEL, 0o600).then(klar, klar)))
await statistik?.oppna()
const klocka = setInterval(() => statistik?.skrivNu(), SKRIVTID)
// Hälsoprovet har en egen port, så att det kommer fram även när besökarna har tagit alla anslutningar. Annars slutar Traefik visa sidan just då
if (HALSOPORT) createServer((_, svar) => svar.end('ok\n')).on('error', (e) => console.error(`Hälsoprovet går inte att svara på: ${e.message}`)).listen(Number(HALSOPORT), '127.0.0.1')
console.log(`Rallarringen svarar på port ${server.address().port}. ${filer.antal} filer, proxy: ${PROXY || 'ingen'}, statistik: ${statistik ? 'på' : 'av'}.`)

let slutar = false
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, async () => {
  if (slutar) return
  slutar = true
  setTimeout(() => process.exit(1), 8000).unref()
  skotsel.close()
  clearInterval(klocka)
  const stangd = new Promise((r) => server.close(r))
  server.closeIdleConnections()
  await Promise.race([stangd, new Promise((r) => setTimeout(r, 3000))])
  await lager.klart()
  await statistik?.klart()
  await rm(SKOTSEL, { force: true }).catch(() => {})
  process.exit(0)
})
