// Kör snöbollskriget i den riktiga sidan utan bild, i fasta steg, och tar bilder i valda ögonblick. Datorn spelar åt spelaren, så samma frö ger samma bilder.
// node verktyg/snokrigfoto.mjs <mapp> "kvalitet=mellan&lage=vinter" 1280x720 [val] <ögonblick>[:<bilder>] ...
//   val: fro=5 figur=tofsen|luvan|flatan|rutan svar=lugn|lagom|vild max=240 (sekunder) kol=3 (karta.png) rutor=0 (utan mätare) pek=1 (som en telefon, med pekskärm) jmf=1 (mäter samma vy utan spelet: trianglar/ritanrop + skuggkartor)
//   ögonblick: se V nedan, eller t45 (sekunder in i matchen, t-2.9 är i nedräkningen). De tas i den ordning de händer. meny, paus och resultat visar rutorna.
//              De som heter något i STALL ställs upp: spelaren flyttas till rätt plats, så att motivet säkert syns.
//   bilder = hur många som ritas innan fotot tas: 2 räcker på lag och mellan, hög behöver ungefär 8 för sin utjämning
// Alla bilder läggs också ihop på en karta, <mapp>/karta.png.
// node verktyg/snokrigfoto.mjs --prov ["kvalitet=lag&lage=jul"] går igenom spelet som en spelare: startar, går, siktar, träffar, tar flaggan, blir nersnöad, pausar, slutar. Och provar
//   bildtakter, läckor, byte av årstid, att livet på gatan får besked och att gatan är som förut efteråt. SPEL_NIVA=mellan byter också kvalitet, precis när matchen startas och mitt i den.
// Delar lås med de andra verktygen. FOTO_ADRESS väljer server, FOTO_TID längsta väntan i sekunder.
import { riktigaGranser } from './riktig.mjs'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { taLas } from './las.mjs'
import { startaLasare } from './lasare.mjs'
const arg = process.argv.slice(2), prov = arg[0] === '--prov'
if (prov) arg.splice(0, 1, '.foto/krig/prov-ut')
if (!/(kvalitet|lage)=/.test(arg[1] ?? '')) arg.splice(1, 0, 'kvalitet=lag&lage=jul')
if (!/^\d+x\d+$/.test(arg[2] ?? '')) arg.splice(2, 0, prov ? '960x540' : '1280x720')
const [mapp, grund, matt, ...rest] = arg
if (!mapp || (!prov && !rest.length)) { console.log('node verktyg/snokrigfoto.mjs <mapp> "kvalitet=mellan&lage=vinter" 1280x720 <ögonblick>... (se överst i filen)'); process.exit(1) }
const val = { fro: 5, figur: 'tofsen', svar: 'lagom', max: 240, kol: 3, rutor: 1, pek: 0, jmf: 0 }
const lista = rest.filter((r) => { const m = /^(\w+)=(.*)$/.exec(r); if (m) val[m[1]] = isNaN(m[2]) ? m[2] : Number(m[2]); return !m }).map((r) => { const [namn, n] = r.split(':'); return { namn, bilder: Number(n ?? (/kvalitet=(lag|mellan)/.test(grund) ? 2 : 8)) } })
const [b, h] = matt.split('x').map(Number)
if (!prov) mkdirSync(mapp, { recursive: true })
const slapp = await taLas()

/** I sidan: laddar spelet och lägger allt som behövs i window.S. */
async function ladda(val) {
  const v = window.__varld, till = (f) => import(/* @vite-ignore */ f)
  const [{ skapaSokvag }, { skapaFysik }, { Snokrig }, lager, Ty, { tabla }] = await Promise.all([till('/src/spel/snokrig/sokvag.ts'), till('/src/spel/snokrig/fysik.ts'), till('/src/spel/snokrig/index.ts'), till('/src/spel/snokrig/lager.ts'), till('/src/spel/snokrig/typer.ts'), till('/src/varld/nyar/tabla.ts')])
  const S = (window.S = { v, lager, Ty, tabla, spel: lager.krig, las: lager.lasKrig, vanta: async (f, sek = 200) => { for (let i = 0; i < sek * 20; i++) { if (f()) return true; await new Promise((r) => setTimeout(r, 50)) } throw new Error('Väntade för länge på ' + f) } })
  // Ett steg utan bild. Världen stegar tablån själv när den ritar (v.steg), men här står den stilla
  S.tick = () => { if (v.nyar) tabla.stega(1 / 60); S.g.uppdatera(1 / 60) }
  /** Ritar en bild. Världen ritas om först i webbläsarens nästa bildruta, så två i rad utan väntan ger samma bild. */
  S.bild = async (dt) => { await new Promise(requestAnimationFrame); v.steg(dt) }
  S.oppna = async (o = {}) => {
    S.forut = new Set(v.scen.children)
    S.spel.oppna(v.lage, v.nyar)
    S.g = new Snokrig({ lamna: () => v.sattUpplevelse(null), ...o })
    v.sattUpplevelse(S.g)
    for (let i = 0; i < 200 && val.rutor && !document.querySelector('.sk'); i++) await new Promise((r) => setTimeout(r, 50))
  }
  // Samma slump varje gång
  const slump = Math.random
  S.starta = async (o = {}) => {
    lager.andraVal({ figur: val.figur, svarighet: val.svar, ...o })
    Math.random = () => val.fro / 2 ** 32
    S.spel.starta()
    Math.random = slump
    await S.vanta(() => S.las().skede !== 'laddar')
    if (S.las().fel) throw new Error(S.las().fel)
  }
  /** Meter framför det röda fortet och åt höger sett därifrån, till världen. */
  S.plats = (m, fram, hoger) => { const b = m.falt.baser[0], F = Math.sin(m.falt.rikt), C = Math.cos(m.falt.rikt); return [b.x + F * fram - C * hoger, b.z + C * fram + F * hoger] }
  /** Kör n steg medan spelaren gör det här. Utelämnat = står stilla och tittar mot (x, z). */
  S.gor = (n, f) => { S.g.fjarr = f; for (let i = 0; i < n; i++) S.tick(); S.g.fjarr = null }
  S.stall = (m, x, z, mot, lut = 0) => { const s = m.spelare[0]; Object.assign(s, { x, z, vx: 0, vz: 0, rikt: mot === undefined ? m.falt.rikt : mot, lut }); return s }
  /** Styrning som går runt murarna till (x, z), som datorspelarna. */
  S.ga = (m, x, z) => { const s = m.spelare[0], l = skapaSokvag(m.falt, skapaFysik(m.falt, m.liv, m.lastare)).sok(s.x, s.z, x, z) ?? [[x, z]]; return () => { while (l.length > 1 && Math.hypot(l[0][0] - s.x, l[0][1] - s.z) < 0.2) l.shift(); const d = Math.hypot(l[0][0] - s.x, l[0][1] - s.z); return { ...Ty.STILLA, rikt: Math.atan2(l[0][0] - s.x, l[0][1] - s.z), gaZ: l.length > 1 ? 1 : Math.min(1, d * 4) } } }
  S.mot = (s, p) => Math.atan2(p.x - s.x, p.z - s.z)
}

