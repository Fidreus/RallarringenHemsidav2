// Kollar att sidan, topplistan och statistiken fungerar hela vägen, så som en besökare når dem. Skickar aldrig in någon tid och räknas inte som ett besök.
//   node server/koll.mjs https://rallarringen.se                                genom Cloudflare och Traefik
//   node server/koll.mjs https://rallarringen.se --via 192.168.1.10 --osakert   rakt på Traefik, innan DNS pekar hit
//   node server/koll.mjs http://127.0.0.1:8080                                  bara servern själv
// --via        ansluter till den här adressen i stället för den som DNS svarar. Går att skriva med port, 192.168.1.10:8443
// --osakert    godkänner vilket certifikat som helst. Behövs med ett Cloudflare Origin CA, som bara Cloudflare litar på
// Varje rad börjar med OK, FEL eller INFO. Slutkoden är 0 om inget är FEL, annars 1.
import { readdirSync, readFileSync } from 'node:fs'
import { request as http } from 'node:http'
import { request as https } from 'node:https'
import { isIP } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { LISTOR } from './regler.mjs'

const arg = process.argv.slice(2), via = arg.includes('--via') ? arg.splice(arg.indexOf('--via'), 2)[1] : null, osakert = arg.includes('--osakert') && !!arg.splice(arg.indexOf('--osakert'), 1)
if (arg.length !== 1 || !/^https?:\/\/[^/]+\/?$/.test(arg[0])) { console.error('Skriv adressen, till exempel: node server/koll.mjs https://rallarringen.se'); process.exit(2) }
const bas = new URL(arg[0]), DIST = process.env.DIST ?? fileURLToPath(new URL('../dist', import.meta.url)), utat = bas.protocol === 'https:'

let antalFel = 0
const skriv = (sort, vad, mer) => { if (sort === 'FEL') antalFel++; console.log(`${sort.padEnd(4)}  ${vad}${mer ? `: ${mer}` : ''}`) }
const kolla = (ok, vad, fel, mer = '') => { skriv(ok ? 'OK' : 'FEL', vad, ok ? mer : fel); return ok }

/** Ger { kod, h, kropp }. Följer aldrig en vidarelänkning. */
function hamta(adress, { method = 'GET', body } = {}) {
  const u = new URL(adress, bas), s = u.protocol === 'https:', [vart, port] = via?.split(':') ?? []
  return new Promise((klar, fel) => {
    const f = (s ? https : http)({
      method, host: vart ?? u.hostname, port: port ?? (u.port || (s ? 443 : 80)), path: u.pathname + u.search, servername: s && !isIP(u.hostname) ? u.hostname : undefined, rejectUnauthorized: !osakert, agent: false, timeout: 20_000,
      headers: { Host: u.host, 'User-Agent': 'rallarringen-koll/1', 'Accept-Encoding': 'br, gzip', ...(body !== undefined && { 'Content-Type': 'text/plain;charset=UTF-8', 'Content-Length': Buffer.byteLength(body) }) }
    }, async (svar) => {
      try {
        const rå = Buffer.concat(await svar.toArray()), sort = svar.headers['content-encoding']
        klar({ kod: svar.statusCode, h: svar.headers, langd: rå.length, kropp: sort === 'br' ? brotliDecompressSync(rå) : sort === 'gzip' ? gunzipSync(rå) : rå })
      } catch (e) { fel(e) }
    })
    f.on('timeout', () => f.destroy(new Error('inget svar på 20 sekunder'))).on('error', fel).end(body)
  })
}
const fil = (vag) => { try { return readFileSync(join(DIST, vag)) } catch { return null } }
/** Ett steg som inte får stoppa de andra. */
const steg = async (vad, gor) => { try { await gor() } catch (e) { skriv('FEL', vad, e.code ? `${e.message} (${e.code})` : e.message) } }
const cache = (h) => h['cache-control'] ?? 'inget cache-control'
/** Cloudflare säger så här när det svarar själv i stället för sidan. */
const stoppad = ({ kod, h }) => (h['cf-mitigated'] ? 'Cloudflare vill att besökaren löser en uppgift först' : h.server === 'cloudflare' && kod >= 520 && kod < 530 ? `Cloudflare får inget bra svar hemifrån, se felkoden ${kod} i docs/DRIFT.md` : kod === 403 ? 'stoppad på vägen, av Traefiks adresslista eller av Cloudflare' : '')

