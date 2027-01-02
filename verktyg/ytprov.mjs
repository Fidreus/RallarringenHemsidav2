// Provar gränssnittet i fjorton skärmstorlekar med en enfärgad bild i stället för 3D-världen. Klart på några minuter.
// node verktyg/ytprov.mjs [mapp för bilder] [rutor|meny|gomd|kant|krig|nyar|tolv|datum|stort|start|hus|blink]     Standard: .foto/yta och allt. Flera delar skrivs med komma emellan. Delarna kan köras samtidigt i var sin mapp.
// Letar efter rutor som krockar, text som kapas, saker utanför skärmen och knappar som är för små för ett finger,
// och kontrollerar att tangentbord, pilar och skärmläsartext gör det de säger.
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { taLas } from './las.mjs'
import { pw } from './lasare.mjs'
import { finns, fram, gomMenyn, menyOppen, oppnaMeny, stangMeny, syns as synlig, valj, valjArstid } from './menyn.mjs'
const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const mapp = resolve(process.argv[2] ?? `${rot}/.foto/yta`), ut = `${mapp}/bygge`
const bara = process.argv[3]?.split(','), gor = (del) => !bara || bara.includes(del)
mkdirSync(mapp, { recursive: true })

/** Det av Varld som sidan använder, utan något att rita. */
const VARLD = `import { PerspectiveCamera, Scene } from 'three/webgpu'
import { tabla } from './nyar/tabla'
window.__tabla = tabla
export const harWebGL2 = () => true
export class Varld {
  scen = new Scene(); kamera = new PerspectiveCamera(45, 1, 0.1, 600); duk = document.createElement('canvas'); takt = 60; fel = []; u = null
  info = { trianglar: 0, anrop: 0, texturer: 0, program: 0, fel: [] }
  liv = { tomte: null, lopp() {}, foljbara: [['sigge', 'Sigge', 'Sigge har satt sig mitt på vägen'], ['vegas', 'Vegas', 'Vegas kollar läget på 64:an'], ['katt12', 'Katten på 12', 'Sitter i fönstret'], ['skottare', 'Skottaren på 7', 'Skottar taket'], ['lastare', 'Johnny i hjullastaren', 'Johnny tar kaffepaus på 64'], ['nisse', 'En nisse', 'Kikar in genom ett fönster'], ['v70', 'V70:n på 62', 'På väg hem'], ['ladcykel', 'Lådcykeln', 'Rullar hem'], ['hare', 'En hare', 'Haren tvättar öronen'], ['radjur', 'Ett rådjur', 'Rådjuret tittar upp och lyssnar'], ['firare', 'Grannarna på gräset', 'Skålar'], ['himlen', 'Fyrverkerierna', 'Lyser upp himlen']].map(([id, namn, gor], i) => ({ id, namn, plats: { x: -43 - i * 0.6, y: 0.2, z: i * 10 - 30, yaw: 0 }, hojd: 0.6, finns: () => true, gor: () => gor, intresse: () => 0.5 })) }
  static async skapa(val) {
    const v = new Varld(); v.val = val; v.lage = val.lage; v.nyar = !!val.nyar; v.vinter = !!val.vinter; v.kvalitet = val.kvalitet; window.__varld = v
    v.duk.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;background:' + (val.lage === 'jul' ? '#1c2a40' : '#7f8f6c')
    val.behallare.append(v.duk); val.stallKamera(v.kamera)
    return v
  }
  sattUpplevelse(u) { this.u?.stoppa(); this.u = u; this.form(); u.starta(this) }
  form() { this.kamera.aspect = this.duk.clientWidth / this.duk.clientHeight; this.kamera.updateProjectionMatrix() }
  start() { this.gar = true; if (this.slinga) return; this.slinga = true; let f = performance.now(); const g = (t) => { const dt = Math.max(0, Math.min(0.1, (t - f) / 1000)); f = t; requestAnimationFrame(g); if (!this.gar) return; this.form(); if (this.nyar && !window.__vila) tabla.stega(dt); this.u?.uppdatera(dt, t / 1000); this.kamera.updateMatrixWorld() }; requestAnimationFrame(g) }
  stopp() { this.gar = false }
  async sattLage(l, nyar, vinter) { this.lage = l; this.nyar = !!nyar; this.vinter = !!vinter }
  async sattKvalitet(k) { this.kvalitet = k }
  async overtona(gor) { gor() }
  async varm() {}
  kasta() { this.duk.remove() }
}`
const slapp = await taLas() // samma kö som de andra verktygen. Bygger först när det är dess tur, så att det är den senaste koden som provas
await build({
  root: rot, logLevel: 'error', build: { outDir: ut, emptyOutDir: true, minify: false },
  plugins: [{ name: 'latsasvarld', enforce: 'pre', resolveId: (s) => (/varld\/varld$/.test(s) ? `${rot}/src/varld/latsasvarld.js` : null), load: (id) => (id.endsWith('/latsasvarld.js') ? VARLD : null) }]
})

const SLAG = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', json: 'application/json' }
const las = await pw.chromium.launch(), fel = []
let prov = 0
const ok = (villkor, text) => { prov++; if (!villkor) { fel.push(text); console.log('FEL', text) } }
/** `sakert` = så mycket av skärmen som kamerahålet, rundningen och hemstrecket tar: { top, right, bottom, left }. */
async function oppna({ vag = '', dag, spion, ram, trog, sakert, ...o }) {
  const s = await (await las.newContext({ locale: 'sv-SE', ...o })).newPage()
  if (dag) await s.clock.setSystemTime(new Date(dag))
  if (spion) await s.addInitScript(spion)
  if (sakert) await (await s.context().newCDPSession(s)).send('Emulation.setSafeAreaInsetsOverride', { insets: sakert })
  s.setDefaultTimeout(8000)
  s.on('pageerror', (e) => ok(false, `kod: ${e.message}`))
  await s.route('**/*', async (r) => {
    const p = new URL(r.request().url()).pathname, f = /^\/\d{0,3}$/.test(p) ? '/index.html' : p // husnumren visar sidan, som på servern
    if (ram && p === '/ram') return r.fulfill({ contentType: 'text/html', body: `<!doctype html><style>iframe { position: fixed; inset: 0; width: 100%; height: 100%; border: 0 }</style><iframe sandbox="allow-scripts" src="/"></iframe>` })
    if (trog && f.endsWith('.woff2')) await new Promise((r) => setTimeout(r, trog))
    try { return r.fulfill({ contentType: SLAG[f.split('.').pop()] ?? 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: readFileSync(ut + f) }) } catch { return r.fulfill({ status: 404 }) }
  })
  await s.goto('http://prov.local/' + (ram ? 'ram' : vag))
  if (ram) { const f = s.frameLocator('iframe'); await f.locator('.vantan[data-klar]').waitFor({ state: 'attached' }); return s }
  await s.waitForSelector('.vantan[data-klar]', { state: 'attached' })
  await s.evaluate(() => document.fonts.ready)
  await s.waitForTimeout(1200)
  return s
}
const matt = (s) => s.evaluate(() => {
  const r = (e) => { const b = e?.checkVisibility({ visibilityProperty: true, opacityProperty: e.matches('.menyknapp') }) ? e.getBoundingClientRect() : null; return b && b.width ? [b.left, b.top, b.right, b.bottom] : null }
  // Grupperna kan stå både i raden och i menyn: den första som syns gäller
  const rutor = Object.fromEntries(['.bild', '.rad', '.guide', '.guide-knapp', '.kors', '.bygger', '.karta', '.foljlista', '.festen', '.nyklocka', '.vaxel', '.vyer', '.gor', '.verktyg', 'h1', '.menyknapp', '.spelfel', '.himlaskrift'].map((q) => [q, [...document.querySelectorAll(q)].map(r).find(Boolean) ?? null]))
  const iRaden = [...document.querySelectorAll('.rad h1, .rad .vaxel, .rad button, .rad .kvalitet')].filter((e) => !e.closest('.meny, .spelval')).map(r).filter(Boolean)
  const text = (e) => (e.ariaLabel || e.textContent).trim().slice(0, 24)
  return {
    rutor,
    // En rad: allt i den har någon höjd gemensam
    rader: !iRaden.length || Math.max(...iRaden.map((b) => b[1])) < Math.min(...iRaden.map((b) => b[3])),
    // En enda spelknapp, "Spel", och ingen per spel. Den får bara ge plats åt det som pågår
    perSpel: document.querySelectorAll('.rad [data-id]').length,
    spel: [...document.querySelectorAll('.rad .spelaknapp')].filter((e) => r(e)).map(text).join(),
    upptagen: !!document.querySelector('.ram[data-spel], .ram[data-gomd=stangd], .kors, .tolv[data-pa]') || !!document.querySelector('.ram[data-ui=nej], .ram[data-foto]'),
    foljer: !!document.querySelector('.menyknapp')?.checkVisibility() && [...document.querySelectorAll('.rad button')].some((e) => !e.closest('.meny') && r(e) && /Följer/.test(e.textContent)),
    // Årstiderna har en osynlig kant runt om att trycka på
    sma: [...document.querySelectorAll('.rad button, .rad select, .meny button, .meny select, .spelval button, .hjalp button, .foljlista button, .karta .knapp')].filter((e) => { const b = r(e); return b && b[3] - b[1] < 43.5 }).map(text),
    kapat: [...document.querySelectorAll('.rad button, .meny button, .guide li span, .guide h2')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(text),
    ute: [...document.querySelectorAll('.rad *, .meny *, .spelval *, .hjalp *, .nyklocka')].filter((e) => !e.closest('.vyer') || e.matches('.vyer')).filter((e) => { const b = r(e); return b && (b[2] > innerWidth + 1 || b[0] < -1 || b[3] > innerHeight + 1 || b[1] < -1) }).map(text)
  }
})
const krockar = (a, b) => a && b && Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1
async function granska(s, namn, langt) {
  const m = await matt(s), q = m.rutor, gomd = (await s.locator('.ram[data-gomd=stangd]:not([data-spel])').count()) > 0
  ok(!(await s.locator('.ram[data-trang]').count()), `${namn}: raden får inte plats med vanlig text`)
  for (const [a, b] of [['.guide', '.kors'], ['.guide-knapp', '.kors'], ['.guide', '.bygger'], ['.guide-knapp', '.bygger'], ['.kors', '.bygger'], ['.guide', '.rad'], ['.kors', '.rad'], ['.foljlista', '.guide'], ['.foljlista', '.guide-knapp'], ['.foljlista', '.rad'], ['.guide-knapp', '.rad'],
    ['.nyklocka', '.guide'], ['.nyklocka', '.guide-knapp'], ['.nyklocka', '.kors'], ['.nyklocka', '.festen'], ['.nyklocka', '.bygger'], ['.nyklocka', '.foljlista'], ['.festen', '.guide'], ['.festen', '.guide-knapp'], ['.festen', '.kors'], ['.festen', '.foljlista'],
    ...['.guide', '.guide-knapp', '.kors', '.foljlista', '.karta', '.nyklocka', '.bygger', '.spelfel', '.himlaskrift'].map((a) => ['.menyknapp', a]),
    ...['h1', '.vaxel', '.festen', '.gor', '.vyer', '.verktyg'].flatMap((a, i, l) => l.slice(i + 1).map((b) => [a, b]))]) ok(!krockar(q[a], q[b]), `${namn}: ${a} ligger på ${b}`)
  { const { width: b, height: h } = s.viewportSize(), rad = q['.rad'], hojd = rad && rad[3] - rad[1]
    ok(m.rader, `${namn}: raden är mer än en rad`)
    ok(!m.foljer, `${namn}: raden säger vem kameran följer`)
    ok(!m.perSpel && (m.upptagen || m.spel === 'Spel'), `${namn}: raden ska ha en enda knapp Spel, och har ${m.perSpel} spelknappar och "${m.spel}"`)
    if (rad && (b <= 720 || h <= 480)) ok(hojd <= (h <= 480 ? 48.5 : 56.5), `${namn}: raden är ${hojd} px hög`) // provets skärmar har ingen kant att lägga till
    if (rad && b === 1920) ok(hojd <= 66.5, `${namn}: raden är ${hojd} px hög, högre än förut`)
    if (gomd) {
      const k = q['.menyknapp'], helt = q['.karta'] && (b <= 720 || h <= 480) // kartan på telefon täcker hela bilden och har sin egen Stäng
      ok(q['.bild'].join() === [0, 0, b, h].join() && !rad && !q.h1, `${namn}: bilden får inte hela skärmen (${q['.bild']}), eller så syns raden`)
      ok(helt ? !k : k && k[2] - k[0] >= 44 && k[3] - k[1] >= 44 && b - k[2] >= 8 && b - k[2] <= 20 && h - k[3] >= 8 && h - k[3] <= 20, `${namn}: knappen i hörnet är ${k}`)
    }
    if (b <= 720 && h > b) ok(q['.bild'][3] - q['.bild'][1] >= h * 0.85, `${namn}: bilden får bara ${Math.round(((q['.bild'][3] - q['.bild'][1]) / h) * 100)} % av höjden`) }
  for (const [vad, l] of Object.entries({ 'för låg': m.sma, kapad: langt ? [] : m.kapat, 'utanför skärmen': m.ute })) ok(!l.length, `${namn}: ${vad}: ${l.join(', ')}`)
  await s.screenshot({ path: `${mapp}/${namn.replaceAll(' ', '-')}.png` })
}
const laget = (s) => s.evaluate(() => ({ lage: document.documentElement.dataset.lage, gar: !!document.querySelector('.kors'), x: window.__varld.kamera.position.x, y: window.__varld.kamera.position.y, z: window.__varld.kamera.position.z, sagt: document.querySelector('[aria-live], [role=status]')?.textContent ?? '' }))
/** När kameran följer någon står det ingenting i bilden, och ingen mening om vad som händer någonstans på sidan. */
const utanText = async (s, n) => {
  const t = await s.evaluate(() => [
    ...[...document.querySelectorAll('.bild *, .ram[data-gomd=stangd] .rad *')].filter((e) => !e.closest('.nyklocka') && e.getBoundingClientRect().width > 1 && [...e.childNodes].some((c) => c.nodeType === 3 && c.data.trim()) && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((e) => e.textContent),
    ...window.__varld.liv.foljbara.map((f) => f.gor?.()).filter((m) => m && document.body.textContent.includes(m))
  ])
  ok(!t.length, `${n}: text när kameran följer: ${t.join(' | ')}`)
}
/** Öppnar menyn, letar efter det som kapas, krockar, inte går att nå eller är för lågt, ser att allt finns på ett ställe, och stänger den igen. */
async function granskaMeny(s, namn, finger) {
  const { width: b, height: h } = s.viewportSize(), o = { finger }, knapp = s.locator('.menyknapp')
  if (!(await knapp.isVisible())) return ok(false, `${namn}: menyknappen saknas`)
  const rad = await s.locator('.rad').boundingBox(), fore = await knapp.boundingBox()
  await oppnaMeny(s, o); await s.waitForTimeout(450)
  const efter = await knapp.boundingBox(), radE = await s.locator('.rad').boundingBox()
  // Är menyn gömd växer knappen åt vänster, men är kvar i hörnet
  const gomd = (await s.locator('.ram[data-gomd]').count()) > 0
  ok(Math.abs(fore.x + fore.width - efter.x - efter.width) < 1 && Math.abs(fore.y - efter.y) < 1 && (gomd ? fore.width <= efter.width : Math.abs(fore.width - efter.width) < 1) && Math.abs(rad.height - radE.height) < 1, `${namn}: Stäng flyttar knappen eller raden`)
  ok((await knapp.getAttribute('aria-controls')) === (await s.locator('.meny').getAttribute('id')) && (await s.getByRole('button', { name: 'Stäng menyn', exact: true }).count()) === 1, `${namn}: menyknappen säger inte vad den gör`)
  ok((await s.getByRole('dialog', { name: 'Meny', exact: true }).count()) === 1 && !(await s.locator('.karta, .foljlista').count()) && !(await s.locator('.spelval').isVisible()), `${namn}: menyn ligger inte ensam`)
  await s.screenshot({ path: `${mapp}/${namn.replaceAll(' ', '-')}-meny.png` })
  const ut = await s.evaluate(() => {
    const ruta = document.querySelector('.meny'), ut = [], syns = (e) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 1
    const namn = (e) => (e.ariaLabel || e.textContent).trim().slice(0, 24)
    const l = [...ruta.querySelectorAll('button, select, .vaxel label, .hogtider label, h2, h3, legend')].filter(syns), r = l.map((e) => e.getBoundingClientRect())
    l.forEach((e, i) => {
      if (r[i].left < -1 || r[i].right > innerWidth + 1) ut.push(`utanför: ${namn(e)}`)
      if (e.matches('button') && e.scrollWidth > e.clientWidth + 1) ut.push(`kapad: ${namn(e)}`)
      // Årstiderna har en osynlig kant runt om att trycka på
      if (e.matches('button, select') && r[i].height < 43.5) ut.push(`för låg: ${namn(e)}`)
      l.slice(i + 1).forEach((f, j) => { const a = r[i], c = r[i + 1 + j]; if (!e.contains(f) && !f.contains(e) && Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 1) ut.push(`krock: ${namn(e)} / ${namn(f)}`) })
    })
    const rullar = [ruta, ...ruta.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY))
    if (innerHeight <= 480 && innerWidth > innerHeight && rullar.length) ut.push('rullar på tvären')
    if (rullar.length && ruta.getBoundingClientRect().top - document.querySelector('.bild').getBoundingClientRect().top > 25) ut.push('rullar fast det finns plats')
    for (const e of l.filter((e) => e.matches('button, select, label'))) {
      e.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      const a = e.getBoundingClientRect(), t = document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2)
      if (a.top < -1 || a.bottom > innerHeight + 1 || !t || !(e.contains(t) || t.contains(e))) ut.push(`går inte att nå: ${namn(e)}`)
    }
    rullar.forEach((e) => { e.scrollTop = 0 })
    return [...new Set(ut)]
  })
  ok(!ut.length, `${namn} menyn: ${ut.join(', ')}`)
  const m = await s.locator('.meny').boundingBox()
  if (b <= 720 || h <= 480) {
    ok(m.width >= b - 40 && m.y + m.height <= radE.y + 2 && m.y + m.height >= radE.y - 24, `${namn}: arket ligger inte direkt ovanför raden i full bredd (${JSON.stringify(m)})`)
    const bild = await s.locator('.bild').boundingBox()
    ok(m.y - bild.y > (h > b ? 23 : 15), `${namn}: gatan syns inte ovanför arket, som börjar på ${Math.round(m.y)}`)
  } else ok(m.width > 300 && m.width < 470 && m.x + m.width > b - 70 && m.y + m.height <= efter.y + 2, `${namn}: rutan ligger inte ovanför knappen till höger (${JSON.stringify(m)})`)
  // Varje knapp på precis ett ställe. Spelen har en egen del i menyn på telefonen, och på större skärmar räcker knappen Spel
  const vyer = (await s.locator('.vyer button').allTextContents()).map((t) => new RegExp(`^${t}$`))
  for (const n of [...vyer, /^(Gå på gatan|Sluta gå)$/, /^(Hitta ditt hus|Hus nr \d+)$/, /^Om sidan$/, /^(Göm menyn|Visa menyn alltid)$/, /^(Avsluta h|H)elskärm$/, ...((await s.locator('.festen').count()) ? [/^(Avbryt tolvslaget|Tolvslaget)$/, /^Ljud från fyrverkerierna$/] : [])]) {
    const antal = await s.getByRole('button', { name: n }).count()
    ok(antal === 1, `${namn}: ${n} syns på ${antal} ställen`)
  }
  for (const n of [/^Kör gokart$/, /^(Snöbollskrig|Vattenkrig)$/]) {
    const antal = await s.getByRole('button', { name: n }).count()
    ok(antal === 1 || (!antal && (b > 720 && h > 480) && (await s.locator('.spelaknapp').isVisible())), `${namn}: ${n} syns på ${antal} ställen`)
  }
  if (b <= 720 || h <= 480) ok((await s.locator('.meny h2:visible').allTextContents())[0] === 'Spel', `${namn}: Spel står inte överst i menyn`)
  ok((await s.locator('.vaxel:visible').count()) === 1 && (await s.getByRole('combobox').count()) === 1, `${namn}: årstiden eller bildkvaliteten finns inte på ett ställe`)
  ok((await s.locator('.meny .hogtider label:visible').allTextContents()).join() === 'Jul,Nyår' && (await s.getByRole('radiogroup', { name: 'Högtider' }).count()) === 1 && (await s.getByRole('radiogroup', { name: 'Årstid' }).count()) === 1, `${namn}: Årstid eller Högtider saknas`)
  // Samma name i raden och i menyn skulle släcka radioknapparna för varandra
  ok(await s.evaluate(() => { const av = (q) => [...document.querySelectorAll(`${q} input`)].map((i) => i.name); const meny = av('.meny .hogtider'); return !av('.rad .vaxel').some((n) => meny.includes(n)) }), `${namn}: raden och menyn delar name`)
  await stangMeny(s, o); await s.waitForTimeout(350)
}
/** Det markerade i växeln i raden och i menyns två grupper, och vad växeln har. */
const grupper = (s) => s.evaluate(() => {
  const vald = (q) => document.querySelector(`${q} input:checked`)?.value ?? '', namn = (q) => [...document.querySelectorAll(`${q} label`)].map((l) => l.textContent).join()
  return { rad: namn('.rad .vaxel'), radVald: vald('.rad .vaxel'), arstid: vald('.meny .vaxel'), hogtid: vald('.meny .hogtider'), hogtider: namn('.meny .hogtider'), nyar: 'nyar' in document.documentElement.dataset }
})
const fokus = (s) => s.evaluate(() => document.activeElement?.ariaLabel || document.activeElement?.textContent.trim().slice(0, 20))
/** Väntar på det som står över himlen på nyår. */
const visar = (s, vad, sek = 20) => s.waitForFunction((v) => new RegExp(v).test(document.querySelector('.himlaskrift:not([hidden])')?.dataset.visar ?? ''), vad, { timeout: sek * 1000 }).then(() => true, () => false)

