// Provar gränssnittet i nio skärmstorlekar med en enfärgad bild i stället för 3D-världen. Klart på en halv minut.
// node verktyg/ytprov.mjs [mapp för bilder] [rutor|start|blink]     Standard: .foto/yta och allt. Delarna kan köras samtidigt i var sin mapp.
// Letar efter rutor som krockar, text som kapas, saker utanför skärmen och knappar som är för små för ett finger,
// och kontrollerar att tangentbord, pilar och skärmläsartext gör det de säger.
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
const require = createRequire(import.meta.url), rot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
let pw
try { pw = require('playwright') } catch { pw = require(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright') }
const mapp = resolve(process.argv[2] ?? `${rot}/.foto/yta`), ut = `${mapp}/bygge`
const bara = process.argv[3], gor = (del) => !bara || bara === del
mkdirSync(mapp, { recursive: true })

/** Det av Varld som sidan använder, utan något att rita. */
const VARLD = `import { PerspectiveCamera, Scene } from 'three/webgpu'
export const harWebGL2 = () => true
export class Varld {
  scen = new Scene(); kamera = new PerspectiveCamera(45, 1, 0.1, 600); duk = document.createElement('canvas'); takt = 60; fel = []; u = null
  liv = { tomte: null, foljbara: [['sigge', 'Sigge', 'Sigge har satt sig mitt på vägen'], ['vegas', 'Vegas', 'Vegas kollar läget på 64:an'], ['skottare', 'Han på 7', 'Skottar taket'], ['lastare', 'Johnny i hjullastaren', 'Johnny tar kaffepaus på 64'], ['nisse', 'En nisse', 'Kikar in genom ett fönster'], ['v70', 'V70:n', 'På väg hem']].map(([id, namn, gor], i) => ({ id, namn, plats: { x: -43 - i * 0.6, y: 0.2, z: i * 14 - 30, yaw: 0 }, hojd: 0.6, finns: () => true, gor: () => gor, intresse: () => 0.5 })) }
  static async skapa(val) {
    const v = new Varld(); v.lage = val.lage; v.kvalitet = val.kvalitet; window.__varld = v
    v.duk.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;background:' + (val.lage === 'jul' ? '#1c2a40' : '#7f8f6c')
    val.behallare.append(v.duk); val.stallKamera(v.kamera)
    return v
  }
  sattUpplevelse(u) { this.u?.stoppa(); this.u = u; this.form(); u.starta(this) }
  form() { this.kamera.aspect = this.duk.clientWidth / this.duk.clientHeight; this.kamera.updateProjectionMatrix() }
  start() { let f = performance.now(); const g = (t) => { const dt = Math.max(0, Math.min(0.1, (t - f) / 1000)); f = t; this.form(); this.u?.uppdatera(dt, t / 1000); this.kamera.updateMatrixWorld(); requestAnimationFrame(g) }; requestAnimationFrame(g) }
  async sattLage(l) { this.lage = l }
  async sattKvalitet(k) { this.kvalitet = k }
  async overtona(gor) { gor() }
  async varm() {}
  kasta() { this.duk.remove() }
}`
await build({
  root: rot, logLevel: 'error', build: { outDir: ut, emptyOutDir: true, minify: false },
  plugins: [{ name: 'latsasvarld', enforce: 'pre', resolveId: (s) => (/varld\/varld$/.test(s) ? `${rot}/src/varld/latsasvarld.js` : null), load: (id) => (id.endsWith('/latsasvarld.js') ? VARLD : null) }]
})

const SLAG = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', json: 'application/json' }
const las = await pw.chromium.launch(), fel = []
let prov = 0
const ok = (villkor, text) => { prov++; if (!villkor) { fel.push(text); console.log('FEL', text) } }
async function oppna({ vag = '', dag, ...o }) {
  const s = await (await las.newContext({ locale: 'sv-SE', ...o })).newPage()
  if (dag) await s.clock.setSystemTime(new Date(dag))
  s.setDefaultTimeout(8000)
  s.on('pageerror', (e) => ok(false, `kod: ${e.message}`))
  await s.route('**/*', (r) => {
    const p = new URL(r.request().url()).pathname, f = p === '/' ? '/index.html' : p
    try { return r.fulfill({ contentType: SLAG[f.split('.').pop()] ?? 'application/octet-stream', body: readFileSync(ut + f) }) } catch { return r.fulfill({ status: 404 }) }
  })
  await s.goto('http://prov.local/' + vag)
  await s.waitForSelector('.vantan[data-klar]', { state: 'attached' })
  await s.evaluate(() => document.fonts.ready)
  await s.waitForTimeout(1200)
  return s
}
const matt = (s) => s.evaluate(() => {
  const r = (e) => { const b = e?.getBoundingClientRect(); return b && b.width ? [b.left, b.top, b.right, b.bottom] : null }
  const rutor = Object.fromEntries(['.bild', '.rad', '.guide', '.guide-knapp', '.kors', '.bygger', '.karta', '.foljlista'].map((q) => [q, r(document.querySelector(q))]))
  const text = (e) => (e.ariaLabel || e.textContent).trim().slice(0, 24)
  return {
    rutor,
    // Dag och Jul har en osynlig kant runt om att trycka på
    sma: [...document.querySelectorAll('.rad button, .rad select, .hjalp button, .foljlista button, .karta .knapp')].filter((e) => { const b = r(e); return b && b[3] - b[1] < 43.5 }).map(text),
    kapat: [...document.querySelectorAll('.rad button, .guide li span, .guide h2')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(text),
    ute: [...document.querySelectorAll('.rad *, .hjalp *')].filter((e) => !e.closest('.vyer') || e.matches('.vyer')).filter((e) => { const b = r(e); return b && (b[2] > innerWidth + 1 || b[0] < -1 || b[3] > innerHeight + 1 || b[1] < -1) }).map(text)
  }
})
const krockar = (a, b) => a && b && Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1
async function granska(s, namn) {
  const m = await matt(s), q = m.rutor
  for (const [a, b] of [['.guide', '.kors'], ['.guide-knapp', '.kors'], ['.guide', '.bygger'], ['.guide-knapp', '.bygger'], ['.kors', '.bygger'], ['.guide', '.rad'], ['.kors', '.rad'], ['.foljlista', '.guide'], ['.foljlista', '.guide-knapp'], ['.foljlista', '.rad']]) ok(!krockar(q[a], q[b]), `${namn}: ${a} ligger på ${b}`)
  for (const [vad, l] of Object.entries({ 'för låg': m.sma, kapad: m.kapat, 'utanför skärmen': m.ute })) ok(!l.length, `${namn}: ${vad}: ${l.join(', ')}`)
  await s.screenshot({ path: `${mapp}/${namn.replaceAll(' ', '-')}.png` })
}
const laget = (s) => s.evaluate(() => ({ lage: document.documentElement.dataset.lage, gar: !!document.querySelector('.kors'), x: window.__varld.kamera.position.x, y: window.__varld.kamera.position.y, z: window.__varld.kamera.position.z, sagt: document.querySelector('[aria-live], [role=status]')?.textContent ?? '' }))
/** När kameran följer någon står det ingenting i bilden, och ingen mening om vad som händer någonstans på sidan. */
const utanText = async (s, n) => {
  const t = await s.evaluate(() => [
    ...[...document.querySelectorAll('.bild *')].filter((e) => e.getBoundingClientRect().width > 1 && [...e.childNodes].some((c) => c.nodeType === 3 && c.data.trim()) && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((e) => e.textContent),
    ...window.__varld.liv.foljbara.map((f) => f.gor?.()).filter((m) => m && document.body.textContent.includes(m))
  ])
  ok(!t.length, `${n}: text när kameran följer: ${t.join(' | ')}`)
}
const fokus = (s) => s.evaluate(() => document.activeElement?.ariaLabel || document.activeElement?.textContent.trim().slice(0, 20))

if (gor('rutor')) for (const [w, h, finger] of [[1920, 1080, 0], [1440, 900, 0], [1280, 720, 0], [1024, 768, 0], [844, 390, 1], [667, 375, 1], [390, 844, 1], [360, 640, 1], [320, 568, 1]]) {
  const s = await oppna({ viewport: { width: w, height: h }, hasTouch: !!finger, isMobile: !!finger }), n = `${w}x${h}`, tryck = (namn) => s.getByRole('button', { name: namn })[finger ? 'tap' : 'click']()
  await tryck('Så styr du'); await s.waitForTimeout(100) // under julen öppnas guiden inte av sig själv
  await granska(s, `${n} titta`)
  if (finger) {
    // Guiden täcker en stor del av bilden: fingret ska gå igenom den när man drar, men ett tryck på den flyttar ingenting
    const g = await s.locator('.guide').boundingBox(), x = g.x + g.width / 2, y = g.y + g.height * 0.7, k = await s.context().newCDPSession(s), rikt = () => s.evaluate(() => window.__varld.kamera.quaternion.toArray())
    const peka = (type, p) => k.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p, y }] : [] }), a = await rikt()
    await peka('touchStart', x); for (let i = 1; i <= 8; i++) { await peka('touchMove', x + i * 10); await s.waitForTimeout(16) } await peka('touchEnd'); await s.waitForTimeout(250)
    const b = await rikt(), gar = () => s.locator('.vyer button', { hasText: 'Sluta gå' }).isVisible()
    ok(Math.abs(a.reduce((q, v, i) => q + v * b[i], 0)) < 0.99995, `${n}: det går inte att dra i bilden genom guiden`)
    await s.touchscreen.tap(x, y); await s.waitForTimeout(250)
    ok(!(await gar()) && (await s.locator('.guide').isVisible()), `${n}: ett tryck på guiden flyttar kameran`)
  }
  await tryck('Gå på gatan'); await s.waitForTimeout(400)
  await granska(s, `${n} går`)
  await tryck('Stäng guiden'); await s.waitForTimeout(100)
  await granska(s, `${n} stängd`)
  // Förloppet "Anpassar bilden" kommer upp medan kvaliteten byts
  await s.evaluate(() => { const p = document.createElement('p'); p.className = 'bygger'; p.innerHTML = '<span>Anpassar bilden till din dator</span><span>45 %</span>'; document.querySelector('.bild').append(p) })
  await granska(s, `${n} bygger`)
  await s.evaluate(() => document.querySelector('.bild > p.bygger:last-child')?.remove())
  if (await s.getByRole('button', { name: 'Sluta gå' }).isVisible()) await tryck('Sluta gå')
  await tryck('Livet på gatan'); await s.waitForTimeout(1500)
  await utanText(s, `${n}: Livet på gatan`)
  await granska(s, `${n} livet`)
  await tryck('Följ någon'); await s.waitForTimeout(300)
  await granska(s, `${n} lista`)
  await tryck('Vegas'); await s.waitForTimeout(300)
  ok((await s.locator('.vyer [data-pa]').textContent()) === 'Följer Vegas' && !(await s.locator('.foljlista').count()), `${n}: följer inte Vegas`)
  await utanText(s, `${n}: Följ Vegas`)
  await s.context().close()
}
if (gor('rutor')) {
  const s = await oppna({ viewport: { width: 1280, height: 720 } })
  await s.getByRole('button', { name: 'Så styr du' }).click()
  await s.getByRole('button', { name: 'Stäng guiden' }).focus(); await s.keyboard.press('Enter'); await s.waitForTimeout(80)
  ok((await fokus(s)) === 'Så styr du', 'fokus försvinner när guiden stängs')
  await s.keyboard.press('Enter'); await s.waitForTimeout(80)
  ok((await fokus(s)) === 'Stäng guiden', 'fokus försvinner när guiden öppnas')
  await s.locator('.vaxel label', { hasText: 'Jul' }).click(); await s.waitForTimeout(150)
  await s.keyboard.press('ArrowUp'); await s.waitForTimeout(250)
  const a = await laget(s)
  ok(a.lage === 'jul' && a.gar, `pil upp efter ett klick på Jul: ${JSON.stringify(a)}`)
  await s.waitForTimeout(5000); await s.mouse.click(640, 80); await s.keyboard.press('Escape'); await s.waitForTimeout(200)
  ok(!(await laget(s)).gar, 'Esc slutar inte gå')
  await s.context().close()
}
if (gor('rutor')) {
  const s = await oppna({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await s.getByRole('button', { name: 'Gå på gatan' }).tap(); await s.waitForTimeout(5500)
  const a = await laget(s), k = await s.locator('.kors [data-k=fram]').boundingBox()
  await s.touchscreen.tap(k.x + 30, k.y + 30); await s.waitForTimeout(1200)
  const b = await laget(s), l = Math.hypot(a.x - b.x, a.z - b.z)
  ok(l > 0.5 && l < 1.5, `ett kort tryck på pilen går ${l.toFixed(2)} m`)
  await s.context().close()
}
// Under julen går kameran över till "Livet på gatan" av sig själv, men inte för den som valt något annat
if (gor('start')) await Promise.all([
  ['jul', '', '2026-12-24T15:00', 'Livet på gatan', null], ['efter Knut', '', '2027-01-20T15:00', 'Hela gatan', null], ['sommar', '', '2027-07-01T15:00', 'Hela gatan', null],
  ['jul, vald vy', '?vy=hela', '2026-12-24T15:00', 'Hela gatan', null], ['jul, dag vald', '?lage=dag', '2026-12-24T15:00', 'Hela gatan', null],
  ['jul, rört bilden', '', '2026-12-24T15:00', undefined, (s) => s.mouse.click(640, 200)], ['jul, klickat Hela gatan', '', '2026-12-24T15:00', 'Hela gatan', (s) => s.getByRole('button', { name: 'Hela gatan' }).click()]
].map(async ([n, vag, dag, vantat, gor]) => {
  const s = await oppna({ vag, dag, viewport: { width: 1280, height: 720 } }), vy = () => s.evaluate(() => document.querySelector('.vyer [aria-pressed=true]')?.textContent)
  ok(n.startsWith('jul, rört') || (await vy()) === 'Hela gatan', `${n}: börjar inte över hela gatan utan med ${await vy()}`)
  await gor?.(s)
  await s.waitForTimeout(6500)
  ok((await vy()) === vantat, `start ${n}: ${await vy()} i stället för ${vantat}`)
  if (vantat === 'Livet på gatan') { ok(!new URL(s.url()).search, `start ${n}: adressen blev ${s.url()}`); await utanText(s, `start ${n}`) }
  if (n === 'jul, klickat Hela gatan') ok(new URL(s.url()).search === '?vy=hela', `start ${n}: adressen blev ${s.url()}`)
  await s.context().close()
}))
// "Kör gokart" blinkar till ibland, tills man har öppnat spelet
if (gor('blink')) for (const [n, vag, o] of [['blink-dag', '?lage=dag', { viewport: { width: 1280, height: 720 } }], ['blink-jul', '?lage=jul', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
  const s = await oppna({ vag, deviceScaleFactor: 2, ...o }), kor = s.locator('.gor .kor')
  await s.waitForSelector('.gor .kor[data-blinkar]')
  const antal = await kor.evaluate((e) => { const l = e.getAnimations().filter((a) => a.animationName === 'blinka'); l.forEach((a) => { a.pause(); a.currentTime = 150 }); return l.length })
  ok(antal === 1, `${n}: knappen blinkar inte`)
  await s.screenshot({ path: `${mapp}/${n}.png` })
  await s.waitForTimeout(1800)
  ok(!(await s.locator('[data-blinkar]').count()), `${n}: blinkningen tar inte slut`)
  if (n === 'blink-dag') {
    await kor.click(); await s.waitForSelector('.gor', { state: 'detached' })
    await s.getByRole('button', { name: /gatan/i }).first().click(); await s.waitForSelector('.gor .kor')
    await s.mouse.move(640, 300); await s.waitForTimeout(7000)
    ok(!(await s.locator('[data-blinkar]').count()), `${n}: blinkar fast spelet har varit öppet`)
  }
  await s.context().close()
}
await las.close()
console.log(fel.length ? `${fel.length} av ${prov} prov fel.` : `Inga fel. ${prov} prov. Bilderna ligger i ${mapp}.`)
process.exit(fel.length ? 1 : 0)