/** Varje bild har ett villkor och tas första gången det stämmer, i den ordning de händer. s = spelaren, h = händelser i steget. */
const V = `({
  klocka: (m) => m.fas === 'nedrakning' && m.tid > -1.6, start: (m) => m.tid > 0.8, mur: (m) => m.tid > 9, sikte: (m) => m.tid > 6, krama: (m) => m.tid > 12, overblick: (m) => m.tid > 24, paus: (m) => m.tid > 28,
  full: (m, s) => m.tid > 20 && m.bollar.length > 2 && !s.nersnoad, kast: (m, s, h) => m.tid > 5 && h.some((e) => e.typ === 'kast' && e.av === 0),
  fulltraff: (m, s, h) => h.some((e) => e.typ === 'traff' && e.av === 0), aj: (m, s, h) => h.some((e) => e.typ === 'traff' && e.pa === 0 && !e.nersnoad), nersnoad: (m, s, h) => m.tid > 15 && m.fas === 'match', varm: (m, s) => s.nersnoad && s.varm > 0.4,
  flaggan: (m, s) => m.tid > 32 && m.fas === 'match' && m.flaggor[1].hemma, flaggtjuv: (m) => m.spelare.some((s) => s.bar !== null && s.id > 0),
  johnny: (m) => m.lastare.ute && m.lastare.blad > 0.9, driva: (m) => m.tid > 62, sigge: (m) => m.sigge.hallning === 'sitt', siggekommer: (m) => m.sigge.ute && m.sigge.hallning === 'ga',
  slut: (m) => m.fas === 'slut'
})`
/** Ställer upp motivet. Ger datorn tillbaka spelaren efteråt. */
const STALL = `({
  sikte: (m) => { const s = S.stall(m, ...S.plats(m, 1.9, 1.1)), q = m.spelare.slice(4).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0]; S.gor(48, () => ({ ...S.Ty.STILLA, rikt: S.mot(s, q), lut: 0.22, kasta: true })) ; S.hall = { ...S.Ty.STILLA, rikt: S.mot(s, q), lut: 0.22, kasta: true } },
  mur: (m) => { S.stall(m, ...S.plats(m, 1.15, 0.2)); S.hall = { ...S.Ty.STILLA, rikt: m.falt.rikt, lut: 0.05, huk: true }; S.gor(50, () => S.hall) },
  krama: (m) => { const s = S.stall(m, ...S.plats(m, 1.1, -0.6)); s.bollar = 2; S.hall = { ...S.Ty.STILLA, rikt: m.falt.rikt + 0.3, gor: true }; S.gor(70, () => S.hall) },
  nersnoad: (m) => { const s = S.stall(m, ...S.plats(m, 4, -1.5)); s.nersnoad = true; s.sno = S.Ty.MEST_SNO; S.hall = { ...S.Ty.STILLA, rikt: m.falt.rikt + Math.PI - 0.3, gaZ: 1 }; S.gor(20, () => S.hall) },
  flaggan: (m) => { const f = m.flaggor[1], b = m.falt.baser[1], s = S.stall(m, f.x + (f.x - b.x) * 0.5, f.z + (f.z - b.z) * 0.5); s.nersnoad = false; s.sno = 0; s.fredad = 9; S.gor(40, S.ga(m, f.x, f.z)); const r = m.falt.baser[0]; S.hall = null; const ga = S.ga(m, r.x, r.z); S.gor(70, ga); S.hall = { ...ga() } },
  johnny: (m) => { const q = m.lastare, s = S.stall(m, ...S.plats(m, 2.6, -1)); s.fredad = 9; S.hall = { ...S.Ty.STILLA, rikt: S.mot(s, q) }; S.gor(8, () => S.hall) },
  driva: (m) => { const s = S.stall(m, ...S.plats(m, 2.2, -1)), d = m.falt.murar.find((q) => q.besok === 0); s.fredad = 9; S.hall = { ...S.Ty.STILLA, rikt: S.mot(s, d) }; S.gor(30, () => S.hall) },
  sigge: (m) => { const q = m.sigge, R = m.falt.rikt, s = S.stall(m, q.x - Math.sin(R - 0.5) * 3.4, q.z - Math.cos(R - 0.5) * 3.4); s.fredad = 9; S.hall = { ...S.Ty.STILLA, rikt: S.mot(s, q), lut: -0.1 }; S.gor(40, () => S.hall) },
  slut: () => { for (let i = 0; i < 150; i++) S.tick() }
})`

