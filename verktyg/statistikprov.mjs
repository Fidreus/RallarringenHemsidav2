// Provar statistiken på besökarens sida (src/app/statistik.ts) i en riktig webbläsare mot den riktiga servern, med en enfärgad bild i stället för 3D-världen.
// node verktyg/statistikprov.mjs [mapp]     Standard: .foto/statistik. PORT väljer port, annars en ledig.
// Gör några besök, på dator och på telefon, väljer saker och ser att serverns siffror stämmer och att sidan med siffrorna visar dem. Ser att det sidan gör av sig själv
// inte räknas, att inget sparas i webbläsaren, att inget skickas till någon annan och att den tiger när den ska.
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { taLas } from './las.mjs'
import { pw } from './lasare.mjs'
import { fram, valj, valjArstid } from './menyn.mjs'
const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const mapp = resolve(process.argv[2] ?? `${rot}/.foto/statistik`), ut = `${mapp}/bygge`
mkdirSync(mapp, { recursive: true })

/** Det av Varld som sidan och snöbollskriget använder, utan något att rita. */
const VARLD = `import { PerspectiveCamera, Scene } from 'three/webgpu'
import { tabla } from './nyar/tabla'
export const harWebGL2 = () => true
export class Varld {
  scen = new Scene(); kamera = new PerspectiveCamera(45, 1, 0.1, 600); duk = document.createElement('canvas'); takt = 60; fel = []; u = null
  info = { trianglar: 0, anrop: 0, texturer: 0, program: 0, fel: [] }
  liv = { tomte: null, lopp() {}, foljbara: [['sigge', 'Sigge'], ['vegas', 'Vegas']].map(([id, namn], i) => ({ id, namn, plats: { x: -43 - i, y: 0.2, z: i * 10 - 30, yaw: 0 }, hojd: 0.6, finns: () => true, gor: () => '', intresse: () => 0.5 })) }
  static async skapa(val) {
    const v = new Varld(); v.lage = val.lage; v.nyar = !!val.nyar; v.vinter = !!val.vinter; v.kvalitet = val.kvalitet; window.__varld = v
    v.duk.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;background:#7f8f6c'
    val.behallare.append(v.duk); val.stallKamera(v.kamera)
    return v
  }
  sattUpplevelse(u) { this.u?.stoppa(); this.u = u; this.form(); u.starta(this) }
  form() { this.kamera.aspect = this.duk.clientWidth / this.duk.clientHeight; this.kamera.updateProjectionMatrix() }
  start() { let f = performance.now(); const g = (t) => { const dt = Math.max(0, Math.min(0.1, (t - f) / 1000)); f = t; requestAnimationFrame(g); this.form(); if (this.nyar) tabla.stega(dt); this.u?.uppdatera(dt, t / 1000) }; requestAnimationFrame(g) }
  async sattLage(l, nyar, vinter) { this.lage = l; this.nyar = !!nyar; this.vinter = !!vinter }
  async sattKvalitet(k) { this.kvalitet = k }
  async overtona(gor) { gor() }
  async varm() {}
  kasta() { this.duk.remove() }
}`
/** Gokarten utan bana: loppet börjar direkt, och provet säger själv när det är slut. */
const GOKART = `import { kopplaMotor, spel, useSpel } from './lager'
export class Gokart {
  starta() { window.__gokart = { mal: () => useSpel.setState({ skede: 'resultat' }), lamna: () => spel.avsluta() }; this.loss = kopplaMotor({ starta() {}, paus() {}, fortsatt() {}, avsluta: () => this.val.lamna(), ljud() {} }) }
  uppdatera() {} stoppa() { this.loss?.() }
  constructor(val) { this.val = val }
}`

const slapp = await taLas()
process.env.VITE_STATISTIK = '/api/besok'
const LATSAS = { '/latsasvarld.js': VARLD, '/latsasgokart.js': GOKART }
await build({
  root: rot, logLevel: 'error', build: { outDir: ut, emptyOutDir: true, minify: false },
  plugins: [{ name: 'latsas', enforce: 'pre', resolveId: (s) => (/varld\/varld$/.test(s) ? `${rot}/src/varld/latsasvarld.js` : /spel\/gokart$/.test(s) ? `${rot}/src/spel/gokart/latsasgokart.js` : null), load: (id) => LATSAS[Object.keys(LATSAS).find((n) => id.endsWith(n))] ?? null }]
})

const fel = []
let prov = 0
const ok = (villkor, text) => { prov++; if (!villkor) { fel.push(text); console.log('FEL', text) } }
const vanta = (ms) => new Promise((r) => setTimeout(r, ms))

