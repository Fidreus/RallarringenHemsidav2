// Kör gokartspelet i den riktiga sidan utan bild, i fasta steg, och tar bilder i valda ögonblick. Datorn kör spelarens kart, så samma frö ger samma bilder.
// node verktyg/spelfoto.mjs <mapp> "kvalitet=lag&lage=dag" 640x360 [val] <ögonblick>[:<bilder>] ...
//   val: bana=gatan|stora fro=5 forare=rav spel=lopp|tid|fri svar=lugn|lagom|vild max=120 (sekunder) kol=3 (karta.png) rutor=0 (utan mätare) pek=1 (som en telefon, med pekskärm)
//   ögonblick: se V nedan, eller t12.5 (sekunder efter startskottet). De tas i den ordning de händer. meny, paus och resultat visar rutorna.
//             s850 = 850 m in på varvet, på alla banor. mynning, tunnel, ovanpa, rampen, storhopp och landat finns på banor med tunnel och stort hopp.
//             m2.5 = sekunder efter att spelaren gått i mål. lage=nyar ger nattloppet, med tablåns fyrverkerier i takt med loppet
//   bilder = hur många som ritas innan fotot tas: 2 räcker på lag och mellan, hög behöver ungefär 8 för sin utjämning
// Alla bilder läggs också ihop på en karta, <mapp>/karta.png.
// node verktyg/spelfoto.mjs --prov ["kvalitet=lag"]   (och bana=stora) provar bildtakter, paus, byte av årstid, läckor, att livet på gatan får besked och att gatan är som förut efteråt
// Delar lås med de andra verktygen. FOTO_ADRESS väljer server, FOTO_TID längsta väntan i sekunder.
import { riktigaGranser } from './riktig.mjs'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { taLas } from './las.mjs'
import { startaLasare } from './lasare.mjs'
const arg = process.argv.slice(2), prov = arg[0] === '--prov'
if (prov) arg.splice(0, 1, '.foto/spel/prov-ut')
if (!/(kvalitet|lage)=/.test(arg[1] ?? '')) arg.splice(1, 0, 'kvalitet=lag') // och kvaliteten, annars tas bana= för sidans adress
if (!/^\d+x\d+$/.test(arg[2] ?? '')) arg.splice(2, 0, prov ? '480x270' : '640x360') // måttet går att utelämna
const [mapp, grund, matt, ...rest] = arg
if (!prov && !rest.length) { console.error('node verktyg/spelfoto.mjs mapp "kvalitet=lag&lage=dag" 640x360 [fro=5 ...] start sladd mal ...'); process.exit(2) }
const val = { bana: 'gatan', fro: 5, forare: 'rav', spel: 'lopp', svar: 'vild', max: 120, kol: 3, rutor: 1, pek: 0 }
const lista = rest.filter((r) => { const m = /^(\w+)=(.*)$/.exec(r); if (m) val[m[1]] = isNaN(m[2]) ? m[2] : Number(m[2]); return !m }).map((r) => { const [namn, n] = r.split(':'); return { namn, bilder: Number(n ?? (/kvalitet=(lag|mellan)/.test(grund) ? 2 : 8)) } })
const [b, h] = matt.split('x').map(Number)
mkdirSync(mapp, { recursive: true })
const slapp = await taLas()

/** I sidan: laddar spelet, visar rutorna om sidan inte gör det själv, och lägger allt som behövs i window.S. */
async function ladda(val) {
  const v = window.__varld, till = (f) => import(/* @vite-ignore */ f), text = async (f) => (await fetch(f)).text()
  const [{ Gokart }, lager, { STEG }, { tabla }] = await Promise.all([till('/src/spel/gokart/index.ts'), till('/src/spel/gokart/lager.ts'), till('/src/spel/gokart/typer.ts'), till('/src/varld/nyar/tabla.ts')])
  const S = (window.S = { v, lager, STEG, Gokart, tabla, spel: lager.spel, las: lager.lasSpel, vanta: async (f, sek = 200) => { for (let i = 0; i < sek * 20; i++) { if (f()) return true; await new Promise((r) => setTimeout(r, 50)) } throw new Error('Väntade för länge på ' + f) } })
  // Ett steg utan bild. Världen stegar tablån själv när den ritar (v.steg), men här står den stilla
  S.tick = () => { if (v.nyar) tabla.stega(1 / 60); S.g.uppdatera(1 / 60) }
  S.oppna = async (o = {}) => {
    lager.andraVal({ bana: val.bana })
    S.spel.oppna(v.lage, v.nyar)
    S.g = new Gokart({ lamna: () => v.sattUpplevelse(null), ...o })
    v.sattUpplevelse(S.g)
    // Sidan hämtar rutorna själv, men den stund det tar är olika. Två uppsättningar rutor ovanpå varandra ger konstiga bilder
    for (let i = 0; i < 200 && !document.querySelector('.rr'); i++) await new Promise((r) => setTimeout(r, 50))
    if (!document.querySelector('.rr') && val.rutor) {
      const [main, app] = [await text('/src/app/main.tsx'), await text('/src/app/App.tsx')], hitta = (t, n) => new RegExp(`"([^"]*/${n}\\.js[^"]*)"`).exec(t)[1]
      const [{ default: dom }, { default: React }, { Spelrutor }] = await Promise.all([till(hitta(main, 'react-dom_client')), till(hitta(app, 'react')), till('/src/spel/gokart/ui/Spelrutor.tsx')])
      const ram = document.createElement('div')
      ram.style.cssText = 'position:absolute;inset:0;pointer-events:none'
      document.querySelector('.bild').append(ram)
      dom.createRoot(ram).render(React.createElement(() => lager.useSpel((s) => s.oppet) && React.createElement(Spelrutor)))
    }
  }
  // Samma slump varje gång
  const slump = Math.random
  S.starta = async (o = {}) => {
    lager.andraVal({ bana: val.bana, lage: val.spel, forare: val.forare, svarighet: val.svar, hjalpratt: false, ...o })
    Math.random = () => val.fro / 2 ** 32
    S.spel.starta()
    Math.random = slump
    await S.vanta(() => S.las().skede !== 'laddar')
    if (S.las().fel) throw new Error(S.las().fel)
  }
}

