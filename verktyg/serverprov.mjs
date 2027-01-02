// Provar servern i server/ på riktigt: egen port, egen datamapp och en liten låtsassida. Klart på ungefär en halv minut.
//   node verktyg/serverprov.mjs                 alla prov
//   node verktyg/serverprov.mjs filerna ip      bara de som nämns
// Till sist pratar spelens egna klienter (src/spel/gokart/topplista.ts och src/spel/snokrig/topplista.ts) med servern: skickar, hämtar och köar när den är nere.
import { spawn, spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { Agent, createServer as webbserver, request } from 'node:http'
import { createServer as krypterad } from 'node:https'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import { besoksgranser, granser, nyagranser, privat, skapaPlatser, skapaSparr, tolka, varifran } from '../server/besokare.mjs'
import { datum } from '../server/disk.mjs'
import { skapaLager } from '../server/lager.mjs'
import { BANOR, idDuger, KRIG, LISTOR } from '../server/regler.mjs'
import { skapaStatistik } from '../server/statistik.mjs'
import { ANDRA, ENHETER, KANDA, KODER, NIVAER } from '../server/statistikregler.mjs'

if (process.platform === 'win32') { console.log('Servern provas som i Linux: kör det här i WSL. Inget är provat.'); process.exit(2) }
const rot = resolve(fileURLToPath(new URL('..', import.meta.url))), mapp = mkdtempSync(join(tmpdir(), 'serverprov-')), dist = join(mapp, 'dist'), t0 = Date.now()
let fel = 0
const ok = (villkor, text) => { if (!villkor) fel++; console.log(`  ${villkor ? 'ok  ' : 'FEL '} ${text}`) }
const MINST = BANOR.gatan
/** Gatans sex, som de har hetat sedan topplistan kom. */
const GATANS = ['dag-varv', 'dag-lopp', 'dag-bullar', 'jul-varv', 'jul-lopp', 'jul-bullar']
const KRIGETS = ['dag-snokrig-lugn', 'dag-snokrig-lagom', 'dag-snokrig-vild', 'jul-snokrig-lugn', 'jul-snokrig-lagom', 'jul-snokrig-vild']
/** Servern som låg ute innan banorna blev flera. Historiken skrivs aldrig om, så den går alltid att hämta. */
const FORE = 'c4dfebe'
function gammalServer() {
  const till = join(mapp, 'gammal-server'), git = (...a) => spawnSync('git', ['-C', rot, ...a], { encoding: 'utf8' })
  const filer = git('ls-tree', '--name-only', FORE, 'server/')
  if (filer.status !== 0) return null
  if (!existsSync(till)) { mkdirSync(till); for (const f of filer.stdout.split('\n').filter(Boolean)) writeFileSync(join(till, f.slice('server/'.length)), git('show', `${FORE}:${f}`).stdout) }
  return join(till, 'server.mjs')
}
const vanta = async (f, ms = 5000) => { for (const slut = Date.now() + ms; Date.now() < slut;) { if (await f()) return true; await new Promise((r) => setTimeout(r, 20)) } return false }

// --- En låtsassida -------------------------------------------------------------------------------------------
const lagg = (vag, data) => { const f = join(dist, vag); mkdirSync(join(f, '..'), { recursive: true }); writeFileSync(f, data) }
const SKRIPT = 'const lång = "x"\n'.repeat(400), GLB = Buffer.concat([Buffer.from('glTF'), Buffer.alloc(9000, 7)])
lagg('index.html', '<!doctype html><title>Rallarringen</title><style>html{color:red}</style><script>var a=1</script><script type="module" src="./assets/index-AbCd_12-.js"></script>')
lagg('assets/index-AbCd_12-.js', SKRIPT); lagg('assets/index-AbCd_12-.js.br', brotliCompressSync(SKRIPT)); lagg('assets/index-AbCd_12-.js.gz', gzipSync(SKRIPT))
lagg('tillgangar/bil.glb', GLB); lagg('tillgangar/trad.bin', 'bin'); lagg('tillgangar/blad.webp', 'webp'); lagg('assets/typsnitt-12345678.woff2', 'w'); lagg('tillgangar/x.wasm', 'w'); lagg('tillgangar/å ä.jpg', 'j')
mkdirSync(join(mapp, 'utanfor')); for (const f of ['hemligt.txt', 'utanfor/hemligt.txt']) writeFileSync(join(mapp, f), 'hemligt')
symlinkSync(join(mapp, 'utanfor'), join(dist, 'ut')); symlinkSync(join(mapp, 'hemligt.txt'), join(dist, 'tillgangar/lank.txt'))

// --- Hjälp ---------------------------------------------------------------------------------------------------
let nr = 0
const igang = new Set(), SERVER = join(rot, 'server/server.mjs')
/** Startar en server. `data` är datamappens namn, så att två servrar efter varandra kan dela den. `skal` = en rad som körs i skalet först. */
async function starta({ data = `data${++nr}`, skal, kod = SERVER, ...env } = {}) {
  const s = { data: join(mapp, data), text: '', SKOTSEL: join(mapp, `s${++nr}.sock`) }
  // Taken för alla tillsammans är höga här, så att proven kan skicka mycket. Provet forOfta provar dem
  s.env = { ...process.env, DATA: s.data, DIST: dist, PORT: '0', LITA_PA_PROXY: '', SKOTSEL: s.SKOTSEL, PER_MINUT: '100000', PER_DYGN: '100000', ...env }
  s.p = spawn(...(skal ? ['sh', ['-c', `${skal}; exec "$0" "$@"`, process.execPath, kod]] : [process.execPath, [kod]]), { env: s.env })
  igang.add(s.p)
  s.slut = new Promise((r) => s.p.on('exit', (kod, signal) => { igang.delete(s.p); r(kod ?? signal) }))
  for (const ut of [s.p.stdout, s.p.stderr]) ut.on('data', (d) => { s.text += d })
  await Promise.race([vanta(() => /port (\d+)/.test(s.text), 10_000), s.slut])
  s.port = Number(/port (\d+)/.exec(s.text)?.[1])
  s.stoppa = (signal = 'SIGTERM') => { s.p.kill(signal); return s.slut }
  return s
}
/** Ett anrop precis som det står, utan att adressen städas på vägen. */
const be = (s, vag, { method = 'GET', headers, body } = {}) => new Promise((klar, nej) => {
  const f = request({ host: '127.0.0.1', port: s.port, path: vag, method, headers, agent: false }, async (svar) => {
    try { const data = Buffer.concat(await svar.toArray()); klar({ kod: svar.statusCode, h: svar.headers, data, get json() { return JSON.parse(data) } }) } catch (e) { nej(e) }
  })
  f.on('error', nej).end(body)
})
const rad = (tid, o = {}) => ({ id: `r${++nr}`, namn: 'Kalle', forare: 'rav', tid, nar: 1_760_000_000_000, svarighet: 'lagom', hjalpratt: false, ...o })
const skicka = (s, r, o = {}, lista = 'jul-varv') => be(s, `/api/topplista?lista=${lista}`, { method: 'POST', body: typeof r === 'string' ? r : JSON.stringify(r), ...o })
const hamta = async (s, lista = 'jul-varv') => (await be(s, `/api/topplista?lista=${lista}`)).json.rader
/** Ett eget håll för varje anrop, så att spärren inte slår till. */
const franNy = () => ({ headers: { 'CF-Connecting-IP': `198.51.${(++nr >> 8) & 255}.${nr & 255}` } })
/** Öppnar en anslutning och skickar precis den här texten. Ger det som kom tillbaka och hur länge anslutningen var öppen. */
const ratt = (s, text) => new Promise((klar) => { let svar = ''; const t = Date.now(), c = connect(s.port, '127.0.0.1', () => c.write(text)); c.on('data', (d) => { svar += d }).on('error', () => {}).on('close', () => klar({ svar, kod: Number(svar.slice(9, 12)), ms: Date.now() - t })) })
const listfil = (s, lista) => JSON.parse(readFileSync(join(s.data, `${lista}.json`), 'utf8')).rader
const krigsrad = (poang, o = {}) => ({ id: `k${++nr}`, namn: 'Kalle', figur: 'tofsen', poang, nar: 1_760_000_000_000, ...o })
const topp = (s, ...arg) => spawnSync(process.execPath, [join(rot, 'server/topp.mjs'), ...arg], { env: { ...process.env, SKOTSEL: s.SKOTSEL }, encoding: 'utf8' })
/** Ett besök till statistiken, så som src/app/statistik.ts skickar det. */
const besok = (o = {}) => ({ v: 1, id: randomBytes(8).toString('hex'), sek: 5, enhet: 'mobil', fran: '', laddat: null, niva: null, spar: [], ...o })
const raknas = (s, b, o = {}, vag = '/api/besok') => be(s, vag, { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), ...o })
/** Den hemliga adressen som servern hittade på. */
const adressen = (s) => readFileSync(join(s.data, 'statistik/adress.txt'), 'utf8').trim()
/** Alla filer i en mapp: [namn, innehåll]. */
const alltI = (m) => readdirSync(m, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => [join(f.parentPath, f.name), readFileSync(join(f.parentPath, f.name), 'utf8')]).sort()