let start
await steg('Startsidan svarar', async () => {
  let s = await hamta('/')
  // Traefik släpper in sidan någon sekund efter att containern har startat. Fram till dess kommer ett av de här svaren
  for (let i = 0; i < 4 && [404, 502, 503, 504].includes(s.kod); i++) { await new Promise((r) => setTimeout(r, 2500)); s = await hamta('/') }
  const html = s.kropp.toString()
  if (kolla(s.kod === 200 && /<title>Rallarringen<\/title>/.test(html), 'Startsidan svarar', `${s.kod}. ${stoppad(s) || (s.h.location ? `Skickas vidare till ${s.h.location}. Det ligger en gammal regel kvar i Cloudflare eller Traefik` : 'det är inte rätt sida')}`)) start = { ...s, html }
})
if (!start) { console.log('\nStartsidan svarar inte som den ska, så resten är inte kollat.'); process.exit(1) }
const { h, html } = start, cf = !!h['cf-ray']
skriv('INFO', cf ? `Svaret kom genom Cloudflare (${h['cf-ray']})` : 'Svaret kom utan Cloudflare')

const egen = fil('index.html')
if (egen) kolla(egen.equals(start.kropp), 'Startsidan är precis den som ligger i containern', cf ? 'Cloudflare visar en gammal sida eller har skjutit in något. Stäng av Rocket Loader, Web Analytics och Email Obfuscation för adressen' : 'något på vägen har ändrat den')
kolla(/no-cache/.test(cache(h)), 'Startsidan frågas om varje gång', cache(h))
for (const [namn, prov] of [['content-security-policy', /script-src 'self'/], ['x-content-type-options', /^nosniff$/], ['x-frame-options', /^DENY$/], ['referrer-policy', /./]]) kolla(prov.test(h[namn] ?? ''), `Säkerhetshuvudet ${namn}`, h[namn] ?? 'saknas')

