// Provar servern i server/ på riktigt: egen port, egen datamapp och en liten låtsassida. Klart på ungefär en halv minut.
//   node verktyg/serverprov.mjs                 alla prov
//   node verktyg/serverprov.mjs filerna ip      bara de som nämns
// Till sist pratar spelens egna klienter (src/spel/gokart/topplista.ts och src/spel/snokrig/topplista.ts) med servern: skickar, hämtar och köar när den är nere.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { Agent, createServer as webbserver, request } from 'node:http'
import { createServer as krypterad } from 'node:https'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import { granser, privat, skapaPlatser, skapaSparr, tolka, varifran } from '../server/besokare.mjs'
import { skapaLager } from '../server/lager.mjs'
import { BANOR, idDuger, KRIG, LISTOR } from '../server/regler.mjs'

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
    ok(!/198\.51/.test(readdirSync(s.data).map((f) => readFileSync(join(s.data, f), 'utf8')).join() + s.text), 'ingen adress hamnar i filerna eller loggen')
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
    /** Skickar var femte sekund i ett dygn, från det håll som `vem` säger. Ger hur många som kom in. */
    const dygn = (vem, tak = 1e9) => { const sp = skapaSparr(granser(1e9, tak)); let inne = 0; for (let i = 0; i < 17_280; i++) if (!sp(vem(i), i * 5000)) inne++; return inne }
    ok(dygn(() => '1.2.3.4') === 200 && dygn((i) => `2001:db8:1:${i.toString(16)}`) === 300 && dygn((i) => `10.${i >> 8}.${i & 255}.1`) === 17_280 && dygn((i) => `10.${i >> 8}.${i & 255}.1`, 3000) === 3000, 'högst 200 per dygn från ett håll, 300 från ett /48 i ipv6 och 3000 från alla')
    const en = skapaSparr(granser(5, 3000))
    for (let i = 0; i < 5; i++) en(`1.1.1.${i}`, 0)
    ok(en('2.2.2.2', 1) === 60 && Array.from({ length: 20 }, () => en('2.2.2.2', 2)).every(Boolean) && !en('2.2.2.2', 60_001), 'det som nekas räknas inte mot nästa minut')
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

  /** docs/DRIFT.md följs av någon som kör kommandona precis som de står. Det som går att kontrollera utan Docker kollas här. */
  async korboken() {
    const las = (f) => readFileSync(join(rot, f), 'utf8'), text = las('docs/DRIFT.md'), compose = las('docker-compose.yml')
    const block = [...text.matchAll(/^```(\w*)\n([\s\S]*?)\n```$/gm)], kommandon = block.filter((m) => !m[1] && /^(docker|curl|git|tar|for|mv|cp|ls|cat|grep|install|mkdir|chown|test|df|diff|echo|ip) /.test(m[2])).map((m) => m[2]), yaml = block.filter((m) => m[1] === 'yaml').map((m) => m[2]).join('\n')
    const daliga = kommandon.filter((k) => k.includes('\n') || spawnSync('sh', ['-n', '-c', k]).status !== 0)
    ok(kommandon.length > 60 && !daliga.length, daliga.join('; ') || `${kommandon.length} kommandon går att tolka, ett i varje ruta`)
    ok(kommandon.filter((k) => / up -d/.test(k)).every((k) => k.endsWith('--wait')), 'varje start väntar tills containern är redo')
    ok([...text.matchAll(/docker compose exec [^`\n]*/g)].filter(([k]) => / sida /.test(k)).every(([k]) => /^docker compose exec -T sida .*<\/dev\/null *$/.test(k)), 'och inget kommando i containern läser upp de som kommer efter')
    const bort = kommandon.filter((k) => / bort /.test(k)).map((k) => k.split(' bort ')[1].replace(' </dev/null', '').split(' '))
    ok(bort.length === 2 && bort.every((b) => idDuger(b.at(-1))) && !/bort --namn/.test(text), 'rader tas bort med id, aldrig med namnet')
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