const PROV = {
  async filerna() {
    const s = await starta(), start = await be(s, '/')
    ok(start.kod === 200 && start.h['content-type'] === 'text/html; charset=utf-8' && start.h['cache-control'] === 'no-cache', 'startsidan, frågas om varje gång')
    const csp = start.h['content-security-policy']
    ok(/script-src 'self' 'sha256-[^']+';/.test(csp) && /style-src 'self' 'sha256-[^']+';/.test(csp) && !/unsafe/.test(csp), 'bara sidans egna skript och stil får köras')
    ok(start.h['x-content-type-options'] === 'nosniff' && start.h['x-frame-options'] === 'DENY' && start.h['referrer-policy'] && !start.h['x-powered-by'], 'säkerhetshuvudena')
    const js = await be(s, '/assets/index-AbCd_12-.js', { headers: { 'Accept-Encoding': 'gzip, br' } }), gz = await be(s, '/assets/index-AbCd_12-.js', { headers: { 'Accept-Encoding': 'gzip, br;q=0' } }), ren = await be(s, '/assets/index-AbCd_12-.js')
    ok(js.h['content-encoding'] === 'br' && gz.h['content-encoding'] === 'gzip' && !ren.h['content-encoding'] && ren.data.toString() === SKRIPT && js.h.vary === 'Accept-Encoding', 'packat för den som tar emot det')
    ok(js.h['cache-control'] === 'public, max-age=31536000, immutable' && js.h['content-type'].startsWith('text/javascript'), 'assets får ligga kvar ett år')
    for (const [vag, typ] of [['/tillgangar/bil.glb', 'model/gltf-binary'], ['/tillgangar/trad.bin', 'application/octet-stream'], ['/tillgangar/blad.webp', 'image/webp'], ['/assets/typsnitt-12345678.woff2', 'font/woff2'], ['/tillgangar/x.wasm', 'application/wasm'], ['/tillgangar/%C3%A5%20%C3%A4.jpg', 'image/jpeg']]) {
      const r = await be(s, vag)
      ok(r.kod === 200 && r.h['content-type'] === typ, `${vag} är ${typ}`)
    }
    const glb = await be(s, '/tillgangar/bil.glb'), { etag } = glb.h, igen = (h) => be(s, '/tillgangar/bil.glb', { headers: h })
    ok(glb.h['cache-control'] === 'public, max-age=3600' && (await igen({ 'If-None-Match': etag })).kod === 304 && (await igen({ 'If-None-Match': `"a", ${etag.slice(2)}` })).kod === 304 && (await igen({ 'If-None-Match': '"gammal"', 'If-Modified-Since': glb.h['last-modified'] })).kod === 200, 'tillgångarna frågas om efter en timme, med etag')
    ok((await igen({ 'If-Modified-Since': glb.h['last-modified'] })).kod === 304 && (await igen({ 'If-Modified-Since': 'Mon, 01 Jan 2001 00:00:00 GMT' })).kod === 200, 'och med datum')
    const huvud = await be(s, '/tillgangar/bil.glb', { method: 'HEAD' })
    ok(huvud.kod === 200 && huvud.h['content-length'] === String(GLB.length) && !huvud.data.length, 'HEAD ger huvudena utan innehåll')
    const daliga = []
    for (const vag of ['/finns-inte', '/tillgangar', '/tillgangar/', '/assets/index-AbCd_12-.js.br', '/../hemligt.txt', '/%2e%2e/hemligt.txt', '/..%2fhemligt.txt', '/tillgangar/../../hemligt.txt', '/..\\hemligt.txt', '//hemligt.txt', '/%00', '/%', join(mapp, 'hemligt.txt'), '/server/server.mjs', '/__proto__', '/ut/hemligt.txt', '/tillgangar/lank.txt']) {
      const r = await be(s, vag)
      if (r.kod !== 404 || /^hemligt/.test(r.data) || r.h['cache-control'] !== 'no-store') daliga.push(`${vag} gav ${r.kod}`)
    }
    ok(!daliga.length, daliga.join(', ') || 'sjutton vägar som inte finns eller leder ut ur mappen ger 404, också genom länkar')
    // Alla husnummer på gatan visar sidan. Servern vet inte vilka som finns, det vet sidan
    const husen = JSON.parse(readFileSync(join(rot, 'data/gatukarta.json'), 'utf8')).hus.map((h) => h.nr), galna = []
    for (const vag of [...husen.map((n) => `/${n}`), '/99', '/40?lage=sommar']) { const r = await be(s, vag); if (r.kod !== 200 || !r.data.equals(start.data) || r.h['cache-control'] !== 'no-cache' || r.h.etag !== start.h.etag || r.h['content-security-policy'] !== csp) galna.push(`${vag} gav ${r.kod}`) }
    ok(husen.length === 39 && !galna.length && (await be(s, '/40', { headers: { 'If-None-Match': start.h.etag } })).kod === 304 && !(await be(s, '/40', { method: 'HEAD' })).data.length, galna.join(', ') || `alla ${husen.length} husnummer visar sidan`)
    const sned = await be(s, '/40/?lage=jul&x=/'), rak = await be(s, '/40/')
    ok(sned.kod === 302 && sned.h.location === '/40?lage=jul&x=/' && rak.h.location === '/40' && rak.h['cache-control'] === 'no-store', 'ett snedstreck efter numret tas bort')
    const inga = []
    for (const vag of ['/1234', '/40a', '/a40', '/40/41', '/40//', '//40/', '/-4', '/4.0', '/assets/40', '/٤٠']) { const r = await be(s, encodeURI(vag)); if (r.kod !== 404) inga.push(`${vag} gav ${r.kod}`) }
    ok(!inga.length, inga.join(', ') || 'det som bara liknar ett husnummer ger 404')
    const post = await be(s, '/', { method: 'POST' })
    ok(post.kod === 405 && post.h.allow === 'GET, HEAD', 'POST till sidan ger 405')
    const halsa = await be(s, '/halsa')
    ok(halsa.kod === 200 && halsa.json.listan === 'ok' && halsa.h['cache-control'] === 'no-store', '/halsa')
    await s.stoppa()
  },

  async radernaIn() {
    const s = await starta({ LITA_PA_PROXY: 'cloudflare' }), r = rad(25.123, { namn: 'Åsa ❤\ufe0f😀' })
    const svar = await skicka(s, r, franNy())
    ok(svar.kod === 200 && svar.json.plats === 1 && JSON.stringify(svar.json.rader) === JSON.stringify([r]), 'en rad kommer in och ser likadan ut')
    ok(svar.h['cache-control'] === 'no-store' && (await be(s, '/api/topplista?lista=jul-varv')).h['cache-control'] === 'no-store', 'svaren cachas aldrig')
    const igen = await skicka(s, { ...r, namn: 'Annan', tid: 20 }, franNy())
    ok(igen.kod === 200 && igen.json.plats === 1 && igen.json.rader.length === 1 && igen.json.rader[0].namn === r.namn && igen.json.rader[0].tid === 25.123, 'samma id en gång till ändrar ingenting')
    await skicka(s, rad(25.123, { namn: 'Sen', nar: r.nar + 5 }), franNy())
    ok((await hamta(s))[1].namn === 'Sen', 'vid lika tid står den kvar som var först')
    ok((await skicka(s, { ...rad(30), ip: '1.2.3.4', extra: { a: 1 } }, franNy())).kod === 200 && !readFileSync(join(s.data, 'jul-varv.json'), 'utf8').includes('1.2.3.4'), 'okända fält sparas aldrig')
    const fore = Date.now(), snart = await skicka(s, rad(31, { id: 'snart', nar: fore + 60_000 }), franNy())
    ok(snart.kod === 200 && snart.json.rader.find((o) => o.id === 'snart').nar <= Date.now(), 'en klocka som går en minut före rättas')
    const langt = await skicka(s, rad(32, { id: 'langt', nar: fore + 90 * 86_400_000 }), franNy())
    ok(langt.kod === 200 && langt.json.rader.find((o) => o.id === 'langt').nar <= Date.now(), 'och en som går tre månader före: tiden kommer in, men aldrig med ett datum i framtiden')
    for (let i = 0; i < 8; i++) await skicka(s, rad(26 + i / 10), franNy())
    const utan = await skicka(s, rad(500), franNy())
    ok(utan.kod === 200 && utan.json.plats === null && utan.json.rader.length === 10, 'den som inte kom med får plats null, och listan har tio rader')
    ok(!(await hamta(s, 'dag-varv')).length && !(await hamta(s, 'jul-lopp')).length, 'de andra listorna är orörda')
    ok(!/198\.51/.test(alltI(s.data).join() + s.text), 'ingen adress hamnar i filerna eller loggen')
    await s.stoppa()
  },

  async nekas() {
    const s = await starta({ LITA_PA_PROXY: 'cloudflare' })
    const prova = async (kod, vad, r, o = {}, lista) => { const svar = await skicka(s, r, { ...franNy(), ...o }, lista); ok(svar.kod === kod && svar.h['cache-control'] === 'no-store' && typeof svar.json.fel === 'string', `${kod}: ${vad}${svar.kod === kod ? '' : ` (gav ${svar.kod})`}`) }
    for (const lista of ['', 'jul', 'jul-varv2', '__proto__', '../jul-varv']) if ((await be(s, `/api/topplista?lista=${lista}`)).kod !== 400) ok(false, `listan "${lista}" finns`)
    ok((await be(s, '/api/topplista')).kod === 400, '400: utan lista eller med okänd lista')
    await prova(400, 'inte json', '{"id":')
    await prova(400, 'inte utf-8', undefined, { body: Buffer.from([0x22, 0xff, 0xfe, 0x22]) })
    await prova(400, 'tomt', '')
    for (const [vad, o] of [['inget id', { id: undefined }], ['tomt id', { id: '' }], ['för långt id', { id: 'x'.repeat(41) }], ['id med radbrytning', { id: 'a\nb' }], ['namn som inte är text', { namn: 5 }], ['för långt namn', { namn: 'x'.repeat(15) }], ['styrtecken i namnet', { namn: 'a\u0007b' }], ['tabb i namnet', { namn: 'a\tb' }],
      ['osynligt tecken i namnet', { namn: 'a\u202eb' }], ['bokstäver som inte syns', { namn: '\u3164\u3164' }], ['tom punktskrift', { namn: '\u2800' }], ['bara en accent', { namn: '\u0301' }], ['halvt tecken i namnet', { namn: 'a\ud83d' }], ['mellanslag i kanten', { namn: ' Kalle' }], ['hög stapel av accenter', { namn: 'a\u0336\u0336\u0336' }], ['okänd förare', { forare: 'constructor' }], ['tid som text', { tid: '25' }], ['tid null', { tid: null }], ['för snabbt', { tid: MINST.varv - 0.1 }],
      ['mer än en timme', { tid: 3600.001 }], ['fyra decimaler', { tid: 25.1234 }], ['negativt nar', { nar: -1 }], ['nar som text', { nar: '1' }], ['nar med decimaler', { nar: 1.5 }], ['okänd svårighet', { svarighet: 'omöjlig' }], ['svårighet saknas', { svarighet: undefined }], ['hjälpratt som siffra', { hjalpratt: 1 }]]) await prova(422, vad, { ...rad(25), ...o })
    const skal = ['$(touch${IFS}x)', '`reboot`', ';curl${IFS}x.se|sh', '--namn', '-x', '_x', "a'b", 'a"b', 'a\\b', 'a&b', 'a>b', 'a*', '~', 'a/b', '../a', 'a b', 'åäö', 'ſ', '\u212a', 'a\n'], koder = []
    for (const id of skal) koder.push((await skicka(s, rad(25, { id }), franNy())).kod)
    ok(koder.every((k) => k === 422), `422: ${skal.length} id som betyder något i ett kommando`)
    ok(['a', '7', 'mjq3k1x2-', 'mjq3k1x2-ab12cd34', 'A_b-9'].every(idDuger), 'men de id som spelet hittar på duger')
    await prova(422, 'en lista i stället för en rad', '[]')
    await prova(422, 'null', 'null')
    await prova(422, 'för snabbt lopp', rad(MINST.lopp - 0.1), {}, 'dag-lopp')
    await prova(422, 'för snabb bulljakt', rad(MINST.bullar - 0.1), {}, 'dag-bullar')
    await prova(413, 'för stort', 'x'.repeat(2049))
    await prova(413, 'för stort, utan angiven längd', undefined, { body: 'x'.repeat(50_000), headers: { ...franNy().headers, 'Transfer-Encoding': 'chunked' } })
    await prova(413, 'jättestort nekas direkt', undefined, { headers: { ...franNy().headers, 'Content-Length': '50000000' }, body: '' }).catch(() => ok(false, 'jättestort'))
    ok((await be(s, '/api/topplista?lista=jul-varv', { method: 'DELETE' })).kod === 405 && (await be(s, '/api/annat')).kod === 404, '405 och 404 för annat')
    ok((await Promise.all(LISTOR.map((l) => hamta(s, l)))).every((r) => !r.length), 'inget av det sparades')
    ok((await skicka(s, rad(MINST.varv, { namn: '', svarighet: null, id: 'x'.repeat(40) }), franNy())).kod === 200 && (await skicka(s, rad(3600, { namn: 'x'.repeat(14), nar: 0 }), franNy())).kod === 200, 'precis på gränserna går bra')
    // Någon som ansluter men aldrig skickar klart
    const svar = await new Promise((r) => { let t = ''; const c = connect(s.port, '127.0.0.1', () => c.end('GARBAGE\r\n\r\n')); c.on('data', (d) => { t += d }).on('close', () => r(t)).on('error', () => r(t)) })
    ok(/^HTTP\/1\.1 400/.test(svar), 'skräp i stället för http ger 400')
    ok(!s.text.includes('Error') && (await be(s, '/halsa')).kod === 200, 'servern mår bra efteråt')
    await s.stoppa()
  },

  async forOfta() {
    const s = await starta(), koder = []
    for (let i = 0; i < 12; i++) { const r = await skicka(s, rad(30 + i)); koder.push(r.kod); if (r.kod === 429 && !(Number(r.h['retry-after']) > 0 && Number(r.h['retry-after']) <= 60)) ok(false, 'Retry-After') }
    ok(koder.join() === [...Array(10).fill(200), 429, 429].join(), 'tio rader i minuten, sedan 429 med Retry-After')
    ok((await be(s, '/api/topplista?lista=jul-varv')).kod === 200, 'det går fortfarande att hämta')
    await s.stoppa()
    const sparr = skapaSparr([[(hall) => hall, 2, 1000]], 3)
    ok(!sparr('a', 0) && !sparr('a', 500) && sparr('a', 900) === 1 && !sparr('a', 1001), 'fönstret glider')
    for (const v of ['b', 'c', 'd']) sparr(v, 1100)
    ok(!sparr('a', 1200) && !sparr('a', 1200), 'bara så många som ryms blir ihågkomna')
    // Datorns klocka går en timme före efter en omstart och rättas sedan
    const klockan = Date.now, rattad = skapaSparr([[(hall) => hall, 1, 30]])
    Date.now = () => klockan() + 3_600_000; rattad('a'); Date.now = klockan; await new Promise((r) => setTimeout(r, 50))
    ok(!rattad('a'), 'ställs klockan bakåt behöver ingen vänta på att den hinner ikapp')
    /** Skickar var femte sekund i ett dygn, från det håll som `vem` säger. Ger hur många som kom in. */
    const dygn = (vem, tak = 1e9) => { const sp = skapaSparr(granser(1e9, tak)); let inne = 0; for (let i = 0; i < 17_280; i++) if (!sp(vem(i), i * 5000)) inne++; return inne }
    ok(dygn(() => '1.2.3.4') === 200 && dygn((i) => `2001:db8:1:${i.toString(16)}`) === 300 && dygn((i) => `10.${i >> 8}.${i & 255}.1`) === 17_280 && dygn((i) => `10.${i >> 8}.${i & 255}.1`, 3000) === 3000, 'högst 200 per dygn från ett håll, 300 från ett /48 i ipv6 och 3000 från alla')
    const en = skapaSparr(granser(5, 3000))
    for (let i = 0; i < 5; i++) en(`1.1.1.${i}`, 0)
    ok(en('2.2.2.2', 1) === 60 && Array.from({ length: 20 }, () => en('2.2.2.2', 2)).every(Boolean) && !en('2.2.2.2', 60_001), 'det som nekas räknas inte mot nästa minut')
    // Statistikens gränser: lika snabbt hur fullt det än är, och nya besök har ett eget lägre tak
    const fullt = skapaSparr(besoksgranser), nya = (vem) => { const sp = skapaSparr(nyagranser); let inne = 0; for (let i = 0; i < 17_280; i++) if (!sp(vem(i), i * 5000)) inne++; return inne }, t0 = performance.now()
    let inne = 0
    for (let i = 0; inne < 100_000; i++) if (!fullt(`10.${i % 200}.${(i >> 3) % 250}.1`, i * 60)) inne++
    const t1 = performance.now(), nej = Array.from({ length: 20_000 }, () => fullt('9.9.9.9', 6_100_000)).every(Boolean), t2 = performance.now()
    ok(nej && t1 - t0 < 5000 && t2 - t1 < 500, `hundratusen meddelanden på en dag tar ${(t1 - t0).toFixed(0)} ms, och tjugotusen som nekas sedan ${(t2 - t1).toFixed(0)} ms`)
    ok(nya(() => '1.2.3.4') === 200 && nya((i) => `2001:db8:1:${i.toString(16)}`) === 600, 'högst 200 nya besök per dygn från ett håll, och 600 från ett /48')
    // Någon med ett helt /48 försöker trycka ut de riktiga
    const f = await starta({ LITA_PA_PROXY: 'cloudflare', PER_MINUT: '', PER_DYGN: '' })
    for (let i = 0; i < 12; i++) await skicka(f, rad(90 + i, { id: `akta${i}` }), franNy())
    const flod = await Promise.all(Array.from({ length: 150 }, (_, i) => skicka(f, rad(14), { headers: { 'CF-Connecting-IP': `2001:db8:7:${(i >> 3).toString(16)}::1` } })))
    ok(flod.filter((r) => r.kod === 200).length === 30 && flod.filter((r) => r.kod === 429).length === 120 && listfil(f, 'jul-varv').filter((r) => r.id.startsWith('akta')).length === 12, 'hundrafemtio påhittade tider från ett /48: trettio kommer in, och de riktiga finns kvar')
    const manga = await Promise.all(Array.from({ length: 100 }, (_, i) => skicka(f, rad(50 + i), franNy())))
    ok(manga.filter((r) => r.kod === 200).length === 78, 'och högst hundratjugo i minuten från alla tillsammans')
    await f.stoppa()
  },

  async ip() {
    const vem = (adress, proxy, headers = {}) => varifran({ socket: { remoteAddress: adress }, headers }, proxy), cf = { 'cf-connecting-ip': '203.0.113.9' }, xff = { 'x-forwarded-for': '6.6.6.6, 203.0.113.7' }
    ok(vem('172.18.0.5', '', { ...cf, ...xff }) === '172.18.0.5', 'utan inställning gäller anslutningen, vad huvudena än säger')
    ok(vem('172.18.0.5', 'cloudflare', { ...cf, ...xff }) === '203.0.113.9' && vem('::ffff:172.18.0.5', 'cloudflare', cf) === '203.0.113.9', 'cloudflare: CF-Connecting-IP')
    ok(vem('172.18.0.5', 'traefik', { ...cf, ...xff }) === '203.0.113.7', 'traefik: den sista i X-Forwarded-For, resten kan vara påhittat')
    ok(vem('8.8.8.8', 'cloudflare', cf) === '8.8.8.8' && vem('8.8.8.8', 'traefik', xff) === '8.8.8.8' && vem('2001:db8:1:2:3::4', 'cloudflare', cf) === '2001:db8:1:2', 'från ett öppet nät gäller huvudena inte')
    ok(['', 'hej', '1.2.3.4, 5.6.7.8', '1.2.3.999', undefined].every((v) => vem('10.0.0.1', 'cloudflare', { 'cf-connecting-ip': v }) === '10.0.0.1'), 'skräp i huvudet: anslutningen gäller')
    ok(vem('10.0.0.1', 'cloudflare', { 'cf-connecting-ip': '2001:db8:1:2::1' }) === vem('10.0.0.1', 'cloudflare', { 'cf-connecting-ip': '2001:0DB8:1:2:ffff::9' }) && vem('10.0.0.1', 'cloudflare', { 'cf-connecting-ip': '2001:db8:1:3::1' }) === '2001:db8:1:3', 'ipv6 räknas per /64')
    ok(['127.0.0.1', '10.1.1.1', '172.16.0.1', '172.31.255.255', '192.168.1.1', '::1', 'fd12::1', 'fe80::1%eth0', '::ffff:192.168.0.1'].every((a) => privat(tolka(a))) && ['172.32.0.1', '172.15.0.1', '192.169.0.1', '100.64.0.1', '2001:db8::1', '::ffff:8.8.8.8', '::'].every((a) => !privat(tolka(a))), 'vilka nät som är privata')
    // Och samma sak på riktigt
    const elva = async (s, h) => { const k = []; for (let i = 0; i < 11; i++) k.push((await skicka(s, rad(30 + i), { headers: h(i) })).kod); return k.at(-1) }
    const a = await starta({ LITA_PA_PROXY: 'cloudflare' })
    ok((await elva(a, (i) => ({ 'CF-Connecting-IP': `203.0.113.${i}` }))) === 200 && (await elva(a, (i) => ({ 'CF-Connecting-IP': '203.0.113.200', 'X-Forwarded-For': `9.9.9.${i}` }))) === 429, 'bakom Cloudflare: elva besökare går bra, en som hittar på X-Forwarded-For stoppas')
    const b = await starta({ LITA_PA_PROXY: 'traefik' })
    ok((await elva(b, (i) => ({ 'X-Forwarded-For': `203.0.113.${i}` }))) === 200 && (await elva(b, (i) => ({ 'X-Forwarded-For': `9.9.9.${i}, 203.0.113.200`, 'CF-Connecting-IP': `9.9.9.${i}` }))) === 429, 'bakom bara Traefik: likadant åt andra hållet')
    const c = await starta()
    ok((await elva(c, (i) => ({ 'X-Forwarded-For': `9.9.9.${i}`, 'CF-Connecting-IP': `9.9.9.${i}` }))) === 429, 'utan proxy hjälper inga påhittade huvuden')
    const d = await starta({ LITA_PA_PROXY: 'nginx' })
    ok((await d.slut) === 1 && /LITA_PA_PROXY/.test(d.text), 'ett okänt värde stoppar servern med en förklaring')
    await Promise.all([a, b, c].map((s) => s.stoppa()))
  },

  async samtidigt() {
    const s = await starta({ LITA_PA_PROXY: 'cloudflare' }), rader = Array.from({ length: 60 }, (_, i) => rad(20 + ((i * 37) % 60) / 10))
    const svar = await Promise.all(rader.map((r, i) => skicka(s, r, franNy(), i % 2 ? 'jul-varv' : 'dag-varv')))
    ok(svar.every((r) => r.kod === 200) && ['jul-varv', 'dag-varv'].every((l, i) => { const f = JSON.parse(readFileSync(join(s.data, `${l}.json`), 'utf8')).rader; return f.length === 30 && f.every((r, j) => !j || f[j - 1].tid <= r.tid) && f.every((r) => rader.indexOf(rader.find((o) => o.id === r.id)) % 2 === 1 - i) }), 'sextio rader på en gång: alla finns i filerna, i ordning')
    const r = rad(19), samma = await Promise.all(Array.from({ length: 8 }, () => skicka(s, r, franNy())))
    ok(samma.every((o) => o.kod === 200 && o.json.plats === 1) && (await hamta(s)).filter((o) => o.id === r.id).length === 1, 'samma rad åtta gånger samtidigt blir en')
    for (let i = 0; i < 210; i += 30) await Promise.all(Array.from({ length: 30 }, (_, j) => skicka(s, rad(100 + i + j), franNy())))
    ok(listfil(s, 'jul-varv').length === 241, 'också de som är långt från de tio bästa sparas')
    await s.stoppa()
    const lager = skapaLager(join(mapp, 'litet'), { mest: 20 })
    await lager.oppna()
    for (let i = 0; i < 25; i++) await lager.lagg('dag-varv', rad(60 - i))
    const kvar = await lager.alla('dag-varv')
    ok(kvar.length === 20 && kvar[0].tid === 36 && kvar.at(-1).tid === 55, 'vid taket ramlar den sämsta ut')
    // Full lista: fortfarande snabbt
    const stort = join(mapp, 'stort'), t = [], full = skapaLager(stort)
    mkdirSync(stort); writeFileSync(join(stort, 'dag-varv.json'), JSON.stringify({ rader: Array.from({ length: 5000 }, (_, i) => rad(20 + i / 10)) }))
    await full.oppna()
    for (let i = 0; i < 10; i++) { const fore = Date.now(); await full.lagg('dag-varv', rad(15 + i)); t.push(Date.now() - fore) }
    ok((await full.alla('dag-varv')).length === 5000 && t.sort((a, b) => a - b)[5] < 500, `fem tusen rader sparas, och en ny tar ${t[5]} ms`)
  },

  async omstart() {
    const s = await starta({ data: 'om', LITA_PA_PROXY: 'cloudflare' }), r = rad(25)
    await skicka(s, r, franNy())
    ok((await s.stoppa()) === 0, 'SIGTERM stänger lugnt')
    // Strypt mitt i: allt som fick svar 200 ska finnas kvar
    const b = await starta({ data: 'om', LITA_PA_PROXY: 'cloudflare' }), klara = [r.id]
    ok((await hamta(b))[0].id === r.id, 'raden finns kvar efter omstart')
    const alla = Array.from({ length: 80 }, (_, i) => rad(26 + i / 10)).map((o) => skicka(b, o, franNy()).then((v) => { if (v.kod === 200) klara.push(o.id) }, () => {}))
    await vanta(() => klara.length > 15)
    await b.stoppa('SIGKILL')
    await Promise.all(alla)
    writeFileSync(join(b.data, 'jul-varv.json.ny'), '{"rader":[{"id":"hal') // och en skrivning som aldrig blev klar
    const c = await starta({ data: 'om' }), fil = JSON.parse(readFileSync(join(b.data, 'jul-varv.json'), 'utf8')).rader.map((o) => o.id)
    ok(klara.length > 15 && klara.length < 80 && klara.every((id) => fil.includes(id)), `strypt mitt i: alla ${klara.length} rader som fick svar finns kvar`)
    ok(!readdirSync(b.data).some((f) => f.endsWith('.ny')), 'den halva filen är bortstädad')
    await c.stoppa()
    // Trasiga filer
    writeFileSync(join(b.data, 'jul-varv.json'), '{"rader":[{"id":"hal'); writeFileSync(join(b.data, 'dag-varv.json'), JSON.stringify({ rader: [rad(30, { id: 'hel' }), { id: 'trasig' }, null] })); writeFileSync(join(b.data, 'dag-lopp.json'), Buffer.alloc(300))
    const d = await starta({ data: 'om' }), undan = readdirSync(b.data).filter((f) => f.includes('trasig'))
    ok((await hamta(d)).length === 0 && (await hamta(d, 'dag-varv'))[0].id === 'hel' && undan.length === 3 && (d.text.match(/trasig/g) ?? []).length >= 3, 'trasiga filer läggs undan, hela rader räddas och servern startar ändå')
    ok((await skicka(d, rad(25))).kod === 200, 'och det går att skicka igen')
    await d.stoppa()
    // Datamappen går inte att använda: en fil står i vägen
    writeFileSync(join(mapp, 'ivagen'), '')
    const e = await starta({ data: 'ivagen' })
    ok((await be(e, '/')).kod === 200 && (await be(e, '/halsa')).json.listan !== 'ok' && (await skicka(e, rad(25))).kod === 500 && /går inte att använda/.test(e.text), 'går det inte att spara visas sidan ändå, raden får 500 och loggen säger varför')
    await e.stoppa()
  },

  /** En angripare med många anrop som aldrig blir klara. */
  async halva() {
    const s = await starta({ LITA_PA_PROXY: 'cloudflare', HALSOPORT: '0' }), post = (lista, vem = '203.0.113.50', vag = '/api/topplista') => ratt(s, `POST ${vag}?lista=${lista} HTTP/1.1\r\nHost: x\r\nCF-Connecting-IP: ${vem}\r\nContent-Length: 500\r\n\r\n{"id"`)
    const alla = Array.from({ length: 1100 }, () => post('jul-varv'))
    await vanta(async () => (await Promise.race([Promise.all(alla.slice(10)), 0])) !== 0, 4000)
    const t = Date.now(), sidan = await be(s, '/', franNy()), annan = await skicka(s, rad(25), franNy())
    ok(sidan.kod === 200 && annan.kod === 200 && Date.now() - t < 1000, 'elvahundra halva rader från samma håll: sidan och listan svarar alla andra')
    const svar = await Promise.all(alla), koder = (k) => svar.filter((r) => r.kod === k).length
    ok(koder(408) === 10 && koder(429) + koder(408) + koder(0) === 1100 && koder(429) > 900 && svar.every((r) => r.ms < 9000), `tio får vänta i fem sekunder, ${koder(429)} nekas direkt, och ingen anslutning blir kvar`)
    const [fel, sida, annat] = await Promise.all([post('finns-inte', '203.0.113.51'), post('', '203.0.113.51', '/'), post('', '203.0.113.51', '/api/annat')])
    ok(fel.kod === 400 && sida.kod === 405 && annat.kod === 404 && [fel, sida, annat].every((r) => r.ms < 1000), 'en halv kropp till något annat håller inte heller kvar anslutningen')
    // En hel rad får behålla sin anslutning: Traefik använder den till nästa besökare
    const agent = new Agent({ keepAlive: true, maxSockets: 1 }), portar = []
    for (let i = 0; i < 3; i++) await new Promise((r) => { const f = request({ host: '127.0.0.1', port: s.port, path: '/api/topplista?lista=jul-varv', method: 'POST', agent, ...franNy() }, (v) => { portar.push(`${f.socket.localPort} ${v.statusCode}`); v.resume().on('end', r) }); f.end(JSON.stringify(rad(30 + i))) })
    agent.destroy()
    ok(new Set(portar).size === 1 && portar[0].endsWith(' 200'), 'tre hela rader går på samma anslutning')
    const text = JSON.stringify(rad(40)), sista = await ratt(s, `POST /api/topplista?lista=jul-varv HTTP/1.1\r\nHost: x\r\nCF-Connecting-IP: 203.0.113.52\r\nConnection: close\r\nContent-Length: ${text.length}\r\n\r\n${text}`)
    ok(sista.kod === 200 && /^connection: close\r$/im.test(sista.svar), 'och den som ber om att få lägga på får det bekräftat')
    const plats = skapaPlatser(2), a = plats('2001:db8:1:1'), b = plats('2001:db8:1:2')
    ok(a && b && !plats('2001:db8:1:3') && plats('1.2.3.4') && (a(), plats('2001:db8:1:1')) && !plats('2001:db8:1:1'), 'ett nät får bara ha så många anrop på gång samtidigt')
    await s.stoppa()
  },

  async kopior() {
    const m = join(mapp, 'kopieras'), k = join(m, 'kopior'), ordning = [], d = new Date(), idag = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const lager = () => skapaLager(m, { logg: (t) => ordning.push(t) }), las = (vag) => JSON.parse(readFileSync(join(k, idag, vag), 'utf8'))
    const forst = lager(); await forst.oppna(); await forst.lagg('jul-varv', rad(25, { id: 'gammal' })); await forst.lagg('dag-lopp', rad(60, { id: 'fult' })); await forst.taBort((r) => r.id === 'fult')
    ok(!existsSync(k), 'första dagen finns inget att kopiera')
    for (let i = 1; i <= 20; i++) mkdirSync(join(k, `2026-01-${String(i).padStart(2, '0')}`), { recursive: true })
    mkdirSync(join(k, 'eget'))
    const andra = lager(); await andra.oppna(); await Promise.all([andra.lagg('jul-varv', rad(20, { id: 'ny' })), andra.lagg('jul-lopp', rad(50))])
    ok(las('jul-varv.json').rader.map((r) => r.id).join() === 'gammal' && las('borttagna.json').id.join() === 'fult' && !existsSync(join(k, idag, 'jul-lopp.json')), 'innan dagens första ändring läggs listorna undan så som de var')
    const finns = readdirSync(k)
    ok(finns.length === 15 && finns.includes('eget') && finns.includes('2026-01-08') && !finns.includes('2026-01-07'), 'fjorton dagar sparas, och en mapp som någon annan har lagt dit rörs inte')
    await andra.lagg('jul-varv', rad(19)); const tredje = lager(); await tredje.oppna(); await tredje.lagg('jul-varv', rad(18))
    ok(las('jul-varv.json').rader.length === 1 && !ordning.length, 'dagens kopia skrivs inte över, inte heller efter en omstart')
    rmSync(k, { recursive: true }); writeFileSync(k, '')
    const fjarde = lager(); await fjarde.oppna()
    ok((await fjarde.lagg('jul-varv', rad(17))).plats === 1 && /kopia/.test(ordning[0]), 'går kopian inte att göra sparas raden ändå, och loggen säger till')
  },

  async fullDisk() {
    // Skalet sätter ett tak för hur stor en fil får bli. För servern ser det ut som en full disk
    const s = await starta({ LITA_PA_PROXY: 'cloudflare', skal: 'ulimit -f 16' }), koder = []
    ok((await be(s, '/halsa')).json.listan === 'ok', 'innan det är fullt är allt ok')
    for (let i = 0; i < 200 && koder.at(-1) !== 500; i++) koder.push((await skicka(s, rad(25 + i), franNy())).kod)
    ok(koder.at(-1) === 500 && koder.length > 10 && listfil(s, 'jul-varv').length === koder.length - 1, `när disken tar slut får raden 500, och de ${koder.length - 1} som fick plats finns kvar`)
    ok((await be(s, '/halsa')).json.listan !== 'ok' && (await be(s, '/')).kod === 200, '/halsa säger att det inte går att spara, och sidan visas')
    const k = spawnSync(process.execPath, [join(rot, 'server/koll.mjs'), `http://127.0.0.1:${s.port}`], { env: { ...process.env, DIST: dist }, encoding: 'utf8' })
    ok(k.status === 1 && /^FEL .*Datamappen/m.test(k.stdout), 'och koll.mjs säger FEL')
    ok(!readdirSync(s.data).some((f) => f.endsWith('.ny')), 'inga halva filer ligger kvar')
    await s.stoppa()
  },

  async skotsel() {
    const s = await starta({ LITA_PA_PROXY: 'cloudflare' })
    for (let i = 0; i < 12; i++) await skicka(s, rad(25 + i, { id: `nr${i}`, namn: i % 4 ? 'Kalle' : '$(touch x)' }), franNy())
    await skicka(s, rad(90, { namn: '$(touch x)' }), franNy(), 'dag-lopp')
    const alla = topp(s)
    ok(alla.status === 0 && /jul-varv: 12 rader/.test(alla.stdout) && /25\.000 s {2}\$\(touch x\) .*nr0/.test(alla.stdout), 'listar raderna')
    ok(topp(s, 'bort', 'nr1').status === 0 && !(await hamta(s)).some((r) => r.id === 'nr1') && (await hamta(s)).length === 10, 'tar bort en rad, och nästa flyttar upp')
    const nya = Array.from({ length: 20 }, (_, i) => skicka(s, rad(60 + i), franNy())), bort = topp(s, 'bort', '--samma-namn-som', 'nr0')
    ok((await Promise.all(nya)).every((r) => r.kod === 200) && /Borttaget: 4/.test(bort.stdout), 'tar bort alla med samma namn som en rad, på alla listor, utan att namnet skrivs')
    const fil = listfil(s, 'jul-varv')
    ok(fil.length === 28 && !fil.some((r) => r.namn === '$(touch x)'), 'medan nya rader kommer in, utan att något går förlorat')
    ok(/Borttaget: 2/.test(topp(s, 'bort', 'nr2', 'nr3').stdout), 'tar bort flera på en gång')
    ok(topp(s, 'bort', 'finns-inte').status === 1 && topp(s, 'bort').status === 1 && topp(s, 'hej').status === 1 && topp(s, 'bort', '--samma-namn-som').status === 1 && topp(s, 'bort', '--namn', 'Kalle').status === 1 && topp(s, 'bort', '').status === 1, 'säger till när inget passar')
    for (const id of ['h1', 'h2']) await skicka(s, rad(24, { id, namn: '' }), franNy())
    ok(topp(s, 'bort', '--samma-namn-som', 'h1').status === 1 && (await hamta(s)).filter((r) => !r.namn).length === 2, 'hemliga förare försvinner inte allihop på en gång')
    const igen = await skicka(s, rad(20, { id: 'nr1' }), franNy())
    ok(igen.kod === 200 && igen.json.plats === null && !igen.json.rader.some((r) => r.id === 'nr1'), 'en borttagen rad som skickas igen får ett vanligt svar men kommer inte in')
    // En server till i samma container, av misstag
    writeFileSync(join(s.data, 'dag-varv.json.ny'), 'på väg')
    const en = spawnSync(process.execPath, [SERVER], { env: { ...s.env, PORT: String(s.port) }, encoding: 'utf8' })
    ok(en.status === 1 && /EADDRINUSE/.test(en.stderr) && topp(s).status === 0 && existsSync(join(s.data, 'dag-varv.json.ny')), 'en server till på samma port ger sig direkt och rör varken uttaget eller filerna')
    for (let i = 0; i < 30; i++) await skicka(s, rad(100 + i), franNy())
    ok(/och \d+ till/.test(topp(s).stdout) && (topp(s, 'jul-varv').stdout.match(/ s {2}/g) ?? []).length === listfil(s, 'jul-varv').length, 'visar de tjugo bästa, eller alla på en lista')
    await s.stoppa()
    ok(topp(s).status === 1 && /svarar inte/.test(topp(s).stderr), 'och säger till när servern inte är igång')
    const om = await starta({ LITA_PA_PROXY: 'cloudflare', DATA: s.data })
    ok((await skicka(om, rad(20, { id: 'nr0' }), franNy())).json.plats === null, 'borttagna rader är borta också efter en omstart')
    await om.stoppa()
  },

  async koll() {
    const s = await starta(), k = spawnSync(process.execPath, [join(rot, 'server/koll.mjs'), `http://127.0.0.1:${s.port}`], { env: { ...process.env, DIST: dist }, encoding: 'utf8' })
    ok(k.status === 0 && !/^FEL/m.test(k.stdout) && (k.stdout.match(/^OK /gm) ?? []).length >= 12, `koll.mjs säger att allt är OK${k.status ? `\n${k.stdout}` : ''}`)
    ok((await Promise.all(LISTOR.map((l) => hamta(s, l)))).every((r) => !r.length), 'och skickar inte in någon tid')
    // Ett låtsas-Cloudflare framför, först rätt inställt och sedan fel
    let hur = 'bra', borta = 0
    const moln = webbserver((fraga, svar) => {
      if (borta && borta--) return svar.writeHead(404).end('404 page not found')
      fraga.pipe(request({ host: '127.0.0.1', port: s.port, path: fraga.url, method: fraga.method, headers: { ...fraga.headers, 'accept-encoding': 'identity' } }, async (r) => {
        const tung = /glb$/.test(fraga.url), h = { ...r.headers, 'cf-ray': 'prov-ARN', 'cf-cache-status': hur === 'bra' && tung ? 'HIT' : 'DYNAMIC' }
        let data = Buffer.concat(await r.toArray())
        if (hur === 'fel' && fraga.url === '/') data = Buffer.concat([data, Buffer.from('<script src="/cdn-cgi/rocket-loader.min.js"></script>')])
        if (hur === 'fel' && fraga.method === 'POST') { data = Buffer.from('Just a moment...'); r.statusCode = 403; h['cf-mitigated'] = 'challenge' }
        if (hur === 'fel' && tung) h['cache-control'] = 'public, max-age=14400'
        svar.writeHead(r.statusCode, { ...h, 'content-length': data.length }).end(data)
      }))
    })
    await new Promise((r) => moln.listen(0, '127.0.0.1', r))
    const genom = () => new Promise((r) => { let t = ''; const p = spawn(process.execPath, [join(rot, 'server/koll.mjs'), `http://127.0.0.1:${moln.address().port}`], { env: { ...process.env, DIST: dist } }); p.stdout.on('data', (d) => { t += d }); p.on('exit', (kod) => r({ kod, fel: t.split('\n').filter((l) => l.startsWith('FEL')), t })) })
    const bra = await genom()
    ok(bra.fel.length === 1 && /packade/.test(bra.fel[0]) && /OK {4}Modellen sparas hos Cloudflare/.test(bra.t), 'genom ett rätt inställt Cloudflare (som här packar upp skripten): bara det är fel')
    hur = 'fel'
    const daligt = await genom()
    ok(daligt.kod === 1 && ['Startsidan är precis', 'Modellen sparas en stund', 'Modellen sparas hos Cloudflare', 'Det går att skicka'].every((v) => daligt.fel.some((f) => f.includes(v))), 'genom ett fel inställt: inskjutet skript, för lång cache, ingen cache hos Cloudflare och stoppade tider syns alla')
    // Direkt efter en start: Traefik svarar 404 en stund till
    hur = 'bra'; borta = 2
    const strax = await genom()
    ok(strax.fel.length === 1 && /OK {4}Startsidan svarar/.test(strax.t), 'svarar Traefik 404 precis efter en start väntar provet och försöker igen')
    moln.closeAllConnections(); moln.close()
    // Hela adressen med https, med och utan www, så som genom Traefik innan DNS pekar hit
    const nyckel = join(mapp, 'nyckel.pem'), cert = join(mapp, 'cert.pem')
    if (spawnSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '2', '-subj', '/CN=rallarringen.se', '-keyout', nyckel, '-out', cert]).status === 0) {
      let vidare = {}
      const tls = krypterad({ key: readFileSync(nyckel), cert: readFileSync(cert) }, (fraga, svar) => {
        const till = vidare[fraga.headers.host]
        if (till) return svar.writeHead(301, { Location: `https://${till}${fraga.url}` }).end()
        fraga.pipe(request({ host: '127.0.0.1', port: s.port, path: fraga.url, method: fraga.method, headers: fraga.headers }, (r) => { svar.writeHead(r.statusCode, r.headers); r.pipe(svar) }))
      })
      await new Promise((r) => tls.listen(0, '127.0.0.1', r))
      const via = (v) => new Promise((r) => { vidare = v; let t = ''; const p = spawn(process.execPath, [join(rot, 'server/koll.mjs'), 'https://rallarringen.se', '--via', `127.0.0.1:${tls.address().port}`, '--osakert'], { env: { ...process.env, DIST: dist } }); p.stdout.on('data', (d) => { t += d }); p.on('exit', (kod) => r({ kod, t })) })
      const rak = await via({}), www = await via({ 'www.rallarringen.se': 'rallarringen.se' }), utan = await via({ 'rallarringen.se': 'www.rallarringen.se' })
      ok(rak.kod === 0 && /OK {4}www\.rallarringen\.se visar samma sida/.test(rak.t), 'med och utan www visar samma sida')
      ok(www.kod === 1 && /FEL .*www.*Skickas vidare till https:\/\/rallarringen\.se/.test(www.t) && utan.kod === 1 && /Skickas vidare till https:\/\/www/.test(utan.t), 'och en omdirigering åt något håll är FEL')
      tls.closeAllConnections(); tls.close()
    } else console.log('  --   openssl finns inte här, så provet med och utan www hoppas över')
    await s.stoppa()
    ok(spawnSync(process.execPath, [join(rot, 'server/koll.mjs'), `http://127.0.0.1:${s.port}`], { env: { ...process.env, DIST: dist } }).status === 1, 'och FEL när servern är nere')
  },

  async banorna() {
    ok(LISTOR.join() === [...GATANS, 'dag-varv-stora', 'dag-lopp-stora', 'jul-varv-stora', 'jul-lopp-stora', ...KRIGETS].join(), 'gatans sex listor först och som förut, sedan Stora varvets fyra och snöbollskrigets sex')
    const s = await starta({ LITA_PA_PROXY: 'cloudflare' }), kod = async (lista, tid) => (await skicka(s, rad(tid), franNy(), lista)).kod
    ok((await kod('jul-varv-stora', BANOR.stora.varv)) === 200 && (await kod('dag-lopp-stora', BANOR.stora.lopp)) === 200, 'en tid på Stora varvet kommer in')
    ok((await kod('jul-varv-stora', BANOR.stora.varv - 0.1)) === 422 && (await kod('jul-lopp-stora', 60)) === 422 && (await kod('jul-varv', 60)) === 200, 'varje bana har sin egen gräns')
    for (const lista of ['jul-bullar-stora', 'jul-varv-gatan', 'jul-varv-annan', 'jul-stora-varv']) ok((await be(s, `/api/topplista?lista=${lista}`)).kod === 400, `400: ${lista} finns inte`)
    ok(/jul-varv-stora: 1 rader/.test(topp(s).stdout) && /jul-varv-stora: 1 rader/.test(topp(s, 'jul-varv-stora').stdout), 'topp.mjs visar de nya listorna')
    const id = listfil(s, 'jul-varv-stora')[0].id
    ok(topp(s, 'bort', id).status === 0 && !listfil(s, 'jul-varv-stora').length, 'och tar bort ur dem')
    await s.stoppa()
    // Dagskopian tar med alla listor. Första dagen finns inget att kopiera, så en server till får göra den
    const t = await starta({ data: s.data.slice(mapp.length + 1) })
    await skicka(t, rad(200), {}, 'dag-varv-stora')
    const d = readdirSync(join(t.data, 'kopior'))
    ok(d.length === 1 && ['dag-lopp-stora.json', 'jul-varv.json'].every((f) => existsSync(join(t.data, 'kopior', d[0], f))), 'dagskopian har också de nya listorna')
    await t.stoppa()
  },

  /** Snöbollskrigets listor: egna regler, mest poäng först, och gokartens rörs inte. */
  async kriget() {
    const s = await starta({ data: 'krig', LITA_PA_PROXY: 'cloudflare' }), in_ = (r, lista = 'jul-snokrig-lugn') => skicka(s, r, franNy(), lista), lugn = () => hamta(s, 'jul-snokrig-lugn')
    const r = krigsrad(12, { namn: 'Åsa' }), svar = await in_({ ...r, tid: 5, extra: 1 })
    ok(svar.kod === 200 && svar.json.plats === 1 && JSON.stringify(svar.json.rader) === JSON.stringify([r]), 'en rad kommer in, utan de okända fälten')
    for (const [poang, namn, nar] of [[7, 'sju', 5], [20, 'tjugo', 5], [12, 'sen', r.nar + 5], [12, 'först', 1]]) await in_(krigsrad(poang, { namn, nar }))
    ok((await lugn()).map((o) => o.namn).join() === 'tjugo,först,Åsa,sen,sju', 'mest poäng först, och vid lika den som var först')
    ok((await in_({ ...r, poang: 99 })).json.plats === 3 && (await lugn()).length === 5, 'samma id en gång till ändrar ingenting')
    const fore = Date.now()
    ok((await in_(krigsrad(1, { id: 'fram', nar: fore + 9e9 }))).json.rader.find((o) => o.id === 'fram').nar <= Date.now(), 'aldrig ett datum i framtiden')
    const daliga = []
    for (const [vad, o] of [['noll', { poang: 0 }], ['negativt', { poang: -1 }], ['halva poäng', { poang: 2.5 }], ['text', { poang: '9' }], ['saknas', { poang: undefined }], ['för många', { poang: KRIG.hogst + 1 }], ['okänd figur', { figur: 'rav' }], ['ingen figur', { figur: undefined }], ['id', { id: 'a b' }], ['namn', { namn: ' x ' }], ['nar', { nar: -1 }]]) { const k = (await in_({ ...krigsrad(5), ...o })).kod; if (k !== 422) daliga.push(`${vad} gav ${k}`) }
    ok(!daliga.length && (await lugn()).length === 6, daliga.join(', ') || '422 för det som inte duger, och inget av det sparades')
    ok((await in_(krigsrad(KRIG.hogst))).json.plats === 1, `precis ${KRIG.hogst} poäng går bra`)
    ok((await in_(rad(25))).kod === 422 && (await in_(krigsrad(5), 'jul-varv')).kod === 422 && !(await hamta(s)).length, 'en gokarttid tas inte emot här, och tvärtom')
    ok((await Promise.all(KRIGETS.filter((l) => l !== 'jul-snokrig-lugn').map((l) => hamta(s, l)))).every((o) => !o.length), 'de andra listorna är orörda')
    for (const lista of ['jul-snokrig', 'jul-snokrig-svår', 'jul-snokrig-lugn-stora', 'vinter-snokrig-lugn']) ok((await be(s, `/api/topplista?lista=${encodeURIComponent(lista)}`)).kod === 400, `400: ${lista} finns inte`)
    for (let i = 0; i < 12; i++) await in_(krigsrad(30 + i), 'dag-snokrig-vild')
    const vild = await hamta(s, 'dag-snokrig-vild'), utan = await in_(krigsrad(2), 'dag-snokrig-vild')
    ok(vild.length === 10 && vild[0].poang === 41 && vild[9].poang === 32 && utan.json.plats === null && listfil(s, 'dag-snokrig-vild').length === 13, 'tio visas, alla sparas')
    // Ägarens verktyg
    const alla = topp(s), en = topp(s, 'jul-snokrig-lugn')
    ok(alla.status === 0 && /dag-snokrig-vild: 13 rader/.test(alla.stdout) && new RegExp(`1 {2} ${KRIG.hogst} poäng {2}Kalle +tofsen `).test(en.stdout) && en.stdout.includes(r.id) && !/undefined|NaN/.test(alla.stdout + en.stdout), 'topp.mjs visar poäng och figur')
    await in_(krigsrad(8, { namn: 'Bus' })); await skicka(s, rad(30, { namn: 'Bus' }), franNy())
    const bus = (await lugn()).find((o) => o.namn === 'Bus'), bort = topp(s, 'bort', '--samma-namn-som', bus.id)
    ok(/Borttaget: 2/.test(bort.stdout) && /jul-snokrig-lugn +8 poäng {2}Bus/.test(bort.stdout) && /jul-varv +30\.000 s {2}Bus/.test(bort.stdout), 'samma namn tas bort ur båda spelens listor')
    ok(topp(s, 'bort', r.id).status === 0 && !(await lugn()).some((o) => o.id === r.id) && (await in_(r)).json.plats === null, 'och en borttagen rad kommer inte in igen')
    await s.stoppa()
    // Efter en omstart: samma ordning, och en sänkt gräns stryker inget som redan är sparat
    writeFileSync(join(s.data, 'dag-snokrig-lugn.json'), JSON.stringify({ rader: [krigsrad(3), krigsrad(KRIG.hogst + 50, { id: 'gammal' })] }))
    const om = await starta({ data: 'krig' })
    ok((await hamta(om, 'dag-snokrig-lugn')).map((o) => o.poang).join() === `${KRIG.hogst + 50},3` && (await hamta(om, 'dag-snokrig-vild'))[0].poang === 41 && !/trasig/.test(om.text), 'listorna läses rätt igen efter en omstart')
    await om.stoppa()
    // Gränsen ska räcka för allt som går att få i spelet. Provet för matchen säger var det går: `MEST_POANG = <tal>`
    const prov = join(rot, 'verktyg/snokrigprov.mjs')
    if (!existsSync(prov)) return console.log(`  --   verktyg/snokrigprov.mjs finns inte, så gränsen ${KRIG.hogst} är inte jämförd med spelet`)
    const mest = Number(/\bMEST_POANG\s*=\s*(\d+)/.exec(readFileSync(prov, 'utf8'))?.[1])
    ok(mest > 0 && mest <= KRIG.hogst, mest ? `serverns gräns ${KRIG.hogst} räcker för spelets ${mest}` : 'verktyg/snokrigprov.mjs säger inte sin övre gräns (MEST_POANG)')
  },

  /** Uppdatera, backa och uppdatera igen, mot en och samma mapp. Inget får försvinna. */
  async versionerna() {
    const kod = gammalServer()
    if (!kod) return console.log('  --   den gamla servern går inte att hämta ur git här, så bytena fram och tillbaka provas inte')
    const data = 'versioner', vag = (f) => join(mapp, data, f), bytes = (listor) => listor.map((l) => (existsSync(vag(`${l}.json`)) ? readFileSync(vag(`${l}.json`)).toString('base64') : '-')).join()
    const alla = async (s, listor) => JSON.stringify(await Promise.all(listor.map((l) => hamta(s, l))))
    let s = await starta({ data, kod, LITA_PA_PROXY: 'cloudflare' })
    for (const [i, lista] of GATANS.entries()) await skicka(s, rad(50 + i, { id: `gammal${i}` }), franNy(), lista)
    const svaren = await alla(s, GATANS)
    await s.stoppa()
    const fore = bytes(GATANS)
    ok(GATANS.every((l) => listfil(s, l).length === 1), 'den gamla servern har skrivit sina sex filer')
    s = await starta({ data, LITA_PA_PROXY: 'cloudflare' })
    ok((await alla(s, GATANS)) === svaren && bytes(GATANS) === fore, 'ny server: samma rader, och filerna är bit för bit lika')
    ok((await skicka(s, rad(200, { id: 'stor' }), franNy(), 'jul-varv-stora')).kod === 200 && bytes(GATANS) === fore, 'en rad på Stora varvet rör inte gatans filer')
    ok((await skicka(s, krigsrad(9, { id: 'krigare' }), franNy(), 'jul-snokrig-lugn')).kod === 200 && bytes(GATANS) === fore, 'en rad i snöbollskriget rör inte heller dem')
    await s.stoppa()
    const stora = bytes(['jul-varv-stora', 'jul-snokrig-lugn'])
    s = await starta({ data, kod, LITA_PA_PROXY: 'cloudflare' })
    ok((await alla(s, GATANS)) === svaren && (await skicka(s, rad(40, { id: 'backad' }), franNy())).json.plats === 1, 'backad server: gatans listor fungerar')
    ok((await be(s, '/api/topplista?lista=jul-varv-stora')).kod === 400 && (await skicka(s, rad(201), franNy(), 'jul-varv-stora')).kod === 400, 'och säger 400 om Stora varvet')
    ok((await skicka(s, krigsrad(9), franNy(), 'jul-snokrig-lugn')).kod === 400, 'och om snöbollskriget')
    await s.stoppa()
    ok(bytes(['jul-varv-stora', 'jul-snokrig-lugn']) === stora, 'utan att röra de filerna')
    s = await starta({ data, LITA_PA_PROXY: 'cloudflare' })
    ok((await hamta(s, 'jul-snokrig-lugn'))[0].id === 'krigare' && (await hamta(s, 'jul-varv-stora'))[0].id === 'stor' && (await hamta(s)).map((r) => r.id).join() === 'backad,gammal3', 'uppdaterad igen: både Stora varvets rad och gatans finns')
    await s.stoppa()
  },

  /** Statistiken genom servern: det som kommer in, den hemliga adressen, gränserna och att inget pekar ut någon. */
  async statistik() {
    // Listorna i src/ och reglerna på servern ska vara desamma. Ett nytt spel, en ny vy, bana eller högtid som glöms syns här
    const kalla = (f) => readFileSync(join(rot, 'src', f), 'utf8')
    const ord = (f, namn) => [...(new RegExp(`\\b(?:type|const)\\s+${namn}\\b[^=]*=\\s*(\\[[^\\]]*|.*)`).exec(kalla(f))?.[1] ?? '').matchAll(/'([\w-]+)'/g)].map((m) => m[1])
    /** Årstiderna och högtiderna är listor med id och namn. */
    const idn = (namn) => [...(new RegExp(`\\bconst\\s+${namn}\\b[^=]*=\\s*(\\[[^\\]]*)`).exec(kalla('app/adress.ts'))?.[1] ?? '').matchAll(/\bid: '([\w-]+)'/g)].map((m) => m[1])
    const { BANOR: BANINFO } = await import('../src/spel/gokart/banor/lista.ts'), { VYER } = await import('../src/app/titta/vyer.ts')
    const lika = (kod, ...iSrc) => ok(iSrc.length && [...KODER[kod]].map(String).sort().join() === iSrc.map(String).sort().join(), `${kod}: samma lista som i src (${iSrc.join(', ') || 'ingen lista hittades, har den flyttat?'})`)
    lika('lage', ...idn('ARSTIDER'), ...idn('HOGTIDER')); lika('vy', ...VYER.map((v) => v.id)); lika('folj', ...ord('app/adress.ts', 'FOLJ')); lika('spel', ...ord('app/adress.ts', 'SPELIDN')); lika('klart', ...ord('app/adress.ts', 'SPELIDN'))
    lika('kor', ...Object.entries(BANINFO).flatMap(([bana, b]) => b.lagen.map((l) => `${bana}-${l}`))); lika('krig', ...ord('spel/snokrig/typer.ts', 'Svarighet'))
    lika('kvalitet', ...ord('varld/typer.ts', 'Kvalitet'), 'auto'); lika('fel', ...ord('app/lager.ts', 'Fas').filter((f) => !['laddar', 'klar'].includes(f)), 'spel', 'nyar')
    lika('hus', ...JSON.parse(readFileSync(join(rot, 'data/gatukarta.json'), 'utf8')).hus.map((h) => h.nr))
    // Och allt ska ha ett namn på sidan med siffrorna. Ett skrivfel i dess skript stoppas också här, för den hör inte till bygget
    const skriptet = /<script>([\s\S]*?)<\/script>/.exec(readFileSync(join(rot, 'server/statistik.html'), 'utf8'))[1]
    new Function(skriptet)
    const NAMN = new Function(`return ${/const NAMN = (\{[\s\S]*?\n {6}\})/.exec(skriptet)?.[1]}`)(), saknas = (slag, lista) => lista.filter((v) => !NAMN[slag]?.[v]).map((v) => `${slag} ${v}`)
    const utanNamn = [...['lage', 'vy', 'folj', 'spel', 'krig', 'fel'].flatMap((k) => saknas(k, KODER[k])), ...saknas('bana', KODER.kor.map((v) => v.split('-')[0])), ...saknas('spellage', KODER.kor.map((v) => v.split('-')[1])), ...saknas('enhet', ENHETER), ...saknas('niva', NIVAER), ...saknas('fran', ['', ANDRA, ...KANDA])]
    ok(!utanNamn.length, `allt har ett namn i statistik.html${utanNamn.length ? `, utom ${utanNamn.join(', ')}` : ''}`)
    // Och det ska heta som på sidan. Den som byter namn med årstiden ska ha alla sina namn där
    const LIVET = ['varld/liv/index.ts', 'varld/liv/firare/index.ts', 'varld/nyar/himlen.ts'].map(kalla).join('\n'), ur = (namn) => [...kalla('app/adress.ts').matchAll(new RegExp(`const ${namn}\\b.*`, 'g'))].flatMap(([r]) => [...r.matchAll(/id: '([\w-]+)', namn: '([^']+)'/g)]).map((m) => [m[1], [m[2]]])
    const heter = { lage: [...ur('ARSTIDER'), ...ur('HOGTIDER')], vy: VYER.map((v) => [v.id, [v.namn]]), folj: KODER.folj.map((id) => [id, [...(new RegExp(`(?:\\bid: |\\[)'${id}', (?:namn: |get namn\\(\\) \\{)?([^,}]+)`).exec(LIVET)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1])]), bana: Object.entries(BANINFO).map(([id, b]) => [id, [b.namn]]), spel: [['snokrig', [...kalla('app/spelen.ts').matchAll(/'(\p{L}+)krig'/gu)].map((m) => m[1])]] }
    const annat = Object.entries(heter).flatMap(([slag, alla]) => alla.filter(([id, namn]) => !namn.length || !namn.join(' ').toLowerCase().split(' ').every((o) => NAMN[slag][id].toLowerCase().includes(o))).map(([id, namn]) => `${id} heter ${namn.join(' och ') || '(hittas inte)'} på sidan`))
    ok(heter.lage.length === KODER.lage.length && heter.folj.find(([id]) => id === 'skottare')[1].length === 2 && heter.spel[0][1].length === 2 && !annat.length, annat.join(', ') || 'och heter som på sidan')

    let s = await starta({ data: 'stat', LITA_PA_PROXY: 'cloudflare' })
    const in_ = async (b, o = {}) => (await raknas(s, b, { ...franNy(), ...o })).kod, adress = adressen(s), siffror = async (dagar = 7) => (await be(s, `/${adress}/siffror?dagar=${dagar}`)).json
    ok(/^[a-z0-9-]{24,64}$/.test(adress) && new Set(adress).size > 8 && (statSync(join(s.data, 'statistik/adress.txt')).mode & 0o777) === 0o600 && /statistik: på/.test(s.text), 'servern hittar på en adress första gången, och bara den själv får läsa filen')
    const tomt = await siffror()
    ok(tomt.summa.besok === 0 && tomt.summa.tid === 0 && tomt.forra === null && tomt.perdag.length === 7 && tomt.pertimme.length === 24 && !tomt.senaste.length && tomt.val.ga === 0 && Object.keys(tomt.val.hus).length === 0, 'innan någon varit här är allt noll, och förra perioden null')

    // Ett besök som växer, kommer fram i fel ordning och skickas igen
    const A = besok({ sek: 12, fran: 'm.facebook.com', laddat: 7.4, niva: 'mellan' }), hit = { 'CF-Connecting-IP': '198.51.100.77', 'User-Agent': 'HemligAgent/9', Referer: 'https://rallarringen.se/40?hemlig-sida' }, svar = await raknas(s, A, { headers: hit })
    ok(svar.kod === 204 && !svar.data.length && svar.h['cache-control'] === 'no-store' && !svar.h['set-cookie'], 'ett besök kommer in: 204, utan innehåll och utan kakor')
    const spar = [[14, 'lage', 'nyar'], [20, 'hus', 40], [25, 'hus', 42], [30, 'hus', 40], [40, 'spel', 'gokart'], [45, 'kor', 'gatan-lopp'], [90, 'kor', 'gatan-lopp'], [120, 'klart', 'gokart'], [130, 'ga'], [131, 'fel', 'spel']]
    await in_({ ...A, sek: 60, spar: spar.slice(0, 3) }); await in_({ ...A, sek: 140, spar }); await in_({ ...A, sek: 60, spar: spar.slice(0, 3) }); await Promise.all(Array.from({ length: 8 }, () => in_({ ...A, sek: 100, spar })))
    const ett = await siffror(1)
    ok(ett.summa.besok === 1 && ett.summa.besokare === 1 && ett.summa.tid === 140 && ett.summa.spelade === 1 && ett.justnu === 1, 'tolv meddelanden om samma besök blir ett, och tiden minskar aldrig')
    ok(ett.akte === 1 && !Object.keys(ett.val.hus).length, 'det syns att någon åkte till ett hus, men inte vilket samma dag')
    ok(ett.val.kor['gatan-lopp'] === 1 && ett.val.ga === 1 && ett.val.lage.nyar === 1 && ett.fel.spel === 1 && ett.val.fel === undefined, 'allt som gjordes räknas en gång per besök')
    ok(JSON.stringify(ett.senaste[0].spar) === JSON.stringify(spar.map(([t, k, v]) => [t, k, k === 'hus' ? null : v ?? null])) && ett.senaste[0].igang === true && ett.fran['facebook.com'] === 1 && ett.laddat.mobil === 7 && ett.niva.mellan === 1, 'raden om besöket har allt i ordning, men inga husnummer')
    ok(!('id' in ett.senaste[0]) && ett.senaste[0].start.startsWith(ett.nu.slice(0, 10)), 'och klockslaget är serverns')
    // Samma besökare en gång till, samma adress i en annan webbläsare, och en ny
    await in_(besok(), { headers: hit }); await in_(besok(), { headers: { ...hit, 'User-Agent': 'Annan' } }); await in_(besok())
    ok((await siffror(1)).summa.besokare === 3 && (await siffror(1)).summa.besok === 4, 'samma besökare två gånger i dag är en besökare och två besök')
    await in_({ ...A, sek: 141, spar, borta: true }); const stangd = (await siffror(1)).justnu; await in_({ ...A, sek: 142, spar })
    ok(stangd === 3 && (await siffror(1)).justnu === 4, 'den som stänger sidan är inte kvar i "Just nu", men den som kommer tillbaka är det')

    // Det som inte duger
    const koder = []
    for (const [vad, b] of [['tomt', {}], ['lista', []], ['null', null], ['version', besok({ v: 2 })], ['id', besok({ id: 'ABC' })], ['id som lista', besok({ id: ['a'.repeat(16)] })], ['tid', besok({ sek: -1 })], ['tid som text', besok({ sek: '5' })], ['enhet', besok({ enhet: 'klocka' })]]) { const k = await in_(b); if (k !== 422) koder.push(`${vad} gav ${k}`) }
    ok(!koder.length, koder.join(', ') || '422 för det som inte är ett besök')
    ok((await in_('{"v":')) === 400 && (await in_('x'.repeat(8193))) === 413 && (await in_(besok({ skrap: 'x'.repeat(7000) }))) === 204 && (await be(s, '/api/besok')).kod === 405 && (await raknas(s, 'x'.repeat(50_000), { headers: { ...franNy().headers, 'Transfer-Encoding': 'chunked' } })).kod === 413, '400, 413 och 405, och upp till 8 kB går bra')
    ok((await in_(besok(), { headers: { ...franNy().headers, 'Sec-Fetch-Site': 'cross-site' } })) === 403 && (await in_(besok(), { headers: { ...franNy().headers, 'Sec-Fetch-Site': 'same-origin' } })) === 204, 'en annan sida får inte skicka hit')
    const fore = (await siffror(1)).summa.besok
    await in_(besok({ sek: 1e300, laddat: 'x', niva: 'x', fran: '<img src=x>', spar: [[5, 'constructor'], [5, '__proto__', 'x'], [6, 'vy', 'finns-inte'], [7, 'hus', 41], [7, 'hus', '40'], ['8', 'ga'], null, 'hej', [9, 'vy', 'taken', 'mer'], [10, 'folj', ['sigge']], ...Array.from({ length: 200 }, (_, i) => [i, 'ga'])] }))
    const konstigt = await siffror(1)
    ok(konstigt.summa.besok === fore + 1 && konstigt.val.vy.taken === 1 && konstigt.fran.andra === 1 && konstigt.akte === 1 && Object.keys(konstigt.val).length === Object.keys(KODER).length - 1 && konstigt.senaste.some((b) => b.sek === 21_600 && b.spar.length === 113), 'okända koder och värden hoppas över, resten sparas, högst 120 saker')
    for (const f of ['http://a.se/hemlig-sida', '198.51.100.9', '[2001:db8::9]', '9-51-198-9.bredband.se', 'localhost', 'nagons-dator.local', 'a'.repeat(70) + '.se']) await in_(besok({ fran: f }))
    for (const f of ['l.facebook.com', 'com.google.android.gm', 'www.google.se', 'nagon.exempel.se', 'nagon.exempel.se']) await in_(besok({ fran: f }))
    const ovanlig = (await siffror(1)).fran
    await in_(besok({ fran: 'nagon.exempel.se' }))
     await in_(besok({ fran: 'www.rallarringen.se' }), { headers: { ...franNy().headers, Host: 'rallarringen.se' } })
    const { fran, senaste: rader } = await siffror(1)
    ok(Object.keys(fran).sort().join() === ',andra,facebook.com,gmail.com,google.com,nagon.exempel.se' && fran.andra === 8 && fran['facebook.com'] === 2, 'bara vanliga värdnamn sparas, aldrig en ip-adress, en dator hemma eller en hel adress, och den egna sidan räknas som tomt')
    ok(!('nagon.exempel.se' in ovanlig) && ovanlig.andra === 10 && ovanlig['gmail.com'] === 1 && fran['nagon.exempel.se'] === 3, 'en ovanlig sida syns med namn först när tre besök kommit därifrån, annars syns det vem det var')
    ok([...new Set(rader.map((b) => b.fran))].sort().join() === ',andra,facebook.com,gmail.com,google.com', 'och i raden om ett besök står bara sidor som många använder')

    // Den hemliga adressen
    const sidan = await be(s, `/${adress}`), html = readFileSync(join(rot, 'server/statistik.html')), huvud = await be(s, `/${adress}`, { method: 'HEAD' }), tal = await be(s, `/${adress}/siffror`), hemliga = (h) => h['cache-control'] === 'no-store' && h['x-robots-tag'] === 'noindex, nofollow' && h['referrer-policy'] === 'no-referrer' && h['x-frame-options'] === 'DENY'
    ok(sidan.kod === 200 && sidan.data.equals(html) && /^text\/html/.test(sidan.h['content-type']) && hemliga(sidan.h) && hemliga(tal.h) && tal.json.dagar === 30 && huvud.kod === 200 && !huvud.data.length, 'sidan och siffrorna visas där, sparas aldrig på vägen och får inte hamna i en sökmotor')
    const skript = [...html.toString().matchAll(/<(script|style)[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => createHash('sha256').update(m[2]).digest('base64'))
    ok(skript.every((h) => sidan.h['content-security-policy'].includes(`'sha256-${h}'`)) && !/unsafe/.test(sidan.h['content-security-policy']) && sidan.h['content-security-policy'] !== (await be(s, '/')).h['content-security-policy'], 'bara dess eget skript och dess egen stil får köras')
    const sned = await be(s, `/${adress}/`)
    ok(sned.kod === 302 && sned.h.location === `/${adress}` && (await be(s, `/${adress}/siffror?dagar=2`)).kod === 400 && (await be(s, `/${adress}`, { method: 'POST' })).kod === 405, 'ett snedstreck efter tas bort, och bara fyra perioder finns')
    const utan = ({ kod, h: { date, ...h }, data }) => JSON.stringify([kod, h, data.toString()]), pahittad = utan(await be(s, '/finns-inte')), olika = []
    for (const vag of [`/${adress.slice(0, -1)}`, `/${adress}x`, `/${adress.toUpperCase()}`, `/${adress}/annat`, `/${adress}/siffror/`, `//${adress}`, `/x/${adress}`, '/statistik', '/statistik.html', '/server/statistik.html', '/adress.txt', '/statistik/adress.txt', `/${adress.slice(0, -1)}/siffror?dagar=7`, `/${encodeURIComponent(adress.slice(0, -1))}%00`]) if (utan(await be(s, vag)) !== pahittad) olika.push(vag.replace(adress, '<adress>'))
    ok(!olika.length, olika.join(', ') || 'fjorton nästan rätta adresser ger precis samma 404 som en påhittad')
    const visa = (...a) => spawnSync(process.execPath, [join(rot, 'server/adress.mjs'), ...a], { env: { ...process.env, SKOTSEL: s.SKOTSEL, DOMAN: 'prov.se' }, encoding: 'utf8' })
    ok(visa().stdout === `https://prov.se/${adress}\n` && visa('hej').status === 1 && visa('ny', 'ny').status === 1, 'adress.mjs visar den')
    const ny = visa('ny').stdout.trim().split('/').at(-1)
    ok(ny !== adress && adressen(s) === ny && utan(await be(s, `/${adress}`)) === pahittad && (await be(s, `/${ny}/siffror?dagar=1`)).json.summa.besok > 5 && visa().stdout.trim().endsWith(ny), 'adress.mjs ny byter den genast, och den gamla finns inte längre')
    const k = spawnSync(process.execPath, [join(rot, 'server/koll.mjs'), `http://127.0.0.1:${s.port}`], { env: { ...process.env, DIST: dist }, encoding: 'utf8' }), antal = (await be(s, `/${ny}/siffror?dagar=1`)).json.summa.besok
    ok(k.status === 0 && /^OK .*Statistiken är på/m.test(k.stdout) && /^INFO .*ägaren.*server\/adress\.mjs.*Statistik i docs\/DRIFT\.md/mi.test(k.stdout) && !k.stdout.includes(ny), 'koll.mjs säger att statistiken är på och hur ägaren får adressen, men inte vilken den är')
    await skicka(s, rad(25), franNy())
    ok((await s.stoppa()) === 0 && !readdirSync(join(s.data, 'statistik')).some((f) => f.endsWith('.ny')), 'och servern stänger lugnt')

    // Inget som pekar ut någon, varken i filerna eller i loggen
    const text = alltI(s.data).filter(([f]) => !f.endsWith('adress.txt')).map(([, t]) => t).join('\n') + s.text, dagsfil = Object.values(Object.fromEntries(alltI(s.data).filter(([f]) => /\d\.json$/.test(f))))[0]
    ok(!/198[.-]51|2001:db8|HemligAgent|Annan|hemlig-sida|<img/.test(text), 'ingen ip-adress, namnrad eller hel adress finns i någon fil eller i loggen')
    ok(![adress, ny].some((a) => text.includes(a) || k.stdout.includes(a)), 'och inte den hemliga adressen')
    ok(JSON.parse(dagsfil).besok.length === antal && !/"hus",\d/.test(dagsfil) && /"hus",null/.test(dagsfil) && [40, 42].every((nr) => JSON.parse(dagsfil).summor.val.hus[nr] === 1) && !JSON.parse(dagsfil).summor.val.hus[41], 'husnumren står bara i dagens summa')

    // Omstart mitt i dagen: besöket fortsätter och räknas inte en gång till
    s = await starta({ data: 'stat', LITA_PA_PROXY: 'cloudflare' })
    await in_({ ...A, sek: 200, spar: [...spar, [150, 'hus', 40], [160, 'hus', 70]] })
    const efter = (await be(s, `/${ny}/siffror?dagar=1`)).json
    ok(efter.summa.besok === antal && efter.akte === 1 && efter.justnu === 1 && efter.senaste.some((b) => b.sek === 200), 'efter en omstart är adressen och siffrorna kvar, och ett pågående besök fortsätter utan att räknas om')
    // För ofta, och topplistan har sina egna gränser
    const B = besok(), flod = await Promise.all(Array.from({ length: 70 }, () => raknas(s, B, { headers: { 'CF-Connecting-IP': '203.0.113.5' } })))
    ok(flod.filter((r) => r.kod === 204).length === 60 && flod.filter((r) => r.kod === 429 && r.h['retry-after'] > 0).length === 10 && (await skicka(s, rad(26), { headers: { 'CF-Connecting-IP': '203.0.113.5' } })).kod === 200, 'sextio i minuten från ett håll, och topplistan tar emot som vanligt')
    const C = besok(), nya = []
    for (const b of [C, ...Array.from({ length: 29 }, () => besok()), C]) nya.push(await raknas(s, b, { headers: { 'CF-Connecting-IP': '203.0.113.6' } }))
    ok(nya.map((r) => r.kod).join() === [...Array(20).fill(204), ...Array(10).fill(429), 204].join() && nya[25].h['retry-after'] > 500 && !/Statistiken:/.test(s.text), 'tjugo nya besök på tio minuter från ett håll, och det som redan pågår fortsätter ändå')
    await s.stoppa()
    const husen = JSON.parse(alltI(s.data).find(([f]) => /statistik.*\d\.json$/.test(f))[1]).summor.val.hus
    ok(husen[40] === 1 && husen[42] === 1 && husen[70] === 1, 'och husen som räknades före omstarten räknas inte en gång till')

    // En äldre server på samma mapp, och tillbaka igen
    const kod = gammalServer(), filer = () => JSON.stringify(alltI(join(s.data, 'statistik')))
    if (kod) {
      const innan = filer()
      s = await starta({ data: 'stat', kod, LITA_PA_PROXY: 'cloudflare' })
      ok((await in_(besok())) === 404 && (await be(s, `/${ny}`)).kod === 404 && (await hamta(s)).length === 2 && (await skicka(s, rad(24), franNy())).kod === 200, 'backad server: topplistan fungerar, statistiken svarar 404')
      await s.stoppa()
      ok(filer() === innan, 'och statistikens filer är orörda')
    } else console.log('  --   den gamla servern går inte att hämta ur git här, så backningen provas inte')
    s = await starta({ data: 'stat', LITA_PA_PROXY: 'cloudflare' })
    await in_(besok())
    ok((await be(s, `/${ny}/siffror?dagar=1`)).json.summa.besok === antal + 22 && (await hamta(s)).length === (kod ? 3 : 2), 'uppdaterad igen: allt är kvar på samma adress')
    await s.stoppa()

    // Egen adress, av och fel
    const egen = 'min-egen-adress-73', dold = 'Min Hemliga Adress'
    s = await starta({ STATISTIK: egen })
    const byt = visa('ny')
    ok((await be(s, `/${egen}`)).kod === 200 && byt.status === 1 && /\.env/.test(byt.stderr) && !existsSync(join(s.data, 'statistik/adress.txt')) && !s.text.includes(egen), 'en egen adress i STATISTIK gäller, och byts i .env')
    await s.stoppa()
    s = await starta({ STATISTIK: 'av' })
    const k2 = spawnSync(process.execPath, [join(rot, 'server/koll.mjs'), `http://127.0.0.1:${s.port}`], { env: { ...process.env, DIST: dist }, encoding: 'utf8' })
    ok((await in_(besok())) === 404 && utan(await raknas(s, besok())) === utan(await raknas(s, besok(), {}, '/api/annat')) && visa().status === 1 && !existsSync(join(s.data, 'statistik')) && k2.status === 0 && /^INFO .*Statistiken är av/m.test(k2.stdout) && !/adress\.mjs/.test(k2.stdout), 'av: inget tas emot, inget sparas, och koll.mjs säger att den är av')
    await s.stoppa()
    for (const STATISTIK of [dold, 'kort-12', 'statistik-och-1234', '2027-rallarringen', 'min-egen-adress-7', 'x1'.repeat(33)]) { s = await starta({ STATISTIK }); if (!/STATISTIK duger inte/.test(s.text) || s.text.includes(STATISTIK) || (await in_(besok())) !== 404 || (await be(s, '/')).kod !== 200) ok(false, 'en adress som inte duger'); await s.stoppa() }
    ok(!s.text.includes('x1x1') && /16 till 64/.test(s.text), 'en adress som är för lätt att gissa eller inte duger: ingen statistik, och loggen säger varför utan att visa den')
    // Något står i vägen för statistikens mapp
    mkdirSync(join(mapp, 'statvagen')); writeFileSync(join(mapp, 'statvagen/statistik'), '')
    s = await starta({ data: 'statvagen', LITA_PA_PROXY: 'cloudflare' })
    ok((await in_(besok())) === 503 && (await be(s, '/')).kod === 200 && (await be(s, '/halsa')).json.listan === 'ok' && (await skicka(s, rad(25), franNy())).kod === 200 && visa().status === 1 && (s.text.match(/Statistiken går inte/g) ?? []).length === 1, 'går det inte att spara: sidan och topplistan fungerar som vanligt, och loggen säger till en gång')
    rmSync(join(mapp, 'statvagen/statistik'))
    ok((await in_(besok())) === 204 && (await s.stoppa()) === 0 && /går att spara och städa igen/.test(s.text) && alltI(join(s.data, 'statistik')).length === 2, 'när hindret är borta fortsätter den av sig själv')
  },

  /** Statistikens filer med en låtsasklocka: dygnsbyte, rensning, trasiga filer, full disk, en klocka som hoppar och väldigt många besök. */
  async statistikdagar() {
    const m = join(mapp, 'statdagar'), hem = join(m, 'statistik'), sagt = [], egen = 'rallarringen.se'
    let nu = +new Date(2027, 0, 2, 23, 58)
    const ny = (o) => skapaStatistik(m, { nu: () => nu, vanta: 0, logg: (t) => sagt.push(t), ...o }), las = (d) => JSON.parse(readFileSync(join(hem, `${d}.json`), 'utf8')), minuter = (n) => { nu += n * 60_000 }, dygn = (n) => { const d = new Date(nu); d.setDate(d.getDate() + n); nu = +d }
    let s = ny(); await s.oppna()
    const sist = besok({ sek: 30, spar: [[10, 'hus', 40]] }), vem = 'samma'
    await s.tagEmot(sist, { vem, egen }); minuter(5)
    await s.tagEmot({ ...sist, sek: 300, spar: [...sist.spar, [200, 'vy', 'taken']] }, { vem, egen }); await s.tagEmot(besok({ sek: 600 }), { vem, egen })
    await s.skrivNu()
    const fore = las('2027-01-02'), efter = las('2027-01-03')
    ok(fore.summor.besok === 1 && fore.summor.val.vy.taken === 1 && fore.besok[0].sek === 300 && fore.besok[0].start === '2027-01-02T23:57', 'ett besök över midnatt hör till dagen då det började')
    ok(efter.summor.besok === 1 && efter.summor.besokare === 1 && efter.besok[0].start === '2027-01-03T00:00', 'och samma besökare är ny nästa dag: inget följer med från dygn till dygn')
    dygn(2); await s.tagEmot(besok({ spar: [[9, 'krig', 'vild']] }), { vem, egen }); await s.skrivNu()
    const sju = await s.siffror(7), en = await s.siffror(1)
    ok(sju.summa.besok === 3 && sju.summa.spelade === 1 && sju.summa.tid === 300 && sju.akte === 1 && sju.perdag.map((d) => d.besok).join() === '0,0,0,1,1,0,1' && en.summa.besok === 1 && en.forra.besok === 0 && sju.pertimme[23] === 1 && sju.pertimme[0] === 2, 'perioderna, dagar utan besök och timmarna stämmer')
    const ar = await s.siffror(365)
    ok(ar.steg === 'vecka' && ar.perdag.length === 53 && ar.perdag.every((v, i) => new Date(`${v.dag}T12:00`).getDay() === 1 && (!i || v.dag > ar.perdag[i - 1].dag)) && ar.perdag.reduce((n, v) => n + v.besok, 0) === 3 && ar.forra === null, 'ett år visas per vecka, från måndag')
    await s.klart()

    // Husen: först när dagen är slut, och bara när minst fem besökare har åkt till minst tre olika hus
    const ettHus = skapaStatistik(join(mapp, 'stathus'), { nu: () => nu }), hus = async (dagar, st = ettHus) => JSON.stringify((await st.siffror(dagar)).val.hus), nuet = nu
    /** En besökare för varje rad: husen den åkte till. */
    const aka = async (st, rader, vem = (i) => `${i}`) => { for (const [i, r] of rader.entries()) await st.tagEmot(besok({ spar: r.map((nr) => [9, 'hus', nr]) }), { vem: vem(i), egen }) }
    nu = +new Date(2027, 1, 1, 23, 50)
    await aka(ettHus, [[40, 70], [40, 70], [12, 70], [7, 70], [7, 70]])
    const sammaDag = await hus(1); nu = +new Date(2027, 1, 2, 5, 50); const natten = await hus(7)
    await aka(ettHus, [[1, 70], [3, 70], [5, 70], [7, 70]])
    minuter(20); const morgon = await hus(7); dygn(1)
    ok(sammaDag === '{}' && natten === '{}' && morgon === '{"7":2,"12":1,"40":2,"70":5}' && (await hus(7)) === morgon && (await ettHus.siffror(7)).akte === 9, 'husen visas först dagen efter, och inte för en dag då bara fyra åkte till något')
    for (const [namn, rader, hos] of [['en enda person laddar om sidan', [[12], [7], [12], [40], [12], [12]], () => 'en'], ['alla åker till samma hus', [[12], [12], [12], [12], [12], [12]]], ['alla åker till två hus', [[12], [40], [12], [12], [40], [12]]]]) {
      nu = +new Date(2027, 1, 1, 20); const st = skapaStatistik(join(mapp, `stathus-${rader.length}-${namn.length}`), { nu: () => nu }); await aka(st, rader, hos); dygn(1)
      ok((await hus(7, st)) === '{}' && (await st.siffror(7)).akte === 6, `${namn}: numren visas inte`)
    }
    // En telefon som legat i fickan över natten fortsätter samma besök när husen redan visas
    nu = +new Date(2027, 1, 3, 20); const ficka = join(mapp, 'statficka'), fore6 = skapaStatistik(ficka, { nu: () => nu }), sent = besok({ spar: [[3, 'lage', 'jul']] }), femte = besok()
    await aka(fore6, [[40], [22], [22], [12], [7]]); await fore6.tagEmot(sent, { vem: 'sen', egen }); await fore6.klart()
    nu = +new Date(2027, 1, 4, 7, 30); const efter6 = skapaStatistik(ficka, { nu: () => nu }), visas = await hus(7, efter6)
    await efter6.tagEmot({ ...sent, sek: 95, spar: [...sent.spar, [80, 'hus', 64], [90, 'vy', 'taken']] }, { vem: 'sen', egen })
    const morgonen = await efter6.siffror(7), raden = morgonen.senaste.find((b) => b.spar.length === 3)
    ok(visas === '{"7":1,"12":1,"22":2,"40":1}' && JSON.stringify(morgonen.val.hus) === visas && raden.sek === 95 && raden.spar[1][2] === null && morgonen.val.vy.taken === 1, 'när husen visas räknas inga fler till den dagen, inte heller efter en omstart, men resten av besöket räknas')
    // Och det kan inte heller göra att en dag med fyra visas
    nu = +new Date(2027, 1, 5, 20); await aka(efter6, [[40], [22], [12], [7]]); await efter6.tagEmot(femte, { vem: 'femte', egen }); dygn(1)
    const fyra = (await efter6.siffror(7)).akte; await efter6.tagEmot({ ...femte, spar: [[80, 'hus', 64]] }, { vem: 'femte', egen })
    ok((await hus(7, efter6)) === visas && (await efter6.siffror(7)).akte === fyra + 1, 'och den femte som åker till ett hus dagen efter gör inte att de fyra syns')
    nu = nuet

    // En enda person försöker fylla dagen med påhittade besök, och sedan kommer en riktig besökare
    const fylld = skapaStatistik(join(mapp, 'statfylld'), { nu: () => nu }), slapp = skapaSparr(nyagranser), akta = [[3, 'lage', 'nyar'], [9, 'folj', 'sigge'], [25, 'kor', 'gatan-lopp']]
    nu = +new Date(2027, 1, 5, 0, 30); let nekade = 0
    for (let i = 0; i < 1250; i++) { minuter(1); await fylld.tagEmot(besok({ spar: Array.from({ length: 120 }, (_, n) => [n, n % 2 ? 'ga' : 'ljud']) }), { vem: `${i}`, egen, nyttBesok: () => { if (slapp('1.2.3.4', nu)) throw new Error('för många') } }).catch(() => nekade++) }
    await fylld.tagEmot(besok({ spar: akta }), { vem, egen, nyttBesok: () => { if (slapp('5.6.7.8', nu)) throw new Error('för många') } })
    const d5 = await fylld.siffror(1)
    ok(nekade === 1050 && d5.summa.besok === 201 && d5.val.folj.sigge === 1 && d5.val.lage.nyar === 1 && d5.summa.spelade === 1, 'tolvhundrafemtio påhittade besök från ett håll: tvåhundra räknas, och det som en riktig besökare gör kommer med')
    nu = nuet

    // Trettio dagar: raderna är kvar den trettionde dagen och borta den trettioförsta
    writeFileSync(join(hem, '2027-01-02.trasig-20270102-abc.json'), '{'); nu = +new Date(2027, 0, 31, 12)
    s = ny(); await s.oppna()
    ok(las('2027-01-02').besok.length === 1 && (await s.siffror(30)).senaste.length === 3, 'dag trettio finns alla besök kvar')
    const innan = JSON.stringify(las('2027-01-02').summor), summa = JSON.stringify((await s.siffror(365)).summa)
    dygn(1); await s.skrivNu()
    ok(!las('2027-01-02').besok.length && JSON.stringify(las('2027-01-02').summor) === innan && las('2027-01-03').besok.length === 1 && !existsSync(join(hem, '2027-01-02.trasig-20270102-abc.json')), 'sedan är det äldsta borta ur filen, dagens summor är kvar, och en gammal trasig fil är bortstädad')
    ok((await s.siffror(30)).senaste.length === 2 && JSON.stringify((await s.siffror(365)).summa) === summa, 'och året räknas likadant som förut')
    dygn(3); const forra = await s.siffror(30)
    ok(forra.forra === null && forra.summa.besok === 0, 'förra perioden visas först när det finns siffror för hela')
    dygn(26); ok((await s.siffror(30)).forra.besok === 3 && (await s.siffror(30)).forra.tid === 300, 'och då med rätt tid, fast raderna är borta')

    // En dator som just startat kan ha fel datum: då väntar städningen. Och klockan hoppar fram och tillbaka medan servern går
    const nuvarande = nu, idag = datum(nu)
    await s.tagEmot(besok(), { vem, egen }); await s.klart()
    nu = +new Date(2031, 5, 1); s = ny({ vanta: 1e9 }); await s.oppna()
    await s.tagEmot(besok(), { vem, egen }); await s.skrivNu()
    ok(las(idag).besok.length === 1, 'fel datum direkt efter starten tar inte bort något')
    nu = nuvarande; const igen = besok(); await s.tagEmot(igen, { vem, egen }); await s.skrivNu(); nu -= 36 * 3_600_000; await s.tagEmot(besok(), { vem, egen }); await s.skrivNu(); nu = nuvarande; await s.tagEmot({ ...igen, sek: 99 }, { vem, egen }); await s.klart()
    ok(las(idag).summor.besok === 2 && las(idag).besok[1].sek === 99 && (await s.siffror(7)).summa.besok === 3 && existsSync(join(hem, '2031-06-01.json')), 'klockan hoppar fyra år fram, tillbaka och ett och ett halvt dygn till: dagens siffror är hela')
    s = ny(); await s.oppna()
    ok(!las('2031-06-01').besok.length && (await s.siffror(1)).summa.besok === 2, 'och raderna från framtiden är bortstädade')

    // En gammal fil som inte går att läsa stoppar inte städningen av de andra, och ett nytt fel syns i loggen också medan det är kvar
    const stadas = join(mapp, 'statstad'), gamla = ['2026-10-01', '2026-10-02', '2026-10-03', '2026-11-01'], rad1 = JSON.stringify(besok({ start: '2026-10-01T12:00' })), sagda = []
    mkdirSync(join(stadas, 'statistik/2026-10-02.json'), { recursive: true })
    for (const d of gamla) if (d !== '2026-10-02') writeFileSync(join(stadas, `statistik/${d}.json`), `{"v":1,"dag":"${d}","summor":{"besok":1},"besok":[${rad1}]}`)
    const st = skapaStatistik(stadas, { nu: () => nuvarande, vanta: 0, logg: (t) => sagda.push(t) }), kvarI = (d) => JSON.parse(readFileSync(join(stadas, `statistik/${d}.json`), 'utf8')).besok.length
    await st.oppna(); await st.skrivNu()
    ok(gamla.every((d) => d === '2026-10-02' || !kvarI(d)) && sagda.length === 1 && /^Gamla besök i statistik\/2026-10-02\.json går inte att städa/.test(sagda[0]), 'en fil som inte går att läsa stoppar inte städningen av de andra, och loggen säger vilken det är')
    rmSync(join(stadas, 'statistik/2026-10-02.json'), { recursive: true }); await st.skrivNu()
    ok(sagda.length === 2 && /städa igen/.test(sagda[1]), 'och säger till när det är löst')

    // Trasiga filer
    sagt.length = 0
    for (const [vad, t] of [['halv', '{"v":1,"dag":'], ['tom', ''], ['nollor', '\0'.repeat(300)], ['fel sort', '{"v":1,"summor":{"besok":"3"},"besok":[]}'], ['trasig rad', '{"v":1,"summor":{},"besok":[{"id":1}]}'], ['annan version', '{"v":2}'], ['null', 'null']]) {
      writeFileSync(join(hem, `${idag}.json`), t); s = ny(); await s.oppna(); await s.tagEmot(besok(), { vem, egen }); await s.klart()
      if (las(idag).summor.besok !== 1) ok(false, `trasig: ${vad}`)
    }
    ok(sagt.length === 7 && sagt.every((t) => /trasig/.test(t)) && readdirSync(hem).filter((f) => f.includes('.trasig-')).length === 7, 'sju sorters trasiga filer läggs undan, och räkningen fortsätter')
    writeFileSync(join(hem, 'adress.txt'), '\n'); s = ny(); await s.oppna()
    ok(s.arAdressen(readFileSync(join(hem, 'adress.txt'), 'utf8').trim()) && !s.arAdressen('') && !s.arAdressen('\n'), 'en tömd adressfil får en ny adress')
    writeFileSync(join(hem, `${idag}.json.abc.ny`), '{"v'); rmSync(join(hem, `${idag}.json`)); mkdirSync(join(hem, `${idag}.json`)); sagt.length = 0
    s = ny(); await s.oppna()
    ok(await s.tagEmot(besok(), { vem, egen }).then(() => false, () => true) && sagt.length === 1 && !existsSync(join(hem, `${idag}.json.abc.ny`)) && (await s.siffror(365)).summa.besok >= 3, 'går dagens fil inte att läsa rörs den inte, och resten visas ändå')
    rmSync(join(hem, `${idag}.json`), { recursive: true }); await s.tagEmot(besok(), { vem, egen }); await s.klart()

    // Två servrar på samma mapp under en uppdatering: filen är alltid hel
    const a = ny(), b = ny(); await Promise.all([a.oppna(), b.oppna()]); let hela = 0
    for (let i = 0; i < 20; i++) { await Promise.all([a, b].map((o) => o.tagEmot(besok(), { vem, egen }))); await Promise.all([a.skrivNu(), b.skrivNu()]); if (las(idag).summor.besok >= i + 2) hela++ }
    ok(hela === 20 && !readdirSync(hem).some((f) => f.endsWith('.ny')), 'två servrar som skriver samtidigt lämnar aldrig en halv fil')

    // Disken blir full. Skalet sätter ett tak för hur stor en fil får bli
    const full = join(mapp, 'statfull'), kod = `import { skapaStatistik } from ${JSON.stringify(new URL('../server/statistik.mjs', import.meta.url).href)}
      const sagt = [], s = skapaStatistik(${JSON.stringify(full)}, { logg: (t) => sagt.push(t) }), in_ = async (n) => { for (let i = 0; i < n; i++) await s.tagEmot({ v: 1, id: crypto.randomUUID().replaceAll('-', '').slice(0, 16), sek: 5, enhet: 'dator', spar: [] }, { vem: 'x' }) }
      await s.oppna(); await in_(3); await s.skrivNu(); await in_(200); await s.skrivNu(); await s.skrivNu(); console.log(JSON.stringify({ sagt, besok: (await s.siffror(1)).summa.besok }))`
    const f = JSON.parse(spawnSync('sh', ['-c', 'ulimit -f 16; exec "$0" --input-type=module -e "$1"', process.execPath, kod], { encoding: 'utf8' }).stdout || '{}'), kvar = readdirSync(join(full, 'statistik')).filter((n) => n !== 'adress.txt')
    ok(f.sagt?.length === 1 && /går inte att spara/.test(f.sagt[0]) && f.besok === 203 && kvar.length === 1 && JSON.parse(readFileSync(join(full, 'statistik', kvar[0]), 'utf8')).summor.besok === 3, 'full disk: den förra filen är hel, räkningen fortsätter i minnet och loggen säger till en gång')

    // Väldigt många påhittade besök
    const stort = join(mapp, 'statstort'), manga = Array.from({ length: 120 }, (_, i) => [i, 'folj', KODER.folj[i % 14]]), t = Date.now()
    sagt.length = 0; s = skapaStatistik(stort, { logg: (t) => sagt.push(t) }); await s.oppna()
    const sista = besok()
    for (let i = 0; i < 5000; i++) await s.tagEmot(besok({ fran: `s${i}.se`, spar: i < 2000 ? manga : [[1, 'ga']] }), { vem: `${i}` })
    await s.tagEmot(sista, { vem: 'x' }); await s.tagEmot(besok({ fran: 'm.facebook.com' }), { vem: 'y' }); await s.tagEmot({ ...sista, sek: 77 }, { vem: 'x' }); await s.klart()
    const d = JSON.parse(readFileSync(join(stort, 'statistik', `${datum()}.json`), 'utf8')), tal = await s.siffror(1), storlek = statSync(join(stort, 'statistik', `${datum()}.json`)).size / 1e6
    ok(d.besok.length === 3000 && d.summor.besok === 5002 && d.summor.besokare === 5002 && tal.senaste.length === 100 && tal.senaste.some((b) => b.sek === 77) && storlek < 5, `fem tusen besök på en dag: tre tusen sparas som rader och alla i summan, ${storlek.toFixed(1)} MB på ${((Date.now() - t) / 1000).toFixed(1)} s`)
    ok(sagt.length === 1 && /är full/.test(sagt[0]) && Object.keys(d.summor.fran).length === 103 && d.summor.fran.andra === 4900 && d.summor.fran['facebook.com'] === 1 && d.besok.reduce((n, b) => n + b.spar.length, 0) <= 150_120, 'varken sidorna de kom ifrån eller det de gjort kan växa utan gräns, loggen säger till en gång, och Facebook räknas ändå')
  },

  /** docs/DRIFT.md följs av någon som kör kommandona precis som de står. Det som går att kontrollera utan Docker kollas här. */
  async korboken() {
    const las = (f) => readFileSync(join(rot, f), 'utf8'), text = las('docs/DRIFT.md'), compose = las('docker-compose.yml')
    const block = [...text.matchAll(/^```(\w*)\n([\s\S]*?)\n```$/gm)], kommandon = block.filter((m) => !m[1] && /^(docker|curl|git|tar|for|mv|cp|ls|cat|grep|install|mkdir|chown|test|df|diff|echo|ip) /.test(m[2])).map((m) => m[2]), yaml = block.filter((m) => m[1] === 'yaml').map((m) => m[2]).join('\n')
    const daliga = kommandon.filter((k) => k.includes('\n') || spawnSync('sh', ['-n', '-c', k]).status !== 0)
    ok(kommandon.length > 60 && !daliga.length, daliga.join('; ') || `${kommandon.length} kommandon går att tolka, ett i varje ruta`)
    ok(kommandon.filter((k) => / up -d/.test(k)).every((k) => k.endsWith('--wait')), 'varje start väntar tills containern är redo')
    ok([...text.matchAll(/docker compose exec [^`\n]*/g)].filter(([k]) => / sida /.test(k)).every(([k]) => /^docker compose exec -T sida [^|]*<\/dev\/null *(\)"|$)/.test(k)), 'och inget kommando i containern läser upp de som kommer efter')
    ok(/git status --short` och fråga\.\n\nLäs sedan om det här dokumentet från steg 4\..*\n\n4\. /.test(text), 'den som hämtat ny kod läser den nya texten, inte den gamla')
    // Den hemliga adressen kan stå i Traefiks logg, i den ena eller den andra av dess två sorter
    const logg = kommandon.filter((k) => /^docker logs .*traefik/.test(k)), hemlig = 'ab3d-efgh-jkmn-pqrs', besokt = '1.2.3.4 - - [02/Jan/2027:15:00:00 +0100] "GET /40 HTTP/2.0" 200 1 "-" "-" 1 "rallarringen@docker" "http://172.17.5.41:8080" 1ms\n', klagar = 'level=error msg="EntryPoint doesn\'t exist" routerName=rallarringen@docker\n'
    const kvar = logg.map((k) => spawnSync('sh', ['-c', k.replace(/^docker logs .*?2>&1 \| /, '')], { encoding: 'utf8', input: besokt + klagar + ['', '/siffror?dagar=7', '?x'].flatMap((slut) => [besokt.replace('/40', `/${hemlig}${slut}`), `{"RequestHost":"rallarringen.se","RequestPath":"/${hemlig}${slut}","RouterName":"rallarringen@docker"}\n`]).join('') }).stdout)
    ok(kvar.length === 2 && kvar.every((t) => t === besokt + klagar), 'kommandona som läser Traefiks logg visar aldrig den hemliga adressen')
    // Kopian och återställningen av bara statistiken, ordagrant men i en egen mapp
    const hemma = join(mapp, 'appdata'), egna = join(hemma, 'rallarringen'), kopior = join(hemma, 'rallarringen-kopior'), skriv = (f, t) => writeFileSync(join(egna, f), t), stycke = /\*\*Återställa bara statistiken\*\*[\s\S]*?\n## /.exec(text)?.[0] ?? ''
    const utfor = (k) => spawnSync('sh', ['-c', k.replaceAll('/mnt/user/appdata', hemma).replace('topplista-DATUM.tar.gz', readdirSync(kopior).find((f) => f.endsWith('.tar.gz')))], { encoding: 'utf8' }).status
    mkdirSync(join(egna, 'statistik'), { recursive: true }); mkdirSync(kopior); skriv('jul-varv.json', 'förr'); skriv('statistik/2027-01-02.json', 'förr'); skriv('statistik/adress.txt', 'förr')
    const tagen = utfor(kommandon.find((k) => k.startsWith('tar ') && k.includes(' -czf ')))
    for (const f of ['jul-varv.json', 'statistik/2027-01-02.json', 'statistik/2027-01-03.json']) skriv(f, 'nu')
    const steg = [...stycke.matchAll(/^```\n((?:mv|tar) .*)\n```$/gm)].map((v) => utfor(v[1])), finns = alltI(egna).map(([f, t]) => `${f.slice(egna.length + 1)} ${t}`)
    ok(tagen === 0 && steg.join() === '0,0' && finns.join() === 'jul-varv.json nu,statistik/2027-01-02.json förr,statistik/adress.txt förr' && alltI(kopior).filter(([f, t]) => /undan-statistik-/.test(f) && t === 'nu').length === 2 && /Byta adressen/.test(stycke), `bara statistiken återställs, och topplistan är orörd: ${finns.join(', ')}`)
    const bort = kommandon.filter((k) => / bort /.test(k)).map((k) => k.split(' bort ')[1].replace(' </dev/null', '').split(' '))
    ok(bort.length === 2 && bort.every((b) => idDuger(b.at(-1))) && !/bort --namn/.test(text), 'rader tas bort med id, aldrig med namnet')
    // Den hemliga adressen till statistiken får aldrig stå i projektet, och inställningarna ska vara tomma där
    ok(/^STATISTIK=$/m.test(las('.env.example')) && /STATISTIK: \$\{STATISTIK:-\}/.test(compose) && /VITE_STATISTIK=\/api\/besok /.test(las('Dockerfile')) && [...text.matchAll(/rallarringen\.se\/([a-z0-9-]{12,})/g)].length === 0 && !/Disallow/i.test(existsSync(join(rot, 'public/robots.txt')) ? las('public/robots.txt') : ''), 'statistiken är på när bilden byggs, och ingen adress till den står i projektet')
    const nat = (t) => [...t.matchAll(/[0-9a-f]+[.:][0-9a-f.:]*\/\d+/g)].map((m) => m[0]).filter((n) => !/^(192\.168|127\.)/.test(n)).sort().join()
    ok(nat(yaml).split(',').length === 22 && nat(yaml) === nat(/SLAPP_IN:-[^}]*/.exec(compose)[0]), 'adresslistan är densamma i docker-compose.yml och i filen till Traefik')
    ok(/rule: "Host\(`rallarringen\.se`\) \|\| Host\(`www\.rallarringen\.se`\)"/.test(yaml) && /Host\(`www\.\$\{DOMAN/.test(compose) && !/redirect/i.test(yaml + compose), 'både med och utan www visar sidan, och ingen skickar vidare')
    // Traefiks inställningar är fulla av hemligheter. Kommandona i steg 3 får bara visa det som är känt
    const salla = (sok, ord, in_) => spawnSync('sh', ['-c', kommandon.find((k) => k.includes(sok)).replace(/^docker .*? traefik \| /, '').replace(/ \/mnt\S+$/, '')], { input: in_, encoding: 'utf8' }).stdout.replace(/^\d+:/gm, '').split('\n').map((r) => r.trim()).filter(Boolean).join('|') === ord.join('|')
    ok(salla('.Config.Cmd', ['--entrypoints.websecure.address=:443', '--providers.docker', '--certificatesresolvers.le.acme.dnschallenge.provider=cloudflare', '--certificatesresolvers.t.acme.tlschallenge=true'], `--entrypoints.websecure.address=:443
--providers.docker\n--providers.redis.password=HEMLIGT\n--providers.http.headers.authorization=HEMLIGT\n--providers.docker.endpoint=tcp://a:HEMLIGT@b:1
--certificatesresolvers.le.acme.dnschallenge.provider=cloudflare\n--certificatesresolvers.t.acme.tlschallenge=true\n--certificatesresolvers.t.acme.eab.hmacencoded=HEMLIGT\n--certificatesresolvers.t.acme.email=HEMLIGT\n`), 'startargumenten: inga hemligheter slinker med')
    ok(salla('traefik.yml', ['entryPoints:', 'websecure: #', 'address: ":443', 'http:', 'headers:', 'dnsChallenge:', 'provider: cloudflare', 'tlsChallenge: {', 'users:'], `entryPoints:\n  websecure: # HEMLIGT\n    address: ":443" # HEMLIGT
  http:\n    headers:\n      authorization: HEMLIGT\n      dnsChallenge:\n        provider: cloudflare\n      tlsChallenge: {}\n      email: HEMLIGT\n    address: "redis://a:HEMLIGT@b:1"\nusers:\n  - "admin:HEMLIGT"\n  - admin:HEMLIGT\nnyckel: |\n  HEMLIGT\n`), 'filen: inte där heller')
    ok(salla('.Config.Env', ['TRAEFIK_CERTIFICATESRESOLVERS_CF_ACME_DNSCHALLENGE_PROVIDER=cloudflare', 'TRAEFIK_PROVIDERS_DOCKER'], `CF_DNS_API_TOKEN=HEMLIGT\nTRAEFIK_CERTIFICATESRESOLVERS_CF_ACME_DNSCHALLENGE_PROVIDER=cloudflare\nTRAEFIK_CERTIFICATESRESOLVERS_CF_ACME_EAB_HMACENCODED=HEMLIGT\nTRAEFIK_PROVIDERS_REDIS_PASSWORD=HEMLIGT\nTRAEFIK_PROVIDERS_DOCKER=HEMLIGT\n`), 'och inte i miljövariablerna')
  },

  /** Spelets egen klient mot den riktiga servern. */
  async klienten() {
    const { createServer } = await import('vite')
    const vite = await createServer({ root: rot, configFile: false, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [], entries: [] }, cacheDir: join(mapp, 'vite') })
    try {
      const ladda = (f) => vite.ssrLoadModule(`/src/spel/gokart/${f}.ts`)
      const { skapaTopplista, servern, visad } = await ladda('topplista'), { minstaTider } = await ladda('lopp'), { skapaBana } = await ladda('bana')
      for (const arstid of ['dag', 'jul']) {
        const m = { ...minstaTider(skapaBana(arstid, 'lopp'), 3), bullar: minstaTider(skapaBana(arstid, 'fri'), 3).bullar }
        ok(Object.keys(MINST).every((k) => m[k] - MINST[k] > 0.03 && m[k] - MINST[k] < 0.4), `serverns gränser ligger strax under spelets, ${arstid}: ${Object.keys(MINST).map((k) => `${k} ${m[k].toFixed(2)}`).join(', ')}`)
      }
      const minne = () => { const m = new Map(); return { getItem: (n) => m.get(n) ?? null, setItem: (n, v) => m.set(n, v) } }
      const minst = { varv: 14, lopp: 42, bullar: 22 }, lopp = (o) => ({ val: { lage: 'lopp', arstid: 'jul', svarighet: 'lagom', hjalpratt: false, varv: 3, ...o }, minst })
      const kor = (t, varv, mal, namn, o) => { t.anmal(lopp(o), { manniska: true, forare: 'rav', bastaVarv: varv, mal }); t.skriv(namn); t.spara() }
      let s = await starta({ data: 'klient' })
      const { port } = s, adress = `http://127.0.0.1:${port}/api/topplista`, a = skapaTopplista({ lagring: (() => { const m = minne(); return () => m })(), server: servern(adress) }), b = skapaTopplista({ lagring: (() => { const m = minne(); return () => m })(), server: servern(adress) })
      const namn = (t, lista) => visad(t.lager.getState(), lista).rader.map((r) => r.namn), ko = () => a.lager.getState().ko.length
      kor(a, 27.512, 88.25, 'Åsa'); await vanta(() => !ko())
      kor(b, 26.4, null, '', { lage: 'tid' }); await vanta(() => !b.lager.getState().ko.length)
      await a.hamta('gatan', 'jul')
      ok(namn(a, 'jul-varv').join() === ',Åsa' && namn(a, 'jul-lopp').join() === 'Åsa' && visad(a.lager.getState(), 'jul-varv').gata, 'två enheter ser varandras tider')
      ok((await servern(adress).skicka('jul-varv', rad(27))).plats === 2, 'platsen kommer med i svaret')
      ok(await servern(adress).skicka('jul-varv', rad(5)).then(() => false, (e) => e.constructor.name === 'Nekad'), 'en omöjlig tid nekas, så att spelet slänger den')
      await s.stoppa()
      kor(a, 24.9, null, 'Åsa'); kor(a, null, 70.5, 'Åsa', { lage: 'fri', arstid: 'dag' }); await vanta(() => a.lager.getState().tyst)
      ok(ko() === 2 && namn(a, 'jul-varv')[0] === 'Åsa', 'servern nere: tiderna syns ändå och väntar i kön')
      s = await starta({ data: 'klient', PORT: String(port) })
      await a.hamta('gatan', 'jul'); await vanta(() => !ko()); await b.hamta('gatan', 'jul'); await b.hamta('gatan', 'dag')
      ok(ko() === 0 && !a.lager.getState().tyst && namn(b, 'jul-varv')[0] === 'Åsa' && namn(b, 'dag-bullar').join() === 'Åsa', 'servern uppe igen: kön skickas och den andra enheten ser tiderna')
      // Spara och öppna listan direkt: servern svarar på frågan ur minnet medan raden skrivs på disken
      let borta = 0
      for (let i = 1; i < 4; i++) { kor(a, 24.9 - i, 80 - i, `Nr ${i}`); await a.hamta('gatan', 'jul'); await vanta(() => !ko()); await new Promise((r) => setTimeout(r, 50)); if (['varv', 'lopp'].some((l) => namn(a, `jul-${l}`)[0] !== `Nr ${i}`)) borta++ }
      ok(!borta, 'listan öppnas medan raden skickas: tiden står kvar överst')
      await s.stoppa()

      // --- Stora varvet. Sidan är ny, servern först backad och sedan uppdaterad ---
      // Serverns gräns måste ligga under spelets. Banan är inte byggd än (skapaBana kastar), och så länge går det inte att prova
      for (const arstid of ['dag', 'jul']) {
        let bana = null
        try { bana = skapaBana(arstid, 'lopp', false, 'stora') } catch { console.log(`  --   VÄNTAR: Stora varvet är inte byggt, så serverns gräns (${BANOR.stora.lopp} s) går inte att prova mot spelet, ${arstid}`) }
        if (!bana) continue
        const m = minstaTider(bana, 1)
        ok(m.varv > BANOR.stora.varv && m.lopp > BANOR.stora.lopp, `Stora varvet: serverns gräns ligger under spelets, ${arstid}: ${m.varv.toFixed(2)} och ${m.lopp.toFixed(2)} s`)
        if (m.lopp - BANOR.stora.lopp > 1) console.log('  --   men långt under: sätt gränserna i server/regler.mjs strax under spelets')
      }
      const gammal = gammalServer()
      if (!gammal) return console.log('  --   utan git provas inte spelet mot en backad server')
      const stora = { ...lopp(), bana: { id: 'stora' }, minst: { varv: 128, lopp: 128 } }, lagring = minne(), t = skapaTopplista({ lagring: () => lagring, server: servern(adress) }), nu = () => t.lager.getState()
      s = await starta({ data: 'backad', kod: gammal, PORT: String(port) })
      t.anmal(stora, { manniska: true, forare: 'rav', bastaVarv: 200, mal: 200 }); t.skriv('Stor'); t.spara()
      await vanta(() => !nu().vantar.includes('jul-lopp-stora'), 300)
      await t.hamta('stora', 'jul')
      ok(nu().ko.length === 1 && !nu().tyst && visad(nu(), 'jul-lopp-stora').rader[0].namn === 'Stor' && !visad(nu(), 'jul-lopp-stora').gata, 'backad server: raden på Stora varvet väntar, och enhetens lista syns')
      kor(t, 26, 82, 'Kort'); await vanta(() => nu().ko.length === 1)
      ok(nu().ko.map((k) => k.lista).join() === 'jul-lopp-stora' && listfil(s, 'jul-lopp')[0].namn === 'Kort', 'och gatans rader går iväg som vanligt, fast de står efter i kön')
      await s.stoppa()
      s = await starta({ data: 'backad', PORT: String(port) })
      await t.hamta('gatan', 'jul'); await vanta(() => !nu().ko.length)
      ok(!nu().ko.length && listfil(s, 'jul-lopp-stora')[0].namn === 'Stor' && !existsSync(join(s.data, 'jul-varv-stora.json')), 'uppdaterad igen: raden kommer fram, bara på loppets lista')
      await s.stoppa()
    } finally { await vite.close() }
  },

  /** Snöbollskrigets klient mot den riktiga servern, först en från före spelet. */
  async krigsklienten() {
    const { createServer } = await import('vite')
    const vite = await createServer({ root: rot, configFile: false, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [], entries: [] }, cacheDir: join(mapp, 'vite-krig') })
    try {
      const { skapaKrigstopp, servern, visad } = await vite.ssrLoadModule('/src/spel/snokrig/topplista.ts')
      const minne = () => { const m = new Map(); return { getItem: (n) => m.get(n) ?? null, setItem: (n, v) => m.set(n, v) } }
      const spela = (t, poang, namn, svarighet = 'lugn') => { t.anmal({ val: { arstid: 'jul', svarighet }, spelare: [{ manniska: true, figur: 'luvan', poang }] }); t.skriv(namn); t.spara() }
      const kod = gammalServer(), data = 'krigsklient'
      let s = await starta(kod ? { data, kod } : { data })
      const { port } = s, adress = `http://127.0.0.1:${port}/api/topplista`, enhet = () => { const m = minne(); return skapaKrigstopp({ lagring: () => m, server: servern(adress) }) }
      const a = enhet(), b = enhet(), nu = () => a.lager.getState(), namn = (t, l = 'jul-snokrig-lugn') => visad(t.lager.getState(), l).rader.map((r) => r.namn), ko = () => nu().ko.length
      if (kod) {
        spela(a, 14, 'Åsa'); await a.hamta('jul')
        ok(ko() === 1 && !nu().tyst && namn(a).join() === 'Åsa' && !visad(nu(), 'jul-snokrig-lugn').gata, 'server från före spelet: raden väntar, och enhetens lista syns')
        await s.stoppa()
        s = await starta({ data, PORT: String(port) })
        await a.hamta('jul'); await vanta(() => !ko())
        ok(!ko() && listfil(s, 'jul-snokrig-lugn')[0].namn === 'Åsa', 'uppdaterad server: raden kommer fram')
      } else { console.log('  --   utan git provas inte spelet mot en backad server'); spela(a, 14, 'Åsa'); await vanta(() => !ko()) }
      spela(b, 9, ''); await vanta(() => !b.lager.getState().ko.length); await a.hamta('jul')
      ok(namn(a).join() === 'Åsa,' && visad(nu(), 'jul-snokrig-lugn').gata && visad(nu(), 'jul-snokrig-vild').gata && !namn(a, 'jul-snokrig-vild').length, 'två enheter ser varandras poäng')
      ok(await servern(adress).skicka('jul-snokrig-lugn', krigsrad(KRIG.hogst + 1)).then(() => false, (e) => e.constructor.name === 'Nekad'), 'omöjligt många poäng nekas, så att spelet slänger raden')
      await s.stoppa()
      spela(a, 30, 'Åsa', 'vild'); await vanta(() => nu().tyst)
      ok(ko() === 1 && namn(a, 'jul-snokrig-vild').join() === 'Åsa', 'servern nere: poängen syns ändå och väntar i kön')
      s = await starta({ data, PORT: String(port) })
      await a.hamta('jul'); await vanta(() => !ko())
      ok(!ko() && !nu().tyst && listfil(s, 'jul-snokrig-vild')[0].poang === 30, 'och skickas när servern är uppe igen')
      await s.stoppa()
    } finally { await vite.close() }
  }
}

try {
  const vilka = process.argv.slice(2)
  for (const [namn, prov] of Object.entries(PROV)) {
    if (vilka.length && !vilka.includes(namn)) continue
    console.log(namn)
    try { await prov() } catch (e) { ok(false, `avbröts: ${e.stack}`) }
  }
} finally {
  for (const p of igang) p.kill('SIGKILL')
  rmSync(mapp, { recursive: true, force: true })
}
console.log(fel ? `\n${fel} fel` : `\nAllt gick bra (${((Date.now() - t0) / 1000).toFixed(1)} s)`)
process.exit(fel ? 1 : 0)