let kod = 0
const lasare = await startaLasare(['--autoplay-policy=no-user-gesture-required'])
try {
  const s = await lasare.newPage({ viewport: { width: b, height: h }, locale: 'sv-SE', hasTouch: !!val.pek, isMobile: !!val.pek }), t0 = Date.now(), klocka = () => ((Date.now() - t0) / 1000).toFixed(1), larm = []
  await s.addInitScript(riktigaGranser)
  s.setDefaultTimeout(Number(process.env.FOTO_TID ?? 240) * 1000)
  s.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver|^gat[^:]*: .*\d ms/.test(m.text())) { larm.push(m.text()); console.log(`[${m.type()}]`, m.text().slice(0, 700)) } })
  s.on('pageerror', (e) => { larm.push(String(e)); console.log('[pageerror]', String(e.stack ?? e).slice(0, 900)) })
  await s.goto(`${process.env.FOTO_ADRESS ?? 'http://localhost:5173/'}index.html?prov&ui=0&${grund}`, { waitUntil: 'domcontentloaded' })
  await s.waitForFunction('window.__varld && document.querySelector(".vantan[data-klar]")')
  await s.evaluate(ladda, val)
  if (process.env.SPEL_FORE) await s.evaluate(readFileSync(process.env.SPEL_FORE, 'utf8'))
  console.log(`världen klar på ${klocka()} s`)
  if (prov) kod = await provkor(s, larm)
  else {
    const bilder = [], ta = async (namn) => { const f = `${mapp}/${namn}.png`; await s.screenshot({ path: f }); bilder.push([namn, f]) }
    await s.evaluate('S.oppna({ dator: true })')
    if (lista.some((o) => o.namn === 'meny')) {
      await s.evaluate('S.vanta(() => S.g.bakom)')
      console.log(`menyn framme på ${klocka()} s`)
      await s.waitForTimeout(3000)
      // Skeletten räknas om en gång per bildruta, så utan en ny ritas figurerna kvar där de var
      await s.evaluate('S.v.stopp(); new Promise(requestAnimationFrame)')
      for (const [n, steg] of [['meny', 60], ['meny2', 900]]) { await s.evaluate(async ([n, b]) => { const { S } = window; for (let i = 0; i < n; i++) S.tick(); for (let i = 0; i < b; i++) await S.bild(1 / 60) }, [steg, lista.find((o) => o.namn === 'meny').bilder]); await ta(n) }
      await s.evaluate('S.v.start()')
    }
    await s.evaluate('S.starta()')
    await s.evaluate('S.v.stopp()')
    console.log(`matchen uppställd på ${klocka()} s`)
    const kvar = new Map(lista.filter((o) => !['meny', 'resultat'].includes(o.namn)).map((o) => [o.namn, o.bilder]))
    const sok = (namn, max) => s.evaluate(({ namn, V, max }) => {
      const { S } = window, W = (S.W ??= (0, eval)(V)), m = S.g.match, p = m.spelare[0]
      while (m.tid < max && S.las().skede === 'kor') {
        let h = []
        const vanlig = m.handelser
        m.handelser = () => (h = [...vanlig.call(m)])
        try { S.tick() } finally { m.handelser = vanlig }
        for (const n of namn) if (/^t-?[\d.]+$/.test(n) ? m.tid >= Number(n.slice(1)) : W[n]?.(m, p, h)) return n
      }
      return null
    }, { namn, V, max })
    // Långsamma bilder drar ut på rutans rörelse in: vänta tills den står still
    const stilla = () => s.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime < 1e5).map((a) => a.finished.catch(() => 0))).then(() => 0))
    while (kvar.size) {
      const n = await sok([...kvar.keys()], val.max)
      if (!n) break
      const i = await s.evaluate(async ({ n, bilder, STALL, jmf }) => {
        const { S } = window, m = S.g.match, G = (S.G ??= (0, eval)(STALL)), { v, g } = S
        S.hall = null
        G[n]?.(m)
        if (S.hall) { const q = S.hall; g.fjarr = () => q }
        if (n === 'overblick') {
          // Hela fältet snett uppifrån, från gatan
          const [x, z] = S.plats(m, m.falt.langd / 2 - 5, 12.5), { mitt } = m.falt, vanlig = g.uppdatera
          g.uppdatera = (dt) => { vanlig.call(g, dt); v.kamera.position.set(x, 8, z); v.kamera.lookAt(mitt[0], 0, mitt[1]); v.kamera.fov = 52; v.kamera.updateProjectionMatrix() }
        }
        const t = performance.now(), r = (x) => Math.round(x * 10) / 10
        for (let i = 0; i < bilder; i++) await S.bild(1 / 60)
        const ms = Math.round((performance.now() - t) / bilder), { trianglar, anrop } = v.info
        let utan
        // Vad som ritas, med och utan spelets saker. Skuggkartorna räknas för sig, som i budgeten
        if (jmf) {
          const egna = v.scen.children.filter((o) => !S.forut.has(o) && o.visible), R = (S.rakna ??= (() => { const R = { bild: [0, 0], skugga: [0, 0] }; v.foljRitning((d, n, sk) => { const q = R[sk ? 'skugga' : 'bild']; q[0] += n; q[1]++ }); return R })())
          const mat = async () => { await S.bild(0); R.bild = [0, 0]; R.skugga = [0, 0]; await S.bild(1 / 60); return [R.bild, R.skugga].map(([n, a]) => `${Math.round(n / 1000)}k/${a}`).join(' + ') }
          const med = await mat(); egna.forEach((o) => { o.visible = false }); const u = await mat(); egna.forEach((o) => { o.visible = true }); await S.bild(0)
          utan = { med, utan: u }
        }
        g.fjarr = null
        const svar = { bild: n, t: r(m.tid), poang: m.poang.join('-'), ms, ...(utan ?? { trianglar, anrop }), kam: v.kamera.position.toArray().map(r), fel: v.info.fel }
        if (n === 'overblick') { delete g.uppdatera; v.kamera.fov = 50 }
        return svar
      }, { n, bilder: kvar.get(n), STALL, jmf: !!val.jmf })
      if (n === 'paus') {
        await s.evaluate('(async () => { S.spel.paus(); for (let i = 0; i < 90; i++) S.tick(); await S.bild(1 / 60); await S.bild(1 / 60) })()') // motivet ska hinna glida undan
        await s.waitForTimeout(1500)
        await stilla()
      }
      await s.waitForTimeout(250) // mätarna ritas av sidan, inte av världen
      await ta(n)
      await s.evaluate('S.spel.fortsatt(); S.v.stopp()')
      kvar.delete(n)
      console.log(JSON.stringify(i))
    }
    if (kvar.size) console.log(`hände aldrig inom ${val.max} s: ${[...kvar.keys()].join(', ')}`)
    if (lista.some((o) => o.namn === 'resultat')) {
      const skede = await s.evaluate('(async () => { for (let i = 0; i < 60 * 300 && S.las().skede === "kor"; i++) S.tick(); for (let i = 0; i < 90; i++) S.tick(); await S.bild(1 / 60); await S.bild(1 / 60); return S.las().skede })()')
      if (skede !== 'resultat') console.log('FEL matchen tog aldrig slut, skedet är', skede)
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
async function provkor(s, larm) {
  let fel = 0
  const ok = (bra, text) => { console.log(`${bra ? '  ok  ' : '  FEL '} ${text}`); if (!bra) fel++ }, i = (f, a) => s.evaluate(f, a), skede = () => i('S.las().skede')
  // Näten räknas för sig: de som lever fast de inte finns i scenen. Världen ritar nya bitar av sig själv, och de ska inte räknas som läckor
  await i(async () => {
    const { EventDispatcher } = await import(performance.getEntriesByType('resource').find((r) => /three_webgpu\.js/.test(r.name)).name), E = EventDispatcher.prototype, { addEventListener, dispatchEvent } = E, lever = new Set()
    E.addEventListener = function (typ, f) { if (typ === 'dispose' && this.isBufferGeometry) lever.add(this); return addEventListener.call(this, typ, f) }
    E.dispatchEvent = function (e) { if (e.type === 'dispose') lever.delete(this); return dispatchEvent.call(this, e) }
    window.S.losa = () => { const kvar = new Set(lever); window.S.v.scen.traverse((o) => kvar.delete(o.geometry)); return kvar.size }
  })
  // Figurerna på gatan får var sin lilla textur för skelettet första gången de ritas, och den ligger kvar. När det händer beror på vem som råkar synas, så de som finns i scenen räknas bort
  const minne = () => i('(({ texturer, program }) => { const ben = new Set(); S.v.scen.traverse((o) => { if (o.skeleton?.boneTexture) ben.add(o.skeleton.boneTexture) }); return { geometrier: S.losa(), texturer: texturer - ben.size, program } })(S.v.info)')
  const vy = () => i('({ fov: S.v.kamera.fov, near: S.v.kamera.near, barn: S.v.scen.children.filter((o) => o.name !== "trakten").map((o) => o.name || o.type), pekare: S.v.duk.style.cursor })')
  const oppna = async (o = '{ dator: true }') => { await i(`S.oppna(${o})`); await i('S.vanta(() => S.g.bakom)'); await i('new Promise((r) => setTimeout(r, 1200))') }
  const stang = async () => { await i('S.spel.avsluta()'); await i('new Promise((r) => setTimeout(r, 300))') }
  await i('S.v.sattUpplevelse(null)') // sidans egen styrning lämnar scenen när spelet öppnas, med sin ring på marken
  const fore = await vy(), m0 = await minne()

  console.log('\nöppna, spela och stänga')
  const gatan = () => i('(() => { S.v.steg(1 / 60); const l = S.v.liv; return l && { sigge: l.foljbara.find((f) => f.id === "sigge")?.finns(), lastare: l.foljbara.find((f) => f.id === "lastare")?.finns() } })()')
  const g0 = await gatan()
  await oppna()
  ok(await i('S.las().skede === "meny" && S.g.match === null'), 'menyn visas med ett krig bakom')
  const g1 = await gatan(), max = []
  for (const varv of [1, 2, 3, 4, 5]) {
    if (varv > 1) await oppna()
    await i('S.starta()')
    await i('for (let j = 0; j < 60 * 12; j++) S.g.uppdatera(1 / 60); S.v.steg(1 / 60)')
    if (varv === 1) ok(await i('S.g.match.spelare.length === 8 && S.las().skede === "kor" && !S.las().fel'), 'matchen går med åtta spelare')
    max.push(await minne())
    await stang()
    max.push(await minne())
  }
  const e = await vy(), g2 = await gatan()
  if (g0) ok(!g1.sigge && !g1.lastare && !!g2.sigge === !!g0.sigge, `Sigge och lastaren är inte på två ställen: Sigge på gatan ${[g0, g1, g2].map((g) => (g.sigge ? 'ja' : 'nej')).join(', ')}, lastaren ${[g0, g1, g2].map((g) => (g.lastare ? 'ja' : 'nej')).join(', ')}`)
  else ok(false, 'världen har inget liv')
  ok(e.barn.length === fore.barn.length, `inget kvar i scenen (${fore.barn.length} före, ${e.barn.length} efter${e.barn.length > fore.barn.length ? `: ${e.barn.slice(-4)}` : ''})`)
  ok(e.fov === fore.fov && e.near === fore.near && e.pekare === fore.pekare, `bildvinkel och pekare tillbaka (${e.fov})`)
  ok(await i('!S.las().oppet && !document.querySelector(".sk")'), 'rutorna är borta')
  // Första gången skapas sådant som delas och ligger kvar, så det är andra och femte gången som jämförs
  const siffror = (m) => `${m.geometrier}/${m.texturer}/${m.program}`, vaxer = (a, b) => b.geometrier > a.geometrier || b.texturer > a.texturer || b.program > a.program
  ok(!vaxer(max[3], max[9]) && !vaxer(max[2], max[8]), `inget minne som växer: ${siffror(m0)} före, stängt ${[1, 3, 5, 7, 9].map((j) => siffror(max[j])).join(', ')} (nät/texturer/program), i spel ${[0, 2, 4, 6, 8].map((j) => siffror(max[j])).join(', ')}`)

  console.log('\nen hel match, med tangenterna och musen')
  await oppna('{}')
  await s.locator('.sk label', { hasText: 'Lugn' }).first().click()
  await s.locator('.sk-stor').click()
  await i('S.vanta(() => S.las().skede === "kor" && S.g.match)')
  ok(await i('S.g.match.val.svarighet === "lugn" && S.g.match.spelare[0].manniska && S.g.match.fas === "nedrakning"'), 'knappen Starta startar den match man valt, med nedräkning')
  const jag = () => i('(({ x, z, rikt, lut, spann, huk, bollar }) => ({ x, z, rikt, lut, spann, huk, bollar, tid: S.g.match.tid }))(S.g.match.spelare[0])')
  const vantaTid = (sek) => i((sek) => { const m = window.S.g.match, t = m.tid + sek; return window.S.vanta(() => m.tid > t || window.S.las().skede !== 'kor', 120) }, sek)
  // Det som händer samlas, så att inget missas mellan två bilder
  await i('(() => { const m = S.g.match, f = m.handelser; S.hant = []; m.handelser = () => { const h = f.call(m); S.hant.push(...h.map((e) => ({ ...e }))); return h } })()')
  await i('S.vanta(() => S.g.match.fas === "match", 90)')
  const a = await jag()
  await s.keyboard.down('w'); await vantaTid(0.8); await s.keyboard.up('w')
  const c = await jag()
  ok(Math.hypot(c.x - a.x, c.z - a.z) > 0.5, `W går framåt, ${Math.hypot(c.x - a.x, c.z - a.z).toFixed(1)} m på knappt en sekund`)
  await s.keyboard.down('ArrowRight'); await vantaTid(0.4); await s.keyboard.up('ArrowRight')
  const d = await jag()
  ok(Math.sin(d.rikt - c.rikt) < -0.05, `högerpilen siktar åt höger (${(d.rikt - c.rikt).toFixed(2)})`)
  await s.keyboard.down(' '); await vantaTid(0.5)
  const dr = await jag(), sikt = await i('!!S.g.match.siktbana(0)'), kast = () => i('S.hant.filter((e) => e.typ === "kast" && e.av === 0).length')
  await s.keyboard.up(' '); await vantaTid(0.4)
  ok((await kast()) === 1 && dr.spann > 0.2 && sikt, `att hålla inne mellanslag och släppa kastar (armen dragen ${dr.spann.toFixed(2)}, bågen ${sikt ? 'syns' : 'syns inte'})`)
  // Det första klicket fångar musen, nästa kastar
  await s.mouse.move(b * 0.6, h * 0.5); await s.mouse.click(b * 0.6, h * 0.5); await vantaTid(0.4)
  const innan = await kast(), rikt0 = (await jag()).rikt
  // En fångad mus rapporterar inget när verktyget flyttar den, så rörelsen skickas som webbläsaren skulle ha gjort
  await i('for (let j = 0; j < 6; j++) S.v.duk.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse", movementX: 10, movementY: 0, clientX: 600 + j * 10, clientY: 270 }))'); await vantaTid(0.1)
  const vred = (await jag()).rikt - rikt0
  await s.mouse.down(); await vantaTid(0.4); await s.mouse.up(); await vantaTid(0.4)
  ok((await kast()) > innan && Math.sin(vred) < -0.02, `musen siktar (${vred.toFixed(2)}) och kastar`)
  await s.keyboard.down('Shift'); await vantaTid(0.5)
  ok((await jag()).huk > 0.5, 'Skift duckar'); await s.keyboard.up('Shift')
  await i('S.g.match.spelare[0].bollar = 2'); await s.keyboard.down('e'); await vantaTid(1.6); await s.keyboard.up('e')
  ok((await jag()).bollar > 2, 'E kramar nya bollar')

  // Resten spelas av en påhittad hand som ger samma styrning som knapparna, utan att vänta på bilden
  await i('S.v.stopp()')
  const spela = await i(() => {
    const { S } = window, g = S.g, m = g.match, { STILLA } = S.Ty, p = m.spelare[0], n = (f) => S.hant.filter(f).length, kor = (sek, f, klart) => { g.fjarr = f; for (let j = 0; j < sek * 60 && !klart(); j++) S.tick(); g.fjarr = null; return klart() }, ut = {}
    const rod = m.falt.baser[0], bla = m.falt.baser[1], mot = (x, z) => Math.atan2(x - p.x, z - p.z)
    // Träffa någon: gå mot den närmaste och kasta. Handen går inte runt något, så står den still bakom en mur i åtta sekunder börjar den om snett bakom den den siktar på
    let drar = 0, lut = 0.1, steg = 0
    p.bollar = 6
    ut.traff = kor(40, () => {
      const q = m.spelare.slice(4).filter((q) => !q.nersnoad && q.fredad <= 0).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]
      if (!q) return STILLA
      if (++steg % 480 === 0) { const v = Math.atan2(bla.x - q.x, bla.z - q.z) + (steg % 960 ? 0.6 : -0.6); Object.assign(p, { x: q.x + Math.sin(v) * 4, z: q.z + Math.cos(v) * 4, vx: 0, vz: 0, sno: 0, nersnoad: false }) }
      const l = Math.hypot(q.x - p.x, q.z - p.z), till = l / 11
      if (!p.bollar) return { ...STILLA, rikt: p.rikt, gor: true }
      drar = drar > 0.35 + l * 0.03 ? 0 : drar + 1 / 60
      lut = 0.03 + l * 0.018
      return { ...STILLA, rikt: mot(q.x + q.vx * till, q.z + q.vz * till), lut, gaZ: l > 6 ? 1 : 0, kasta: drar > 0 }
    }, () => n((e) => e.typ === 'traff' && e.av === 0) > 0)
    ut.poang = p.poang; ut.lagpoang = m.poang[0]
    // Ta flaggan: gå från en punkt nära stången, och hem
    const f = m.flaggor[1], skonad = (ga) => () => { p.sno = 0; return ga() }
    Object.assign(p, { x: f.x + (f.x - bla.x) * 0.6, z: f.z + (f.z - bla.z) * 0.6, sno: 0, nersnoad: false })
    ut.tog = kor(5, skonad(S.ga(m, f.x, f.z)), () => p.bar === 1)
    const fore = p.poang
    ut.hem = kor(20, skonad(S.ga(m, rod.x, rod.z)), () => n((e) => e.typ === 'flaggpoang' && e.av === 0) > 0)
    ut.flaggpoang = p.poang - fore
    // Bli nersnöad: ställ sig framför dem
    const fram = S.plats(m, m.falt.langd * 0.6, 0)
    Object.assign(p, { x: fram[0], z: fram[1], fredad: 0 })
    ut.ner = kor(60, () => ({ ...STILLA, rikt: mot(bla.x, bla.z) }), () => p.nersnoad)
    ut.nersno = p.sno
    if (!ut.ner) p.nersnoad = true
    ut.varm = kor(30, S.ga(m, ...rod.varm), () => n((e) => e.typ === 'varm' && e.av === 0) > 0)
    return ut
  })
  ok(spela.traff && spela.poang >= 1 && spela.lagpoang >= spela.poang, `träffar någon och får poäng (${spela.poang} egna, laget ${spela.lagpoang})`)
  ok(spela.tog && spela.hem && spela.flaggpoang >= 5, `tar deras flagga och bär hem den (+${spela.flaggpoang})`)
  ok(spela.ner && spela.nersno >= 3, `blir nersnöad av att stå framför dem (${spela.nersno} träffar)`)
  ok(spela.varm, 'går hem och blir varm igen')
  await i('S.v.start()')
  await i('S.vanta(() => document.querySelector(".sk-matare, .sk [data-m]"))')

  await s.keyboard.press('Escape')
  ok((await skede()) === 'paus', 'Escape pausar')
  const t1 = await i('S.g.match.tid')
  await s.waitForTimeout(900)
  ok((await i('S.g.match.tid')) === t1, 'klockan står still i pausen')
  await s.getByRole('button', { name: 'Fortsätt' }).click()
  ok((await skede()) === 'kor', 'Fortsätt fortsätter')
  const slut = await i(() => {
    const { S } = window, m = S.g.match, ut = {}
    S.v.stopp()
    for (let j = 0; j < 60 * 260 && m.fas !== 'slut'; j++) S.tick()
    ut.fas = m.fas; const t = m.tid
    for (let j = 0; j < 60 * 20 && S.las().skede === 'kor'; j++) S.tick()
    ut.jubel = m.tid - t; ut.skede = S.las().skede; ut.poang = m.poang.join(); ut.res = S.las().resultat?.poang.join(); ut.jag = m.spelare[0].poang; ut.resjag = S.las().resultat?.jag.poang
    S.v.steg(1 / 60); S.v.start()
    return ut
  })
  ok(slut.fas === 'slut' && slut.skede === 'resultat' && slut.jubel > 3 && slut.jubel < 8, `matchen tar slut, och resultatet kommer ${slut.jubel.toFixed(1)} s efter slutsignalen`)
  ok(slut.poang === slut.res && slut.jag === slut.resjag, `resultatet stämmer med matchen (${slut.poang}, egna ${slut.jag})`)
  await s.waitForTimeout(1500)
  await s.getByRole('button', { name: 'Kör igen' }).click()
  await i('S.vanta(() => S.las().skede === "kor" && S.g.match)')
  ok(await i('S.g.match.fas === "nedrakning" && S.g.match.poang.join() === "0,0" && S.g.match.liv.every((x, j) => x === (S.g.match.falt.murar[S.g.match.falt.bitar[j].mur].besok === null ? 1 : 0))'), 'Kör igen: ny match med hela murar')
  await i('S.spel.paus()'); await s.waitForTimeout(700)
  await s.getByRole('button', { name: 'Till menyn' }).click()
  await i('S.vanta(() => S.g.bakom)')
  ok((await skede()) === 'meny' && await i('S.g.match === null'), 'Till menyn')
  await s.getByRole('button', { name: 'Tillbaka till gatan' }).click()
  ok(await i('!S.las().oppet && S.v.upplevelse !== S.g'), 'och tillbaka till gatan')

  // Kameran ska vrida sig lika fort som siktet, annars går det inte att träffa. Därför mäts inte kamerans egen fart, som mest säger hur kvickt man vänder sig,
  // utan farten på punkten den vrider sig kring: ryggen på den man styr. En kamera som hoppar eller skakar några centimeter ger 4 eller mer, en hel ger under 2
  console.log('\nbildtakter')
  await oppna()
  const k = []
  for (const hz of [30, 60, 144]) {
    k.push(await i(async (hz) => {
      const { S } = window
      await S.starta(); S.v.stopp()
      const m = S.g.match, p = m.spelare[0], kam = S.v.kamera.position, e = S.v.kamera.matrixWorld.elements, ryck = []
      let kx = 0, kz = 0, forra = 0, ms = 0, n = 0, varst = 0
      while (m.tid < 20) {
        const t = performance.now(); S.g.uppdatera(1 / hz); const tog = performance.now() - t
        if (m.tid > 0) { ms += tog; n++; varst = Math.max(varst, tog) }
        const l = Math.hypot(e[8], e[10]), x = kam.x - (e[8] / l) * 3 - e[0] * 0.88, z = kam.z - (e[10] / l) * 3 - e[2] * 0.88, c = Math.hypot(x - kx, z - kz) * hz
        if (m.tid > 1) ryck.push(Math.abs(c - forra))
        forra = c; kx = x; kz = z
      }
      ryck.sort((a, b) => a - b)
      const r = (x) => Math.round(x * 100) / 100
      return { hz, ms: r(ms / n), varst: r(varst), x: p.x, z: p.z, poang: m.poang.join('-'), kast: m.spelare.reduce((a, s) => a + s.kast, 0), ryck: [r(ryck[ryck.length >> 1]), r(ryck[Math.floor(ryck.length * 0.95)])] }
    }, hz))
    console.log('      ', JSON.stringify(k.at(-1)))
    await i('S.v.start(); S.spel.tillMenyn(); S.vanta(() => S.g.bakom)')
  }
  ok(k.every((q) => q.ryck[1] < 3), `kameran går mjukt i alla tre (${k.map((q) => q.ryck[1]).join(', ')} m/s mellan två bilder i 95 % av dem, när vridningen räknats bort)`)
  ok(k.every((q) => Math.hypot(q.x - k[0].x, q.z - k[0].z) < 0.3 && q.poang === k[0].poang && Math.abs(q.kast - k[0].kast) < 2), 'samma match i 30, 60 och 144 bilder per sekund')

  console.log('\npaus och avbrott')
  await i('S.starta()')
  const p = await i(() => {
    const { S } = window, { g } = S, m = g.match, ut = {}
    S.v.stopp()
    for (let j = 0; j < 600; j++) g.uppdatera(1 / 60)
    const t0 = m.tid
    S.spel.paus(); for (let j = 0; j < 300; j++) g.uppdatera(1 / 60)
    ut.paus = m.tid - t0; ut.skede = S.las().skede
    S.spel.fortsatt(); g.uppdatera(0); ut.noll = m.tid - t0; g.uppdatera(9); ut.lang = m.tid - t0
    S.v.start()
    return ut
  })
  ok(p.paus === 0 && p.skede === 'paus' && p.noll === 0 && p.lang <= 0.2501, `pausen står still, och efter nio sekunders avbrott går spelet ${p.lang.toFixed(3)} s framåt, inte nio`)
  // På telefon täcker pausen hela bilden: då ska ingenting ritas, men allt ska vakna igen
  const ritade = () => i(async () => { const { v } = window.S, steg = v.steg; let n = 0; v.steg = (dt) => { n++; steg.call(v, dt) }; await new Promise((r) => setTimeout(r, 2500)); delete v.steg; return n })
  await s.setViewportSize({ width: 390, height: 844 })
  await i('S.spel.paus()'); await s.waitForTimeout(2500)
  const vilar = await ritade()
  await i('S.spel.fortsatt()')
  const vaken = await ritade()
  ok(vilar === 0 && vaken > 0, `ingen bild ritas bakom en ruta som täcker allt (${vilar} i pausen, ${vaken} när man spelar vidare)`)
  await s.setViewportSize({ width: b, height: h })

  console.log('\nbyta årstid mitt i')
  const byt = async (lage, nyar, vinter = false) => {
    await i(`S.v.sattLage("${lage}", ${nyar}, ${vinter})`)
    await i(`S.vanta(() => S.g.bakom && S.las().arstid === "${lage}" && S.las().nyar === ${nyar})`)
    await s.waitForTimeout(1500)
    const q = await i('({ skede: S.las().skede, arstid: S.las().arstid, nyar: S.las().nyar, match: S.g.match })')
    await i('S.starta()')
    ok(q.skede === 'meny' && q.match === null && await i(`S.g.match.val.arstid === "${lage}" && S.g.match.val.nyar === ${nyar} && S.g.match.falt.arstid === "${lage}"`), `${nyar ? 'nyår' : lage === 'dag' ? 'sommar' : vinter ? 'vinter' : 'jul'}: tillbaka i menyn, och nästa match går i den årstiden`)
    await i('for (let j = 0; j < 400; j++) S.tick(); S.v.steg(1 / 60)')
    await i('S.spel.tillMenyn()')
  }
  await i('S.spel.tillMenyn()')
  if (/lage=dag/.test(grund)) { await byt('jul', false, true); await byt('jul', true); await byt('dag', false) } else { await byt('dag', false); await byt('jul', true); await byt('jul', false) }

  if (process.env.SPEL_NIVA) {
    console.log('\nstarta medan bilden anpassas')
    const forut = await i('S.v.kvalitet')
    await stang(); await oppna('{}')
    await i((k) => { const { S } = window; S.byte = S.v.sattKvalitet(k); S.start = S.starta() }, process.env.SPEL_NIVA) // den som trycker på Starta direkt
    await i('S.start')
    ok((await skede()) === 'kor' && (await i('S.v.kvalitet')) === process.env.SPEL_NIVA && await i('!!S.g.match'), 'matchen väntar in den nya bilden och börjar')
    ok(await i('S.v.lasNiva'), 'och bilden byts inte igen av sig själv under matchen')
    if (!/lage=dag/.test(grund)) {
      const d = await i(async () => {
        const { S } = window, till = (f) => import(/* @vite-ignore */ f), { yta } = await till('/src/spel/snokrig/bild/yta.ts'), { hojd } = await till('/src/varld/gata/hojd.ts'), A = S.v.scen.getObjectByName('snömurar').geometry.getAttribute('iA'), b = S.g.match.falt.bitar.filter((q) => q.slag !== 'driva')
        return { sno: Math.min(...S.g.match.falt.baser.map((q) => yta(q.x, q.z, 'jul') - hojd(q.x, q.z))), fel: Math.max(...b.map((q, k) => Math.abs(A.getY(k) - q.y - yta(q.x, q.z, 'jul')))) }
      })
      ok(d.sno > 0.03 && d.fel < 0.1, `forten står på snön och har inte sjunkit ner i den (snön ${d.sno.toFixed(2)} m, som mest ${d.fel.toFixed(2)} m fel)`)
    }
    await i('S.byte')

    console.log('\nbyta kvalitet mitt i')
    await i('S.vanta(() => S.g.match.fas === "match", 120)')
    const t = await i('S.g.match.tid')
    await i((k) => window.S.v.sattKvalitet(k), forut)
    await i('S.vanta(() => S.g.match && /klar/.test(S.las().pausorsak ?? ""))')
    ok((await skede()) === 'paus' && (await i('S.g.match.tid')) >= t, 'matchen väntar i paus och säger när bilden är klar')
    await i('S.spel.fortsatt()'); await i('S.vanta(() => S.las().skede === "kor")'); await vantaTid(0.5)
    ok((await i('S.g.match.tid')) > t, 'och går vidare där den var')
  }
  await stang()
  ok((await i('S.v.info.fel')).length === 0, 'inga fel i världen')
  ok(!larm.length, `inga fel eller varningar i konsolen${larm.length ? `: ${larm.length} stycken` : ''}`)

  console.log('\nnär något går sönder')
  await oppna('{}'); await i('S.starta()')
  await i('S.g.match.steg = () => { throw new Error("på låtsas") }')
  await i('S.vanta(() => S.las().skede === "meny" && S.las().fel, 30)')
  ok(true, 'ett fel mitt i matchen ger menyn med besked')
  await i('S.starta()')
  ok(await i('S.las().skede === "kor" && !!S.g.match'), 'och det går att starta igen')
  if (await i('(() => { const f = S.v.duk.getContext("webgl2")?.getExtension("WEBGL_lose_context"); f?.loseContext(); return !!f })()')) {
    await i('S.vanta(() => S.las().borta, 20)')
    await s.waitForTimeout(300)
    ok((await skede()) === 'paus' && await i('!document.querySelector(".sk")'), 'försvinner grafiken blir det paus, och spelets rutor lämnar plats för sidans eget besked')
  }
  console.log(fel ? `\n${fel} fel` : '\nAllt stämmer')
  return fel ? 1 : 0
}