await steg('Skript och stil', async () => {
  const vagar = [...html.matchAll(/(?:src|href)="\.?(\/assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]), daliga = []
  for (const vag of vagar) {
    const s = await hamta(vag)
    if (s.kod !== 200 || !/javascript|css/.test(s.h['content-type']) || !/immutable/.test(cache(s.h)) || !s.h['content-encoding']) daliga.push(`${vag} ${s.kod} ${s.h['content-type']}, ${cache(s.h)}, ${s.h['content-encoding'] ?? 'opackad'}`)
  }
  kolla(vagar.length && !daliga.length, 'Skript och stil är packade och får ligga kvar i webbläsaren', daliga.join('; ') || 'startsidan har inga', `${vagar.length} filer`)
})

await steg('En modell (glb)', async () => {
  let vag = '/tillgangar/spel/gokart_lag.glb'
  try { if (!fil(vag)) vag = `/${readdirSync(DIST, { recursive: true }).find((f) => f.endsWith('.glb')).replaceAll('\\', '/')}` } catch { /* ingen mapp att läsa */ }
  const s = await hamta(vag), min = fil(vag)
  if (!kolla(s.kod === 200 && s.kropp.subarray(0, 4).toString() === 'glTF' && s.h['content-type'] === 'model/gltf-binary', `En modell går att hämta (${vag})`, `${s.kod} ${s.h['content-type']} ${stoppad(s)}`, `${Math.round(s.langd / 1000)} kB${s.h['content-encoding'] ? `, ${s.h['content-encoding']}` : ''}`)) return
  if (min) kolla(min.equals(s.kropp), 'Modellen är den som ligger i containern', 'Cloudflare visar en gammal. Rensa cachen i Cloudflare')
  const tid = Number(/max-age=(\d+)/.exec(cache(s.h))?.[1])
  kolla(/public/.test(cache(s.h)) && tid > 0 && tid <= 3600, 'Modellen sparas en stund i webbläsaren', `${cache(s.h)}. Är tiden längre än 3600 ska Browser Cache TTL i Cloudflare stå på Respect Existing Headers`, cache(s.h))
  if (!cf) return
  let lage
  for (let i = 0; i < 4 && lage !== 'HIT'; i++) { await new Promise((r) => setTimeout(r, 700)); lage = (await hamta(vag)).h['cf-cache-status'] }
  kolla(lage === 'HIT', 'Modellen sparas hos Cloudflare', `cf-cache-status är ${lage}. Cacheregeln för /tillgangar/ saknas eller gäller inte`)
})

await steg('Topplistan', async () => {
  const daliga = []
  let rader = 0
  for (const lista of LISTOR) {
    const s = await hamta(`/api/topplista?lista=${lista}`)
    let v
    try { v = JSON.parse(s.kropp) } catch {}
    if (s.kod === 200 && Array.isArray(v?.rader) && cache(s.h) === 'no-store' && !['HIT', 'STALE', 'EXPIRED', 'REVALIDATED', 'UPDATING'].includes(s.h['cf-cache-status'])) rader += v.rader.length
    else daliga.push(`${lista} ${s.kod}, ${cache(s.h)}${s.h['cf-cache-status'] ? `, ${s.h['cf-cache-status']}` : ''} ${stoppad(s)}`)
  }
  kolla(!daliga.length, `Topplistans ${LISTOR.length} listor svarar och cachas aldrig`, daliga.join('; '), `${rader} rader`)
})
await steg('Skicka till topplistan', async () => {
  // Ett tomt objekt är ingen rad och nekas alltid. Kommer nejet från vår server vet vi att det går att skicka
  const s = await hamta('/api/topplista?lista=dag-varv', { method: 'POST', body: '{}' })
  kolla([422, 429].includes(s.kod) && /"fel"/.test(s.kropp), 'Det går att skicka till topplistan (provat med ett tomt svar som nekas)', `${s.kod} ${stoppad(s)}`)
})
await steg('Statistiken', async () => {
  // Ett tomt objekt är inget besök. Adressen till siffrorna är hemlig, så den nämns aldrig här
  const s = await hamta('/api/besok', { method: 'POST', body: '{}' }), egen = /"fel"/.test(s.kropp)
  if (s.kod === 404 && egen) skriv('INFO', 'Statistiken är av')
  else if (kolla([422, 429].includes(s.kod) && egen, 'Statistiken är på och tar emot besök (provat med ett tomt svar som nekas)', `${s.kod} ${stoppad(s)}`)) skriv('INFO', 'Har ägaren inte fått adressen till statistiken än visas den med server/adress.mjs. Hur står under Statistik i docs/DRIFT.md')
})
await steg('Datamappen', async () => {
  const v = JSON.parse((await hamta('/halsa')).kropp)
  kolla(v.listan === 'ok', 'Datamappen går att skriva i', v.listan)
})
await steg('Husnumren', async () => {
  const daliga = []
  for (const vag of ['/1', '/40', '/70']) { const s = await hamta(vag); if (s.kod !== 200 || !s.kropp.equals(start.kropp)) daliga.push(`${vag} ${s.kod}`) }
  kolla(!daliga.length, 'Husnumren i adressen visar sidan', daliga.join(', '), '/1, /40 och /70')
})
await steg('Okända adresser', async () => {
  const s = await hamta('/finns-inte.txt')
  kolla(s.kod === 404, 'Det som inte finns ger 404', String(s.kod))
})

if (utat && !isIP(bas.hostname) && !bas.port) {
  // Båda adresserna visar sidan. Ingen av dem får skicka vidare till den andra: en webbläsare som minns en omdirigering åt andra hållet går då runt i en ring
  const www = `www.${bas.hostname}`
  if (!bas.hostname.startsWith('www.')) await steg(`${www} visar samma sida`, async () => {
    const s = await hamta(`https://${www}/`)
    kolla(s.kod === 200 && s.kropp.equals(start.kropp), `${www} visar samma sida`, `${s.kod}. ${stoppad(s) || (s.h.location ? `Skickas vidare till ${s.h.location}. Ta bort den regeln` : 'det är inte samma sida')}`)
  })
  if (!via) await steg('http leder till https', async () => {
    const s = await hamta(`http://${bas.hostname}/`)
    kolla([301, 302, 307, 308].includes(s.kod) && s.h.location?.startsWith('https://'), 'http leder till https', `${s.kod} ${s.h.location ?? ''}. Slå på Always Use HTTPS i Cloudflare`)
  })
  if (!cf && !via) skriv('INFO', 'Adressen leder hem utan att gå genom Cloudflare. Är molnet orange på DNS-posten, eller har nätet hemma en egen DNS?')
}
console.log(antalFel ? `\n${antalFel} FEL.` : '\nAllt är OK.')
process.exit(antalFel ? 1 : 0)