// Servern, med en hemlig adress som bara finns under provet
const data = mkdtempSync(join(tmpdir(), 'statistikprov-')), hemlig = randomBytes(16).toString('hex')
const server = spawn(process.execPath, [`${rot}/server/server.mjs`], { env: { ...process.env, DATA: data, DIST: ut, PORT: process.env.PORT ?? '0', STATISTIK: hemlig, SKOTSEL: join(data, 'uttag'), HALSOPORT: '', LITA_PA_PROXY: '' }, stdio: ['ignore', 'pipe', 'inherit'] })
/** Servern sparar en sista gång när den stängs. Ger dagens fil, och sedan tas mappen bort. */
const stang = () => new Promise((klar) => { server.once('exit', klar); server.kill() }).then(() => {
  const dag = JSON.parse(readFileSync(join(data, 'statistik', readdirSync(join(data, 'statistik')).filter((f) => f.endsWith('.json')).sort()[0]), 'utf8'))
  rmSync(data, { recursive: true, force: true })
  return dag
})
process.on('exit', () => server.kill())
const port = await new Promise((klar, nej) => { server.stdout.on('data', (d) => { const m = /port (\d+)/.exec(d); if (m) klar(m[1]) }); server.on('exit', () => nej(new Error('Servern kom inte igång'))) })
const HEM = `http://127.0.0.1:${port}`
const siffror = async () => (await fetch(`${HEM}/${hemlig}/siffror?dagar=1`)).json()