const SKARMAR_BREDA = [[2560, 1440, 0], [1920, 1080, 0]]
if (gor('meny')) for (const [w, h, finger] of [[390, 844, 1], [1280, 720, 0], ...SKARMAR_BREDA]) {
  const o = { finger }, telefon = w <= 720, n = `högtider ${w}x${h}`, storlek = { viewport: { width: w, height: h }, hasTouch: !!finger, isMobile: !!finger }
  const s = await oppna({ dag: '2027-07-01T15:00', ...storlek }), ar = (g) => JSON.stringify(g)
  let g = await grupper(s)
  ok(g.hogtider === 'Jul,Nyår' && !g.hogtid && !g.nyar && (telefon ? g.arstid === 'dag' : g.rad === 'Sommar,Vinter' && g.radVald === 'dag'), `${n} i juli: ${ar(g)}`)
  await oppnaMeny(s, o); await s.locator('.meny .hogtider label', { hasText: 'Nyår' })[finger ? 'tap' : 'click'](); await s.locator('.meny').waitFor({ state: 'hidden' }); await s.waitForSelector('.festen', { state: 'attached' }); await s.waitForTimeout(400)
  g = await grupper(s)
  ok(g.nyar && g.hogtid === 'nyar' && (telefon ? !g.arstid : g.rad === 'Sommar,Vinter,Nyår' && g.radVald === 'nyar'), `${n}, Nyår valt i juli: ${ar(g)}`)
  await valjArstid(s, 'Sommar', o); await s.waitForTimeout(500)
  g = await grupper(s)
  ok(!g.nyar && !g.hogtid && (telefon ? g.arstid === 'dag' : g.rad === 'Sommar,Vinter'), `${n}, tillbaka till Sommar: ${ar(g)}`)
  await s.context().close()
  const j = await oppna({ dag: '2026-12-24T15:00', ...storlek })
  g = await grupper(j)
  ok(g.hogtid === 'jul' && !g.arstid && (telefon || (g.rad === 'Sommar,Vinter,Jul' && g.radVald === 'jul')), `${n} på julafton: ${ar(g)}`)
  await granskaMeny(j, `${n} julafton`, finger)
  await j.context().close()
}

