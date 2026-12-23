// Klickar igenom hela sidan i headless Chromium och rapporterar konsolfel.
// node verktyg/provkor.mjs [adress] [mapp för bilder]     Standard: http://localhost:5173/index.html och .foto/provkor
// PROV_TOM=1 byter ut de tunga delarna mot tomma, för att snabbt prova bara gränssnittet (kräver dev-servern).
// Använder samma lås som foto.mjs, så att högst två webbläsare körs samtidigt.
import { createRequire } from 'node:module'
import { riktigaGranser } from './riktig.mjs'
import { closeSync, mkdirSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs'
const require = createRequire(import.meta.url)
let pw
try { pw = require('playwright') } catch { pw = require(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright') }
const [adress = 'http://localhost:5173/index.html', mapp = new URL('../.foto/provkor', import.meta.url).pathname] = process.argv.slice(2)
const lasmapp = new URL('../.foto/', import.meta.url).pathname
mkdirSync(mapp, { recursive: true })
mkdirSync(lasmapp, { recursive: true })
let las
for (let i = 0; !las; i++) {
  for (const n of [1, 2]) {
    const f = `${lasmapp}las${n}`
    try { const fd = openSync(f, 'wx'); writeSync(fd, String(process.pid)); closeSync(fd); las = f; break } catch {
      try { const p = Number(readFileSync(f, 'utf8')); try { process.kill(p, 0) } catch { if (p) unlinkSync(f) } } catch {}
    }
  }
  if (!las) await new Promise((r) => setTimeout(r, 300))
}
const slapp = () => { try { unlinkSync(las) } catch {} }
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { slapp(); process.exit(1) })

const TID = Number(process.env.PROV_TID ?? 120) * 1000
const fel = [], prov = []
const lasare = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })

async function oppna(o = {}) {
  const { vag = '', ...rest } = o
  const s = await (await lasare.newContext({ viewport: { width: 760, height: 540 }, locale: 'sv-SE', ...rest })).newPage()
  await s.addInitScript(riktigaGranser)
  s.setDefaultTimeout(TID)
  s.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) fel.push(`[${m.type()}] ${m.text().slice(0, 400)}`) })
  s.on('pageerror', (e) => fel.push(`[pageerror] ${String(e.stack ?? e).slice(0, 600)}`))
  s.on('requestfailed', (r) => fel.push(`[hämtning] ${r.url()} ${r.failure()?.errorText}`))
  s.on('request', (r) => { if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url())) fel.push(`[externt anrop] ${r.url()}`) })
  if (process.env.PROV_TOM) {
    const three = /"([^"]*three_webgpu[^"]*)"/.exec(await (await s.request.get(new URL('/src/varld/plats.ts', adress).href)).text())[1]
    for (const [del, namn] of Object.entries({ hus: 'skapaHus66', oppningar: 'skapaOppningar', vaxter: 'skapaVaxter', jul: 'skapaJul', grannar: 'skapaGrannar', bilar: 'skapaBilar', mark: 'skapaMark', 'gata/mark': 'skapaGatumark', 'gata/husA': 'skapaHusA', 'gata/husB': 'skapaHusB', 'gata/vaxter': 'skapaGatuvaxter', 'gata/prylar': 'skapaGatuprylar', 'gata/jul': 'skapaGatujul' })) {
      await s.route(new RegExp(`varld/${del}/index\\.ts`), (r) => r.fulfill({ contentType: 'text/javascript', body: `import { Group } from "${three}"; export const ${namn} = () => ({ grupp: new Group(), kasta() {} }); export const gronska = () => 0, ytslag = () => 'gras'` }))
    }
  }
  await s.goto(adress + vag, { waitUntil: 'domcontentloaded' })
  return s
}
const klar = (s) => s.waitForSelector('.vantan[data-klar]', { state: 'attached' })
const lugn = (s) => s.waitForFunction(() => !document.querySelector('.byter[data-pa]'))
const kamera = (s) => s.evaluate(() => window.__varld?.kamera.position.toArray().map((v) => +v.toFixed(3)))
/** Väntar tills kameran har stått still en stund. */
async function stilla(s) {
  let a = await kamera(s)
  for (let i = 0; i < 60; i++) {
    await s.waitForTimeout(700)
    const b = await kamera(s)
    if (a && b && Math.hypot(...a.map((v, j) => v - b[j])) < 0.005) return b
    a = b
  }
  return a
}
const avstand = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
async function steg(namn, gor) {
  const t = Date.now()
  try { const r = await gor(); prov.push({ namn, ok: r !== false, info: typeof r === 'string' ? r : '' }) } catch (e) { prov.push({ namn, ok: false, info: e.message.slice(0, 200) }) }
  const p = prov.at(-1)
  console.log(`${p.ok ? 'ok ' : 'FEL'} ${namn}${p.info ? ` (${p.info})` : ''} ${((Date.now() - t) / 1000).toFixed(1)} s`)
}
const bild = (s, n) => s.screenshot({ path: `${mapp}/${n}.png` })