// Utan flaggan säger webbläsaren att den styrs av ett program (navigator.webdriver), och då räknas inget
const las = await pw.chromium.launch({ args: ['--disable-blink-features=AutomationControlled'] })
const TELEFON = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
/** En ny besökare. `skickat` är det sidan skickat till /api/besok med fetch, `andra` det som gått någon annanstans. */
async function oppna(vag, { lasare = las, skarm = { viewport: { width: 1280, height: 720 } }, referer, svar, ram, gomd } = {}) {
  const s = await (await lasare.newContext({ locale: 'sv-SE', ...skarm })).newPage(), skickat = [], andra = []
  s.setDefaultTimeout(10000)
  s.on('pageerror', (e) => ok(false, `kod: ${e.message}`))
  s.on('request', (r) => {
    const u = new URL(r.url())
    if (!['data:', 'blob:'].includes(u.protocol) && u.origin !== HEM) andra.push(u.origin)
    if (u.pathname === '/api/besok') skickat.push(r.postData())
  })
  // Servern låter inte sidan visas i en ram. För att prova vad sidan själv gör då tas de huvudena bort på vägen
  if (ram) await s.route(`${HEM}/**`, async (r) => {
    const p = new URL(r.request().url()).pathname
    if (p === '/ram') return r.fulfill({ contentType: 'text/html', body: `<!doctype html><iframe style="width:1200px;height:700px" src="${vag}"></iframe>` })
    if (p !== '/') return r.fallback()
    const svaret = await r.fetch(), { 'x-frame-options': _, 'content-security-policy': __, ...headers } = svaret.headers()
    await r.fulfill({ response: svaret, headers })
  })
  if (svar) await s.route('**/api/besok', svar)
  if (gomd) await s.addInitScript(() => Object.defineProperty(document, 'hidden', { value: true, configurable: true }))
  await s.goto(HEM + (ram ? '/ram' : vag), { referer })
  await (ram ? s.frameLocator('iframe') : s).locator('.vantan[data-klar]').waitFor({ state: 'attached' })
  await s.waitForTimeout(500)
  return Object.assign(s, { skickat, andra })
}
/** Fliken läggs undan eller tas fram. */
const goms = async (s, gomd = true) => {
  await s.evaluate((v) => { Object.defineProperty(document, 'hidden', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }, gomd)
  await s.waitForTimeout(300)
}
// Sidans egna knappar trycks genom menyn.mjs, som vet om de ligger i raden eller i menyn. Spelens egna rutor trycks direkt
const tryck = (s, namn) => s.getByRole('button', { name: namn, exact: true }).click()
const saker = (b) => b.spar.map(([, kod, v]) => (v === null ? kod : `${kod}:${v}`))
const senast = async () => (await siffror()).senaste[0]

// Besök ett, i juletid: sidan går själv till Livet på gatan, och det räknas inte
const a = await oppna('/?klocka=2026-12-20T12:00:00', { referer: 'https://exempel.example/en/lang/sokvag?q=hemligt' })
await a.waitForSelector('.vyer [aria-pressed=true]:text("Livet på gatan")', { state: 'attached', timeout: 15000 })
await goms(a); await goms(a, false)
ok((await senast())?.spar.length === 0, `det sidan gör själv räknas: ${JSON.stringify((await senast())?.spar)}`)

await valj(a, 'Gå på gatan'); await a.waitForTimeout(300)
await valj(a, 'Sluta gå'); await a.waitForTimeout(300)
await valj(a, 'Livet på gatan'); await valj(a, 'Hela gatan')
await valjArstid(a, 'Sommar'); await a.waitForTimeout(300)
await valj(a, 'Följ någon'); await a.locator('.foljlista button', { hasText: 'Vegas' }).click()
await valj(a, 'Hitta ditt hus'); await a.getByRole('button', { name: 'Nummer 40' }).first().click(); await a.waitForTimeout(300)
await a.keyboard.press('Escape'); await a.waitForTimeout(300)
await (await fram(a, a.locator('.meny .kvalitet select'))).selectOption('lag')
await valj(a, 'Kör gokart'); await a.waitForFunction(() => window.__gokart); await tryck(a, 'Kör'); await a.waitForTimeout(500)
await a.evaluate(() => window.__gokart.mal()); await a.waitForTimeout(500)
await a.evaluate(() => window.__gokart.lamna()); await a.waitForTimeout(800)
await valj(a, 'Vattenkrig'); await a.waitForSelector('.sk[data-skede=meny]')
await tryck(a, 'Starta'); await a.waitForSelector('.sk[data-skede=kor]')
await a.evaluate(() => Object.assign(window.__varld.u.match, { fas: 'slut', vinnare: 0 })); await a.waitForSelector('.sk[data-skede=resultat]')
await tryck(a, 'Tillbaka till gatan'); await a.waitForTimeout(800)
await goms(a)
// Allt som valdes, i den ordningen, och inget mer
const ett = saker(await senast()).join(' ')
ok(ett === 'ga vy:livet vy:hela lage:dag folj:vegas hus kvalitet:lag spel:gokart kor:gatan-lopp klart:gokart spel:snokrig krig:lugn klart:snokrig', `besök ett: ${ett}`)

ok((await siffror()).justnu === 0, 'den som lagt undan fliken står kvar i "Just nu"')

// Tiden går inte medan fliken ligger bakom
const fore = (await senast()).sek
await a.waitForTimeout(3000); await goms(a, false); await goms(a)
ok((await senast()).sek - fore <= 1, `tiden går i en gömd flik: ${fore} -> ${(await senast()).sek} s`)

// Inget sparat i webbläsaren utöver sidans eget (valen i spelen och nivån)
const sparat = await a.evaluate(async () => ({ nycklar: [...Object.keys(localStorage), ...Object.keys(sessionStorage)], db: (await indexedDB.databases()).length, cache: (await caches.keys()).length }))
ok(!(await a.context().cookies()).length && !sparat.db && !sparat.cache && sparat.nycklar.every((n) => /^(rallarrallyt|rallarkriget|rallarringen-)/.test(n)), `sparat i webbläsaren: ${JSON.stringify(sparat)}`)
ok(!/localStorage|sessionStorage|indexedDB|\.cookie|caches\./.test(readFileSync(`${rot}/src/app/statistik.ts`, 'utf8')), 'statistik.ts rör webbläsarens lagring')
ok(!a.andra.length, `skickat till andra: ${a.andra.join(' ')}`)
ok(a.skickat[0] && !/sokvag|hemligt|Mozilla/.test(a.skickat.join()) && /"fran":"exempel\.example"/.test(a.skickat[0]), `första sändningen: ${a.skickat[0]}`)
await a.context().close()

// Besök två, på nyårshelgen: tolvslaget och ljudet
const b = await oppna('/?klocka=2026-12-30T15:00:00&vy=hela')
await valj(b, 'Tolvslaget'); await b.waitForSelector('.tolv[data-pa]'); await valj(b, 'Ljud från fyrverkerierna'); await b.waitForTimeout(500)
await goms(b)
const tva = saker(await senast())
ok(tva.includes('tolv') && tva.includes('ljud') && !tva.some((k) => k.startsWith('lage')), `nyår: ${tva.join(' ')}`)
await b.context().close()

// Besök tre, till ett husnummer: åkturen ner räknas inte
const c = await oppna('/40?klocka=2026-12-20T12:00:00')
await c.getByRole('button', { name: 'Hus nr 40' }).waitFor({ timeout: 15000 }); await goms(c)
ok((await senast()).spar.length === 0, `åkturen till huset räknas: ${saker(await senast())}`)
await c.context().close()

const s = await siffror()
ok(s.summa.besok === 3 && s.summa.spelade === 1, `summan: ${JSON.stringify(s.summa)}`)
ok(s.val.ga === 1 && s.val.tolv === 1 && s.val.ljud === 1 && s.akte === 1 && !Object.keys(s.val.hus).length && s.val.folj.vegas === 1 && s.val.spel.gokart === 1 && s.val.spel.snokrig === 1 && s.val.kor['gatan-lopp'] === 1 && s.val.krig.lugn === 1 && s.val.lage.dag === 1, `valen: ${JSON.stringify(s.val)}`)
ok(s.enhet.dator === 3 && s.fran.andra === 1 && s.fran[''] === 2, `enhet och från: ${JSON.stringify([s.enhet, s.fran])}`)

// På telefon, genom menyn
const f = await oppna('/?klocka=2026-12-20T12:00:00&vy=hela', { skarm: TELEFON }), finger = { finger: true }
await valj(f, 'Över taken', finger); await f.waitForTimeout(300)
await valj(f, 'Följ någon', finger); await f.locator('.foljlista button', { hasText: 'Sigge' }).tap(); await f.waitForTimeout(300)
await valjArstid(f, 'Nyår', finger); await f.waitForTimeout(300)
await valj(f, 'Kör gokart', finger); await f.waitForFunction(() => window.__gokart); await f.getByRole('button', { name: 'Kör', exact: true }).tap(); await f.waitForTimeout(500)
await goms(f)
const pa = await senast()
ok(pa.enhet === 'mobil' && saker(pa).join(' ') === 'vy:taken folj:sigge lage:nyar spel:gokart kor:gatan-lopp', `på telefon: ${pa.enhet}, ${saker(pa).join(' ')}`)
await f.context().close()

// Strax före tolv på nyårsafton behövs ingen repris, men trycket räknas ändå
const g = await oppna('/?klocka=2026-12-31T23:59:20&vy=hela')
await valj(g, 'Tolvslaget'); await g.waitForTimeout(500); await goms(g)
ok(saker(await senast()).join() === 'tolv' && !(await g.locator('.tolv[data-pa]').count()), `Tolvslaget strax före tolv: ${saker(await senast())}`)
await g.context().close()

// Helgen tar slut medan sidan är öppen, och den byter själv
const h = await oppna('/?klocka=2027-01-01T23:59:50&vy=hela')
const nyar = () => document.documentElement.hasAttribute('data-nyar'), fanns = await h.evaluate(nyar)
await h.waitForFunction(() => !document.documentElement.hasAttribute('data-nyar'), null, { timeout: 30000 }); await h.waitForTimeout(500); await goms(h)
ok(fanns && !(await senast()).spar.length, `helgens eget byte räknas: ${saker(await senast())}`)
await h.context().close()

// En länk till ett spel öppnar det utan att någon tryckt. Det räknas när någon startar det, och när det öppnas igen
const i = await oppna('/?klocka=2026-12-20T12:00:00&spel=gokart')
await i.waitForFunction(() => window.__gokart); await i.waitForTimeout(300); await goms(i)
const lanken = saker(await senast())
await goms(i, false); await tryck(i, 'Kör'); await i.waitForTimeout(500); await goms(i)
ok(!lanken.length && saker(await senast()).join(' ') === 'spel:gokart kor:gatan-lopp', `länk till ett spel: ${lanken} och sedan ${saker(await senast())}`)
await i.context().close()
const j = await oppna('/?klocka=2026-12-20T12:00:00#snokrig')
await j.waitForSelector('.sk[data-skede=meny]'); await tryck(j, 'Tillbaka till gatan'); await j.waitForTimeout(800); await goms(j)
const stangt = saker(await senast())
await goms(j, false); await valj(j, 'Snöbollskrig'); await j.waitForSelector('.sk[data-skede=meny]'); await goms(j)
ok(!stangt.length && saker(await senast()).join() === 'spel:snokrig', `länk till ett spel som stängs: ${stangt} och sedan ${saker(await senast())}`)
// Efter sex timmar är det slut, också på en telefon som har sovit: då har datorns klocka gått, men inte performance.now()
await goms(j, false); await tryck(j, 'Tillbaka till gatan'); await j.evaluate(() => { const nu = Date.now; Date.now = () => nu() + 6.1 * 3600e3 })
await valj(j, 'Gå på gatan'); await j.waitForTimeout(300); await goms(j)
ok(saker(await senast()).join() === 'spel:snokrig', `efter sex timmar: ${saker(await senast())}`)
await j.context().close()

// Den man följer i adressen räknas inte, den är kvar där när sidan laddas om
const d = await oppna('/?klocka=2026-12-20T12:00:00&folj=sigge')
await goms(d)
const fyra = saker(await senast())
await goms(d, false); await valj(d, 'Följer Sigge'); await d.locator('.foljlista button', { hasText: 'Vegas' }).click(); await goms(d)
ok(!fyra.length && saker(await senast()).join() === 'folj:vegas', `följer den i adressen: ${fyra} och sedan ${saker(await senast())}`)
await d.context().close()

// En flik som öppnas bakom är inget besök förrän den tas fram, och då börjar tiden
const e = await oppna('/', { gomd: true })
await e.waitForTimeout(2500)
const tyst = e.skickat.length
await goms(e, false)
ok(tyst === 0 && e.skickat.length === 1 && JSON.parse(e.skickat[0]).sek === 0, `en gömd flik: ${tyst} sändningar, och sedan ${e.skickat}`)
await e.context().close()

// Tyst: styrd av ett program, i en ram, och för verktygen
const styrd = await pw.chromium.launch()
for (const [vad, vag, o] of [['styrd webbläsare', '/', { lasare: styrd }], ['i en ram', '/', { ram: true }], ['?ui=0', '/?ui=0'], ['?prov', '/?prov']]) {
  const t = await oppna(vag, o)
  await goms(t)
  ok(!t.skickat.length, `${vad}: skickar ändå`)
  await t.context().close()
}
// Servern räknar inte (404, 410): en fråga och sedan tyst. Går den inte att nå märks inget, och den försöker igen
for (const [vad, svar, antal] of [['404', (r) => r.fulfill({ status: 404 }), 1], ['410', (r) => r.fulfill({ status: 410 }), 1], ['nere', (r) => r.abort(), 2]]) {
  const t = await oppna('/', { svar })
  await valj(t, 'Gå på gatan'); await t.waitForTimeout(21500)
  ok(t.skickat.length === antal, `${vad}: ${t.skickat.length} sändningar i stället för ${antal}`)
  await t.context().close()
}

// Sidan med siffrorna, med det som besöken gjorde och med en enda som bara bytte bildkvalitet
const p = await (await las.newContext({ locale: 'sv-SE', ...TELEFON })).newPage(), rutan = async (id) => (await p.locator(`#${id}`).innerText()).replace(/\s+/g, ' ')
p.on('pageerror', (e) => ok(false, `sidan med siffrorna: ${e.message}`))
await p.goto(`${HEM}/${hemlig}#1`); await p.locator('#besoken li').first().waitFor()
const gjort = await rutan('gjorde'), raderna = await rutan('besoken')
ok(/Snöbolls- och vattenkriget/.test(gjort) && /Tryckte på Tolvslaget 2/.test(gjort) && /spelade snöbolls- eller vattenkrig \(en match på lugn\)/.test(raderna) && /Tryckte på Tolvslaget/.test(raderna), `sidan med siffrorna: ${gjort} ${raderna}`)
const alla = await siffror(), ensam = { ...alla, summa: { ...alla.summa, besok: 1, tid: 75, spelade: 0 }, akte: 0, val: { kvalitet: { lag: 1 } }, senaste: [{ start: alla.nu, sek: 75, enhet: 'mobil', fran: '', igang: false, spar: [[9, 'kvalitet', 'lag']] }] }
await p.route('**/siffror?*', (r) => r.fulfill({ json: ensam })); await p.reload(); await p.locator('#besoken li').first().waitFor()
ok(!/Ingen har tryckt/.test(await rutan('gjorde')) && /Bytte bildkvalitet/.test(await rutan('besoken')), `bara bildkvalitet: ${await rutan('gjorde')} ${await rutan('besoken')}`)
ok(/Tid per besök 1½ min/.test(await rutan('tal')) && /Telefon, 1½ min/.test(await rutan('besoken')), `samma tid på två sätt: ${await rutan('tal')} ${await rutan('besoken')}`)

await styrd.close(); await las.close(); slapp()
const dagen = await stang()
ok(dagen.summor.fran['exempel.example'] === 1, `från i dagens fil: ${JSON.stringify(dagen.summor.fran)}`)
ok(JSON.stringify(dagen.summor.val.hus) === '{"40":1}' && !/"hus",\d/.test(JSON.stringify(dagen.besok)), `husen i dagens fil: ${JSON.stringify(dagen.summor.val.hus)}`)
console.log(fel.length ? `${fel.length} av ${prov} prov gick fel` : `Alla ${prov} prov gick bra`)
process.exit(fel.length ? 1 : 0)