/** Varje bild har ett villkor och tas första gången det stämmer, i den ordning de händer. k = spelarens kart, h = händelser i steget. */
const V = `(() => { const sigge = (l, k, d) => { const S = l.sigge, f = S && (S.x - k.x) * -Math.sin(k.rikt) + (S.z - k.z) * -Math.cos(k.rikt); return S && S.ute && f > d - 2.5 && f < d + 2.5 && Math.hypot(S.x - k.x, S.z - k.z) < d + 4 }, tak = (l, x, y, z) => l.bana.tak(x, z, y) - y; return {
  flyg: (l) => l.fas === 'inflygning' && l.tid > -7.2, start: (l) => l.fas === 'nedrakning' && l.tid > -1.4, kor: (l) => l.tid > 0.35, falt: (l) => l.tid > 3.2,
  sladd: (l, k) => k.sladd && k.sladdtid > 0.35 && k.gnista === 0, gnista: (l, k) => k.gnista === 1 && k.sladdtid > 1, orange: (l, k) => k.gnista === 2 && k.sladdtid > 1.6,
  turbo: (l, k, h) => k.turbo > 0.4 && h.length === 0 && l.tid > 4, hopp: (l, k) => k.luft && k.y - l.bana.hojd(k.x, k.z) > 0.4, landning: (l, k, h) => h.some((e) => e.typ === 'landning' && e.kart === 0),
  paket: (l, k) => { const p = l.bana.paket.find((p, i) => l.paket[i] === 0 && Math.hypot(p.x - k.x, p.z - k.z) < 6.5); return p && (p.x - k.x) * -Math.sin(k.rikt) + (p.z - k.z) * -Math.cos(k.rikt) > 4.5 },
  fick: (l, k, h) => h.some((e) => e.typ === 'fick' && e.kart === 0), traff: (l, k) => k.snurr > 0.4 && k.snurr < 0.75, krock: (l, k, h) => h.some((e) => e.typ === 'krock' && e.kart === 0 && e.styrka > 0.3),
  // Platser på gatan. På andra banor: s följt av antal meter
  ...Object.fromEntries(Object.entries({ innan: [276, 281], harnal: [294, 300], slalom: [189, 193], norr: [101, 105], ost: [163, 167], vast: [40, 44], ramp: [246, 250] }).map(([n, [a, b]]) => [n, (l, k) => l.bana.id === 'gatan' && k.s > a && k.s < b && (l.tid > 6 || b < 276)])),
  mynning: (l, k) => { const p = l.bana.punkt(k.s + 9); return tak(l, k.x, k.y, k.z) > 50 && tak(l, p.x, k.y, p.z) < 50 }, tunnel: (l, k) => { const p = l.bana.punkt(k.s - 9); return tak(l, k.x, k.y, k.z) < 50 && tak(l, p.x, k.y, p.z) < 50 },
  ovanpa: (l, k) => tak(l, k.x, k.y - 4.5, k.z) < 50 && tak(l, k.x, k.y, k.z) > 50, rampen: (l, k) => l.bana.hopp.some((h) => k.s > h.kant - 14 && k.s < h.kant - 8), storhopp: (l, k) => k.luft && l.bana.hopp.some((h) => k.s > h.kant + 3 && k.s < h.landning), landat: (l, k) => !k.luft && l.bana.hopp.some((h) => k.s > h.landning && k.s < h.landning + 14),
  fika: (l, k) => l.karts.some((o) => o.fika > 0.5 && Math.hypot(o.x - k.x, o.z - k.z) < 9 && o !== k) || k.fika > 1, boll: (l, k) => l.foremal.some((f) => f.slag === 'boll' && Math.hypot(f.x - k.x, f.z - k.z) < 7), klippare: (l, k) => l.foremal.some((f) => f.slag === 'klippare' && Math.hypot(f.x - k.x, f.z - k.z) < 7 && (f.x - k.x) * -Math.sin(k.rikt) + (f.z - k.z) * -Math.cos(k.rikt) > 2), pol: (l, k) => l.foremal.some((f) => f.slag === 'pol' && Math.hypot(f.x - k.x, f.z - k.z) < 7 && (f.x - k.x) * -Math.sin(k.rikt) + (f.z - k.z) * -Math.cos(k.rikt) > 3),
  paus: (l) => l.tid > 10, spoke: (l, k) => l.spokeLage && l.tid > 28 && Math.hypot(l.spokeLage.x - k.x, l.spokeLage.z - k.z) > 2, bulle: (l, k) => l.bana.gomda.some(([x, z], i) => !l.hittade?.[i] && Math.hypot(x - k.x, z - k.z) < 8 && (x - k.x) * -Math.sin(k.rikt) + (z - k.z) * -Math.cos(k.rikt) > 4),
  vastpa: (l, k) => k.vast > 2, losdel: (l, k, h) => h.some((e) => e.typ === 'krock' && e.kart === 0 && e.mot === 'losdel'), bakat: (l) => l.tid > 6, narkamp: (l, k) => l.tid > 5 && l.karts.filter((o) => o !== k && Math.hypot(o.x - k.x - Math.sin(k.rikt) * -5, o.z - k.z - Math.cos(k.rikt) * -5) < 3.5).length > 1,
  siggeskylt: (l, k) => { const p = l.bana.sigge.find((p) => { const d = Math.hypot(p.skylt.x - k.x, p.skylt.z - k.z); return d > 6 && d < 9 && (p.skylt.x - k.x) * -Math.sin(k.rikt) + (p.skylt.z - k.z) * -Math.cos(k.rikt) > 4 }); return !!p && l.sigge?.ute }, sigge: (l, k) => sigge(l, k, 16), siggenara: (l, k) => sigge(l, k, 6.5), siggeko: (l, k) => l.sigge?.ute && l.sigge.fart === 0 && l.karts.filter((o) => Math.hypot(o.x - l.sigge.x, o.z - l.sigge.z) < 11).length > 2,
  spinner: (l, k, h) => h.some((e) => e.typ === 'sigge' && e.kart === 0 && e.vad === 'spinner'), stopp: (l, k) => k.snurr > 0.35 && k.snurr < 0.6 && Math.hypot(l.sigge.x - k.x, l.sigge.z - k.z) < 3,
  platta: (l, k) => l.bana.turbo.some((p) => { const f = (p.x - k.x) * -Math.sin(k.rikt) + (p.z - k.z) * -Math.cos(k.rikt); const at = Math.hypot(p.x - k.x, p.z - k.z) ** 2 - f * f; return f > 5.5 && f < 8 && at > 1.4 && at < 9 }), // bredvid, så att karten inte skymmer den
  varv: (l, k, h) => h.some((e) => e.typ === 'varv' && e.kart === 0), sista: (l, k, h) => h.some((e) => e.typ === 'sistaVarvet' && e.kart === 0), mal: (l, k) => k.mal !== null && l.tid - k.mal > 0.9, runda: (l, k) => k.mal !== null && l.tid - k.mal > 3
} })()`