try {
  const s = await oppna({ vag: '?prov' })
  await steg('laddskärmen visar förlopp', async () => {
    await s.waitForFunction(() => Number(document.querySelector('.forlopp')?.getAttribute('aria-valuenow')) > 12)
    await bild(s, '1-laddar')
    return s.textContent('.forlopp')
  })
  await steg('världen blir klar', async () => { await klar(s); return JSON.stringify(await s.evaluate(() => window.__varld.info)) })
  await steg('inledande åkning rör kameran', async () => { const a = await kamera(s); await s.waitForTimeout(1500); return avstand(a, await kamera(s)) > 0.02 })
  await steg('åkningen avbryts när man drar', async () => {
    const r = await s.locator('.duk').boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2
    await s.mouse.move(x, y); await s.mouse.down(); await s.mouse.move(x + 40, y + 5, { steps: 3 }); await s.mouse.up()
    await stilla(s)
    return (await s.locator('.vyer [aria-pressed=true]').count()) === 0
  })
  for (const namn of ['Entrén', 'Uppfarten', 'Från ovan', 'Från gatan']) {
    await steg(`vy: ${namn}`, async () => {
      const a = await kamera(s)
      await s.getByRole('button', { name: namn }).click()
      const b = await stilla(s)
      await bild(s, `2-${namn.toLowerCase().replace(/[^a-z]/g, '')}`)
      return avstand(a, b) > 1 && (await s.locator('.vyer [aria-pressed=true]').textContent()) === namn ? `flyttad ${avstand(a, b).toFixed(1)} m` : false
    })
  }
  await steg('piltangent vrider', async () => {
    const a = await kamera(s)
    await s.locator('.duk').focus()
    await s.keyboard.down('ArrowRight'); await s.waitForTimeout(900); await s.keyboard.up('ArrowRight')
    return avstand(a, await stilla(s)) > 0.3
  })
  await steg('kameran går aldrig under marken eller in i huset', async () => {
    await s.keyboard.down('ArrowDown'); await s.keyboard.down('+'); await s.waitForTimeout(3500); await s.keyboard.up('ArrowDown'); await s.keyboard.up('+')
    const p = await stilla(s)
    await bild(s, '3-narmast')
    return p[1] >= 0.5 ? `höjd ${p[1].toFixed(2)} m` : false
  })
  await steg('byte till jul', async () => {
    await s.locator('.vaxel label', { hasText: 'Jul' }).click()
    await lugn(s)
    await bild(s, '4-jul')
    return (await s.evaluate(() => location.search)).includes('lage=jul') && (await s.getByRole('button', { name: 'Granen' }).isVisible())
  })
  await steg('vy: Granen', async () => { await s.getByRole('button', { name: 'Granen' }).click(); await stilla(s); await bild(s, '5-granen'); return s.url().includes('vy=granen') })
  await steg('tillbaka till dag flyttar från granen', async () => {
    await s.locator('.vaxel input[value=jul]').focus()
    await s.keyboard.press('ArrowLeft')
    await lugn(s)
    return (await s.locator('.vyer [aria-pressed=true]').textContent()) === 'Från gatan'
  })
  await steg('byte av bildkvalitet', async () => {
    const nu = await s.evaluate(() => window.__varld.kvalitet), ny = nu === 'lag' ? 'mellan' : 'lag'
    await s.getByRole('combobox').selectOption(ny)
    await lugn(s)
    await bild(s, '6-kvalitet')
    return (await s.evaluate(() => window.__varld.kvalitet)) === ny && s.url().includes(`kvalitet=${ny}`) ? `${nu} till ${ny}` : false
  })
  await steg('Hitta ditt hus: kartan flyttar kameran till nr 40', async () => {
    const a = await kamera(s)
    await s.getByRole('button', { name: 'Hitta ditt hus' }).click()
    await s.locator('.karta').waitFor()
    await bild(s, '6-karta')
    await s.getByRole('button', { name: 'Nummer 40', exact: true }).click()
    const b = await stilla(s)
    if (await s.locator('.karta').count()) await s.keyboard.press('Escape')
    await s.locator('.karta').waitFor({ state: 'detached' })
    await bild(s, '6-hus40')
    return s.url().includes('hus=40') && (await s.getByRole('button', { name: 'Hus nr 40' }).isVisible()) ? `flyttad ${avstand(a, b).toFixed(1)} m` : false
  })
  await steg('gokart: menyn, kör, pausa och tillbaka till gatan', async () => {
    const skede = (v) => s.locator(`.rr[data-skede=${v}]`).waitFor(), fore = await kamera(s)
    await s.getByRole('button', { name: 'Kör gokart' }).click()
    await skede('meny')
    await s.waitForTimeout(4000)
    await bild(s, '6-spelmeny')
    await s.getByRole('button', { name: 'Kör', exact: true }).click()
    await skede('kor')
    if (await s.locator('.rad').isVisible()) return false
    await s.waitForTimeout(6000)
    await bild(s, '6-spel')
    await s.keyboard.press('Escape')
    await skede('paus')
    await bild(s, '6-spelpaus')
    await s.getByRole('button', { name: 'Byt förare eller läge' }).click()
    await skede('meny')
    await s.getByRole('button', { name: 'Tillbaka till gatan' }).click()
    await s.locator('.rr').waitFor({ state: 'detached' })
    await s.waitForTimeout(1500)
    const b = await stilla(s)
    return avstand(fore, b) < 0.1 && !s.url().includes('spel=') ? 'kameran står där den stod' : `kameran ${fore} blev ${b}`
  })
  await steg('Om sidan öppnas och stängs med tangentbordet', async () => {
    await s.getByRole('button', { name: 'Om sidan' }).focus()
    await s.keyboard.press('Enter')
    const d = s.getByRole('dialog')
    await d.waitFor()
    await bild(s, '7-om')
    const text = await d.textContent()
    await s.keyboard.press('Escape')
    await d.waitFor({ state: 'detached' })
    return ['OpenStreetMap', 'ODbL', 'Poly Haven', 'CC0', 'Three.js', 'MIT'].every((t) => text.includes(t)) && (await s.evaluate(() => document.activeElement?.textContent)) === 'Om sidan'
  })
  await steg('helskärm', async () => {
    const k = s.getByRole('button', { name: 'Helskärm' })
    if (!(await k.count())) return 'stöds inte här'
    await k.click()
    await s.waitForFunction(() => !!document.fullscreenElement)
    await s.waitForTimeout(4500)
    await bild(s, '8-helskarm')
    await s.evaluate(() => document.exitFullscreen())
    return 'på och av'
  })
  await steg('förlorad grafik går att starta om', async () => {
    const forra = fel.length
    await s.evaluate(() => document.querySelector('.duk canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
    await s.getByRole('button', { name: 'Visa bilden igen' }).waitFor()
    await bild(s, '9-forlorad')
    await s.getByRole('button', { name: 'Visa bilden igen' }).click()
    await klar(s)
    fel.splice(forra, fel.length, ...fel.slice(forra).filter((f) => !/Device Lost|CONTEXT_LOST|context lost/i.test(f)))
    return s.evaluate(() => !!window.__varld)
  })
  await s.context().close()

  const m = await oppna({ vag: '?lage=jul&vy=entre&prov', viewport: { width: 375, height: 740 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })
  await steg('mobil: länk till jul och entrén, utan inledande åkning', async () => {
    await klar(m)
    const a = await kamera(m)
    await m.waitForTimeout(1200)
    await bild(m, '10-mobil')
    return avstand(a, await kamera(m)) < 0.01 && (await m.locator('.vyer [aria-pressed=true]').textContent()) === 'Entrén'
  })
  await steg('mobil: inget sticker ut i sidled och knapparna är minst 44 px höga', async () => m.evaluate(() => {
    const ute = [...document.querySelectorAll('.rad *')].filter((e) => { if (e.closest('.vyer') && !e.matches('.vyer')) return false // går att dra i sidled
       const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1 })
    const laga = [...document.querySelectorAll('.rad button')].filter((e) => e.getBoundingClientRect().height < 43.5)
    return !ute.length && !laga.length
  }))
  await steg('mobil: dra med ett finger vrider', async () => {
    const a = await kamera(m), c = await m.context().newCDPSession(m), t = (type, x) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 300 }] })
    await t('touchStart', 180); for (let x = 180; x > 90; x -= 15) await t('touchMove', x); await t('touchEnd', 90)
    return avstand(a, await stilla(m)) > 0.2
  })
  await m.context().close()
} catch (e) { console.log('AVBRÖTS', e.message.slice(0, 400)); fel.push(e.message) } finally { await lasare.close(); slapp() }
const daliga = prov.filter((p) => !p.ok).length
console.log(`\n${prov.length - daliga} av ${prov.length} steg fungerade. ${fel.length ? `Konsolen:\n${[...new Set(fel)].join('\n')}` : 'Inga fel eller varningar i konsolen.'}`)
process.exit(daliga || fel.length ? 1 : 0)
