// Klickar igenom hela sidan i headless Chromium och rapporterar konsolfel.
// node verktyg/provkor.mjs [adress] [mapp för bilder] [dator|gatan|krig|mobil]     Standard: http://localhost:5173/index.html, .foto/provkor och alla delar
// dator = gatan (till och med gokarten) och krig (snöbollskriget, Om sidan, helskärm med gömd meny, förlorad grafik och husnumret i adressen) i samma fönster.
// Delarna går att köra samtidigt i var sin mapp.
// PROV_TOM=1 byter ut de tunga delarna mot tomma, för att snabbt prova bara gränssnittet (kräver dev-servern).
// Väntar på sin tur i samma kö som de andra verktygen (las.mjs).
import { riktigaGranser } from './riktig.mjs'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { taLas } from './las.mjs'
import { startaLasare } from './lasare.mjs'
import { finns, fram, gomMenyn, menyOppen, oppnaMeny, stangMeny, syns, valj, valjArstid } from './menyn.mjs'
const [adress = 'http://localhost:5173/index.html', mapp = fileURLToPath(new URL('../.foto/provkor', import.meta.url)), bara] = process.argv.slice(2)
mkdirSync(mapp, { recursive: true })
const slapp = await taLas()

const TID = Number(process.env.PROV_TID ?? 120) * 1000
const fel = [], prov = []
const lasare = await startaLasare()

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
  await s.goto(vag.startsWith('/') ? new URL(vag, adress).href : adress + vag, { waitUntil: 'domcontentloaded' })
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
  if (bara !== 'mobil') {
  const s = await oppna({ vag: '?lage=dag&prov' })
  if (bara === 'krig') {
    await klar(s)
    // Gatans steg slutar vid nr 40. Där står kameran still: i Hela gatan åker den runt av sig själv, och då går det inte att se om spelet ställde tillbaka den
    await valj(s, 'Hitta ditt hus')
    await s.getByRole('button', { name: 'Nummer 40', exact: true }).click()
    await stilla(s)
    if (await s.locator('.karta').count()) await s.keyboard.press('Escape')
    await s.locator('.karta').waitFor({ state: 'detached' })
  } else {
  await steg('laddskärmen visar förlopp', async () => {
    await s.waitForFunction(() => Number(document.querySelector('.forlopp')?.getAttribute('aria-valuenow')) > 12)
    await bild(s, '1-laddar')
    return s.textContent('.forlopp')
  })
  await steg('världen blir klar', async () => { await klar(s); return JSON.stringify(await s.evaluate(() => window.__varld.info)) })
  await steg('sidan börjar med en kameratur över hela gatan', async () => {
    const a = await kamera(s)
    await s.waitForTimeout(3000)
    return avstand(a, await kamera(s)) > 0.1 && a[1] > 30 && (await s.locator('.vyer [aria-pressed=true]').textContent()) === 'Hela gatan' && (await s.getByRole('heading', { name: 'Så tittar du runt' }).isVisible())
  })
  await steg('turen stannar när man drar', async () => {
    const r = await s.locator('.duk').boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2
    await s.mouse.move(x, y); await s.mouse.down(); await s.mouse.move(x + 40, y + 5, { steps: 3 }); await s.mouse.up()
    await stilla(s)
    return (await s.locator('.vyer [aria-pressed=true]').count()) === 0
  })
  // Åkturerna rör sig av sig själva: vänta tills kameran är framme och se att den åker vidare
  const akt = async (sida, namn, fil) => {
    const a = await kamera(sida)
    await valj(sida, namn)
    await sida.waitForTimeout(6500)
    const c = await kamera(sida)
    await bild(sida, fil)
    await sida.waitForTimeout(2500)
    const d = await kamera(sida)
    return avstand(a, c) > 1 && avstand(c, d) > 0.2 && (await sida.locator('.vyer [aria-pressed=true]').textContent()) === namn ? `flyttad ${avstand(a, c).toFixed(1)} m, åker ${(avstand(c, d) / 2.5).toFixed(1)} m/s` : false
  }
  for (const namn of ['Längs gatan', 'Över taken', 'Hela gatan']) {
    await steg(`åktur: ${namn}`, () => akt(s, namn, `2-${namn.toLowerCase().replace(/[^a-z]/g, '')}`))
  }
  await steg('piltangenterna går framåt, i ögonhöjd', async () => {
    const a = await kamera(s)
    await s.locator('.duk').focus()
    await s.keyboard.down('ArrowUp'); await s.waitForTimeout(5000)
    const lyser = await s.locator('.kors [data-k=fram][data-ned]').count(), guide = await s.getByRole('heading', { name: 'Du går på gatan' }).isVisible() // den stänger sig efter en stund
    await s.keyboard.up('ArrowUp')
    const b = await stilla(s)
    await bild(s, '3-gar')
    const svar = `gick ${avstand(a, b).toFixed(1)} m, höjd ${b[1].toFixed(1)}, pilen lyser: ${lyser === 1}, guiden: ${guide}`
    if (lyser !== 1 || avstand(a, b) < 1 || b[1] > 4 || !guide) throw new Error(svar)
    return svar
  })
  await steg('klick på marken går dit', async () => {
    // Guiden står framme de första fjorton sekunderna och ligger just där det klickas. Går sidan fort (PROV_TOM=1) är den inte borta än
    const guide = s.getByRole('button', { name: 'Stäng guiden' })
    if (await guide.isVisible()) await guide.click()
    const r = await s.locator('.duk').boundingBox(), a = await kamera(s)
    await s.mouse.click(r.x + r.width * 0.6, r.y + r.height * 0.8)
    await s.waitForTimeout(1500)
    const b = await stilla(s)
    return avstand(a, b) > 0.8 ? `gick ${avstand(a, b).toFixed(1)} m` : false
  })
  await steg('tangenterna går vidare efter ett klick på Jul', async () => {
    await valjArstid(s, 'Jul'); await lugn(s)
    const a = await kamera(s)
    await s.keyboard.down('KeyS'); await s.waitForTimeout(3000); await s.keyboard.up('KeyS')
    const b = await stilla(s), jul = await s.evaluate(() => document.documentElement.dataset.lage)
    await valjArstid(s, 'Sommar'); await lugn(s)
    if (jul !== 'jul' || avstand(a, b) < 0.5) throw new Error(`läget är ${jul}, gick ${avstand(a, b).toFixed(1)} m`)
    return `gick ${avstand(a, b).toFixed(1)} m`
  })
  await steg('Esc går upp till hela gatan', async () => {
    await s.keyboard.press('Escape')
    await s.waitForFunction(() => window.__varld.kamera.position.y > 45)
    return (await s.locator('.vyer [aria-pressed=true]').textContent()) === 'Hela gatan'
  })
  await steg('Gå på gatan och Sluta gå', async () => {
    await valj(s, 'Gå på gatan')
    await s.waitForFunction(() => window.__varld.kamera.position.y < 6)
    await stilla(s)
    await bild(s, '3-gatan')
    await valj(s, 'Sluta gå')
    await s.waitForFunction(() => window.__varld.kamera.position.y > 45)
    return finns(s, 'Gå på gatan')
  })
  await steg('kameran går aldrig under marken eller in i huset', async () => {
    await valj(s, 'Hitta ditt hus')
    await s.locator('.karta').waitFor()
    await s.getByRole('button', { name: 'Nummer 40', exact: true }).click()
    await s.keyboard.press('Escape')
    await stilla(s)
    const r = await s.locator('.duk').boundingBox()
    await s.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
    for (let i = 0; i < 14; i++) { await s.mouse.wheel(0, -240); await s.waitForTimeout(120) }
    const p = await stilla(s)
    await bild(s, '3-narmast')
    return p[1] >= 0.5 ? `höjd ${p[1].toFixed(2)} m` : false
  })
  await steg('byte till jul', async () => {
    await valjArstid(s, 'Jul')
    await lugn(s)
    await bild(s, '4-jul')
    return (await s.evaluate(() => document.documentElement.dataset.lage)) === 'jul' && (await finns(s, 'Runt granen'))
  })
  await steg('åktur: Runt granen', () => akt(s, 'Runt granen', '5-granen'))
  await steg('Vinter är jul utan nissar, och granen är kvar', async () => {
    await valjArstid(s, 'Vinter'); await lugn(s); await bild(s, '5-vinter')
    const v = await s.evaluate(() => ({ lage: document.documentElement.dataset.lage, vinter: window.__varld.vinter, nisse: window.__varld.liv.foljbara.some((f) => (f.id === 'nisse' || f.id === 'tomte') && f.finns()) }))
    const kvar = await finns(s, 'Runt granen'), adress = s.url().includes('lage=vinter')
    await valjArstid(s, 'Jul'); await lugn(s)
    if (v.lage !== 'jul' || !v.vinter || v.nisse || !kvar || !adress || (await s.evaluate(() => window.__varld.vinter))) throw new Error(JSON.stringify({ ...v, kvar, adress }))
    return 'ingen nisse att följa'
  })
  await steg('tillbaka till sommar flyttar från granen', async () => {
    await s.locator('.rad .vaxel input[value=jul]').focus()
    await s.keyboard.press('ArrowLeft'); await lugn(s) // Vinter ligger emellan
    await s.keyboard.press('ArrowLeft')
    await lugn(s)
    await stangMeny(s)
    return (await s.locator('.vyer [aria-pressed=true]').textContent()) === 'Hela gatan'
  })
  // Alla högtider finns i menyn hela året. Växeln i raden har den som visas, och julen så länge den pågår
  await steg('Nyår väljs under Högtider i menyn, och finns sedan i växeln', async () => {
    await oppnaMeny(s)
    await s.locator('.meny .hogtider label', { hasText: 'Nyår' }).click()
    await s.locator('.meny').waitFor({ state: 'hidden' })
    await s.locator('.festen').first().waitFor({ state: 'attached' }); await lugn(s)
    await bild(s, '5-nyar')
    const val = (await s.locator('.rad .vaxel label').allTextContents()).join(', ')
    if (!/^Sommar, Vinter, (Jul, )?Nyår$/.test(val) || !(await s.evaluate(() => window.__varld.nyar && 'nyar' in document.documentElement.dataset)) || !s.url().includes('lage=nyar')) throw new Error(`${val}, ${s.url()}`)
    return val
  })
  await steg('ljudknappen: tyst från början, på och av', async () => {
    await s.evaluate(() => { const C = window.AudioContext; window.AudioContext = class extends C { constructor(...a) { super(...a); window.__kalla = this } } })
    const k = await fram(s, s.getByRole('button', { name: 'Ljud från fyrverkerierna' })), iMenyn = await menyOppen(s), pa = () => k.getAttribute('aria-pressed'), blir = (l) => s.waitForFunction((l) => window.__kalla?.state === l, l)
    const tryck = async () => { await s.waitForTimeout(500); await k.click() } // två snabba räknas som ett dubbelklick
    if ((await pa()) !== 'false') return false
    await tryck(); await blir('running')
    if ((await pa()) !== 'true') return false
    await tryck(); await blir('suspended')
    const slut = await pa()
    await tryck() // på under tolvslaget
    if (iMenyn && !(await menyOppen(s))) throw new Error('ljudet stängde menyn')
    await stangMeny(s)
    return slut === 'false'
  })
  await steg('Tolvslaget: nedräkning, gott nytt år och avbryt', async () => {
    const visar = (v) => s.waitForFunction((v) => new RegExp(v).test(document.querySelector('.himlaskrift:not([hidden])')?.dataset.visar ?? ''), v)
    await valj(s, 'Tolvslaget')
    await visar('^\\d+$')
    const vy = await s.locator('.vyer [aria-pressed=true]').textContent()
    await visar('^[2-6]$'); await bild(s, '5-nedrakning')
    await visar('^Gott nytt år 20\\d\\d$'); await s.waitForTimeout(2500); await bild(s, '5-tolvslaget')
    const antal = await s.evaluate(() => window.__kalla.state)
    await valj(s, 'Avbryt tolvslaget')
    await s.locator('.himlaskrift').waitFor({ state: 'hidden' })
    await finns(s, 'Tolvslaget')
    return /^(Livet på|Hela) gatan$/.test(vy) && antal === 'running' ? vy : false
  })
  await steg('tillbaka till dag: knapparna för nyår är borta och det är tyst', async () => {
    await valjArstid(s, 'Sommar'); await lugn(s)
    await s.waitForFunction(() => window.__kalla.state === 'suspended')
    await valj(s, 'Hela gatan'); await s.waitForTimeout(3000)
    return !(await s.locator('.festen').count()) && !(await s.evaluate(() => window.__varld.nyar || 'nyar' in document.documentElement.dataset))
  })
  await steg('byte av bildkvalitet', async () => {
    const nu = await s.evaluate(() => window.__varld.kvalitet), ny = nu === 'lag' ? 'mellan' : 'lag'
    // I ett så här smalt fönster står valet i menyn, och menyn är kvar efter valet
    const k = await fram(s, s.getByRole('combobox')), iMenyn = await menyOppen(s)
    await k.selectOption(ny)
    if (iMenyn && !(await menyOppen(s))) throw new Error('valet av kvalitet stängde menyn')
    await stangMeny(s)
    await lugn(s)
    await bild(s, '6-kvalitet')
    return (await s.evaluate(() => window.__varld.kvalitet)) === ny && s.url().includes(`kvalitet=${ny}`) ? `${nu} till ${ny}` : false
  })
  await steg('Hitta ditt hus: kartan flyttar kameran till nr 40', async () => {
    const a = await kamera(s)
    await valj(s, 'Hitta ditt hus')
    await s.locator('.karta').waitFor()
    await bild(s, '6-karta')
    await s.getByRole('button', { name: 'Nummer 40', exact: true }).click()
    const b = await stilla(s)
    if (await s.locator('.karta').count()) await s.keyboard.press('Escape')
    await s.locator('.karta').waitFor({ state: 'detached' })
    await bild(s, '6-hus40')
    return s.url().includes('hus=40') && (await finns(s, 'Hus nr 40')) ? `flyttad ${avstand(a, b).toFixed(1)} m` : false
  })
  await steg('gokart: menyn, kör, pausa och tillbaka till gatan', async () => {
    const skede = (v) => s.locator(`.rr[data-skede=${v}]`).waitFor(), fore = await stilla(s) // när kartan stängs far kameran till mitten av den fria bilden
    await valj(s, 'Kör gokart')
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
    await s.waitForTimeout(600) // pausrutan tar inte emot tryck den första halvsekunden
    await s.getByRole('button', { name: 'Byt bana eller förare' }).click()
    await skede('meny')
    await s.getByRole('button', { name: 'Tillbaka till gatan' }).click()
    await s.locator('.rr').waitFor({ state: 'detached' })
    await s.waitForTimeout(1500)
    const b = await stilla(s)
    if (avstand(fore, b) > 0.1 || s.url().includes('spel=')) throw new Error(`kameran ${fore} blev ${b}, ${s.url()}`)
    return 'kameran står där den stod'
  })
  await steg('bakåtknappen stänger kartan och pausar loppet, och lämnar inte sidan', async () => {
    const finns_ = (v) => s.locator(v).waitFor(), borta = (v) => s.locator(v).waitFor({ state: 'detached' })
    await valj(s, 'Hus nr 40')
    await finns_('.karta'); await s.goBack(); await borta('.karta')
    await valj(s, 'Kör gokart')
    await finns_('.rr[data-skede=meny]')
    await s.getByRole('button', { name: 'Kör', exact: true }).click()
    await finns_('.rr[data-skede=kor]'); await s.goBack(); await finns_('.rr[data-skede=paus]'); await s.goBack(); await borta('.rr')
    return s.url().includes('prov') && !s.url().includes('spel=')
  })
  }
  if (bara !== 'gatan') {
  // Snöbollskriget (på sommaren vattenkriget), i samma ordning som gokarten
  const krigsskede = (v) => s.locator(`.sk[data-skede=${v}]`).waitFor()
  /** Från knappen till en match, paus och fortsättning. `bild_` = namnet på bilderna. */
  async function krigaEnStund(knapp, bild_) {
    await valj(s, knapp)
    await krigsskede('meny')
    await s.waitForTimeout(4000)
    await bild(s, `${bild_}-meny`)
    if (!s.url().includes('spel=snokrig')) throw new Error(s.url())
    await s.getByRole('button', { name: 'Starta', exact: true }).click()
    await krigsskede('kor')
    if (await s.locator('.rad').isVisible()) throw new Error('raden syns under matchen')
    await s.waitForTimeout(6000)
    await bild(s, `${bild_}-match`)
    await s.keyboard.press('Escape')
    await krigsskede('paus')
    await bild(s, `${bild_}-paus`)
    await s.waitForTimeout(600) // pausrutan tar inte emot tryck den första halvsekunden
    await s.getByRole('button', { name: 'Fortsätt', exact: true }).click()
    await krigsskede('kor')
    await s.waitForTimeout(1000)
    await s.keyboard.press('Escape')
    await krigsskede('paus')
    await s.waitForTimeout(600)
    await s.getByRole('button', { name: 'Till menyn' }).click()
    await krigsskede('meny')
  }
  const stangKriget = async () => {
    await s.getByRole('button', { name: 'Tillbaka till gatan' }).click()
    await s.locator('.sk').waitFor({ state: 'detached' })
    await s.waitForTimeout(1500)
  }
  await steg('vattenkrig: menyn, match, paus, fortsätt, meny och tillbaka till gatan', async () => {
    const fore = await stilla(s)
    await krigaEnStund('Vattenkrig', '6-vattenkrig')
    await stangKriget()
    const b = await stilla(s)
    if (avstand(fore, b) > 0.1 || s.url().includes('spel=')) throw new Error(`kameran ${fore} blev ${b}, ${s.url()}`)
    return 'kameran står där den stod'
  })
  await steg('snöbollskrig på nyår: festen, Sigge och hjullastaren gör plats, och kommer tillbaka', async () => {
    await valjArstid(s, 'Nyår'); await lugn(s); await s.waitForTimeout(1500)
    const runt = () => s.evaluate(() => {
      const v = window.__varld, finns = (id) => !!v.liv.foljbara.find((f) => f.id === id)?.finns()
      return { fest: !!v.scen.getObjectByName('firare')?.visible, firare: finns('firare'), sigge: finns('sigge'), lastare: finns('lastare') }
    })
    const fore = await runt()
    await krigaEnStund('Snöbollskrig', '6-snokrig')
    const under = await runt()
    await stangKriget()
    await s.waitForTimeout(2000)
    const efter = await runt()
    await valjArstid(s, 'Sommar'); await lugn(s)
    const svar = JSON.stringify({ fore, under, efter })
    if (!fore.fest || !fore.firare || Object.values(under).some(Boolean) || !efter.fest || !efter.firare || !efter.sigge) throw new Error(svar)
    return 'festen borta och tillbaka'
  })
  await steg('bakåtknappen pausar matchen och stänger spelet', async () => {
    await valj(s, 'Vattenkrig')
    await krigsskede('meny')
    await s.getByRole('button', { name: 'Starta', exact: true }).click()
    await krigsskede('kor'); await s.goBack(); await krigsskede('paus'); await s.goBack(); await s.locator('.sk').waitFor({ state: 'detached' })
    return s.url().includes('prov') && !s.url().includes('spel=')
  })
  await steg('det ena spelet stängs och det andra öppnas och stängs direkt: gatan får tillbaka sin kamera', async () => {
    const fore = await stilla(s), tider = [], meny = (v) => s.locator(`${v}[data-skede=meny]`).waitFor()
    for (const [a, rutaA, b, rutaB] of [['Vattenkrig', '.sk', 'Kör gokart', '.rr'], ['Kör gokart', '.rr', 'Vattenkrig', '.sk']]) {
      await valj(s, a); await meny(rutaA)
      await s.waitForTimeout(4000)
      await s.keyboard.press('Escape')
      await valj(s, b); await meny(rutaB)
      await s.waitForTimeout(150)
      await s.keyboard.press('Escape'); await s.locator(rutaB).waitFor({ state: 'detached' })
      // Det spel som just öppnats bygger färdigt det den håller på med först, och så länge står kameran kvar där det förra slutade. På en långsam dator tar det längre än ett par sekunder
      const t0 = Date.now(), nara = () => kamera(s).then((k) => avstand(fore, k) < 0.1)
      while (!(await nara()) && Date.now() - t0 < TID) await s.waitForTimeout(200)
      tider.push(((Date.now() - t0) / 1000).toFixed(1))
      await s.waitForTimeout(2500)
      const nu = await stilla(s)
      if (avstand(fore, nu) > 0.1) throw new Error(`${a} och sedan ${b}: kameran ${fore} blev ${nu}`)
    }
    return `kameran står där den stod, efter ${tider.join(' och ')} s`
  })
  await steg('Om sidan öppnas och stängs med tangentbordet', async () => {
    const om = s.getByRole('button', { name: 'Om sidan', exact: true }), iRaden = await syns(s, om)
    if (!iRaden) { await s.locator('.menyknapp').focus(); await s.keyboard.press('Enter') }
    await om.focus()
    await s.keyboard.press('Enter')
    const d = s.locator('dialog.om') // menyn är också en ruta, och den tonar bort samtidigt
    await d.waitFor()
    await bild(s, '7-om')
    const text = await d.textContent()
    await s.keyboard.press('Escape')
    await d.waitFor({ state: 'detached' })
    return ['OpenStreetMap', 'ODbL', 'Poly Haven', 'CC0', 'Three.js', 'MIT'].every((t) => text.includes(t)) && (await s.evaluate((iRaden) => (iRaden ? document.activeElement?.textContent === 'Om sidan' : !!document.activeElement?.matches('.menyknapp')), iRaden))
  })
  await steg('helskärm', async () => {
    const k = s.getByRole('button', { name: 'Helskärm', exact: true })
    if (!(await syns(s, k))) await oppnaMeny(s)
    if (!(await k.count())) { await stangMeny(s); return 'stöds inte här' }
    await k.click()
    await s.waitForFunction(() => !!document.fullscreenElement)
    // Bara bilden och den halvgenomskinliga knappen. Den tar fram raden och menyn, och där går helskärmen att avsluta
    const namnet = s.locator('.rad h1'), helt = (v) => s.waitForFunction((v) => (document.querySelector('.bild').clientHeight === innerHeight) === v, v)
    await helt(true); await s.waitForTimeout(4500)
    const gomd = (await s.locator('.menyknapp').isVisible()) && !(await namnet.isVisible())
    await bild(s, '8-helskarm')
    await oppnaMeny(s); await s.waitForTimeout(600)
    const oppen = (await namnet.isVisible()) && (await s.evaluate(() => document.querySelector('.bild').clientHeight === innerHeight))
    await bild(s, '8-helskarm-meny')
    await s.getByRole('button', { name: 'Avsluta helskärm', exact: true }).click()
    await s.waitForFunction(() => !document.fullscreenElement); await helt(false)
    return gomd && oppen && (await namnet.isVisible()) && !(await menyOppen(s)) ? 'gömd, öppnad från knappen och avslutad' : false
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
  await steg('ett husnummer sist i adressen: först hela gatan, sedan ner till huset', async () => {
    const h = await oppna({ vag: '/34?lage=jul&prov&kvalitet=lag' }), dar = () => new URL(h.url()).pathname
    // Allt läses i samma ögonblick som världen blir klar: hela gatan visas bara i fem sekunder, och en belastad dator hinner annars förbi
    const { a, vy, vag } = await (await h.waitForFunction(() => document.querySelector('.vantan[data-klar]') && { a: window.__varld.kamera.position.toArray(), vy: document.querySelector('.vyer [aria-pressed=true]')?.textContent, vag: location.pathname })).jsonValue()
    const fore = vy === 'Hela gatan' && vag === '/34'
    await bild(h, '9-husnummer-forst')
    await h.locator('.gor button', { hasText: 'Hus nr 34' }).waitFor({ state: 'attached' }) // knappen ligger i menyn
    const b = await stilla(h)
    await bild(h, '9-husnummer-sedan')
    const efter = dar() === '/34'
    await valj(h, 'Hela gatan')
    const sist = dar() === '/'
    await h.context().close()
    return fore && efter && sist && a[1] > 30 && b[1] < 12 ? `från ${a[1].toFixed(0)} till ${b[1].toFixed(0)} meters höjd` : `${fore} ${efter} ${sist} ${a} ${b}` && false
  })
  }
  }

  if (!bara || bara === 'mobil') {
  const m = await oppna({ vag: '?lage=jul&vy=langs&prov', viewport: { width: 375, height: 740 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })
  await steg('mobil: länk till jul och Längs gatan, stilla för den som valt mindre rörelse', async () => {
    await klar(m)
    const a = await kamera(m)
    await m.waitForTimeout(1200)
    await bild(m, '10-mobil')
    return avstand(a, await kamera(m)) < 0.01 && (await m.locator('.vyer [aria-pressed=true]').textContent()) === 'Längs gatan'
  })
  const finger = { finger: true }
  const matt = () => m.evaluate(() => {
    const syns = (e) => e.checkVisibility({ visibilityProperty: true })
    const ute = [...document.querySelectorAll('.rad *, .meny *')].filter(syns).filter((e) => { if (e.closest('.vyer') && !e.closest('.meny') && !e.matches('.vyer')) return false // går att dra i sidled
       const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1 })
    const laga = [...document.querySelectorAll('.rad button, .meny button, .meny select')].filter(syns).filter((e) => e.getBoundingClientRect().height < 43.5)
    return !ute.length && !laga.length
  })
  // Både raden för sig och med menyn öppen
  const ryms = async () => { const a = await matt(); await oppnaMeny(m, finger); const b = await matt(); await stangMeny(m, finger); return a && b }
  await steg('mobil: inget sticker ut i sidled och knapparna är minst 44 px höga', ryms)
  await steg('mobil: tryck på gatan går dit, och pilen går framåt', async () => {
    await valj(m, 'Hela gatan', finger)
    await m.waitForFunction(() => window.__varld.kamera.position.y > 45)
    await m.waitForTimeout(1500)
    // Guiden täcker nedre delen av bilden i en telefon tills den stängs, och släpper inte igenom fingret
    const guide = m.getByRole('button', { name: 'Stäng guiden' })
    if (await guide.count()) await guide.tap()
    const r = await m.locator('.duk').boundingBox()
    await m.touchscreen.tap(r.x + r.width * 0.5, r.y + r.height * 0.6)
    await m.waitForFunction(() => window.__varld.kamera.position.y < 6)
    const a = await stilla(m), k = await m.locator('.kors [data-k=fram]').boundingBox(), c = await m.context().newCDPSession(m)
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: k.x + 20, y: k.y + 20 }] })
    await m.waitForTimeout(3000)
    await bild(m, '11-mobil-gar')
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    const b = await stilla(m)
    await valj(m, 'Över taken', finger)
    await stilla(m)
    return avstand(a, b) > 0.8 ? `gick ${avstand(a, b).toFixed(1)} m` : false
  })
  await steg('mobil: dra med ett finger vrider', async () => {
    const a = await kamera(m), c = await m.context().newCDPSession(m), t = (type, x) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 300 }] })
    await t('touchStart', 180); for (let x = 180; x > 90; x -= 15) await t('touchMove', x); await t('touchEnd', 90)
    return avstand(a, await stilla(m)) > 0.2
  })
  await steg('mobil: menyn öppnas, och Över taken stänger den och flyttar kameran', async () => {
    await valj(m, 'Längs gatan', finger)
    const a = await stilla(m)
    await oppnaMeny(m, finger)
    await m.waitForTimeout(600)
    await bild(m, '11-mobil-meny')
    await m.getByRole('button', { name: 'Över taken', exact: true }).tap()
    await m.locator('.meny').waitFor({ state: 'hidden' })
    const b = await stilla(m)
    return !(await menyOppen(m)) && avstand(a, b) > 0.5 && (await m.locator('.vyer [aria-pressed=true]').textContent()) === 'Över taken' ? `flyttad ${avstand(a, b).toFixed(1)} m` : false
  })
  await steg('mobil: menyn göms bakom en knapp och kommer fram igen', async () => {
    const namnet = m.locator('.rad h1')
    await gomMenyn(m, true, finger); await m.waitForTimeout(600)
    const gomd = !(await namnet.isVisible()) && (await m.evaluate(() => document.querySelector('.bild').clientHeight === innerHeight))
    await bild(m, '11-mobil-gomd')
    await oppnaMeny(m, finger); await m.waitForTimeout(600)
    await bild(m, '11-mobil-gomd-meny')
    const oppen = await namnet.isVisible()
    await gomMenyn(m, false, finger)
    return gomd && oppen && (await namnet.isVisible())
  })
  await steg('mobil: nyår får också plats, och tolvslaget syns', async () => {
    await valjArstid(m, 'Nyår', finger)
    await m.locator('.festen').first().waitFor({ state: 'attached' }); await lugn(m)
    if (!(await ryms())) return false
    await valj(m, 'Tolvslaget', finger)
    await m.waitForFunction(() => /^[2-8]$/.test(document.querySelector('.himlaskrift:not([hidden])')?.dataset.visar ?? ''))
    await bild(m, '12-mobil-nyar')
    await valjArstid(m, 'Jul', finger); await lugn(m)
    return !(await m.locator('.festen, .himlaskrift').count())
  })
  await m.context().close()
  }
} catch (e) { console.log('AVBRÖTS', e.message.slice(0, 400)); fel.push(e.message) } finally { await lasare.close(); slapp() }
const daliga = prov.filter((p) => !p.ok).length
console.log(`\n${prov.length - daliga} av ${prov.length} steg fungerade. ${fel.length ? `Konsolen:\n${[...new Set(fel)].join('\n')}` : 'Inga fel eller varningar i konsolen.'}`)
process.exit(daliga || fel.length ? 1 : 0)