let kod = 0
const lasare = await startaLasare(['--autoplay-policy=no-user-gesture-required'])
try {
  const s = await lasare.newPage({ viewport: { width: b, height: h }, locale: 'sv-SE', hasTouch: !!val.pek, isMobile: !!val.pek }), t0 = Date.now(), klocka = () => ((Date.now() - t0) / 1000).toFixed(1)
  await s.addInitScript(riktigaGranser)
  s.setDefaultTimeout(Number(process.env.FOTO_TID ?? 240) * 1000)
  s.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 700)) })
  s.on('pageerror', (e) => console.log('[pageerror]', String(e.stack ?? e).slice(0, 900)))
  await s.goto(`${process.env.FOTO_ADRESS ?? 'http://localhost:5173/'}index.html?prov&ui=0&${grund}`, { waitUntil: 'domcontentloaded' })
  await s.waitForFunction('window.__varld && document.querySelector(".vantan[data-klar]")')
  await s.evaluate(ladda, val)
  if (process.env.SPEL_FORE) await s.evaluate(readFileSync(process.env.SPEL_FORE, 'utf8'))
  console.log(`världen klar på ${klocka()} s`)
  if (prov) kod = await provkor(s)
  else {
    const bilder = [], ta = async (namn) => { const f = `${mapp}/${namn}.png`; await s.screenshot({ path: f }); bilder.push([namn, f]) }
    await s.evaluate('S.oppna({ dator: true })')
    if (lista.some((o) => o.namn === 'meny')) {
      await s.evaluate('S.vanta(() => S.g.bakom)')
      await s.waitForTimeout(3000)
      // Skeletten räknas om en gång per bildruta, så utan en ny ritas kartarna kvar där de var
      await s.evaluate('S.v.stopp(); new Promise(requestAnimationFrame)')
      await s.evaluate('for (let i = 0; i < 240; i++) S.tick(); S.v.steg(1 / 60); S.v.steg(1 / 60)')
      await ta('meny')
      await s.evaluate('for (let i = 0; i < 600; i++) S.tick(); S.v.steg(1 / 60); S.v.steg(1 / 60)')
      await ta('meny2')
      await s.evaluate('S.v.start()')
    }
    await s.evaluate('S.starta()')
    await s.evaluate('S.v.stopp(); S.g.lopp.karts[0].manniska = true')
    console.log(`loppet uppställt på ${klocka()} s`)
    const kvar = new Map(lista.filter((o) => !['meny', 'resultat'].includes(o.namn)).map((o) => [o.namn, o.bilder]))
    const sok = (namn, max) => s.evaluate(({ namn, V, max }) => {
      const S = window.S, W = (S.W ??= (0, eval)(V)), l = S.g.lopp, k = l.karts[0]
      while (l.tid < max && S.las().skede === 'kor') {
        let h = []
        const vanlig = l.handelser
        l.handelser = () => (h = [...vanlig.call(l)])
        try { S.tick() } finally { l.handelser = vanlig }
        for (const n of namn) if (/^t[\d.]+$/.test(n) ? l.tid >= Number(n.slice(1)) : /^s[\d.]+$/.test(n) ? l.tid > 0 && k.s >= Number(n.slice(1)) && k.s < Number(n.slice(1)) + 4 : /^m[\d.]+$/.test(n) ? k.mal !== null && l.tid - k.mal >= Number(n.slice(1)) : W[n]?.(l, k, h)) return n
      }
      return null
    }, { namn, V, max })
    // Långsamma bilder drar ut på rutans rörelse in: vänta tills den står still
    const stilla = () => s.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime < 1e5).map((a) => a.finished.catch(() => 0))).then(() => 0))
    for (;;) {
      if (!kvar.size) break
      const n = await sok([...kvar.keys()], val.max)
      if (!n) break
      const i = await s.evaluate(({ n, bilder }) => {
        const S = window.S, l = S.g.lopp, k = l.karts[0], t = performance.now()
        if (/bakat|spoke/.test(n)) { S.g.bakat = true; for (let i = 0; i < 5; i++) S.tick() }
        for (let i = 0; i < bilder; i++) S.v.steg(1 / 60)
        S.g.bakat = null
        const i = S.v.info, r = (x) => Math.round(x * 10) / 10
        return { bild: n, t: r(l.tid), s: r(k.s), sida: r(k.sida), plats: k.plats, fart: r(k.fart), ms: Math.round((performance.now() - t) / bilder), trianglar: i.trianglar, anrop: i.anrop, kam: S.v.kamera.position.toArray().map(r), fel: i.fel }
      }, { n, bilder: kvar.get(n) })
      if (n === 'paus') {
        await s.evaluate('S.spel.paus(); for (let i = 0; i < 90; i++) S.tick(); S.v.steg(1 / 60); S.v.steg(1 / 60)') // motivet ska hinna glida undan
        await s.waitForTimeout(1500)
        await stilla()
      }
      await ta(n)
      await s.evaluate('S.spel.fortsatt(); S.v.stopp()')
      kvar.delete(n)
      console.log(JSON.stringify(i))
    }
    if (kvar.size) console.log(`hände aldrig inom ${val.max} s: ${[...kvar.keys()].join(', ')}`)
    if (lista.some((o) => o.namn === 'resultat')) {
      const skede = await s.evaluate('(() => { for (let i = 0; i < 60 * 300 && S.las().skede === "kor"; i++) S.tick(); for (let i = 0; i < 90; i++) S.tick(); S.v.steg(1 / 60); S.v.steg(1 / 60); return S.las().skede })()')
      if (skede !== 'resultat') console.log('FEL loppet tog aldrig slut, skedet är', skede)
      await s.waitForTimeout(3000); await stilla()
      await ta('resultat')
    }
    const u = await lasare.newPage({ viewport: { width: b * Math.min(val.kol, bilder.length), height: h * Math.ceil(bilder.length / val.kol) } })
    await u.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${val.kol},${b}px);background:#000}div{position:relative;height:${h}px}span{position:absolute;right:0;bottom:0;background:#000b;color:#fff;font:12px sans-serif;padding:2px 6px}</style>${bilder.map(([n, f]) => `<div><img src="data:image/png;base64,${readFileSync(f).toString('base64')}"><span>${n}</span></div>`).join('')}`)
    writeFileSync(`${mapp}/karta.png`, await u.screenshot())
    console.log(`klart på ${klocka()} s, ${mapp}/karta.png`)
  }
} catch (e) { console.log('FEL', String(e.stack ?? e).slice(0, 900)); kod = 1 } finally { await lasare.close(); slapp() }
process.exit(kod)