const SKARMAR = [[1920, 1080, 0], [1440, 900, 0], [1280, 720, 0], [1024, 768, 0], [1133, 744, 0], [768, 1024, 1], [844, 390, 1], [667, 375, 1], [640, 360, 1], [390, 844, 1], [390, 664, 1], [360, 740, 1], [360, 640, 1], [320, 568, 1]]
if (gor('rutor') || gor('nyar')) for (const [w, h, finger, vag, namn] of [...(gor('rutor') ? SKARMAR.map((m) => [...m, '', '']) : []), ...(gor('nyar') ? [[2560, 1440, 0], [2241, 1200, 0], [1251, 800, 0], [1250, 800, 0], [960, 540, 0], [931, 700, 0], [930, 700, 0], [721, 900, 1], ...SKARMAR].map((m) => [...m, '?lage=nyar&klocka=2026-12-31T23:10:00', ' nyår']) : [])]) {
  const s = await oppna({ vag, viewport: { width: w, height: h }, hasTouch: !!finger, isMobile: !!finger }), n = `${w}x${h}${namn}`, tryck = (namn) => s.getByRole('button', { name: namn })[finger ? 'tap' : 'click']()
  await tryck('Så styr du'); await s.waitForTimeout(100) // under julen öppnas guiden inte av sig själv
  await granska(s, `${n} titta`)
  await granskaMeny(s, `${n} titta`, finger)
  if (namn) {
    const k = await s.locator('.nyklocka').textContent(), v = await s.locator('.vaxel label').allTextContents()
    ok(/^Tolvslaget om(49|50):\d\d$/.test(k), `${n}: klockan visar ${k}`)
    const telefon = w <= 720 || h <= 480, hog = await s.locator('.hogtider label').allTextContents()
    ok(v.join() === (telefon ? 'Sommar,Vinter' : 'Sommar,Vinter,Jul,Nyår') && hog.join() === 'Jul,Nyår', `${n}: växeln har ${v}, högtiderna ${hog}`)
    ok((await s.locator('.festen button').count()) === 2 && (await s.locator('[aria-label="Ljud från fyrverkerierna"]').getAttribute('aria-pressed')) === 'false', `${n}: knapparna för nyår`)
  }
  if (finger) {
    // Guiden täcker en stor del av bilden: fingret ska gå igenom den när man drar, men ett tryck på den flyttar ingenting
    const g = await s.locator('.guide').boundingBox(), x = g.x + g.width / 2, y = g.y + g.height * 0.7, k = await s.context().newCDPSession(s), rikt = () => s.evaluate(() => window.__varld.kamera.quaternion.toArray())
    const peka = (type, p) => k.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p, y }] : [] }), a = await rikt()
    await peka('touchStart', x); for (let i = 1; i <= 8; i++) { await peka('touchMove', x + i * 10); await s.waitForTimeout(16) } await peka('touchEnd'); await s.waitForTimeout(250)
    const b = await rikt(), gar = async () => (await s.locator('.gor button', { hasText: 'Sluta gå' }).count()) > 0
    ok(Math.abs(a.reduce((q, v, i) => q + v * b[i], 0)) < 0.99995, `${n}: det går inte att dra i bilden genom guiden`)
    await s.touchscreen.tap(x, y); await s.waitForTimeout(250)
    ok(!(await gar()) && (await s.locator('.guide').isVisible()), `${n}: ett tryck på guiden flyttar kameran`)
  }
  await valj(s, 'Gå på gatan', { finger }); await s.waitForTimeout(400)
  await granska(s, `${n} går`)
  if (w <= 720 || h <= 480) ok((await s.getByRole('button', { name: 'Sluta gå', exact: true }).isVisible()) && !(await s.locator('.spelaknapp').isVisible()), `${n}: Sluta gå står inte i stället för Spel medan man går`)
  await tryck('Stäng guiden'); await s.waitForTimeout(100)
  await granska(s, `${n} stängd`)
  // Förloppet "Anpassar bilden" kommer upp medan kvaliteten byts
  await s.evaluate(() => { const p = document.createElement('p'); p.className = 'bygger'; p.innerHTML = '<span>Anpassar bilden till din dator</span><span>45 %</span>'; document.querySelector('.bild').append(p) })
  await granska(s, `${n} bygger`)
  await s.evaluate(() => document.querySelector('.bild > p.bygger:last-child')?.remove())
  if (await s.locator('.gor button', { hasText: 'Sluta gå' }).count()) await valj(s, 'Sluta gå', { finger })
  await valj(s, 'Livet på gatan', { finger }); await s.waitForTimeout(1500)
  await utanText(s, `${n}: Livet på gatan`)
  await granska(s, `${n} livet`)
  await valj(s, 'Följ någon', { finger }); await s.waitForTimeout(300)
  await granska(s, `${n} lista`)
  await tryck('Vegas'); await s.waitForTimeout(300)
  // Står vyerna i raden säger knappen bara att kameran följer någon, i menyn säger den vem
  const foljer = (await s.locator('.meny .vyer').count()) ? 'Följer Vegas' : 'Följ någon'
  ok((await s.locator('.vyer [data-pa]').textContent()) === foljer && !(await s.locator('.foljlista').count()), `${n}: följer inte Vegas`)
  await utanText(s, `${n}: Följ Vegas`)
  // Det längsta namnet: knappen får kortas av, men inget får hamna utanför eller på något annat
  await valj(s, foljer, { finger })
  ok((await s.locator('.foljlista button[aria-pressed=true] b').textContent()) === 'Vegas', `${n}: Vegas är inte markerad i listan`)
  await tryck('Johnny i hjullastaren'); await s.waitForTimeout(300)
  await granska(s, `${n} långt namn`, true)
  await s.context().close()
}
if (gor('rutor')) {
  const s = await oppna({ viewport: { width: 1280, height: 720 } })
  await s.getByRole('button', { name: 'Så styr du' }).click()
  await s.getByRole('button', { name: 'Stäng guiden' }).focus(); await s.keyboard.press('Enter'); await s.waitForTimeout(80)
  ok((await fokus(s)) === 'Så styr du', 'fokus försvinner när guiden stängs')
  await s.keyboard.press('Enter'); await s.waitForTimeout(80)
  ok((await fokus(s)) === 'Stäng guiden', 'fokus försvinner när guiden öppnas')
  await valjArstid(s, 'Jul'); await s.waitForTimeout(150)
  await s.keyboard.press('ArrowUp'); await s.waitForTimeout(250)
  const a = await laget(s)
  ok(a.lage === 'jul' && a.gar, `pil upp efter ett klick på Jul: ${JSON.stringify(a)}`)
  await s.waitForTimeout(5000); await s.mouse.click(640, 80); await s.keyboard.press('Escape'); await s.waitForTimeout(200)
  ok(!(await laget(s)).gar, 'Esc slutar inte gå')
  await s.context().close()
}
if (gor('rutor')) {
  const s = await oppna({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await valj(s, 'Gå på gatan', { finger: true }); await s.waitForTimeout(5500)
  const a = await laget(s), k = await s.locator('.kors [data-k=fram]').boundingBox()
  await s.touchscreen.tap(k.x + 30, k.y + 30); await s.waitForTimeout(1200)
  const b = await laget(s), l = Math.hypot(a.x - b.x, a.z - b.z)
  ok(l > 0.5 && l < 1.5, `ett kort tryck på pilen går ${l.toFixed(2)} m`)
  await s.context().close()
}
// Menyn och Spel-rutan: öppna och stänga, vad som stänger dem, fokus, och att bara en sak i taget är öppen
if (gor('meny')) for (const [w, h, finger] of [[390, 844, 1], [844, 390, 1], [320, 568, 1], [900, 700, 0], [1280, 720, 0]]) {
  const s = await oppna({ vag: '?lage=nyar&vy=hela&klocka=2026-12-30T21:00:00', viewport: { width: w, height: h }, hasTouch: !!finger, isMobile: !!finger }), n = `meny ${w}x${h}`, o = { finger }, telefon = w <= 720 || h <= 480
  const tryck = (l) => l[finger ? 'tap' : 'click'](), knapp = s.locator('.menyknapp'), meny = s.locator('.meny'), spel = s.locator('.spelaknapp'), ruta = s.locator('.spelval')
  const k = (namn) => s.getByRole('button', { name: namn, exact: true }), stangd = async () => (await meny.waitFor({ state: 'hidden', timeout: 3000 }).then(() => true, () => false)) && (await knapp.getAttribute('aria-expanded')) === 'false'
  const vy = () => s.evaluate(() => document.querySelector('.vyer [aria-pressed=true]')?.textContent)
  ok((await meny.count()) === 1 && !(await meny.isVisible()) && (await meny.evaluate((e) => !!e.closest('[inert]'))) && (await vy()) === 'Hela gatan', `${n}: den stängda menyn ska finnas, vara gömd och inert`)
  ok((await knapp.getAttribute('aria-expanded')) === 'false' && (await k('Meny').count()) === 1, `${n}: menyknappen`)
  await s.evaluate(() => { window.__varld.sattUpplevelse = () => {} })
  // Stänga: knappen, Esc, bakåtknappen och ett tryck på bilden ovanför
  await oppnaMeny(s, o); await tryck(knapp); ok(await stangd(), `${n}: knappen stänger inte`)
  await oppnaMeny(s, o); await s.keyboard.press('Escape'); ok(await stangd(), `${n}: Esc stänger inte`)
  const adressen = s.url()
  await oppnaMeny(s, o); await s.waitForTimeout(200); await s.goBack(); ok((await stangd()) && s.url() === adressen, `${n}: bakåtknappen stänger inte menyn`)
  await oppnaMeny(s, o); await s.waitForTimeout(450)
  { const m = await meny.boundingBox(), y = telefon ? Math.max(4, m.y / 2) : h / 3
    await (finger ? s.touchscreen.tap(30, y) : s.mouse.click(30, y)); ok(await stangd(), `${n}: ett tryck på bilden stänger inte`) }
  // Tangentbordet: fokus in i menyn och tillbaka till knappen
  await knapp.focus(); await s.keyboard.press('Enter'); await meny.waitFor(); await s.waitForTimeout(300)
  ok(await s.evaluate(() => { const a = document.activeElement, m = document.querySelector('.meny'); return m.contains(a) && (a.matches('[aria-pressed=true], input:checked') || a === m.querySelector('button, input, select')) }), `${n}: fokus går inte till den valda eller första knappen, utan till ${await fokus(s)}`)
  await s.keyboard.press('Escape'); ok((await stangd()) && (await s.evaluate(() => !!document.activeElement?.matches('.menyknapp'))), `${n}: fokus kommer inte tillbaka till menyknappen`)
  // Efter ett klick är fokus kvar på menyknappen. Pilen ska ändå inte gå ut på gatan bakom den öppna menyn
  await oppnaMeny(s, o); await s.keyboard.press('ArrowDown'); await s.waitForTimeout(300)
  ok((await menyOppen(s)) && !(await s.locator('.gor button', { hasText: 'Sluta gå' }).count()), `${n}: pil ner går på gatan fast menyn är öppen`)
  await stangMeny(s, o)
  // Pil mellan årstiderna och mellan högtiderna stänger inte
  const valt = () => s.evaluate(() => [...document.querySelectorAll('.meny :is(.vaxel, .hogtider) input:checked')].map((i) => i.value).join())
  const pil = async (fran, tangent, vantat) => {
    await s.locator(fran).focus(); await s.keyboard.press(tangent); await s.waitForTimeout(400)
    ok((await menyOppen(s)) && (await valt()) === vantat, `${n}: ${tangent} i menyn ger ${await valt()} i stället för ${vantat}, öppen ${await menyOppen(s)}`)
  }
  await knapp.focus(); await s.keyboard.press('Enter'); await meny.waitFor()
  await pil('.meny .hogtider input[value=nyar]', 'ArrowLeft', 'jul')
  await pil('.meny .hogtider input[value=jul]', 'ArrowRight', 'nyar')
  if (telefon) {
    await s.locator('.meny .vaxel input[value=dag]').focus(); await s.keyboard.press('Space'); await s.waitForTimeout(400)
    ok((await menyOppen(s)) && (await valt()) === 'dag', `${n}: mellanslag på Sommar ger ${await valt()}`)
    await pil('.meny .vaxel input[value=dag]', 'ArrowRight', 'vinter')
  }
  await stangMeny(s, o)
  // Tillbaka till nyår för det som följer
  await valjArstid(s, 'Nyår', o); await s.waitForTimeout(400)
  if (await menyOppen(s)) await stangMeny(s, o)
  // Det som stänger menyn. Det som ligger i raden på den här skärmen hoppas över
  const iMenyn = async (namn) => { if (await synlig(s, k(namn))) return false; await oppnaMeny(s, o); await tryck(k(namn)); ok(await stangd(), `${n}: ${namn} stänger inte menyn`); return true }
  for (const namn of ['Längs gatan', 'Över taken', 'Livet på gatan']) if (await iMenyn(namn)) ok((await vy()) === namn, `${n}: ${namn} valdes inte`)
  if (await iMenyn('Hitta ditt hus')) {
    await s.locator('.karta').waitFor()
    await oppnaMeny(s, o); ok(!(await s.locator('.karta').count()), `${n}: kartan och menyn är öppna samtidigt`)
    await stangMeny(s, o)
  }
  if (await iMenyn('Följ någon')) {
    await s.locator('.foljlista').waitFor()
    await oppnaMeny(s, o); ok(!(await s.locator('.foljlista').count()), `${n}: listan och menyn är öppna samtidigt`)
    await stangMeny(s, o)
  }
  if (await iMenyn('Om sidan')) { await tryck(k('Stäng')); await s.locator('.om').waitFor({ state: 'detached' }) }
  if (await iMenyn('Gå på gatan')) { await s.waitForTimeout(300); await valj(s, 'Sluta gå', o) }
  if (await iMenyn('Tolvslaget')) { await s.waitForTimeout(600); await valj(s, 'Avbryt tolvslaget', o); await s.waitForTimeout(600) }
  if (await iMenyn('Helskärm')) { await s.waitForSelector('.ram[data-gomd=stangd]', { state: 'attached' }); await s.evaluate(() => document.exitFullscreen()); await s.waitForSelector('.ram:not([data-gomd])', { state: 'attached' }) }
  // Ljud och bildkvalitet lämnar den öppen
  if (!(await synlig(s, k('Ljud från fyrverkerierna')))) {
    await oppnaMeny(s, o); await tryck(k('Ljud från fyrverkerierna')); await s.waitForTimeout(300); ok(await menyOppen(s), `${n}: ljudet stänger menyn`)
  }
  if (!(await synlig(s, s.getByRole('combobox')))) {
    await oppnaMeny(s, o); await s.getByRole('combobox').selectOption('lag'); await s.waitForTimeout(300); ok(await menyOppen(s), `${n}: bildkvaliteten stänger menyn`)
  }
  await stangMeny(s, o)
  // En årstid eller högtid med finger eller mus stänger den, och bara den ena gruppen är markerad
  for (const [grupp, namn, vantat] of [['.hogtider', 'Jul', 'jul'], ...(telefon ? [['.vaxel', 'Sommar', 'dag']] : []), ['.hogtider', 'Nyår', 'nyar']]) {
    await oppnaMeny(s, o); await tryck(s.locator(`.meny ${grupp} label`, { hasText: namn })); ok(await stangd(), `${n}: ${namn} stänger inte menyn`)
    await s.waitForTimeout(300)
    const v = await valt()
    ok(v === vantat, `${n}: efter ${namn} är ${v} markerat i menyn`)
  }
  // Spel: rutan med alla spel, på alla skärmar
  ok((await spel.isVisible()) && (await k('Spel').count()) === 1, `${n}: Spel saknas i raden`)
  const oppnaSpel = async () => { await tryck(spel); await ruta.waitFor() }, borta = () => ruta.waitFor({ state: 'hidden', timeout: 3000 }).then(() => true, () => false)
  await oppnaSpel(); await s.waitForTimeout(400)
  const korten = await ruta.locator('button').filter({ hasText: /Kör gokart|Snöbollskrig/ }).allTextContents()
  ok((await s.getByRole('dialog', { name: 'Spel', exact: true }).count()) === 1 && (await spel.getAttribute('aria-expanded')) === 'true' && korten.length === 2, `${n}: rutan har inte två spel`)
  ok(korten.every((t) => t.replace(/Kör gokart|Snöbollskrig/, '').trim().length > 5), `${n}: spelen i rutan saknar sin rad om vad de är: ${korten.join(' | ')}`)
  ok(await ruta.evaluate((e) => [...e.querySelectorAll('button')].every((b) => { const r = b.getBoundingClientRect(); return r.height >= 43.5 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 && b.scrollWidth <= b.clientWidth + 1 })), `${n}: spelen i rutan är för låga, kapade eller utanför`)
  await s.screenshot({ path: `${mapp}/${n.replaceAll(' ', '-')}-spel.png` })
  await s.keyboard.press('Escape'); ok(await borta(), `${n}: Esc stänger inte Spel-rutan`)
  await oppnaSpel(); await s.waitForTimeout(200); await s.goBack(); ok((await borta()) && s.url().includes('klocka'), `${n}: bakåtknappen stänger inte Spel-rutan`)
  await oppnaSpel(); await tryck(knapp); ok((await borta()) && (await menyOppen(s)), `${n}: Spel-rutan och menyn är öppna samtidigt`)
  await stangMeny(s, o)
  // Kartan och listan ligger i menyn eller raden, och Spel-knappen stänger dem
  for (const [namn, det] of [['Hitta ditt hus', '.karta'], ['Följ någon', '.foljlista']]) {
    await valj(s, namn, o); await s.locator(det).waitFor()
    await oppnaSpel(); ok(!(await s.locator(det).count()), `${n}: ${det} och Spel-rutan är öppna samtidigt`)
    await s.keyboard.press('Escape'); await borta()
  }
  await oppnaSpel(); await tryck(ruta.getByRole('button', { name: /^Kör gokart/ })); await s.waitForSelector('.ram[data-spel]', { state: 'attached' })
  ok(await borta(), `${n}: Spel-rutan står kvar i spelet`)
  await s.waitForSelector('.ram[data-spel]', { state: 'attached' })
  ok(!(await knapp.isVisible()) && !(await spel.isVisible()) && !(await meny.isVisible()) && (await s.locator('.rad .vaxel').isVisible()), `${n}: i spelets meny finns bara namnet och årstiden`)
  const tillbaka = s.getByRole('button', { name: /^Tillbaka/ }) // på en smal skärm heter den bara Tillbaka
  await tillbaka.waitFor(); await s.waitForTimeout(400)
  await granska(s, `${n} spelets meny`, true)
  // Med tangentbordet: efter ett tryck med finger eller mus släpps fokus med flit (slapp)
  await tillbaka.press('Enter'); await s.waitForSelector('.ram:not([data-spel])', { state: 'attached' }); await s.waitForTimeout(500)
  ok(await stangd(), `${n}: menyn är öppen efter spelet`)
  ok((await fokus(s)) === 'Spel', `${n}: fokus efter spelet är på ${await fokus(s)} i stället för Spel`)
  await s.context().close()
}
// Gömd meny: bara en halvgenomskinlig knapp i hörnet. Den tar fram raden och menyn ovanpå bilden, och när menyn stängs göms båda igen
/** Hur tät knappen är, och hur väl strecken syns mot den när det är helt vitt eller helt svart bakom. */
const glaset = (s) => s.locator('.menyknapp').evaluate((e) => {
  const c = getComputedStyle(e), tal = (f) => { const t = f.match(/[\d.]+/g).map(Number); return f.startsWith('rgb') ? [...t.slice(0, 3).map((v) => v / 255), t[3] ?? 1] : [...t.slice(0, 3), t[3] ?? 1] }
  const b = tal(c.backgroundColor), ljus = (f) => f.slice(0, 3).reduce((n, v, i) => n + (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i], 0.05), s = ljus(tal(c.color))
  return { tat: b[3], kontrast: Math.min(...[0, 1].map((bak) => { const m = ljus(b.slice(0, 3).map((v) => v * b[3] + bak * (1 - b[3]))); return Math.max(m, s) / Math.min(m, s) })) }
})
// Alla storlekar på nyår, som har mest i menyn. Det som skiljer de andra årstiderna åt är färgerna, och där räcker en telefon och en dator
if (gor('gomd')) for (const lage of ['nyar', 'dag', 'jul']) for (const [w, h, finger] of [[390, 844, 1], [1280, 720, 0], ...(lage === 'nyar' ? [[844, 390, 1], [320, 568, 1], [900, 700, 0], ...SKARMAR_BREDA] : [])]) {
  const s = await oppna({ vag: `?lage=${lage}&vy=hela&klocka=2026-12-31T23:10:00`, viewport: { width: w, height: h }, hasTouch: !!finger, isMobile: !!finger }), n = `gömd ${w}x${h} ${lage}`, o = { finger }, telefon = w <= 720 || h <= 480
  const tryck = (l) => l[finger ? 'tap' : 'click'](), k = (namn) => s.getByRole('button', { name: namn, exact: true }), knapp = s.locator('.menyknapp'), sagt = () => s.locator('main > [role=status]').textContent(), minne = () => s.evaluate(() => localStorage.getItem('rallarringen-meny'))
  const klar = () => s.waitForSelector('.vantan[data-klar]', { state: 'attached' }).then(() => s.waitForTimeout(400)), paKnappen = () => s.evaluate(() => !!document.activeElement?.matches('.menyknapp'))
  /** Bara bilden och knappen är kvar, när raden och menyn har tonat bort. */
  const borta = async () => {
    await s.waitForTimeout(350)
    const tomt = await s.waitForFunction(() => !['.meny', '.spelval', '.rad h1', '.rad .vaxel', '.spelaknapp'].some((q) => document.querySelector(q)?.checkVisibility({ visibilityProperty: true })), null, { timeout: 2000 }).then(() => true, () => false)
    return tomt && (await s.locator('.ram[data-gomd=stangd]').count()) === 1 && (await knapp.isVisible()) && (await knapp.getAttribute('aria-expanded')) === 'false' && (await k('Meny').count()) === 1
  }
  ok(!(await s.locator('.ram[data-gomd]').count()) && (await minne()) === null, `${n}: menyn är gömd för den som aldrig valt det`)
  await s.evaluate(() => { window.__varld.sattUpplevelse = () => {} })
  await gomMenyn(s, true, o)
  ok((await borta()) && (await sagt()).startsWith('Menyn är gömd') && (await minne()) === 'gomd', `${n}: Göm menyn gömmer inte menyn, säger det inte eller minns det inte: "${await sagt()}"`)
  const g = await glaset(s)
  ok(g.tat > 0.4 && g.tat < 0.7 && g.kontrast >= 3, `${n}: knappen är ${g.tat} tät med kontrasten ${g.kontrast.toFixed(1)}`)
  // Guiden, förloppet och felrutan ligger aldrig på knappen
  if (await k('Så styr du').count()) await tryck(k('Så styr du'))
  await s.waitForTimeout(100); await granska(s, n)
  await tryck(k('Stäng guiden')); await s.waitForTimeout(100)
  await s.evaluate(() => document.querySelector('.bild').insertAdjacentHTML('beforeend', '<p class="bygger prov"><span>Anpassar bilden till din dator</span><span>45 %</span></p><div class="fel spelfel prov"><p>Spelet gick inte att visa. Kontrollera att du har internet och försök igen.</p><div><button class="knapp">Försök igen</button><button class="knapp">Stäng</button></div></div>'))
  await granska(s, `${n} felruta`); await s.evaluate(() => document.querySelectorAll('.prov').forEach((e) => e.remove()))
  // Menyn är som vanligt, ovanpå en bild som inte ändrar storlek
  await granskaMeny(s, n, finger); ok(await borta(), `${n}: raden är kvar när menyn stängts`)
  await oppnaMeny(s, o); await s.waitForTimeout(350)
  const bild = await s.locator('.bild').boundingBox(), rad = await s.locator('.rad').boundingBox()
  ok(bild.width === w && bild.height === h && rad.x === 0 && rad.width === w && Math.abs(rad.y + rad.height - h) < 1 && (await s.locator('.rad h1').isVisible()) && (await s.locator('.spelaknapp').isVisible()), `${n}: raden ligger inte över bildens nederkant`)
  await tryck(knapp); ok(await borta(), `${n}: knappen gömmer inte igen`)
  // Den som inte använder tangentbordet ska inte få en lysande knapp, eller menyn av mellanslag, när den sedan går med W
  const slappt = async (vad) => { await s.keyboard.press('x'); ok(!(await paKnappen()) && (await glaset(s)).tat < 0.7, `${n}: knappen har fokus efter ${vad}`) }
  await slappt('ett tryck på Stäng')
  await oppnaMeny(s, o); await s.keyboard.press('Escape'); ok(await borta(), `${n}: Esc gömmer inte igen`)
  await oppnaMeny(s, o); await s.waitForTimeout(200); await s.goBack(); ok(await borta(), `${n}: bakåtknappen gömmer inte igen`)
  await oppnaMeny(s, o); await s.waitForTimeout(400)
  { const y = telefon ? Math.max(4, (await s.locator('.meny').boundingBox()).y / 2) : h / 3; await (finger ? s.touchscreen.tap(30, y) : s.mouse.click(30, y)); ok(await borta(), `${n}: ett tryck på bilden gömmer inte igen`) }
  // Tangentbordet: knappen blir tydligare, fokus går in i menyn och tillbaka, också från en knapp i raden
  await knapp.focus(); await s.keyboard.press('Shift+Tab'); await s.keyboard.press('Tab')
  if (await paKnappen()) ok((await glaset(s)).tat === 1, `${n}: knappen blir inte tydligare med fokus`)
  await knapp.focus(); await s.keyboard.press('Enter'); await s.locator('.meny').waitFor(); await s.waitForTimeout(300)
  ok(await s.evaluate(() => document.querySelector('.meny').contains(document.activeElement)), `${n}: fokus går inte in i menyn`)
  await s.keyboard.press('Escape'); ok((await borta()) && (await paKnappen()), `${n}: fokus är på ${await fokus(s)} när menyn göms`)
  await s.keyboard.press('Enter'); await s.locator('.meny').waitFor(); await s.waitForTimeout(300); await s.locator('.spelaknapp').focus(); await s.keyboard.press('Enter'); await s.locator('.spelval').waitFor()
  ok(await s.locator('.rad h1').isVisible(), `${n}: raden är inte framme med rutan Spel`)
  await s.keyboard.press('Escape'); ok((await borta()) && (await paKnappen()), `${n}: fokus är på ${await fokus(s)} när rutan Spel göms`)
  await s.keyboard.press('Enter'); await s.locator('.meny').waitFor(); await s.waitForTimeout(300); await s.locator('.spelaknapp').focus(); await s.keyboard.press('Escape'); ok((await borta()) && (await paKnappen()), `${n}: fokus är på ${await fokus(s)} när raden göms`)
  // Det man väljer gömmer menyn, och det som pågår når man genom knappen
  await valj(s, 'Längs gatan', o); ok((await borta()) && (await s.evaluate(() => document.querySelector('.vyer [aria-pressed=true]')?.textContent)) === 'Längs gatan', `${n}: Längs gatan gömmer inte menyn`)
  await slappt('ett tryck på Längs gatan')
  await valjArstid(s, lage === 'jul' ? 'Nyår' : 'Jul', o); ok(await borta(), `${n}: en högtid gömmer inte menyn`)
  await valjArstid(s, { dag: 'Sommar', jul: 'Jul', nyar: 'Nyår' }[lage], o); ok(await borta(), `${n}: årstiden gömmer inte menyn`)
  await valj(s, 'Gå på gatan', o); await s.waitForTimeout(300); await granska(s, `${n} går`)
  await oppnaMeny(s, o); ok(await synlig(s, k('Sluta gå')), `${n}: Sluta gå kommer inte fram med menyn`); await tryck(k('Sluta gå')); ok((await borta()) && !(await s.locator('.kors').count()), `${n}: det går inte att sluta gå`)
  if (lage === 'nyar') {
    await valj(s, 'Tolvslaget', o); await s.waitForSelector('.tolv[data-pa]', { state: 'attached' }); ok(await visar(s, '^[5-9]$'), `${n}: räknar inte ner`); await granska(s, `${n} tolvslaget`)
    await oppnaMeny(s, o); ok(await synlig(s, k('Avbryt tolvslaget')), `${n}: Avbryt kommer inte fram med menyn`); await tryck(k('Avbryt tolvslaget')); await s.waitForTimeout(600); ok((await borta()) && !(await s.evaluate(() => window.__tabla.arRepris)), `${n}: det går inte att avbryta tolvslaget`)
  }
  // Kartan och listan, och fokus tillbaka till knappen
  await knapp.focus(); await s.keyboard.press('Enter'); await k('Hitta ditt hus').press('Enter'); await s.locator('.karta').waitFor(); await s.waitForTimeout(300); await granska(s, `${n} karta`)
  await s.keyboard.press('Escape'); await s.locator('.karta').waitFor({ state: 'detached' }); ok((await borta()) && (await paKnappen()), `${n}: fokus är på ${await fokus(s)} efter kartan`)
  await valj(s, 'Följ någon', o); await s.locator('.foljlista').waitFor(); await s.waitForTimeout(300); await granska(s, `${n} lista`)
  await tryck(k(/^Vegas/)); await s.waitForTimeout(400); await utanText(s, n); ok(await borta(), `${n}: menyn är framme när kameran följer någon`)
  // Spelen har egna knappar. Efteråt är knappen tillbaka
  await valj(s, 'Kör gokart', o); await s.waitForSelector('.ram[data-spel]', { state: 'attached' })
  const tillbaka = s.getByRole('button', { name: /^Tillbaka/ })
  await tillbaka.waitFor(); await s.waitForTimeout(400)
  ok(!(await knapp.count()) && !(await s.locator('.rad h1').isVisible()) && !(await s.locator('.rad .vaxel').isVisible()) && (await s.locator('.bild').boundingBox()).height === h, `${n}: raden eller knappen syns i spelets meny`)
  await s.screenshot({ path: `${mapp}/${n.replaceAll(' ', '-')}-spelet.png` })
  await tillbaka.press('Enter'); await s.waitForSelector('.ram:not([data-spel])', { state: 'attached' }); await s.waitForTimeout(500)
  ok((await borta()) && (await paKnappen()), `${n}: fokus är på ${await fokus(s)} efter spelet`)
  // Nästa besök, och fram igen
  await s.reload(); await klar(); ok(await borta(), `${n}: menyn är inte gömd vid nästa besök`)
  await gomMenyn(s, false, o); await s.waitForTimeout(350)
  ok((await s.locator('.rad h1').isVisible()) && !(await s.locator('.meny').isVisible()) && (await sagt()) === 'Menyn visas alltid' && (await s.locator('.bild').boundingBox()).height < h - 40, `${n}: Visa menyn alltid tar inte fram raden: "${await sagt()}"`)
  await s.reload(); await klar(); ok(!(await s.locator('.ram[data-gomd]').count()) && (await s.locator('.rad h1').isVisible()), `${n}: raden är inte framme vid nästa besök`)
  // Helskärm börjar alltid gömd, glömmer vad man valde i den, och ändrar inte hur det är annars
  const hel = (pa) => s.waitForFunction((pa) => !!document.fullscreenElement === pa, pa), visas = () => s.locator('.ram:not([data-gomd]) .rad h1').isVisible()
  for (const annars of ['framme', 'gomd']) {
    if (annars === 'gomd') await gomMenyn(s, true, o)
    for (let i = 0; i < 2; i++) {
      await valj(s, 'Helskärm', o); await hel(true); ok(await borta(), `${n}: menyn är inte gömd i helskärm, gång ${i + 1}, annars ${annars}`)
      await gomMenyn(s, false, o); await s.waitForTimeout(350); ok((await visas()) && (await s.evaluate(() => !!document.fullscreenElement)), `${n}: Visa menyn alltid gäller inte i helskärm, annars ${annars}`)
      if (i) await valj(s, 'Avsluta helskärm', o); else { await oppnaMeny(s, o); await s.evaluate(() => document.exitFullscreen()) }
      await hel(false); await s.waitForTimeout(350)
      ok((annars === 'gomd' ? await borta() : await visas()) && !(await menyOppen(s)) && (await minne()) === annars, `${n}: efter helskärm är det inte som förut, annars ${annars}`)
    }
  }
  await s.context().close()
}
if (gor('gomd')) {
  // Med spärrad lagring gäller valet sidan ut
  const s = await oppna({ ram: true, viewport: { width: 1000, height: 700 } }), i = s.frames()[1]
  await gomMenyn(i); await s.waitForTimeout(350)
  ok(!(await i.locator('.rad h1').isVisible()) && (await i.locator('.menyknapp').isVisible()), 'gömd utan lagring: menyn göms inte')
  await gomMenyn(i, false); ok(await i.locator('.rad h1').isVisible(), 'gömd utan lagring: menyn kommer inte fram')
  await s.context().close()
}
// Skärmar med kamerahål och hemstreck. Det man läser och trycker på ligger innanför kanten, och inte på något annat, med raden framme och med menyn gömd
if (gor('kant')) for (const [w, h, sakert] of [[390, 844, { top: 40, bottom: 34 }], [844, 390, { left: 59, right: 59, bottom: 21 }]]) for (const gomd of [false, true]) {
  const s = await oppna({ vag: '?lage=nyar&vy=hela&klocka=2026-12-31T23:10:00', sakert, viewport: { width: w, height: h }, hasTouch: true, isMobile: true }), n = `kant ${w}x${h} ${gomd ? 'gömd' : 'framme'}`, o = { finger: true }, hem = gomd ? ['.menyknapp'] : ['.rad h1', '.rad button']
  const fria = async (vad, ...val) => {
    await s.waitForSelector(val[0]); await s.waitForTimeout(700)
    await s.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity)) // arken glider på plats
    const ut = await s.evaluate(([val, k]) => {
      const l = val.flatMap((q) => [...document.querySelectorAll(q)].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => [`${q} ${e.textContent.trim().slice(0, 16)}`, e.getBoundingClientRect(), e.matches('.sk button') && e.scrollWidth > e.clientWidth + 1]))
      return [
        ...val.filter((q) => !l.some(([n]) => n.startsWith(`${q} `))).map((q) => `${q} saknas`),
        ...l.filter(([, r]) => r.left < k.left - 1 || r.top < k.top - 1 || r.right > innerWidth - k.right + 1 || r.bottom > innerHeight - k.bottom + 1).map(([n, r]) => `${n} ligger i kanten (${[r.left, r.top, r.right, r.bottom].map(Math.round)})`),
        ...l.filter((e) => e[2]).map(([n]) => `${n} är kapad`),
        ...l.flatMap(([n, a], i) => l.slice(i + 1).filter(([, b]) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1).map(([m]) => `${n} ligger på ${m}`))
      ]
    }, [val, { top: 0, right: 0, bottom: 0, left: 0, ...sakert }])
    ok(!ut.length, `${n}, ${vad}: ${ut.join(', ')}`)
    await s.screenshot({ path: `${mapp}/${`${n} ${vad}`.replaceAll(' ', '-')}.png` })
  }
  if (gomd) await gomMenyn(s, true, o)
  await valj(s, 'Gå på gatan', o); await fria('går', '.nyklocka b', '.guide', '.kors button', ...hem)
  await oppnaMeny(s, o); await fria('menyn', '.rad h1', '.rad button', '.meny .knapp')
  await valj(s, 'Följ någon', o); await fria('listan', '.foljlista', ...hem)
  await valj(s, 'Hitta ditt hus', o); await fria('kartan', '.karta h2', '.karta .knapp', '.nummer button:first-child'); await s.locator('.karta .knapp').tap()
  await valj(s, 'Kör gokart', o); await fria('gokarten', '.rr-titel', '.rr-banrad label', '.rr-stor', '.rr-liten'); await s.getByRole('button', { name: /^Tillbaka/ }).tap(); await s.waitForSelector('.ram:not([data-spel])', { state: 'attached' })
  await valj(s, 'Snöbollskrig', o); await fria('snöbollskriget', '.sk-titel span', '.sk-figur', '.sk-knapprad button')
  await s.context().close()
}
// En iPhone har ingen helskärm i webbläsaren. Där är Göm menyn enda sättet att få hela bilden, och det ska synas utan att man rullar
if (gor('kant')) for (const [w, h] of [[390, 664], [393, 659]]) {
  const s = await oppna({ vag: '?lage=dag&vy=hela', spion: () => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }), viewport: { width: w, height: h }, hasTouch: true, isMobile: true }), o = { finger: true }
  for (const namn of ['Göm menyn', 'Visa menyn alltid']) {
    await oppnaMeny(s, o); await s.waitForTimeout(400)
    const k = await s.getByRole('button', { name: namn, exact: true }).boundingBox(), rad = await s.locator('.rad').boundingBox()
    ok(k.y + k.height <= rad.y + 1 && !(await s.getByRole('button', { name: /helskärm/i }).count()), `iPhone ${w}x${h}: ${namn} syns inte utan att rulla (${Math.round(k.y + k.height - rad.y)} px för långt ner)`)
    await s.screenshot({ path: `${mapp}/iphone-${w}x${h}-${namn.replaceAll(' ', '-')}.png` })
    await gomMenyn(s, namn === 'Göm menyn', o); await s.waitForTimeout(350)
  }
  await s.context().close()
}
// När grafiken stannat ska beskedet och knappen synas i alla storlekar, och ritningen ge plats
if (gor('kant')) for (const [w, h] of [[844, 390], [568, 320], [320, 568], [1280, 720]]) for (const gomd of [false, true]) {
  const s = await oppna({ vag: '?lage=dag&vy=hela', viewport: { width: w, height: h } }), n = `förlorad ${w}x${h} ${gomd ? 'gömd' : 'framme'}`
  if (gomd) await gomMenyn(s)
  await s.evaluate(() => window.__varld.val.forlorad()); await s.waitForTimeout(400)
  const ruta = async (q) => { const r = await s.locator(q).boundingBox(); return [r.x, r.y, r.x + r.width, r.y + r.height] }, bild = await ruta('.bild'), ritning = await ruta('.ritning'), knapp = await ruta('.vantan .knapp')
  ok(ritning[1] >= bild[1] && ritning[3] - ritning[1] > 60 && knapp[3] <= bild[3] - 8 && !krockar(knapp, await ruta('.menyknapp')), `${n}: knappen är på ${knapp.map(Math.round)}, ritningen på ${ritning.map(Math.round)} och bilden på ${bild.map(Math.round)}`)
  await s.screenshot({ path: `${mapp}/${n.replaceAll(' ', '-')}.png` })
  await s.context().close()
}
// Snöbollskrigets rutor: menyn, Så spelar du, mätarna när allt händer på en gång, pausen och resultatet. Matchen står stilla och får sina händelser härifrån
const KRIGSLAGEN = {
  start: () => { m.fas = 'nedrakning'; m.tid = -2; h = [{ typ: 'nedrakning', kvar: 3 }] },
  slut: () => { Object.assign(m, { fas: 'match', tid: 30, kvar: 150 }); jag.bollar = 0; h = [{ typ: 'tom', av: 0 }, { typ: 'sigge', gor: 'satter sig' }] },
  ner: () => { Object.assign(m, { tid: 171, kvar: 9 }); m.poang[0] = 138; m.poang[1] = 141; jag.nersnoad = true; jag.sno = 3; jag.x += 8; m.flaggor[0].hemma = m.flaggor[1].hemma = false; h = [{ typ: 'traff', pa: 0, nersnoad: true }, { typ: 'flaggtappad', lag: 0 }, { typ: 'lastare', gor: 'lagger' }] },
  flagga: () => { m.fas = 'forlangning'; jag.nersnoad = false; jag.sno = 2; jag.bollar = 6; jag.bar = 1; jag.gor = 'mur'; jag.gorAndel = 0.5; h = [{ typ: 'flaggtagen', av: 5, lag: 0 }, { typ: 'sigge', gor: 'satter sig' }] },
  ater: () => { jag.x -= 8; jag.sno = 0; jag.bar = jag.gor = null; m.flaggor[0].hemma = m.flaggor[1].hemma = true }
}
const MATARE = '.sk-stand, .sk-borta[data-pa], .sk-tips, .sk-rop[data-pa] b, .sk-rop[data-pa] span, .sk-besked p[data-pa], .sk-pausknapp, .sk-hem, .sk-varm, .sk-bollar > p, .sk-bollar > div, .sk-sno > p, .sk-sno > div, .sk-laga, .sk-spak, .sk-tumkasta, .sk-tumhuk, .sk-tumgor'
/** Det som krockar, hamnar utanför, kapas eller är för lågt för ett finger. `rullar` = rutan får vara högre än skärmen. */
const krigsfel = (s, val, rullar) => s.evaluate(([val, rullar]) => {
  const ut = [], namn = (e) => `${e.className || e.parentElement.className} ${e.textContent.trim().slice(0, 20)}`
  const e = [...document.querySelectorAll(val)].filter((x) => x.checkVisibility({ visibilityProperty: true }) && !x.closest('.sk-dold') && x.getBoundingClientRect().width > 1).map((x) => {
    const g = document.createRange() // ordet ovanför bollarna är bredare än sin text
    g.selectNodeContents(x)
    return [x, (x.matches('.sk-matord') ? g : x).getBoundingClientRect()]
  })
  e.forEach(([x, a], i) => {
    if (a.left < -1 || a.right > innerWidth + 1 || (!rullar && (a.top < -1 || a.bottom > innerHeight + 1))) ut.push(`utanför: ${namn(x)}`)
    if (x.scrollWidth > x.clientWidth + 2 && x.clientWidth && !x.querySelector('svg')) ut.push(`kapad: ${namn(x)}`)
    if (x.matches('button') && a.height < 39.5) ut.push(`för låg: ${namn(x)}`)
    for (const [y, b] of e.slice(i + 1)) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3 && !x.contains(y) && !y.contains(x) && !(rullar && (x.closest('.sk-knapprad') || y.closest('.sk-knapprad')))) ut.push(`krock: ${namn(x)} / ${namn(y)}`)
  })
  for (const x of document.querySelectorAll('.sk-ark, .sk-val')) if (!rullar && x.scrollHeight > x.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(x).overflowY)) ut.push(`rullar: ${x.className} ${x.scrollHeight} i ${x.clientHeight}`)
  return [...new Set(ut)]
}, [val, rullar])
if (gor('krig')) for (const [lage, spelet] of [['jul', 'Snöbollskrig'], ['dag', 'Vattenkrig']]) for (const finger of [false, true]) {
  const s = await oppna({ vag: `?lage=${lage}`, viewport: { width: 1280, height: 720 }, hasTouch: finger, isMobile: finger }), tryck = (namn) => s.getByRole('button', { name: namn, exact: true })[finger ? 'tap' : 'click']()
  const storlekar = finger ? [[1180, 820], [932, 430], ...SKARMAR.filter((m) => m[2]), [568, 320]] : [[1920, 945], [1536, 730], [1366, 657], ...SKARMAR.filter((m) => !m[2]), [800, 600]]
  const runt = async (vad, val, rullar, lagen = { '': null }) => {
    for (const [w, h] of storlekar) {
      await s.setViewportSize({ width: w, height: h }); await s.waitForTimeout(150)
      for (const [namn, f] of Object.entries(lagen)) {
        if (f) await s.evaluate((f) => new Function('p', `let { m, jag, h } = p; (${f})(); p.h = h`)(window.__prov), String(f))
        await s.waitForTimeout(f ? 450 : 50)
        const n = `${w}x${h} ${spelet} ${vad}${namn && ` ${namn}`}`, l = namn === 'ater' ? [] : await krigsfel(s, val, rullar)
        ok(!l.length, `${n}: ${l.join(', ')}`)
        if (namn !== 'ater') await s.screenshot({ path: `${mapp}/${n.replaceAll(' ', '-')}.png` })
      }
    }
    await s.setViewportSize({ width: 1280, height: 720 })
  }
  s.on('console', (m) => { if (/Spelet stannade/.test(m.text())) ok(false, `${spelet}: ${m.text().slice(0, 300)}`) })
  const knapp = '.sk-ark :is(button, label, p, h1, h2, li)', skede = (v) => s.waitForSelector(`.sk[data-skede=${v}]`)
  await valj(s, spelet, { finger }); await skede('meny')
  ok(!(await s.locator('.menyknapp').isVisible()) && !(await s.locator('.spelaknapp').isVisible()) && (await s.locator('.rad .vaxel').isVisible()), `${spelet}: raden i spelets meny`)
  await granska(s, `${spelet} meny ${finger ? 'finger' : 'mus'} raden`, true)
  ok(await s.locator('.sk-ingress').isVisible(), `${spelet}: menyn säger inte vad spelet går ut på`)
  await runt('menyn', knapp)
  await tryck('Så spelar du'); await runt('så spelar du', knapp, true); await tryck('Jag är med')
  ok((await fokus(s)) === 'Så spelar du', `${spelet}: fokus försvinner när Så spelar du stängs`)
  await tryck('Starta'); await skede('kor')
  await s.evaluate(() => {
    const m = window.__varld.u.match, p = (window.__prov = { m, jag: m.spelare[0], h: [] })
    m.steg = () => {}
    m.handelser = () => { const h = p.h.map((q) => ({ x: p.jag.x, y: 1, z: p.jag.z, vx: 1, vy: 0, vz: 1, av: 5, pa: 3, mot: 'mark', kraft: 0.5, antal: 1, bit: 0, lag: 0, rasade: [], ...q })); p.h = []; return h }
  })
  await runt('mätarna', MATARE, false, KRIGSLAGEN)
  await s.locator('.sk-pausknapp')[finger ? 'tap' : 'click'](); await skede('paus'); await s.waitForTimeout(600)
  await runt('pausen', knapp, true); await tryck('Fortsätt'); await skede('kor')
  await s.evaluate(() => { Object.assign(window.__prov.m, { fas: 'slut', vinnare: 0 }) }); await skede('resultat'); await s.waitForTimeout(700)
  await runt('resultatet', knapp, true); await s.getByRole('button', { name: 'Tillbaka till gatan' }).press('Enter'); await s.waitForTimeout(700)
  ok((await fokus(s)) === 'Spel', `${spelet}: fokus kommer inte tillbaka till Spel utan till ${await fokus(s)}`)
  await s.context().close()
}
// Under nyårshelgen har växeln fyra val också på sommaren, på vintern och i jul. Raden ska räcka till det
if (gor('nyar')) for (const lage of ['dag', 'vinter', 'jul']) for (const [w, h, finger] of SKARMAR) {
  const s = await oppna({ vag: `?lage=${lage}&vy=hela&klocka=2026-12-30T15:00:00`, viewport: { width: w, height: h }, hasTouch: !!finger, isMobile: !!finger }), n = `${w}x${h} ${lage} med fyra val`
  const telefon = w <= 720 || h <= 480
  ok((await s.locator('.vaxel label').count()) === (telefon ? 2 : 4) && (await s.locator('.hogtider label').count()) === 2, `${n}: växeln har fel antal val`)
  await granska(s, n)
  await s.context().close()
}
// Helskärm: menyn är gömd från början. Guiden, pilarna, listan och kartan ska hålla sig undan från knappen i alla storlekar
if (gor('nyar')) for (const lage of ['dag', 'jul', 'nyar']) for (const [w, h, finger] of [[2560, 1440, 0], [2000, 1100, 0], [1160, 800, 0], [960, 540, 0], ...SKARMAR]) {
  const s = await oppna({ vag: `?lage=${lage}&vy=hela&klocka=2026-12-31T23:10:00`, viewport: { width: w, height: h }, hasTouch: !!finger, isMobile: !!finger }), n = `${w}x${h} ${lage} helskärm`, o = { finger }, tryck = (namn) => s.getByRole('button', { name: namn, exact: true })[finger ? 'tap' : 'click']()
  await valj(s, 'Helskärm', o); await s.waitForSelector('.ram[data-gomd=stangd]'); await s.waitForTimeout(400)
  ok(await s.evaluate(() => !!document.fullscreenElement), `${n}: ingen helskärm`)
  if (await s.getByRole('button', { name: 'Så styr du' }).count()) await tryck('Så styr du')
  await s.waitForTimeout(100); await granska(s, n)
  await oppnaMeny(s, o); await s.waitForTimeout(400)
  const rad = await s.locator('.rad').boundingBox(), bild = await s.locator('.bild').boundingBox()
  // Ligger raden utanför skärmen går det inte att trycka på något i den: skriv upp det och gå till nästa storlek, så att resten av proven körs
  if (rad.y + rad.height > h + 1) { ok(false, `${n}: raden går ${Math.round(rad.y + rad.height - h)} px nedanför skärmen`); await s.context().close(); continue }
  ok(bild.width === w && bild.height === h && (await s.locator('.rad h1').isVisible()) && (await s.locator('.meny').isVisible()), `${n}: raden och menyn kommer inte fram ovanpå bilden`)
  await stangMeny(s, o); await s.waitForTimeout(350)
  if (lage !== 'dag') { await valj(s, 'Följ någon', o); await s.waitForSelector('.foljlista'); await s.waitForTimeout(400); await granska(s, `${n} lista`); await s.keyboard.press('Escape'); await s.waitForSelector('.foljlista', { state: 'detached' }) }
  await valj(s, 'Hitta ditt hus', o); await s.waitForSelector('.karta'); await s.waitForTimeout(400); await granska(s, `${n} karta`); await s.keyboard.press('Escape'); await s.waitForSelector('.karta', { state: 'detached' })
  await valj(s, 'Gå på gatan', o); await s.waitForTimeout(700); await granska(s, `${n} går`)
  if (await s.getByRole('button', { name: 'Stäng guiden' }).count()) { await tryck('Stäng guiden'); await s.waitForTimeout(100); await granska(s, `${n} går utan guide`) }
  await s.context().close()
}
// Tolvslaget: nedräkningen, önskan, ljudet och högtiderna. Räknar hur ofta skärmläsaren får besked och om något ljud skapas för tidigt
const SPION = () => {
  window.__besked = []; window.__ljud = { kallor: [], startade: 0 }
  const C = window.AudioContext, start = AudioBufferSourceNode.prototype.start
  window.AudioContext = class extends C { constructor(...a) { super(...a); window.__ljud.kallor.push(this) } }
  AudioBufferSourceNode.prototype.start = function (...a) { window.__ljud.startade++; return start.apply(this, a) }
  addEventListener('DOMContentLoaded', () => new MutationObserver(() => { const t = document.querySelector('main > [role=status]')?.textContent; if (t && t !== window.__besked.at(-1)) window.__besked.push(t) }).observe(document.body, { subtree: true, childList: true, characterData: true }))
}
const ljudet = (s) => s.evaluate(() => ({ antal: window.__ljud.kallor.length, lage: window.__ljud.kallor[0]?.state, startade: window.__ljud.startade }))
const vyn = (s) => s.evaluate(() => document.querySelector('.vyer [aria-pressed=true]')?.textContent)
if (gor('tolv')) await Promise.all([[1280, 720, 0], [390, 844, 1], [844, 390, 1]].map(async ([w, h, finger]) => {
  const n = `tolvslaget ${w}x${h}`, s = await oppna({ vag: '?lage=nyar&vy=hela&klocka=2026-12-30T21:00:00', spion: SPION, viewport: { width: w, height: h }, hasTouch: !!finger, isMobile: !!finger }), tryck = (namn) => valj(s, namn, { finger })
  ok(!(await s.locator('.nyklocka').count()), `${n}: klockan syns dagen före`)
  await tryck('Gå på gatan'); await s.waitForTimeout(300)
  const tolv = s.getByRole('button', { name: 'Tolvslaget', exact: true }), iRaden = await synlig(s, tolv), bredd = iRaden && (await tolv.boundingBox()).width
  await tryck('Tolvslaget')
  await s.waitForSelector('.tolv[data-pa]', { state: 'attached' })
  const avbryt = s.getByRole('button', { name: 'Avbryt tolvslaget', exact: true })
  if (w <= 720 || h <= 480) ok(await avbryt.isVisible(), `${n}: Avbryt står inte i raden`)
  await fram(s, avbryt, { finger })
  ok((await avbryt.textContent()) === 'Avbryt' && (!iRaden || Math.abs((await avbryt.boundingBox()).width - bredd) < 1), `${n}: knappen blir inte Avbryt i samma bredd`)
  if (await menyOppen(s)) await stangMeny(s, { finger })
  ok((await vyn(s)) === 'Livet på gatan', `${n}: kameran står kvar i ${await vyn(s)}`)
  ok(await visar(s, '^10$'), `${n}: tian syns inte`)
  await s.waitForTimeout(620); await s.screenshot({ path: `${mapp}/tolv-${w}-10.png` })
  ok(await visar(s, '^4$'), `${n}: fyran syns inte`)
  await s.waitForTimeout(240); await s.screenshot({ path: `${mapp}/tolv-${w}-4a.png` })
  await s.waitForTimeout(300); await s.screenshot({ path: `${mapp}/tolv-${w}-4b.png` })
  const r = await s.locator('.himlaskrift').boundingBox(), bild = await s.locator('.bild').boundingBox()
  ok(r.x >= bild.x - 1 && r.x + r.width <= bild.x + bild.width + 1 && r.y + r.height < bild.y + bild.height * 0.5, `${n}: siffrorna ligger inte över himlen`)
  ok(await visar(s, '^Gott nytt år 20\\d\\d$'), `${n}: ingen önskan`)
  await s.waitForTimeout(1300); await s.screenshot({ path: `${mapp}/tolv-${w}-ar1.png` })
  await s.waitForTimeout(2300); await s.screenshot({ path: `${mapp}/tolv-${w}-ar2.png` })
  await s.waitForTimeout(5600)
  ok(!(await s.locator('.himlaskrift').isVisible()), `${n}: önskan står kvar`)
  const b = await s.evaluate(() => window.__besked)
  ok(b.filter((t) => /kvar|räkna|Gott/.test(t)).length === 3 && !b.some((t) => /^\d/.test(t)), `${n}: skärmläsaren fick ${b.join(' | ')}`)
  await tryck('Avbryt tolvslaget'); await s.waitForTimeout(600)
  ok((await s.locator('.tolv').textContent()) === 'Tolvslaget' && !(await s.evaluate(() => window.__tabla.arRepris)), `${n}: går inte att avbryta`)
  // Ett dubbelklick är ett tryck, både när man börjar och när man avbryter
  if (!finger) {
    await (await fram(s, tolv)).dblclick(); await s.waitForTimeout(600)
    ok(await s.evaluate(() => window.__tabla.arRepris), `${n}: ett dubbelklick på Tolvslaget avbryter det direkt`)
    await (await fram(s, avbryt)).dblclick(); await s.waitForTimeout(600)
    ok(!(await s.evaluate(() => window.__tabla.arRepris)), `${n}: ett dubbelklick på Avbryt börjar om`)
  }
  // Om sidan över nedräkningen: den går vidare bakom, och knappen är kvar efteråt
  await tryck('Tolvslaget'); await tryck('Om sidan'); await s.waitForTimeout(700)
  await s.getByRole('button', { name: 'Stäng', exact: true })[finger ? 'tap' : 'click'](); await s.locator('.om').waitFor({ state: 'detached' })
  ok(await finns(s, 'Avbryt tolvslaget', { finger }), `${n}: Om sidan avbryter nedräkningen`)
  await tryck('Avbryt tolvslaget'); await s.waitForTimeout(600)
  // Byter man till dag eller jul medan det räknas ner är det slut
  await tryck('Tolvslaget'); await visar(s, '^9$')
  await valjArstid(s, 'Jul', { finger }); await s.waitForTimeout(300)
  ok(!(await s.evaluate(() => window.__tabla.arRepris)) && !(await s.locator('.himlaskrift, .festen').count()), `${n}: nedräkningen fortsätter i julläget`)
  ok((await ljudet(s)).antal === 0, `${n}: ljudet skapas utan att någon slagit på det`)
  await s.context().close()
}))
if (gor('tolv')) {
  // Ljudet: skapas vid trycket, en raket går upp så att det hörs, och det somnar med fliken, spelet och årstiden
  const s = await oppna({ vag: '?lage=nyar&klocka=2026-12-30T21:00:00', spion: SPION, viewport: { width: 1280, height: 720 } }), knapp = s.locator('[aria-label="Ljud från fyrverkerierna"]'), tryckLjud = async (hur = 'click') => (await fram(s, knapp))[hur](), blir = (l) => s.waitForFunction((l) => window.__ljud.kallor[0]?.state === l, l, { timeout: 4000 }).then(() => true, () => false)
  await s.evaluate(() => { window.__tabla.mangd = 0 }); await s.waitForTimeout(3000)
  ok((await ljudet(s)).antal === 0, 'ljud: skapas före trycket')
  await tryckLjud()
  ok(await menyOppen(s) || !(await s.locator('.menyknapp').isVisible()) || !(await knapp.evaluate((e) => !!e.closest('.meny'))), 'ljud: trycket stänger menyn')
  ok((await blir('running')) && (await knapp.getAttribute('aria-pressed')) === 'true', 'ljud: går inte igång')
  // Uppifrån, långt bort, hörs bara smällen. Nere på gatan hörs också fräset när raketen går iväg
  const raket = async (var_, minst) => {
    const fore = (await ljudet(s)).startade
    const hordes = await s.waitForFunction(([n, m]) => window.__ljud.startade - n >= m && window.__tabla.smallar.length, [fore, minst], { timeout: 15000 }).then(() => true, () => false)
    ok(hordes, `ljud ${var_}: ${(await ljudet(s)).startade - fore} av ${minst} ljud, ${await s.evaluate(() => Math.round(window.__varld.kamera.position.distanceTo({ x: -29, y: 1, z: -21 })))} m från raketen`)
  }
  await raket('uppifrån', 1)
  await tryckLjud(); await blir('suspended')
  await valj(s, 'Gå på gatan'); await s.waitForTimeout(2500)
  await s.waitForFunction(() => !window.__tabla.igang.some((q) => q.nr), null, { timeout: 20000 })
  await tryckLjud()
  await raket('på gatan', 2)
  ok((await ljudet(s)).antal === 1, 'ljud: flera ljudkällor')
  await s.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
  ok(await blir('suspended'), 'ljud: låter när fliken är gömd')
  await s.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
  ok(await blir('running'), 'ljud: kommer inte tillbaka med fliken')
  await s.evaluate(() => { window.__varld.sattUpplevelse = () => {} }) // låtsasvärlden duger inte att köra i, bara menyn behövs
  // Gokarten mitt i nedräkningen: den avbryts, och är inte igång när man kommer tillbaka
  await valj(s, 'Tolvslaget'); await visar(s, '^9$')
  await valj(s, 'Kör gokart'); await s.waitForSelector('.ram[data-spel]', { state: 'attached' })
  ok(await blir('suspended'), 'ljud: låter när gokarten är öppen')
  ok(!(await s.evaluate(() => window.__tabla.arRepris)) && !(await s.locator('.himlaskrift').isVisible()), 'gokarten: nedräkningen fortsätter i menyn')
  await s.getByRole('button', { name: /gatan/i }).first().click(); await s.waitForSelector('.ram:not([data-spel])', { state: 'attached' })
  ok(await blir('running'), 'ljud: kommer inte tillbaka efter gokarten')
  ok(await finns(s, 'Tolvslaget'), 'gokarten: knappen Tolvslaget kommer inte tillbaka')
  await valjArstid(s, 'Sommar')
  ok(await blir('suspended'), 'ljud: låter på sommaren')
  await valjArstid(s, 'Nyår')
  ok((await blir('running')) && (await knapp.getAttribute('aria-pressed')) === 'true', 'ljud: valet glöms när man byter fram och tillbaka')
  // Fram och tillbaka på ett ögonblick: insomningen från det förra får inte stänga av det nya
  await valjArstid(s, 'Jul'); await valjArstid(s, 'Nyår'); await s.waitForTimeout(700)
  ok((await ljudet(s)).lage === 'running', 'ljud: tystnar när man byter till jul och tillbaka direkt')
  // Telefonen ringer: ljudet stannar utan att sidan göms, och vaknar vid nästa tryck
  await s.evaluate(() => window.__ljud.kallor[0].suspend()); await blir('suspended'); await s.mouse.click(400, 200)
  ok(await blir('running'), 'ljud: vaknar inte av ett tryck efter ett avbrott')
  await tryckLjud()
  ok((await blir('suspended')) && (await knapp.getAttribute('aria-pressed')) === 'false', 'ljud: går inte att slå av')
  await s.waitForTimeout(500); await tryckLjud('dblclick'); await s.waitForTimeout(700)
  ok((await ljudet(s)).lage === 'running' && (await knapp.getAttribute('aria-pressed')) === 'true', 'ljud: ett dubbelklick slår av det igen')
  await s.context().close()
}
if (gor('tolv')) {
  // Riktiga nyårsafton, i en flik som sover över tolvslaget
  const s = await oppna({ vag: '?klocka=2026-12-31T23:59:44', viewport: { width: 1280, height: 720 } })
  ok(/^Tolvslaget om0:\d\d$/.test(await s.locator('.nyklocka').textContent()), `nyårsafton: klockan visar ${await s.locator('.nyklocka').textContent()}`)
  await s.screenshot({ path: `${mapp}/nyarsafton-klocka.png` })
  ok(await visar(s, '^8$'), 'nyårsafton: räknar inte ner')
  ok(!(await s.locator('.nyklocka').count()), 'nyårsafton: klockan står kvar bredvid siffrorna')
  await s.evaluate(() => { window.__vila = true }); await s.waitForTimeout(12000); await s.evaluate(() => { window.__vila = false })
  ok(await visar(s, '^Gott nytt år 2027$', 2), 'nyårsafton: den som kommer tillbaka strax efter tolv får ingen önskan')
  ok((await s.evaluate(() => window.__tabla.skede)) === 'tolvslag', 'nyårsafton: fyrverkeriet är inte igång')
  await s.context().close()
}
if (gor('tolv')) {
  // Mitt i sommaren: nyår finns under Högtider i menyn, och inte längre i Om sidan
  const s = await oppna({ dag: '2027-07-01T15:00', viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' }), val = () => s.locator('.rad .vaxel label').allTextContents().then((v) => v.join())
  ok((await val()) === 'Sommar,Vinter', `högtider: växeln har ${await val()} från början`)
  await s.locator('.menyknapp').focus(); await s.keyboard.press('Enter')
  await s.getByRole('button', { name: 'Om sidan', exact: true }).press('Enter'); await s.waitForTimeout(200)
  ok(!(await s.locator('.om .smyg').count()) && (await s.locator('.om').textContent()).includes('Högtider'), 'Om sidan: smygtitten är kvar, eller Högtider nämns inte')
  await s.locator('.om').evaluate((e) => { e.scrollTop = 0 }); await s.screenshot({ path: `${mapp}/om-nyar.png` })
  await s.keyboard.press('Escape'); await s.locator('.om').waitFor({ state: 'detached' }); await s.waitForTimeout(200)
  ok((await fokus(s)) === 'Meny', `Om sidan: fokus hamnar på ${await fokus(s)}`)
  await valjArstid(s, 'Nyår'); await s.waitForSelector('.festen', { state: 'attached' }); await s.waitForTimeout(600)
  ok((await s.evaluate(() => document.documentElement.hasAttribute('data-nyar'))) && (await val()) === 'Sommar,Vinter,Nyår', 'högtider: nyår visas inte')
  ok((await s.evaluate(() => window.__tabla.mangd)) === 0.5, 'högtider: den som vill ha lugnare får lika många raketer')
  await valjArstid(s, 'Sommar'); await s.waitForTimeout(300)
  ok((await val()) === 'Sommar,Vinter' && !(await s.locator('.festen').count()), 'högtider: nyår står kvar i växeln')
  await s.reload(); await s.waitForSelector('.vantan[data-klar]', { state: 'attached' })
  ok((await val()) === 'Sommar,Vinter' && (await s.evaluate(() => document.documentElement.dataset.lage)) === 'dag', 'högtider: valet glöms inte när sidan laddas om')
  await s.context().close()
}
const dubbla = (s) => s.evaluate(() => { for (const [e, px] of [...document.querySelectorAll('.ram *')].map((e) => [e, parseFloat(getComputedStyle(e).fontSize)])) e.style.fontSize = `${px * 2}px` }) // läses först, annars ärvs dubblingen nedåt
// Dubbelt så stor text, som i telefonens inställningar: allt ska gå att nå, och bilden ska synas. Och starkare kontrast
if (gor('stort')) await Promise.all([[1280, 720, 0], [390, 844, 1], [844, 390, 1]].map(async ([w, h, finger]) => {
  const s = await oppna({ vag: '?lage=nyar&vy=hela&klocka=2026-12-31T23:10:00', contrast: 'more', viewport: { width: w, height: h }, hasTouch: !!finger, isMobile: !!finger }), n = `stor text ${w}x${h}`, tryck = (namn) => s.getByRole('button', { name: namn, exact: true })[finger ? 'tap' : 'click']()
  ok((await s.evaluate(() => getComputedStyle(document.querySelector('.verktyg .kvalitet span')).color === getComputedStyle(document.querySelector('h1')).color)), `${n}: samma kontrast för den som bett om mer`)
  await s.screenshot({ path: `${mapp}/kontrast-${w}x${h}.png` })
  if (await s.getByRole('button', { name: 'Så styr du' }).count()) await tryck('Så styr du')
  const stor = () => dubbla(s)
  await stor(); await s.waitForTimeout(500); await s.screenshot({ path: `${mapp}/stort-${w}x${h}.png` })
  // Den smala raden kan få plats ändå: då behöver den inte brytas om
  ok(await s.evaluate(() => { const r = document.querySelector('.rad'); return !!document.querySelector('.ram[data-trang]') || [r, ...r.children].filter((d) => !d.matches('.meny, .spelval') && getComputedStyle(d).overflowX === 'visible').every((d) => d.scrollWidth <= d.clientWidth + 1) }), `${n}: raden bryts inte om fast den inte får plats`)
  const raden = () => s.evaluate(() => {
    const syns = (e, i) => { e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, t = document.elementFromPoint(x, y); return x > 0 && x < innerWidth && y > 0 && y < innerHeight && !!t && (e.contains(t) || t.contains(e)) }
    return { gomda: [...document.querySelectorAll('.rad button, .rad label, .guide .stang')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest('.meny, .spelval') && !syns(e)).map((e) => e.ariaLabel || e.textContent), bild: document.querySelector('.bild').clientHeight / innerHeight }
  }), m = await raden()
  ok(!m.gomda.length, `${n}: går inte att nå: ${m.gomda.join(', ')}`)
  ok(m.bild > 0.2, `${n}: bilden får bara ${Math.round(m.bild * 100)} % av höjden`)
  if (await s.locator('.menyknapp').isVisible()) {
    await oppnaMeny(s, { finger }); await stor(); await s.waitForTimeout(500); await s.screenshot({ path: `${mapp}/stort-meny-${w}x${h}.png` })
    const iMenyn = () => s.evaluate(() => [...document.querySelectorAll('.meny button, .meny select, .meny label')].filter((e) => { if (!e.checkVisibility({ visibilityProperty: true })) return false; e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, t = document.elementFromPoint(x, y); return !(x > 0 && x < innerWidth && y > 0 && y < innerHeight && t && (e.contains(t) || t.contains(e))) }).map((e) => e.ariaLabel || e.textContent)), g = await iMenyn()
    ok(!g.length, `${n}: går inte att nå i menyn: ${g.join(', ')}`)
    // Gömd meny: knappen är kvar i hörnet, och allt går att nå genom den
    await gomMenyn(s, true, { finger }); await s.waitForTimeout(500); await s.screenshot({ path: `${mapp}/stort-gomd-${w}x${h}.png` })
    const k = await s.locator('.menyknapp').boundingBox()
    ok(k.width >= 44 && k.height >= 44 && w - k.x - k.width <= 20 && h - k.y - k.height <= 20 && k.x + k.width < w && k.y + k.height < h, `${n}: den gömda menyns knapp är på ${Object.values(k).map(Math.round)}`)
    await oppnaMeny(s, { finger }); await s.waitForTimeout(500); await s.screenshot({ path: `${mapp}/stort-gomd-meny-${w}x${h}.png` })
    const kvar = [...(await raden()).gomda, ...(await iMenyn())]
    ok(!kvar.length, `${n}: går inte att nå med gömd meny: ${kvar.join(', ')}`)
  }
  await s.context().close()
}))
// Inget i menyn hamnar utanför högerkanten när texten är dubbelt så stor
if (gor('stort')) await Promise.all([[844, 390], [667, 375], [568, 320], [390, 844]].map(async ([w, h]) => {
  const s = await oppna({ vag: '?lage=nyar&vy=hela&klocka=2026-12-31T23:10:00', viewport: { width: w, height: h }, hasTouch: true, isMobile: true }), o = { finger: true }
  for (const gomd of [false, true]) {
    if (gomd) await gomMenyn(s, true, o); else await dubbla(s)
    await oppnaMeny(s, o); await s.waitForTimeout(400); await s.screenshot({ path: `${mapp}/dubbel-${w}x${h}${gomd ? '-gomd' : ''}.png` })
    const ut = await s.evaluate(() => { const ark = document.querySelector('.meny .ark'), hoger = ark.getBoundingClientRect().right; return [...(ark.scrollWidth > ark.clientWidth + 1 ? [`arket är ${ark.scrollWidth - ark.clientWidth} px för brett`] : []), ...[...ark.querySelectorAll('button, select, label')].filter((e) => e.getBoundingClientRect().right > hoger + 1).map((e) => e.textContent)] })
    ok(!ut.length, `dubbel text ${w}x${h}${gomd ? ' gömd' : ''}: utanför högerkanten i menyn: ${ut.join(', ')}`)
  }
  await s.context().close()
}))
// Kommer typsnittet sent är texten först bredare. Raden ska inte bli kvar som den var då
if (gor('stort')) await Promise.all([[667, 375, 1], [640, 360, 1], [960, 540, 0], [390, 844, 1]].flatMap((m) => ['dag', 'nyar'].map(async (lage) => {
  const [w, h, finger] = m, s = await oppna({ vag: `?lage=${lage}&vy=hela&klocka=2026-12-30T15:00:00`, trog: 1500, viewport: { width: w, height: h }, hasTouch: !!finger, isMobile: !!finger })
  await s.waitForTimeout(1500); await granska(s, `sent typsnitt ${w}x${h} ${lage}`)
  await s.context().close()
})))
// Datumen gäller i Växjö, var besökaren än är. Samma ögonblick prövas från tre håll
/** Växeln har de två årstiderna, och den högtid som visas eller pågår. Julen från första advent till tjugondag Knut, nyår 29 december till 1 januari. */
const vaxeln = (dag, visas) => {
  const d = dag.slice(5, 10), jul = d >= '11-29' || d <= '01-13', nyar = d >= '12-29' || d <= '01-01'
  return ['Sommar', 'Vinter', ...(jul || visas === 'jul' ? ['Jul'] : []), ...(nyar || visas === 'nyar' ? ['Nyår'] : [])].join()
}
const syns = (s) => s.evaluate(() => { const r = document.documentElement; return { visas: 'nyar' in r.dataset ? 'nyar' : window.__varld?.vinter ? 'vinter' : r.dataset.lage, vald: document.querySelector('.vaxel input:checked').value, val: [...document.querySelectorAll('.vaxel label')].map((l) => l.textContent).join() } })
if (gor('datum')) {
  const tolv = Date.UTC(2026, 11, 31, 23)
  await Promise.all(['Europe/Stockholm', 'Asia/Tokyo', 'America/Los_Angeles'].map(async (timezoneId) => {
    const s = await oppna({ dag: '2026-11-28T23:58:00+01:00', timezoneId, viewport: { width: 800, height: 600 } })
    for (const [dag, vantat] of [['2026-11-28T23:58:00', 'dag'], ['2026-11-29T00:00:05', 'jul'], ['2026-12-28T23:58:00', 'jul'], ['2026-12-29T00:00:05', 'nyar'], ['2026-12-31T23:59:50', 'nyar'], ['2027-01-01T00:00:30', 'nyar'], ['2027-01-01T23:58:00', 'nyar'], ['2027-01-02T00:00:05', 'jul'], ['2027-01-13T23:58:00', 'jul'], ['2027-01-14T00:00:05', 'vinter'], ['2027-02-28T23:58:00', 'vinter'], ['2027-03-01T00:00:05', 'dag'], ['2027-07-01T12:00:00', 'dag'], ['2027-12-28T23:58:00', 'jul'], ['2027-12-29T00:00:05', 'nyar'], ['2028-01-01T00:00:30', 'nyar'], ['2028-02-29T23:58:00', 'vinter'], ['2028-03-01T00:00:05', 'dag']]) {
      await s.clock.setSystemTime(new Date(`${dag}+01:00`)); await s.reload(); await s.waitForSelector('.vantan[data-klar]', { state: 'attached' })
      const v = await syns(s), n = `datum ${timezoneId} ${dag}`
      ok(v.visas === vantat && v.vald === vantat && v.val === vaxeln(dag, vantat), `${n}: ${JSON.stringify(v)} i stället för ${vantat}`)
      if (dag === '2026-12-31T23:59:50') {
        ok(await visar(s, '^[1-9]$'), `${n}: räknar inte ner`)
        const vid = await s.evaluate(() => Date.now() + window.__tabla.kvar * 1000)
        ok(Math.abs(vid - tolv) < 150, `${n}: tolvslaget kommer ${((vid - tolv) / 1000).toFixed(2)} s fel`)
        ok(await visar(s, '^Gott nytt år 2027$'), `${n}: ingen önskan`)
      }
      if (/01-01T00:00:30/.test(dag)) ok((await s.waitForFunction(() => window.__tabla.tid > 0.2).then(() => s.evaluate(() => `${window.__tabla.skede} ${window.__tabla.ar}`))) === `tolvslag ${dag.slice(0, 4)}`, `${n}: fel skede`)
    }
    await s.context().close()
  }))
  // Länkarna, mitt i mars: det man bett om visas, och inget annat
  await Promise.all([['#nyar', 'nyar'], ['#jul', 'jul'], ['#Nyar', 'nyar'], ['?lage=nyar', 'nyar'], ['?lage=jul', 'jul'], ['?lage=dag#nyar', 'dag'], ['?lage=sommar', 'dag'], ['#sommar', 'dag'], ['?lage=vinter', 'vinter'], ['#vinter', 'vinter'], ['?lage=paskafton', 'dag'], ['?klocka=2026-12-31T20:00:00', 'nyar'], ['?klocka=2026-12-31T20%3A00%3A00', 'nyar'], ['?klocka=2026-12-24T20:00:00#dag', 'dag']].map(async ([vag, vantat]) => {
    const s = await oppna({ vag, dag: '2027-03-10T12:00:00+01:00', timezoneId: 'Europe/Stockholm', viewport: { width: 800, height: 600 } }), v = await syns(s)
    const nar = /klocka=([\d-]+)/.exec(vag)?.[1] ?? '2027-03-10'
    ok(v.visas === vantat && v.vald === vantat && v.val === vaxeln(nar, vantat), `mars ${vag}: ${JSON.stringify(v)} i stället för ${vantat}`)
    if (vag === '#nyar') {
      // Vidare till dagen och tillbaka: valet följer med i adressen
      await valjArstid(s, 'Sommar'); await s.waitForTimeout(200)
      ok(new URL(s.url()).search === '?lage=sommar' && !new URL(s.url()).hash && (await syns(s)).val === vaxeln('2027-03-10', 'dag'), `mars #nyar, sedan dag: ${s.url()}`)
    }
    await s.context().close()
  }))
  // En flik som ligger öppen när helgen byter följer med, men inte för den som själv valt
  await Promise.all([['2026-12-28T23:59:55', '', 'jul', 'nyar', 'Sommar,Vinter,Jul,Nyår'], ['2026-12-28T23:59:55', '?lage=jul', 'jul', 'jul', 'Sommar,Vinter,Jul,Nyår'], ['2027-01-01T23:59:55', '', 'nyar', 'jul', 'Sommar,Vinter,Jul'], ['2027-01-01T23:59:55', '?lage=nyar', 'nyar', 'nyar', 'Sommar,Vinter,Jul,Nyår'], ['2027-01-13T23:59:55', '', 'jul', 'vinter', 'Sommar,Vinter'], ['2027-02-28T23:59:55', '', 'vinter', 'dag', 'Sommar,Vinter'], ['2027-02-28T23:59:55', '?lage=vinter', 'vinter', 'vinter', 'Sommar,Vinter']].map(async ([dag, vag, fore, efter, val]) => {
    const s = await oppna({ vag, dag: `${dag}+01:00`, viewport: { width: 800, height: 600 } }), n = `öppen flik ${dag} ${vag}`
    ok((await syns(s)).visas === fore, `${n}: börjar i ${(await syns(s)).visas}`)
    await s.waitForTimeout(7000)
    const v = await syns(s)
    ok(v.visas === efter && v.vald === efter && v.val === val && new URL(s.url()).searchParams.get('lage') === new URLSearchParams(vag).get('lage'), `${n}: ${JSON.stringify(v)} ${s.url()}`)
    await s.context().close()
  }))
  // Inbäddad i en ram utan tillgång till någon lagring: högtiden går att välja ändå, och att ångra i växeln
  const s = await oppna({ ram: true, dag: '2027-03-10T12:00:00+01:00', viewport: { width: 1000, height: 700 } }), f = s.frameLocator('iframe')
  ok(await s.frames()[1].evaluate(() => { try { return !sessionStorage } catch { return true } }), 'ram: lagringen är inte spärrad, så provet provar inget')
  const i = s.frames()[1]
  await valjArstid(i, 'Nyår')
  await f.locator('.festen').first().waitFor({ state: 'attached' }); await valj(i, 'Tolvslaget')
  await f.locator('.tolv[data-pa]').waitFor({ state: 'attached' }); await s.waitForTimeout(600)
  await valjArstid(i, 'Sommar'); await f.locator('.festen').waitFor({ state: 'detached' })
  ok((await f.locator('.rad .vaxel label').allTextContents()).join() === vaxeln('2027-03-10', 'dag'), 'ram: nyår står kvar i växeln')
  await s.context().close()
}
// Under julen går kameran över till "Livet på gatan" av sig själv, men inte för den som valt något annat
if (gor('start')) await Promise.all([
  ['jul', '', '2026-12-24T15:00', 'Livet på gatan', null], ['vinter', '', '2027-01-20T15:00', 'Livet på gatan', null], ['vinter, sommar vald', '?lage=sommar', '2027-01-20T15:00', 'Hela gatan', null], ['mars', '', '2027-03-10T15:00', 'Hela gatan', null], ['sommar', '', '2027-07-01T15:00', 'Hela gatan', null],
  ['jul, vald vy', '?vy=hela', '2026-12-24T15:00', 'Hela gatan', null], ['jul, dag vald', '?lage=dag', '2026-12-24T15:00', 'Hela gatan', null],
  ['jul, rört bilden', '', '2026-12-24T15:00', undefined, (s) => s.mouse.click(640, 200)], ['jul, klickat Hela gatan', '', '2026-12-24T15:00', 'Hela gatan', (s) => valj(s, 'Hela gatan')]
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
// rallarringen.se/40: först hela gatan, sedan ner till huset. Alla hus på gatan, och det som kan komma emellan
if (gor('hus')) {
  const husen = JSON.parse(readFileSync(`${rot}/data/gatukarta.json`, 'utf8')).hus, stor = { viewport: { width: 1280, height: 720 } }, jul = '2026-12-24T15:00:00+01:00', juli = '2027-07-01T15:00:00+02:00'
  const vy = (s) => s.evaluate(() => document.querySelector('.vyer [aria-pressed=true]')?.textContent), var_ = (s) => { const u = new URL(s.url()); return u.pathname + u.search + u.hash }
  const framme = (s, nr, ms = 15000) => s.waitForFunction((nr) => [...document.querySelectorAll('.gor button')].some((b) => b.textContent === `Hus nr ${nr}`), nr, { timeout: ms }).then(() => true, () => false)
  /** Så långt är kameran från platsen framför huset. */
  const fel_ = (s, nr) => s.evaluate(([x, , z]) => { const p = window.__varld.kamera.position; return Math.hypot(p.x - x, p.z - z) }, husen.find((h) => h.nr === nr).kam.fran)
  const ko = husen.map((h) => h.nr)
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let nr; (nr = ko.shift());) {
      const s = await oppna({ vag: String(nr), dag: nr % 4 ? jul : juli, ...stor }), n = `/${nr}`
      ok((await vy(s)) === 'Hela gatan' && (await laget(s)).y > 25 && var_(s) === n, `${n}: börjar med ${await vy(s)}, ${var_(s)}`)
      ok(await framme(s, nr), `${n}: åker inte till huset`)
      await s.waitForTimeout(7200)
      ok((await fel_(s, nr)) < 0.1 && !(await vy(s)) && var_(s) === n, `${n}: står ${(await fel_(s, nr)).toFixed(1)} m fel, ${await vy(s)}, ${var_(s)}`)
      await s.context().close()
    }
  }))
  await Promise.all([
    ['ett nummer som inte finns', '99', jul, {}, async (s, n) => { await s.waitForTimeout(6500); ok((await vy(s)) === 'Livet på gatan' && var_(s) === '/', `${n}: ${await vy(s)}, ${var_(s)}`) }],
    ['årstiden byts under titten', '40', jul, {}, async (s, n) => {
      await valjArstid(s, 'Sommar'); await s.waitForTimeout(200)
      ok(var_(s) === '/40?lage=sommar' && (await vy(s)) === 'Hela gatan', `${n}: ${await vy(s)}, ${var_(s)}`)
      ok((await framme(s, 40)) && var_(s) === '/40?lage=sommar', `${n}: kommer inte till huset, ${var_(s)}`)
      await s.reload(); await s.waitForSelector('.vantan[data-klar]', { state: 'attached' }); ok((await vy(s)) === 'Hela gatan' && (await framme(s, 40)), `${n}: inte efter en omladdning`)
    }],
    ['årstid i adressen', '40?lage=vinter', juli, {}, async (s, n) => { ok((await vy(s)) === 'Hela gatan' && (await framme(s, 40)) && var_(s) === '/40?lage=vinter', `${n}: ${var_(s)}`) }],
    ['årstid efter #', '40#jul', juli, {}, async (s, n) => { ok((await syns(s)).visas === 'jul' && (await vy(s)) === 'Hela gatan' && (await framme(s, 40)) && var_(s) === '/40?lage=jul', `${n}: ${var_(s)}`) }],
    ['rör bilden under titten', '40', jul, {}, async (s, n) => { await s.mouse.click(640, 200); await s.waitForTimeout(7000); ok(!(await framme(s, 40, 100)) && var_(s) === '/', `${n}: ${var_(s)}`) }],
    ['väljer en vy under titten', '40', jul, {}, async (s, n) => { await valj(s, 'Över taken'); await s.waitForTimeout(7000); ok((await vy(s)) === 'Över taken' && var_(s) === '/?vy=taken', `${n}: ${await vy(s)}, ${var_(s)}`) }],
    ['följer någon under titten', '40', jul, {}, async (s, n) => { await valj(s, 'Följ någon'); await s.locator('.foljlista').getByRole('button', { name: 'Vegas' }).click(); await s.waitForTimeout(7000); ok(var_(s) === '/?folj=vegas', `${n}: ${var_(s)}`) }],
    ['läser guiden under titten', '40', jul, {}, async (s, n) => { if (await s.getByRole('button', { name: 'Så styr du' }).count()) await s.getByRole('button', { name: 'Så styr du' }).click(); ok((await framme(s, 40)) && (await s.locator('.guide').isVisible()), `${n}: ${var_(s)}`) }],
    ['väljer ett annat hus, och tillbaka', '40', jul, {}, async (s, n) => {
      await framme(s, 40); await valj(s, 'Hus nr 40'); await s.getByRole('button', { name: 'Nummer 12', exact: true }).first().click()
      ok((await framme(s, 12)) && var_(s) === '/?hus=12', `${n}: ${var_(s)}`)
      await s.keyboard.press('Escape'); await s.locator('.karta').waitFor({ state: 'detached' }); await s.waitForTimeout(400); ok(var_(s) === '/?hus=12' && (await framme(s, 12)), `${n}, kartan stängd: ${var_(s)}`)
      await s.reload(); await s.waitForSelector('.vantan[data-klar]', { state: 'attached' }); ok(await framme(s, 12, 500), `${n}: ?hus=12 visar inte huset direkt`)
    }],
    ['vill ha det lugnt', '40', jul, { reducedMotion: 'reduce' }, async (s, n) => { ok((await framme(s, 40, 100)) && (await fel_(s, 40)) < 0.1 && var_(s) === '/40' && !(await s.locator('.guide').count()), `${n}: ${var_(s)}`) }],
    ['kameran rörs framme vid huset', '40', juli, {}, async (s, n) => { await framme(s, 40); await s.waitForTimeout(7000); await s.mouse.move(640, 200); await s.mouse.down(); await s.mouse.move(720, 210, { steps: 4 }); await s.mouse.up(); await s.waitForTimeout(300); ok(var_(s) === '/', `${n}: ${var_(s)}`) }],
    ['telefon', '7', jul, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async (s, n) => { ok((await vy(s)) === 'Hela gatan' && (await framme(s, 7)) && var_(s) === '/7', `${n}: ${var_(s)}`); await s.waitForTimeout(7000); await granska(s, 'hus i adressen telefon'); ok(!(await s.locator('.guide').count()) && (await s.getByRole('button', { name: 'Så styr du' }).isVisible()), `${n}: guiden täcker huset`); await s.touchscreen.tap(195, 200); await s.waitForTimeout(300); ok(await s.locator('.guide').isVisible(), `${n}: guiden kommer inte när man tar över`) }],
    // Den som kommer precis före tolvslaget får se det först
    ['tolvslaget', '40', '2026-12-31T23:59:35+01:00', {}, async (s, n) => { ok(await visar(s, '^Gott nytt år 2027$', 40), `${n}: ingen önskan`); ok(!(await framme(s, 40, 100)) && var_(s) === '/40', `${n}: åkte till huset under tolvslaget`); ok(await framme(s, 40, 80000), `${n}: kommer inte till huset efteråt`) }],
    ['trycker på Tolvslaget under titten', '40?lage=nyar', '2026-12-30T21:00:00+01:00', {}, async (s, n) => {
      await s.waitForTimeout(2300); await valj(s, 'Tolvslaget'); ok(await visar(s, '^[2-6]$'), `${n}: räknar inte ner`)
      ok(!(await framme(s, 40, 100)) && var_(s) === '/40?lage=nyar', `${n}: åkte till huset under nedräkningen, ${var_(s)}`)
      await s.waitForTimeout(600); await valj(s, 'Avbryt tolvslaget'); ok(await framme(s, 40), `${n}: kommer inte till huset när tolvslaget avbryts`)
    }]
  ].map(async ([n, vag, dag, o, prova]) => { const s = await oppna({ vag, dag, ...stor, ...o }); await prova(s, `husnummer, ${n}`); await s.context().close() }))
}
// Knappen Spel blinkar till då och då, tills man har öppnat ett spel
if (gor('blink')) for (const [n, vag, o] of [['blink-dag', '?lage=dag', { viewport: { width: 1280, height: 720 } }], ['blink-jul', '?lage=jul', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
  const s = await oppna({ vag, deviceScaleFactor: 2, ...o }), kor = s.locator('.rad [data-blinkar]:visible')
  const blinkar = async () => (await kor.count()) === 1 && (await kor.textContent()) === 'Spel'
  await kor.first().waitFor()
  const antal = await kor.evaluate((e) => { const l = e.getAnimations().filter((a) => a.animationName === 'blinka'); l.forEach((a) => { a.pause(); a.currentTime = 150 }); return l.length })
  ok(antal === 1 && (await blinkar()), `${n}: knappen Spel blinkar inte`)
  await s.screenshot({ path: `${mapp}/${n}.png` })
  await s.waitForTimeout(1800)
  ok(!(await s.locator('[data-blinkar]').count()), `${n}: blinkningen tar inte slut`)
  if (n === 'blink-dag') {
    await kor.first().waitFor({ timeout: 20000 })
    ok(await blinkar(), `${n}: Spel blinkar inte en gång till`)
    await valj(s, 'Kör gokart'); await s.waitForSelector('.ram[data-spel]', { state: 'attached' })
    await s.getByRole('button', { name: /gatan/i }).first().click(); await s.waitForSelector('.ram:not([data-spel])', { state: 'attached' })
    await s.mouse.move(640, 300); await s.waitForTimeout(7000)
    ok(!(await s.locator('[data-blinkar]').count()), `${n}: blinkar fast spelet har varit öppet`)
  }
  await s.context().close()
}
await las.close(); slapp()
console.log(fel.length ? `${fel.length} av ${prov} prov fel.` : `Inga fel. ${prov} prov. Bilderna ligger i ${mapp}.`)
process.exit(fel.length ? 1 : 0)
