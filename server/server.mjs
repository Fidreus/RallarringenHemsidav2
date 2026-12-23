// Visar den byggda sidan och svarar på /api/topplista, på samma adress. Bara Node, inga paket. Hur den driftsätts står i docs/DRIFT.md.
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
import { chmod, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { granser, PROXYER, skapaPlatser, skapaSparr, varifran } from './besokare.mjs'
import { laddaFiler } from './filer.mjs'
import { skapaLager } from './lager.mjs'
import { granska, LISTOR } from './regler.mjs'

const { DATA, PORT = '8080', LITA_PA_PROXY: PROXY = '', SKOTSEL = '/tmp/rallarringen.sock', HALSOPORT, PER_MINUT, PER_DYGN } = process.env
const DIST = process.env.DIST ?? fileURLToPath(new URL('../dist', import.meta.url))
/** En rad är ungefär 200 byte. Det som är för stort läses färdigt upp till en gräns, så att den som skickar hinner se svaret. */
const STORST = 2048, SLANG = 1 << 20
/** Så länge väntar servern på resten av raden, i ms. */
const SKICKTID = 5000

const avbryt = (text) => { console.error(text); process.exit(1) }
if (!DATA) avbryt('Sätt DATA till mappen där topplistan ska sparas.')
if (!PROXYER.includes(PROXY)) avbryt(`LITA_PA_PROXY ska vara cloudflare, traefik eller tomt, inte "${PROXY}".`)

let filer
try { filer = laddaFiler(DIST) } catch (e) { avbryt(`Sidan går inte att läsa. ${e.message}`) }
const lager = skapaLager(DATA), sparr = skapaSparr(granser(Number(PER_MINUT) || undefined, Number(PER_DYGN) || undefined)), platser = skapaPlatser()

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

async function topplista(fraga, svar, lista, hall) {
  if (!['GET', 'HEAD', 'POST'].includes(fraga.method)) throw nej(405, 'bara GET och POST', { Allow: 'GET, HEAD, POST' })
  if (!LISTOR.includes(lista)) throw nej(400, 'den listan finns inte')
  if (fraga.method !== 'POST') return svaraJson(svar, 200, { rader: await lager.hamta(lista) })
  // Räknas innan raden är läst: annars kan den som skickar halva rader hålla kvar hur många anslutningar som helst
  const kvar = sparr(hall)
  if (kvar) throw nej(429, 'för många på kort tid', { 'Retry-After': String(kvar) })
  const text = await lasKropp(fraga)
  if (svar.shouldKeepAlive) svar.removeHeader('Connection') // allt är läst, så anslutningen går att använda igen
  let v
  try { v = JSON.parse(text) } catch { throw nej(400, 'inte json') }
  const { rad, fel } = granska(lista, v)
  if (fel) throw nej(422, `raden duger inte: ${fel}`)
  svaraJson(svar, 200, await lager.lagg(lista, rad))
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
    else if (vag.startsWith('/api/')) throw nej(404, 'finns inte')
    else if (!['GET', 'HEAD'].includes(fraga.method)) throw nej(405, 'bara GET', { Allow: 'GET, HEAD' })
    // Sidan ska synas även om listan inte går att spara, så svaret är alltid 200. koll.mjs läser vad som står
    else if (vag === '/halsa') svaraJson(svar, 200, { sidan: 'ok', listan: (await lager.garAttSkriva()) ? 'ok' : 'går inte att spara' })
    else filer.svara(fraga, svar, vag)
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

/** Skötseln: topp.mjs ber den här servern om allt som ändras, så att bara en skriver i filerna. Uttaget är en fil i containern och nås inte från nätet. */
const skotsel = createServer(async (fraga, svar) => {
  try {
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
// Hälsoprovet har en egen port, så att det kommer fram även när besökarna har tagit alla anslutningar. Annars slutar Traefik visa sidan just då
if (HALSOPORT) createServer((_, svar) => svar.end('ok\n')).on('error', (e) => console.error(`Hälsoprovet går inte att svara på: ${e.message}`)).listen(Number(HALSOPORT), '127.0.0.1')
console.log(`Rallarringen svarar på port ${server.address().port}. ${filer.antal} filer, proxy: ${PROXY || 'ingen'}.`)

let slutar = false
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, async () => {
  if (slutar) return
  slutar = true
  setTimeout(() => process.exit(1), 8000).unref()
  skotsel.close()
  const stangd = new Promise((r) => server.close(r))
  server.closeIdleConnections()
  await Promise.race([stangd, new Promise((r) => setTimeout(r, 3000))])
  await lager.klart()
  await rm(SKOTSEL, { force: true }).catch(() => {})
  process.exit(0)
})