/** Det som bara går att prova i sidan. */
async function provkor(s) {
  let fel = 0
  const ok = (bra, text) => { console.log(`${bra ? '  ok  ' : '  FEL '} ${text}`); if (!bra) fel++ }, i = (f, a) => s.evaluate(f, a)
  // Näten räknas för sig: de som lever fast de inte finns i scenen. Världen ritar nya bitar av sig själv medan man kör, och de ska inte räknas som läckor
  await i(async () => {
    const { EventDispatcher } = await import(performance.getEntriesByType('resource').find((r) => /three_webgpu\.js/.test(r.name)).name), E = EventDispatcher.prototype, { addEventListener, dispatchEvent } = E, lever = new Set()
    E.addEventListener = function (typ, f) { if (typ === 'dispose' && this.isBufferGeometry) lever.add(this); return addEventListener.call(this, typ, f) }
    E.dispatchEvent = function (e) { if (e.type === 'dispose') lever.delete(this); return dispatchEvent.call(this, e) }
    window.S.losa = () => { const kvar = new Set(lever); window.S.v.scen.traverse((o) => kvar.delete(o.geometry)); return kvar.size }
  })
  const minne = () => i('(({ texturer, program }) => ({ geometrier: S.losa(), texturer, program }))(S.v.info)'), nara = (a, b) => Math.hypot(...a.map((x, i) => x - b[i])) < 1e-3
  const vy = () => i('({ plats: S.v.kamera.position.toArray(), blick: S.v.kamera.quaternion.toArray().slice(0, 4), fov: S.v.kamera.fov, barn: S.v.scen.children.filter((o) => o.name !== "trakten").length, pekare: S.v.duk.style.cursor })')
  const oppna = async () => { await i('S.oppna({ dator: true })'); await i('S.vanta(() => S.g.bakom)'); await i('new Promise((r) => setTimeout(r, 1200))') }
  const stang = async () => { await i('S.spel.avsluta()'); await i('new Promise((r) => setTimeout(r, 300))') }
  await i('S.v.sattUpplevelse(null)') // sidans egen styrning lämnar scenen när spelet öppnas, med sin ring på marken
  const fore = await vy(), m0 = await minne()

  console.log('\nöppna, köra och stänga')
  // Världens liv ska få veta det: då går Sigge på banan och inte på gatan samtidigt
  await i('(() => { const l = S.v.liv; S.sagt = []; if (l) { const f = l.lopp; l.lopp = (p, k) => { if (S.sagt.at(-1) !== p) S.sagt.push(p); f.call(l, p, k) } } })()')
  const gatan = () => i('(() => { S.v.steg(1 / 60); const l = S.v.liv; return l && { sigge: l.foljbara.find((f) => f.id === "sigge")?.finns(), bilar: l.foljbara.filter((f) => ["v70", "ladcykel", "lastare"].includes(f.id) && f.finns()).length } })()')
  const g0 = await gatan()
  await oppna()
  ok(await i('S.las().skede === "meny" && S.g.lopp === null'), 'menyn visas med ett lopp bakom')
  const g1 = await gatan()
  const max = []
  for (const varv of [1, 2, 3, 4, 5]) {
    if (varv > 1) await oppna()
    await i('S.starta({ lage: "lopp" })')
    await i('for (let j = 0; j < 60 * 12; j++) S.v.upplevelse.uppdatera(1 / 60); S.v.steg(1 / 60)')
    if (varv === 1) ok(await i('S.g.lopp.karts.length === 6 && S.las().skede === "kor" && !S.las().fel'), 'loppet går med sex kartar')
    max.push(await minne())
    await stang()
    max.push(await minne())
  }
  const e = await vy(), g2 = await gatan(), sagt = (await i('S.sagt')).join()
  if (g0) ok(sagt === Array(5).fill('true,false').join() && g0.sigge && !g1.sigge && !g1.bilar && g2.sigge, `livet på gatan får veta när spelet öppnas och stängs (${sagt}), Sigge på gatan: ${[g0, g1, g2].map((g) => (g.sigge ? 'ja' : 'nej')).join(', ')}`)
  else ok(false, 'världen har inget liv')
  ok(e.barn === fore.barn, `inget kvar i scenen utom trakten, som får stå kvar (${fore.barn} före, ${e.barn} efter)`)
  ok(e.fov === fore.fov && e.pekare === fore.pekare, `bildvinkel och pekare tillbaka (${e.fov})`)
  ok(await i('!S.las().oppet && !document.querySelector(".rr")') || val.rutor === 0, 'rutorna är borta')
  // Första gången skapas sådant som delas och ligger kvar, så det är andra och femte gången som jämförs
  const siffror = (m) => `${m.geometrier}/${m.texturer}/${m.program}`, vaxer = (a, b) => b.geometrier > a.geometrier || b.texturer > a.texturer || b.program > a.program
  ok(!vaxer(max[3], max[9]) && !vaxer(max[2], max[8]), `inget minne som växer (näten är de som inte finns i scenen): ${siffror(m0)} före, stängt ${[1, 3, 5, 7, 9].map((j) => siffror(max[j])).join(', ')} (nät/texturer/program), i spel ${[0, 2, 4, 6, 8].map((j) => siffror(max[j])).join(', ')}`)
  void nara

  console.log('\nbildtakter')
  await oppna()
  const korning = (hz) => i(async (hz) => {
    const { S } = window
    await S.starta({ lage: 'lopp' })
    S.v.stopp()
    const l = S.g.lopp, k = l.karts[0], n = [], kam = S.v.kamera.position
    let fx = 0, fz = 0, kx = 0, kz = 0
    const nod = S.v.scen.getObjectByName(`gokart ${k.forare}`).parent
    let ms = 0, bilder = 0
    while (l.tid < 20) {
      const t = performance.now()
      S.g.uppdatera(1 / hz)
      if (l.tid > 0) { ms += performance.now() - t; bilder++ }
      const p = nod.position, d = Math.hypot(p.x - fx, p.z - fz) * hz, c = Math.hypot(kam.x - kx, kam.z - kz) * hz
      // Utan ryck och snurr: farten på bilden mot farten i reglerna
      if (l.tid > 2 && !k.snurr && !k.luft) n.push([d - Math.hypot(k.vx, k.vz), c])
      fx = p.x; fz = p.z; kx = kam.x; kz = kam.z
    }
    const kast = n.map(([d]) => Math.abs(d)).sort((a, b) => a - b), ryck = n.slice(1).map((x, j) => Math.abs(x[1] - n[j][1])).sort((a, b) => a - b), q = (a, p) => Math.round(a[Math.floor(a.length * p)] * 100) / 100
    return { hz, ms: Math.round((ms / bilder) * 100) / 100, x: k.x, z: k.z, tid: l.tid, avvik: [q(kast, 0.5), q(kast, 0.95)], ryck: [q(ryck, 0.5), q(ryck, 0.95)] }
  }, hz)
  const k = []
  for (const hz of [30, 60, 144]) { k.push(await korning(hz)); console.log('      ', JSON.stringify(k.at(-1))); await i('S.v.start(); S.spel.tillMenyn(); S.vanta(() => S.g.bakom)') }
  ok(k.every((a) => Math.hypot(a.x - k[0].x, a.z - k[0].z) < 1), `samma lopp i 30, 60 och 144 bilder per sekund (${k.map((a) => `${a.x.toFixed(2)};${a.z.toFixed(2)}`).join('  ')})`)

  console.log('\npaus och avbrott')
  await i('S.starta({ lage: "lopp" })')
  const p = await i(async () => {
    const { S } = window, g = S.g, l = g.lopp, ut = {}
    S.v.stopp()
    for (let j = 0; j < 900; j++) g.uppdatera(1 / 60)
    const t0 = l.tid
    S.spel.paus()
    for (let j = 0; j < 300; j++) g.uppdatera(1 / 60)
    ut.paus = l.tid - t0
    ut.skede = S.las().skede
    S.spel.fortsatt()
    g.uppdatera(0); ut.noll = l.tid - t0
    g.uppdatera(9); ut.lang = l.tid - t0
    S.v.start()
    return ut
  })
  ok(p.paus === 0 && p.skede === 'paus', 'klockan står still i pausen')
  ok(p.noll === 0 && p.lang <= 0.2501, `efter nio sekunders avbrott går spelet ${p.lang.toFixed(3)} s framåt, inte nio`)
  // På telefon täcker pausen hela bilden: då ska ingenting ritas, men allt ska vakna igen
  const ritade = () => i(async () => { const { v } = window.S, steg = v.steg; let n = 0; v.steg = (dt) => { n++; steg.call(v, dt) }; await new Promise((r) => setTimeout(r, 1500)); delete v.steg; return n })
  await s.setViewportSize({ width: 390, height: 844 })
  await i('S.spel.paus()'); await s.waitForTimeout(2000)
  const vilar = await ritade()
  await i('S.spel.fortsatt()')
  const vaken = await ritade()
  ok(vilar === 0 && vaken > 0, `ingen bild ritas bakom en ruta som täcker allt (${vilar} i pausen, ${vaken} när man kör vidare)`)
  await s.setViewportSize({ width: b, height: h })
  await i('S.spel.paus(); S.spel.korIgen()'); await i('S.vanta(() => S.las().skede === "kor" && S.g.lopp)')
  ok(await i('S.g.lopp.fas === "nedrakning" || S.g.lopp.fas === "inflygning"'), 'kör igen börjar om')

  console.log('\ntid och fri körning')
  const sp = await i(async () => {
    const { S } = window
    S.spel.tillMenyn(); await S.vanta(() => S.g.bakom)
    await S.starta({ lage: 'tid' })
    S.v.stopp()
    const l = S.g.lopp, ut = { karts: l.karts.length }
    if (l.bana.regler.varv.tid === 1) l.karts[0].manniska = true // annars sparas inget spöke till nästa gång
    for (let j = 0; j < 60 * 45 && !l.varvtider?.length; j++) S.g.uppdatera(1 / 60)
    for (let j = 0; j < 120; j++) S.g.uppdatera(1 / 60)
    ut.spoke = !!l.spokeLage; ut.tid = l.tid
    for (let j = 0; j < 60 * 300 && S.las().skede === 'kor'; j++) S.g.uppdatera(1 / 60)
    ut.skede = S.las().skede; ut.rekord = S.las().resultat?.bastaVarv; ut.vantan = l.tid - l.karts[0].mal
    S.v.steg(1 / 60)
    // Är hela loppet ett enda varv kommer spöket nästa gång man kör
    if (l.bana.regler.varv.tid === 1) {
      S.spel.korIgen(); await S.vanta(() => S.las().skede === 'kor' && S.g.lopp !== l)
      for (let j = 0; j < 60 * 15 && S.g.lopp.tid < 3; j++) S.g.uppdatera(1 / 60)
      ut.spoke = !!S.g.lopp.spokeLage; ut.tid = S.g.lopp.tid
      S.v.steg(1 / 60)
    }
    S.v.start()
    S.spel.tillMenyn(); await S.vanta(() => S.g.bakom)
    await S.starta({ lage: 'fri' })
    ut.fri = S.g.lopp.karts.length; ut.gomda = S.g.lopp.gomda?.length
    S.v.steg(1 / 60)
    return ut
  })
  ok(sp.karts === 1 && sp.skede === 'resultat' && sp.rekord > 0, `tidskörning går i mål, bästa varv ${sp.rekord?.toFixed(2)} s`)
  ok(sp.spoke, `spöket från första varvet kör med (${sp.tid.toFixed(1)} s)`)
  ok(/lage=nyar/.test(grund) ? sp.vantan >= 6 && sp.vantan < 7.5 : sp.vantan < 7.5, `resultatet kommer ${sp.vantan.toFixed(1)} s efter målgången${/lage=nyar/.test(grund) ? ', när saluten har brunnit ut' : ''}`)
  ok(sp.fri === 1, 'fri körning startar')

  console.log('\nbyta årstid mitt i')
  await i('S.v.sattLage(S.v.lage === "dag" ? "jul" : "dag")')
  await i('S.vanta(() => S.g.bakom)')
  ok(await i('S.las().skede === "meny" && S.las().arstid === S.v.lage && S.g.lopp === null'), `tillbaka i menyn, nu ${await i('S.v.lage')}`)
  await i('S.starta({ lage: "lopp" })')
  ok(await i('S.g.lopp.val.arstid === S.v.lage'), 'loppet går i den nya årstiden')

  console.log('\nnattlopp på nyår')
  const natt = () => i('({ skede: S.las().skede, nyar: S.las().nyar, arstid: S.las().arstid, ruta: !!document.querySelector(".rr[data-nyar]"), ljus: !!S.v.scen.getObjectByName("nattljus"), malet: S.tabla.igang.filter((q) => q.nr && q.fran === "malet").length })')
  const hamtad = () => i('performance.getEntriesByType("resource").some((r) => /gokart\\/bild\\/natt\\.ts/.test(r.name))')
  // Börjar provet i dag är det redan jul här, med ett lopp i gång. Då händer inget av sattLage
  await i('if (S.v.lage === "jul" && !S.v.nyar) S.spel.tillMenyn(); else S.v.sattLage("jul", false)'); await i('S.vanta(() => S.g.bakom && S.las().arstid === "jul" && !S.las().nyar)')
  const j = await natt()
  ok(!j.ljus && !j.ruta && (/lage=nyar/.test(grund) || !(await hamtad())), 'i jul finns inget av nattloppet, och det har inte ens hämtats')
  await i('S.v.sattLage("jul", true)'); await i('S.vanta(() => S.g.bakom && S.las().nyar)')
  const ny = await natt()
  ok(ny.skede === 'meny' && ny.arstid === 'jul' && ny.ljus && (ny.ruta || !val.rutor), 'från jul till nyår: tillbaka i menyn, med ljuset längs banan')
  const salut = await i(async () => {
    const { S } = window, t = S.tabla, egen = Object.hasOwn(t, 'salut'), f = t.salut, ut = { saluter: [] }
    t.salut = function (x, z, kraft, ...a) { ut.saluter.push(kraft); return f.call(this, x, z, kraft, ...a) }
    await S.starta({ lage: 'lopp' })
    S.v.stopp()
    const l = S.g.lopp
    for (let j = 0; j < 60 * 300 && l.karts[0].mal === null; j++) S.tick()
    ut.plats = l.karts[0].plats
    for (let j = 0; j < 60 * 2; j++) S.tick()
    ut.malet = t.igang.filter((q) => q.nr && q.fran === 'malet').length
    const remsa = document.querySelector('.rr-rop[data-slag="remsa"][data-pa]')?.getBoundingClientRect()
    ut.remsa = remsa ? remsa.top / innerHeight : null
    S.v.steg(1 / 60)
    S.v.start()
    S.spel.tillMenyn(); await S.vanta(() => S.g.bakom)
    S.v.stopp()
    for (let j = 0; j < 60 * 12; j++) S.tick()
    ut.efter = t.igang.filter((q) => q.nr && q.fran === 'malet').length
    S.v.start()
    if (egen) t.salut = f; else delete t.salut
    return ut
  })
  ok(salut.saluter.length === (salut.plats === 1 ? 1 : 2) && salut.malet > 0 && !salut.efter, `en salut för plats ${salut.plats}${salut.plats === 1 ? '' : ' och en liten för ledaren'} (${salut.saluter}), och tyst när man har lämnat loppet`)
  if (val.rutor) ok(salut.remsa > 0.7, `remsan I mål ligger längst ner och lämnar himlen fri (${salut.remsa?.toFixed(2)} av höjden)`)
  await i('S.v.sattLage("jul", false)'); await i('S.vanta(() => S.g.bakom && !S.las().nyar)')
  const jo = await natt()
  ok(jo.skede === 'meny' && !jo.ljus && !jo.ruta, 'och tillbaka till jul utan att något ligger kvar')
  await stang()

  console.log('\nmed tangenterna')
  await i('S.oppna()'); await i('S.vanta(() => S.g.bakom)')
  if (val.rutor) {
    await i('S.lager.andraVal({ lage: "fri" })')
    await s.locator('.rr-stor').click()
    await i('S.vanta(() => S.las().skede === "kor" && S.g.lopp)')
    ok(await i('S.g.lopp.val.lage === "fri"'), 'knappen Kör startar')
    await s.keyboard.press('Enter')
    await i('S.vanta(() => S.g.lopp.fas === "kor", 60)')
    // Spelets klocka räknas, inte väggens: en upptagen dator hinner bara med några få bilder
    const a = await i('(({ x, z, rikt }) => ({ x, z, rikt, tid: S.g.lopp.tid }))(S.g.lopp.karts[0])')
    await s.keyboard.down('ArrowUp'); await i(`S.vanta(() => S.g.lopp.tid > ${a.tid + 2}, 60)`)
    const c = await i('(({ x, z, rikt, fart }) => ({ x, z, rikt, fart }))(S.g.lopp.karts[0])')
    await s.keyboard.down('ArrowLeft'); await s.waitForTimeout(500)
    const d = await i('S.g.lopp.karts[0].hjul')
    await s.keyboard.up('ArrowLeft'); await s.keyboard.up('ArrowUp')
    ok(Math.hypot(c.x - a.x, c.z - a.z) > 3 && c.fart > 3, `gasen drar ${Math.hypot(c.x - a.x, c.z - a.z).toFixed(1)} m på två sekunder`)
    ok(d < -0.3, `vänster styr åt vänster (${d.toFixed(2)})`)
    await i('S.v.stopp()') // utan bilder i vägen kommer trycken så tätt som de gör på riktigt
    await s.keyboard.press('Escape')
    ok(await i('S.las().skede === "paus"'), 'Escape pausar')
    await s.keyboard.press('Space')
    ok(await i('S.las().skede === "paus"'), 'ett tryck som var på väg när rutan kom räknas inte')
    await s.waitForTimeout(700)
    await s.keyboard.press('Escape')
    ok(await i('S.las().skede === "kor"'), 'Escape igen fortsätter')
    // Bilden står fortfarande still, som när datorn går i vila eller världen byggs om
    await i('S.vanta(() => S.las().skede === "paus", 30)')
    ok(true, 'utan nya bilder blir det paus')
    await i('S.v.start()')
  }
  if (process.env.SPEL_NIVA) {
    const nyar = /lage=nyar/.test(grund)
    await i('S.spel.paus(); S.spel.tillMenyn()'); await i('S.vanta(() => S.g.bakom)')
    if (nyar) { await i('S.v.sattLage("jul", true)'); await i('S.vanta(() => S.g.bakom && S.las().nyar)') }
    await i('S.starta({ lage: "lopp" })')
    console.log('\nbyta kvalitet mitt i')
    await i('for (let j = 0; j < 900; j++) S.g.uppdatera(1 / 60)')
    const t = await i('S.g.lopp.tid')
    await i((k) => window.S.v.sattKvalitet(k), process.env.SPEL_NIVA)
    await i('S.vanta(() => S.g.lopp && /klar/.test(S.las().pausorsak ?? ""))')
    ok(await i('S.las().skede === "paus" && document.querySelector(".rr-orsak")?.textContent.includes("klar")'), 'loppet väntar i paus och säger när bilden är klar')
    await i('S.spel.fortsatt()'); await i('S.vanta(() => S.las().skede === "kor")')
    const u = await i('S.g.lopp.tid')
    ok(u >= t && u < t + 8, `loppet fortsätter där det var (${t.toFixed(1)} s, ${u.toFixed(1)} s efteråt)`)
    if (nyar) ok((await natt()).ljus && await i('S.tabla.mangd === 1'), 'och nattens ljus och dånet runt om är kvar')
  }
  await stang()
  ok((await i('S.v.info.fel')).length === 0, 'inga fel i världen')

  console.log('\ngrafiken försvinner mitt i')
  await i('S.oppna()'); await i('S.vanta(() => S.g.bakom)'); await i('S.starta({ lage: "lopp" })')
  if (await i('(() => { const f = S.v.duk.getContext("webgl2")?.getExtension("WEBGL_lose_context"); f?.loseContext(); return !!f })()')) {
    await i('S.vanta(() => S.las().borta, 20)')
    await s.waitForTimeout(300)
    ok(await i('S.las().skede === "paus" && !document.querySelector(".rr")'), 'det blir paus, och spelets rutor lämnar plats för sidans eget besked')
  }
  console.log(fel ? `\n${fel} fel` : '\nAllt stämmer')
  return fel ? 1 : 0
}
