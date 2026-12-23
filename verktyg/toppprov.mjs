// Provar gokartspelets topplista: reglerna i node mot en låtsasserver, och rutorna i en webbläsare utan 3D-världen.
//   node verktyg/toppprov.mjs                      reglerna, ett par sekunder
//   node verktyg/toppprov.mjs --bilder [mapp]      även rutorna, med bilder. Standard: .foto/topp. Med storlekar sist (390x844 1280x720) bara de
// Låtsasservern följer kontraktet i docs/SPEL.md och kan gå ner, hänga sig och svara skräp.
import { mkdirSync, readFileSync } from 'node:fs'
import { createServer as webbserver } from 'node:http'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, createServer } from 'vite'
import { taLas } from './las.mjs'

const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..'), arg = process.argv.slice(2)
let fel = 0
const ok = (villkor, text) => { if (!villkor) fel++; console.log(`  ${villkor ? 'ok  ' : 'FEL '} ${text}`) }

const vite = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [], entries: [] }, cacheDir: resolve(rot, 'node_modules/.vite-toppprov') })
const ladda = (f) => vite.ssrLoadModule(`/src/spel/gokart/${f}.ts`)
const { rensaNamn, ordna, skapaTopplista, servern, visad, placering, MEST } = await ladda('topplista'), { minstaTider, skapaLopp } = await ladda('lopp'), { skapaBana } = await ladda('bana'), { dagtext } = await ladda('ui/text')

// --- Låtsasservern -----------------------------------------------------------------------------------------
/** Så lite som en riktig server behöver göra. `hur`: uppe, nere (500), hanger (svarar aldrig), skrap (en webbsida). */
function latsasserver({ minst = { varv: 14, lopp: 42, bullar: 20 }, perMinut = 20 } = {}) {
  const s = { hur: 'uppe', listor: {}, anrop: [], tider: [] }
  /** Ger [kod, svar]. */
  s.svara = (metod, url, text) => {
    const lista = new URL(url, 'http://topp').searchParams.get('lista'), slag = /^(?:dag|jul)-(varv|lopp|bullar)$/.exec(lista ?? '')?.[1]
    s.anrop.push(`${metod} ${lista}`)
    if (s.hur === 'nere') return [500, 'trasig']
    if (s.hur === 'skrap') return [200, '<!doctype html><title>Logga in på nätet</title>']
    if (!slag) return [400, '{}']
    const rader = (s.listor[lista] ??= [])
    if (metod === 'GET') return [200, JSON.stringify({ rader })]
    let r
    try { r = JSON.parse(text) } catch { return [400, '{}'] }
    if (typeof r.id !== 'string' || r.id.length > 40 || typeof r.namn !== 'string' || rensaNamn(r.namn) !== r.namn || !(r.tid >= minst[slag]) || r.tid > 3600 || !(r.nar <= Date.now() + 6e4)) return [400, '{}']
    s.tider = s.tider.filter((t) => t > Date.now() - 6e4)
    if (s.tider.length >= perMinut) return [429, '{}']
    s.tider.push(Date.now())
    if (!rader.some((o) => o.id === r.id)) s.listor[lista] = [...rader, r].sort((a, b) => a.tid - b.tid || a.nar - b.nar).slice(0, 10)
    return [200, JSON.stringify({ rader: s.listor[lista], plats: s.listor[lista].findIndex((o) => o.id === r.id) + 1 || null })]
  }
  s.starta = () => new Promise((klar) => {
    s.web = webbserver((fraga, svar) => {
      let text = ''
      fraga.on('data', (d) => { text += d }).on('end', () => { if (s.hur === 'hanger') return void s.svara(fraga.method, fraga.url, text); const [kod, ut] = s.svara(fraga.method, fraga.url, text); svar.writeHead(kod, { 'Access-Control-Allow-Origin': '*' }).end(ut) })
    }).listen(0, '127.0.0.1', () => klar(`http://127.0.0.1:${s.web.address().port}/topp`))
  })
  s.stang = () => { s.web.closeAllConnections(); s.web.close() }
  return s
}

// --- Hjälp --------------------------------------------------------------------------------------------------
const minnet = () => { const m = new Map(); return { m, getItem: (n) => m.get(n) ?? null, setItem: (n, v) => m.set(n, v) } }
const MINST = { varv: 14, lopp: 42, bullar: 20 }
const latslopp = (o = {}) => ({ val: { lage: 'lopp', arstid: 'jul', svarighet: 'lagom', hjalpratt: false, varv: 3, ...o }, minst: MINST })
const kart = (bastaVarv, mal = null, o = {}) => ({ manniska: true, forare: 'rav', bastaVarv, mal, ...o })
const rad = (tid, o = {}) => ({ id: `r${tid}-${o.nar ?? 1}`, namn: 'Kalle', forare: 'rav', tid, nar: 1, svarighet: null, hjalpratt: false, ...o })
/** Kör ett låtsaslopp i mål och sparar med ett namn. */
const kor = (t, varv, mal, namn, o) => { t.anmal(latslopp(o), kart(varv, mal)); if (namn !== undefined) { t.skriv(namn); t.spara() } }
const namnen = (t, lista) => visad(t.lager.getState(), lista).rader.map((r) => r.namn)
const vila = (ms) => new Promise((r) => setTimeout(r, ms))
/** En server i minnet där svaren tar olika lång tid, i ms. En ny rad syns för andra först när den är sparad, som i server/lager.mjs. */
const trogserver = (get, post) => {
  const s = {
    listor: {}, get, post,
    hamta: async (l) => { const r = s.listor[l] ?? []; await vila(s.get); return r },
    skicka: async (l, r) => { await vila(s.post); if (!s.listor[l]?.some((o) => o.id === r.id)) s.listor[l] = ordna([...(s.listor[l] ?? []), r]); return { rader: s.listor[l], plats: null } }
  }
  return s
}
const vanta = async (f, ms = 2000) => { for (const slut = Date.now() + ms; Date.now() < slut;) { if (f()) return true; await new Promise((r) => setTimeout(r, 10)) } return false }

const PROV = {
  namn() {
    for (const [in_, ut, vad] of [
      ['  Kalle  ', 'Kalle', 'mellanslag i kanterna'], ['Ka\u0000l\nle\t K', 'Kal le K', 'styrtecken'], ['Anna\u200b\u202eB\ufeff', 'AnnaB', 'osynliga tecken'], ['abcdefghijklmnopqrst', 'abcdefghijklmn', 'för långt'],
      ['abcdefghijklm nop', 'abcdefghijklm', 'inget mellanslag sist efter kapningen'], ['😀'.repeat(20), '😀'.repeat(14), 'hela tecken kapas'], ['   ', '', 'bara mellanslag'], [null, '', 'inget alls'], [{}, '', 'något helt annat'], ['A\u0301sa', 'Ása', 'accenter'], ['a' + '\u0336'.repeat(30), 'a\u0336\u0336', 'höga staplar av accenter'],
      ['\u3164\u3164', '', 'bokstäver som inte syns'], ['\u2800', '', 'tom punktskrift'], ['Bo\u3164\u2800\u115f', 'Bo', 'osynligt efter ett namn'], ['\ufe0f\u0301', '', 'accenter utan bokstav'], ['❤\ufe0f', '❤\ufe0f', 'hjärtat behåller sin färg']
    ]) ok(rensaNamn(in_) === ut, `${vad}: ${JSON.stringify(rensaNamn(in_))}`)
  },
  ordning() {
    const l = ordna([rad(30), rad(25), rad(28, { nar: 9, namn: 'sen' }), rad(28, { nar: 2, namn: 'först' })])
    ok(l.map((r) => r.tid).join() === '25,28,28,30', 'snabbast först')
    ok(l[1].namn === 'först', 'vid lika tid står den kvar som var först')
    const tolv = ordna(Array.from({ length: 12 }, (_, i) => rad(40 - i)))
    ok(tolv.length === 10 && tolv[9].tid === 38, 'de tio bästa av tolv')
    ok(ordna([rad(20), rad(20)]).length === 1, 'samma id ger en rad')
    const nu = new Date(2026, 11, 23).getTime()
    ok(dagtext(nu, nu) === '23 dec' && dagtext(new Date(2025, 2, 4).getTime(), nu) === '4 mars 2025' && dagtext(0) === '', 'dagen, med år om det inte är i år')
  },
  /** Ingen riktig tid får falla på gränsen, och ingen påhittad får slinka under. */
  granser() {
    for (const arstid of ['dag', 'jul']) {
      const b = skapaBana(arstid, 'lopp'), m = { ...minstaTider(b, 3), bullar: minstaTider(skapaBana(arstid, 'fri'), 3).bullar }
      let basta = Infinity, mal = Infinity
      for (const forare of ['alg', 'skata']) {
        const l = skapaLopp({ lage: 'lopp', forare, svarighet: 'vild', varv: 3, arstid, hjalpratt: false, fro: 7 }, b, { dator: true })
        while (l.fas !== 'slut' && l.tid < 200) { l.steg({}); l.handelser() }
        for (const k of l.karts) { basta = Math.min(basta, k.bastaVarv ?? Infinity); mal = Math.min(mal, k.mal ?? Infinity) }
        if (forare === 'alg') ok(l.minst.varv === m.varv && l.minst.lopp === m.lopp, 'loppet bär med sig gränserna')
      }
      const t = (v) => v.toFixed(1)
      console.log(`       ${arstid}: minst ${t(m.varv)} s för ett varv, ${t(m.lopp)} för ett lopp, ${t(m.bullar)} för bullarna. Datorn på vild: ${t(basta)} och ${t(mal)}`)
      ok(m.varv > 12 && m.varv < basta * 0.8 && m.lopp < mal * 0.8 && m.bullar > 15, 'gränserna ligger under allt som går att köra men inte nära noll')
    }
    const t = skapaTopplista({ lagring: minnet })
    kor(t, MINST.varv - 0.01, MINST.lopp - 0.01, 'Fusk')
    kor(t, NaN, null, 'Fusk')
    ok(!namnen(t, 'jul-varv').length && !namnen(t, 'jul-lopp').length, 'för snabba tider tas aldrig in')
    kor(t, MINST.varv, MINST.lopp, 'Precis')
    ok(namnen(t, 'jul-varv').length === 1 && namnen(t, 'jul-lopp').length === 1, 'precis på gränsen går bra')
  },
  async enheten() {
    const m = minnet(), t = skapaTopplista({ lagring: () => m }), s = () => t.lager.getState(), jag = kart(27.5)
    // Varven räknas när de körs, även om loppet aldrig blir klart
    const l = latslopp()
    t.anmal(l, jag); jag.bastaVarv = 26.123456; t.anmal(l, jag); jag.mal = 83.4; t.anmal(l, jag)
    ok(s().listor['jul-varv'].length === 1 && s().listor['jul-varv'][0].tid === 26.123 && s().listor['jul-lopp'][0].svarighet === 'lagom', 'ett lopp ger en rad på varje lista, med det bästa varvet')
    t.skriv('  Kalle '); t.spara()
    ok(namnen(t, 'jul-varv')[0] === 'Kalle' && namnen(t, 'jul-lopp')[0] === 'Kalle' && s().nya.klar, 'Spara sätter namnet på båda')
    t.skriv('Lisa'); t.spara()
    ok(namnen(t, 'jul-varv')[0] === 'Kalle', 'det går bara att spara en gång')
    kor(t, 30, null, undefined, { lage: 'tid' })
    ok(s().utkast === 'Kalle', 'fältet är ifyllt med namnet från förra gången')
    t.skriv(''); t.spara()
    ok(namnen(t, 'jul-varv')[1] === '' && s().listor['jul-varv'][1].svarighet === null, 'utan namn sparas raden som hemlig, tidskörning utan svårighet')
    kor(t, 29, null, undefined); t.anmal(latslopp(), kart(null))
    ok(s().listor['jul-varv'].length === 3 && !Object.keys(s().nya.rader).length, 'nästa lopp sparar det förra och börjar på nytt')
    for (let i = 0; i < 12; i++) kor(t, 31 + i, null, `Nr ${i}`)
    ok(s().listor['jul-varv'].length === MEST && s().listor['jul-varv'][9].tid === 37, 'listan har tio platser')
    kor(t, 38.5, null, undefined)
    const p = placering(s(), 'varv', s().nya, s().nya.rader.varv)
    ok(p.plats === null && Math.abs(p.kvar - 1.5) < 1e-6, `för långsam: ${p.kvar} s till plats tio`)
    kor(t, null, 95, 'Bulle', { lage: 'fri', arstid: 'dag' })
    ok(namnen(t, 'dag-bullar').join() === 'Bulle' && !namnen(t, 'dag-lopp').length && !namnen(t, 'jul-bullar').length, 'bullarna har sin egen lista, dag och jul för sig')
    ok(namnen(skapaTopplista({ lagring: () => m }), 'jul-varv').length === MEST, 'listan finns kvar nästa gång')
    t.anmal(latslopp(), kart(20, 60, { manniska: false }))
    ok(!namnen(t, 'jul-lopp').includes('') && s().listor['jul-lopp'].length === 1, 'datorn hamnar aldrig på listan')
    // Två flikar
    const nyast = skapaTopplista({ lagring: () => m }), gammal = skapaTopplista({ lagring: () => m })
    kor(nyast, null, 90, 'Ny', { lage: 'fri' }); await gammal.hamta('jul')
    ok(namnen(gammal, 'jul-bullar').join() === 'Ny', 'det som sparats i en annan flik syns när listan öppnas')
    const a = skapaTopplista({ lagring: () => m }), b = skapaTopplista({ lagring: () => m })
    kor(a, 25, null, 'A', { arstid: 'dag' }); kor(b, 24, null, 'B', { arstid: 'dag' })
    a.lager.setState({}); kor(a, 26, null, 'A2', { arstid: 'dag' })
    ok(namnen(a, 'dag-varv').join() === 'B,A,A2', 'två flikar skriver inte över varandra')
  },
  lagring() {
    const sparrad = () => { throw new Error('SecurityError') }, t = skapaTopplista({ lagring: sparrad })
    kor(t, 25, 80, 'Kalle'); kor(t, 24, 79, 'Lisa')
    ok(namnen(t, 'jul-varv').join() === 'Lisa,Kalle', 'spärrad lagring: listan gäller tills sidan stängs')
    const full = { ...minnet(), setItem() { throw new Error('QuotaExceededError') } }, f = skapaTopplista({ lagring: () => full })
    kor(f, 25, 80, 'Kalle')
    ok(namnen(f, 'jul-varv').join() === 'Kalle', 'fullt minne')
    for (const text of ['{trasig', 'null', '7', '[]', '{"listor":7,"ko":{},"namn":5}', '{"listor":{"jul-varv":"x","annat":[1]},"ko":[null,{"lista":"x"},{"lista":"jul-varv"}]}']) {
      const m = minnet(); m.setItem('rallarrallyt-topp', text)
      let gick = true
      try { const t = skapaTopplista({ lagring: () => m }); kor(t, 25, 80, 'Kalle'); gick = namnen(t, 'jul-varv').join() === 'Kalle' && JSON.parse(m.getItem('rallarrallyt-topp')).namn === 'Kalle' } catch (e) { gick = false; console.log(e) }
      ok(gick, `trasigt minne: ${text.slice(0, 40)}`)
    }
    const m = minnet(); m.setItem('rallarrallyt-topp', JSON.stringify({ namn: 'x\u0000'.repeat(40), listor: { 'jul-varv': [rad(30), null, { id: 'a', tid: 'fort' }, { id: 'b', tid: 25, forare: 'toString', svarighet: 'omöjlig', namn: ['x'], nar: 1e300 }, rad(28)] } }))
    const s = skapaTopplista({ lagring: () => m }).lager.getState()
    ok(s.namn === 'x'.repeat(14) && s.listor['jul-varv'].map((r) => r.tid).join() === '25,28,30' && s.listor['jul-varv'][0].forare === 'rav' && s.listor['jul-varv'][0].svarighet === null && dagtext(s.listor['jul-varv'][0].nar) === '', 'halvt trasigt minne: de hela raderna finns kvar')
  },
  /** Svar som kommer om varandra, och två flikar på samma minne. */
  async ordningsfoljd() {
    for (const [get, post, vad] of [[5, 40, 'listan svarar före raden'], [40, 5, 'listan frågades före raden men svarar efter']]) {
      const s = trogserver(get, post), t = skapaTopplista({ lagring: minnet, server: s })
      await t.hamta('jul')
      kor(t, 25, 80, 'Kalle'); void t.hamta('jul')
      await vanta(() => !t.lager.getState().ko.length); await vila(60)
      ok(namnen(t, 'jul-varv').join() === 'Kalle' && namnen(t, 'jul-lopp').join() === 'Kalle', `${vad}: den nya tiden står kvar på båda listorna`)
    }
    const m = minnet(), s = trogserver(1, 1), flik = (o) => skapaTopplista({ lagring: () => m, server: s, ...o }), a = flik(), b = flik(), l = latslopp(), jag = kart(27)
    a.anmal(l, jag); await b.hamta('jul'); await vila(20)
    ok(!s.listor['jul-varv'] && b.lager.getState().ko.length === 1, 'en annan flik skickar inte raden medan loppet pågår')
    jag.bastaVarv = 24.5; a.anmal(l, jag); a.skriv('Kalle'); a.spara()
    ok(await vanta(() => !a.lager.getState().ko.length) && s.listor['jul-varv'].length === 1 && s.listor['jul-varv'][0].namn === 'Kalle' && s.listor['jul-varv'][0].tid === 24.5, 'så det bästa varvet kommer fram, med rätt namn')
    a.anmal(latslopp(), kart(26)); await flik({ klocka: () => Date.now() + 36e5 + 1 }).hamta('jul')
    ok(await vanta(() => s.listor['jul-varv'].length === 2), 'en flik som stängdes mitt i ett lopp: raden skickas av nästa efter en timme')
    // Gatans lista kommer först efter målgången, och enheten har tio bättre tider
    const e = minnet(); e.setItem('rallarrallyt-topp', JSON.stringify({ namn: 'Förr', listor: { 'jul-varv': Array.from({ length: 10 }, (_, i) => rad(20 + i / 10)) }, ko: [] }))
    const q = trogserver(1, 1), t = skapaTopplista({ lagring: () => e, server: q }), nu = () => t.lager.getState(), p = () => placering(nu(), 'varv', nu().nya, nu().nya.rader.varv)
    kor(t, 30, null, undefined)
    ok(p().plats === null && p().kvar > 0, 'för långsam för enheten medan gatans lista är okänd')
    await t.hamta('jul')
    ok(p().gata && p().plats === 1 && !q.listor['jul-varv'], 'men får sin plats, och sitt namnfält, när gatans lista kommer')
    t.skriv('Kalle'); t.spara()
    ok(await vanta(() => !nu().ko.length) && q.listor['jul-varv']?.[0].namn === 'Kalle', 'och skickas med namnet man valde')
  },
  async servern() {
    const s = latsasserver(), adress = await s.starta(), m = minnet(), ny = (minne = m) => skapaTopplista({ lagring: () => minne, server: servern(adress, 250) }), t = ny(), nu = () => t.lager.getState()
    s.listor['jul-varv'] = Array.from({ length: 10 }, (_, i) => rad(24 + i, { namn: `G${i}` }))
    kor(t, 25.5, null, undefined)
    ok(!visad(nu(), 'jul-varv').gata && placering(nu(), 'varv', nu().nya, nu().nya.rader.varv).plats === 1, 'enhetens lista visas direkt')
    await t.hamta('jul')
    const p = placering(nu(), 'varv', nu().nya, nu().nya.rader.varv)
    ok(p.gata && p.plats === 3, 'serverns lista tar över när den kommer, med den egna raden på plats')
    ok(!s.anrop.some((a) => a.startsWith('POST')), 'inget skickas förrän namnet är bestämt')
    t.skriv('Kalle'); t.spara()
    ok(await vanta(() => !nu().ko.length) && s.listor['jul-varv'][2].namn === 'Kalle', 'raden skickas med rätt namn')
    ok(namnen(t, 'jul-varv')[2] === 'Kalle' && namnen(t, 'jul-varv').length === 10, 'och listan stämmer med serverns')
    // Den här tiden räcker på enheten men inte på gatan
    kor(t, 40, null, undefined)
    const q = placering(nu(), 'varv', nu().nya, nu().nya.rader.varv)
    ok(q.plats === 2 && !q.gata && Math.abs(q.kvar - 8) < 1e-6 && !nu().ko.length, 'för långsam för gatan: plats två på enheten, och inget skickas')

    for (const [hur, vad] of [['nere', 'nere'], ['skrap', 'svarar skräp'], ['hanger', 'svarar inte alls']]) {
      s.hur = hur
      const fore = Date.now()
      kor(t, 23 - s.listor['jul-varv'].length / 100, null, `Under ${hur}`)
      ok(Date.now() - fore < 50 && namnen(t, 'jul-varv').includes(`Under ${hur}`), `${vad}: raden syns ändå, och ingen väntar`)
      ok(await vanta(() => nu().tyst) && nu().ko.length === 1, `${vad}: raden ligger i kön`)
      await t.hamta('jul')
      ok(nu().ko.length === 1 && visad(nu(), 'jul-varv').gata, `${vad}: den gamla listan finns kvar`)
      s.hur = 'uppe'
      await t.hamta('jul')
      ok(!nu().ko.length && !nu().tyst && s.listor['jul-varv'].some((r) => r.namn === `Under ${hur}`), 'uppe igen: raden kommer fram')
      s.listor['jul-varv'] = s.listor['jul-varv'].filter((r) => r.namn !== `Under ${hur}`)
      await t.hamta('jul')
    }
    // Sidan stängs medan servern är nere, och öppnas en annan dag
    s.hur = 'nere'
    kor(t, 22, 70, 'Sen'); await vanta(() => nu().tyst)
    s.hur = 'uppe'
    const t2 = ny()
    ok(t2.lager.getState().ko.length === 2, 'kön överlever att sidan stängs')
    await t2.hamta('jul')
    ok(!t2.lager.getState().ko.length && s.listor['jul-varv'][0].namn === 'Sen' && s.listor['jul-lopp'][0].namn === 'Sen', 'och skickas nästa gång')
    // Samma rad två gånger: svaret kom bort på vägen
    const r = s.listor['jul-varv'][0], k = servern(adress, 250), svar = await k.skicka('jul-varv', r)
    ok(svar.plats === 1 && svar.rader.filter((o) => o.id === r.id).length === 1, 'samma rad två gånger blir en rad')
    // Servern säger nej för gott
    const n = ny(minnet())
    n.anmal({ ...latslopp(), minst: { varv: 1, lopp: 1, bullar: 1 } }, kart(5)); n.skriv('Fusk'); n.spara()
    ok(await vanta(() => !n.lager.getState().ko.length) && !s.listor['jul-varv'].some((o) => o.namn === 'Fusk'), 'det servern nekar skickas inte en gång till')
    // För många på en gång
    const g = ny(minnet())
    s.tider = Array(20).fill(Date.now()); kor(g, 21, null, 'Ivrig')
    ok(await vanta(() => g.lager.getState().tyst) && g.lager.getState().ko.length === 1, 'för många i minuten: raden väntar')
    s.tider = []; await g.hamta('jul')
    ok(s.listor['jul-varv'][0].namn === 'Ivrig', 'och kommer fram sedan')
    // Långsamt svar på en gammal fråga
    let slapp; const sen = { hamta: () => new Promise((r) => { slapp = () => r([]) }), skicka: async (_, r) => ({ rader: [r], plats: 1 }) }, o = skapaTopplista({ lagring: minnet, server: sen }), h = o.hamta('jul')
    kor(o, 25, null, 'Kvick'); await vanta(() => !o.lager.getState().ko.length)
    slapp(); await Promise.race([h, new Promise((r) => setTimeout(r, 50))])
    ok(namnen(o, 'jul-varv').join() === 'Kvick', 'ett gammalt svar skriver inte över ett nytt')
    s.stang()
  }
}
for (const [namn, prov] of Object.entries(PROV)) { console.log(namn); try { await prov() } catch (e) { fel++; console.log('  FEL ', e) } }
await vite.close()
const bild = arg.indexOf('--bilder')
if (bild >= 0) { console.log('rutorna'); await rutorna(resolve(arg[bild + 1] ?? `${rot}/.foto/topp`)) }
console.log(fel ? `\n${fel} fel` : '\nAllt stämmer')
process.exit(fel ? 1 : 0)

/** Rutorna i en tom sida, med riktiga tryck. Ett låtsaslopp går i mål genom samma väg som ett riktigt. */
async function rutorna(mapp) {
  const require = createRequire(import.meta.url), ut = `${mapp}/bygge`
  let pw
  try { pw = require('playwright') } catch { pw = require(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright') }
  mkdirSync(mapp, { recursive: true })
  const SIDA = `import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/familjen-grotesk'
import '/src/app/stil.css'
import * as lager from '/src/spel/gokart/lager.ts'
import { topplista } from '/src/spel/gokart/topplista.ts'
import { Spelrutor } from '/src/spel/gokart/ui/Spelrutor.tsx'
const arstid = new URLSearchParams(location.search).get('arstid') ?? 'jul'
document.documentElement.dataset.lage = arstid
const ram = document.createElement('div')
ram.style.cssText = 'position:fixed;inset:0;background:' + (arstid === 'jul' ? '#1c2a40' : '#7f8f6c')
document.body.append(ram)
lager.kopplaMotor({ starta() {}, paus() {}, fortsatt() {}, avsluta() {}, ljud() {} })
lager.spel.oppna(arstid)
const FORARE = ['rav', 'alg', 'igelkott', 'skata', 'ekorre', 'gravling']
/** Ett färdigt lopp, med mig på den plats tiden ger. */
const mal = (tid, varv, lage = 'lopp', o = {}) => {
  const jag = { id: 0, forare: o.forare ?? 'rav', manniska: true, bastaVarv: varv, mal: tid }, andra = lage === 'lopp' ? FORARE.filter((f) => f !== jag.forare).map((forare, i) => ({ id: i + 1, forare, manniska: false, bastaVarv: 25.2 + i / 3, mal: 78 + i * 1.7 })) : []
  const karts = [jag, ...andra], ordning = [...karts].sort((a, b) => a.mal - b.mal).map((k) => k.id)
  karts.forEach((k) => { k.plats = ordning.indexOf(k.id) + 1 })
  const lopp = { val: { lage, forare: jag.forare, svarighet: 'lagom', hjalpratt: false, varv: 3, arstid, ...o }, karts, ordning, hittade: lage === 'fri' ? Array(10).fill(true) : [], tid, minst: { varv: 13.8, lopp: 41.4, bullar: 21.8 }, nyttSpoke: () => null }
  lager.andraVal({ lage })
  lager.useSpel.setState({ skede: 'kor' })
  if (varv) for (const t of [varv + 1.31, varv + 0.42, varv]) lager.visaMatare(lopp, [{ typ: 'varv', kart: 0, varv: 1, tid: t, rekord: false }], 0)
  lager.visaResultat(lopp)
}
window.T = { lager, topplista, mal }
createRoot(ram).render(createElement(Spelrutor))`
  await build({
    root: rot, logLevel: 'error', base: '/', define: { 'import.meta.env.VITE_TOPPLISTA': 'globalThis.TOPPADRESS' }, build: { outDir: ut, emptyOutDir: true, minify: false },
    plugins: [{ name: 'toppsida', enforce: 'pre', resolveId: (s) => (s.endsWith('/toppsida.js') ? `${rot}/toppsida.js` : null), load: (id) => (id.endsWith('/toppsida.js') ? SIDA : null), transformIndexHtml: { order: 'pre', handler: () => '<!doctype html><html lang="sv"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Topplistan</title><body><script type="module" src="/toppsida.js"></script></body></html>' } }]
  })
  const SLAG = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', webp: 'image/webp', png: 'image/png' }, NAMN = ['Kalle', 'Lisa', 'Hemlig', 'Moa', 'Farfar Bengt', 'Ali', 'Nils-Christian', 'Tuva', '', 'Elsa']
  const lista = (forst, steg, svar) => NAMN.map((namn, i) => ({ id: `${svar}${i}`, namn: namn === 'Hemlig' ? '' : namn, forare: ['rav', 'ekorre', 'alg', 'skata', 'gravling', 'igelkott'][i % 6], tid: Math.round((forst + steg * i + (i % 3) * 0.11) * 1000) / 1000, nar: Date.now() - i * 864e5 * 3, svarighet: svar === 'lopp' || i % 2 ? ['vild', 'lagom', 'lugn'][i % 3] : null, hjalpratt: i % 4 === 3 }))
  const slapp = await taLas(), las = await pw.chromium.launch()
  const oppna = async (w, h, { finger = w < 900, arstid = 'jul', minne, server } = {}) => {
    const c = await las.newContext({ locale: 'sv-SE', viewport: { width: w, height: h }, hasTouch: finger, isMobile: finger }), s = await c.newPage()
    s.setDefaultTimeout(8000)
    s.on('pageerror', (e) => ok(false, `kod: ${e.message}`))
    await s.addInitScript(([minne, server]) => { if (minne && !localStorage.getItem('rallarrallyt-topp')) localStorage.setItem('rallarrallyt-topp', JSON.stringify(minne)); if (server) globalThis.TOPPADRESS = '/topp' }, [minne, !!server])
    await s.route('**/*', async (r) => {
      const u = new URL(r.request().url()), f = u.pathname === '/' ? '/index.html' : u.pathname
      if (f === '/topp') { const [status, body] = server.svara(r.request().method(), u.href, r.request().postData()); return r.fulfill({ status, body }) }
      for (const m of [ut, `${rot}/public`]) try { return await r.fulfill({ contentType: SLAG[f.split('.').pop()] ?? 'application/octet-stream', body: readFileSync(m + f) }) } catch { /* nästa */ }
      return r.fulfill({ status: 404 })
    })
    await s.goto(`http://prov.local/?arstid=${arstid}`)
    await s.waitForSelector('.rr-meny')
    await s.evaluate(() => document.fonts.ready)
    return s
  }
  const lugnt = (s) => s.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => 0))).then(() => 0))
  const foto = async (s, namn) => { await lugnt(s); await s.waitForTimeout(150); await s.screenshot({ path: `${mapp}/${namn}.png` }) }
  const fokus = (s) => s.evaluate(() => { const e = document.activeElement; return e.ariaLabel || e.id || e.textContent.trim().slice(0, 24) }), laget = (s) => s.evaluate(() => ({ skede: T.lager.lasSpel().skede, topp: T.topplista.lager.getState() }))
  /** Inget utanför, inget kapat utom långa namn, och allt går att träffa med ett finger. */
  const granska = async (s, namn) => {
    const m = await s.evaluate(() => {
      const ark = document.querySelector('.rr-ark'), a = ark.getBoundingClientRect(), text = (e) => (e.ariaLabel || e.id || e.textContent).trim().slice(0, 24), syns = (e) => e.getClientRects().length && !e.closest('.rr-dold')
      const alla = [...ark.querySelectorAll('button, input, .rr-segment span, .rr-topptext *, .rr-toppsparat, .rr-topprader li > *, .rr-rubrik, .rr-rad')].filter(syns)
      return {
        ute: alla.filter((e) => { const r = e.getBoundingClientRect(), i = (e.closest('.rr-toppruta, .rr-topprader li') ?? ark).getBoundingClientRect(); return r.right > Math.min(a.right, i.right) + 1 || r.left < Math.max(a.left, i.left) - 1 }).map(text), kapat: alla.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && !e.matches('input, .rr-stor')).map(text),
        sma: [...ark.querySelectorAll('button, .rr-segment label, input[type=text]')].filter(syns).filter((e) => e.getBoundingClientRect().height < 40.5).map(text), rullar: ark.scrollHeight - ark.clientHeight
      }
    })
    ok(await s.evaluate(() => { const f = document.querySelector('#rr-toppnamn'); if (!f) return true; const t = document.createElement('span'), c = getComputedStyle(f, '::placeholder'); t.textContent = f.placeholder; t.style.cssText = `position:absolute;white-space:nowrap;font:500 ${c.fontSize} ${c.fontFamily}`; f.parentElement.append(t); const b = t.offsetWidth; t.remove(); return b <= f.clientWidth - 19 }), `${namn}: ledtexten får plats i fältet`)
    for (const [vad, l] of [['utanför', m.ute], ['kapat', m.kapat], ['för lågt', m.sma]]) ok(!l.length, `${namn}: inget ${vad} ${l.join(' | ')}`)
    return m.rullar
  }
  const matt = arg.filter((a) => /^\d+x\d+$/.test(a)).map((a) => a.split('x').map(Number))
  for (const [w, h] of matt.length ? matt : [[390, 844], [844, 390], [1280, 720], [360, 640], [1600, 900], [667, 375], [320, 568]]) {
    const n = `${w}x${h}`, finger = w < 900, minne = { namn: 'Kalle', listor: { 'jul-varv': lista(24.4, 0.31, 'varv'), 'jul-lopp': lista(75.4, 0.93, 'lopp'), 'dag-lopp': lista(74.1, 1.1, 'lopp').slice(0, 4) }, ko: [] }
    const s = await oppna(w, h, { minne }), tryck = (namn) => s.getByRole('button', { name: namn, exact: true })[finger ? 'tap' : 'click']()
    // Menyn
    console.log(`       ${n}: menyn rullar ${await granska(s, `${n} menyn`)} px`)
    await foto(s, `${n}-meny`)
    await tryck('Topplista')
    ok((await fokus(s)) === 'Stäng topplistan', `${n}: fokus i rutan`)
    console.log(`       ${n}: listan rullar ${await granska(s, `${n} listan`)} px`)
    await foto(s, `${n}-lista`)
    await s.locator('.rr-segment label', { hasText: 'Dag' }).click(); await granska(s, `${n} dag`); await foto(s, `${n}-lista-dag`)
    await s.locator('.rr-segment label', { hasText: 'Bullar' }).click(); await granska(s, `${n} tom`); await foto(s, `${n}-lista-tom`)
    if (finger) await tryck('Stäng topplistan'); else await s.keyboard.press('Escape')
    ok((await fokus(s)) === 'Topplista' && (await laget(s)).skede === 'meny', `${n}: tillbaka på knappen efter ${finger ? 'krysset' : 'Esc'}`)
    // I mål
    await s.evaluate(() => T.mal(77.123, 24.612))
    await s.waitForSelector('.rr-toppruta')
    ok((await fokus(s)) === 'Kör igen', `${n}: fältet tar inte fokus från Kör igen`)
    console.log(`       ${n}: resultatet rullar ${await granska(s, `${n} resultatet`)} px`)
    await foto(s, `${n}-resultat`)
    const falt = s.locator('#rr-toppnamn'), ruta = await falt.boundingBox(), knapp = await s.locator('.rr-resultat .rr-knapprad').boundingBox()
    ok(ruta.y > 0 && ruta.y + ruta.height <= Math.min(h, knapp.y), `${n}: namnfältet syns utan att rulla`)
    ok((await falt.inputValue()) === 'Kalle', `${n}: ifyllt med namnet från förra gången`)
    await s.waitForTimeout(700)
    const status = () => s.locator('.rr-toppruta [role=status]').allTextContents()
    ok((await status()).at(-1) === '', `${n}: rutan för beskedet till skärmläsaren finns från början`)
    await falt[finger ? 'tap' : 'click']()
    if (!finger) {
      ok((await s.locator('.rr-resultat .rr-knapprad').boundingBox()).y === knapp.y, `${n}: knapparna står still när man klickar i fältet`)
      await falt.fill('Ka'); await s.keyboard.press('Escape')
      ok((await falt.inputValue()) === 'Kalle' && (await laget(s)).skede === 'resultat' && (await fokus(s)) === 'Kör igen', `${n}: Esc ångrar det man skrev och lämnar bara fältet`)
      await falt.click()
    }
    if (finger) {
      // Ett tangentbord som täcker undre halvan, som på en telefon
      const syns = Math.round(h * (h > w ? 0.56 : 0.44))
      await s.evaluate((syns) => { const v = visualViewport; Object.defineProperty(v, 'height', { configurable: true, get: () => syns }); v.dispatchEvent(new Event('resize')) }, syns)
      await s.waitForTimeout(100)
      const b = await falt.boundingBox()
      ok(b.y >= 0 && b.y + b.height <= syns, `${n}: fältet syns ovanför tangentbordet (${Math.round(b.y)}-${Math.round(b.y + b.height)} av ${syns})`)
      await foto(s, `${n}-skriver`)
    }
    await s.keyboard.press('ControlOrMeta+a')
    await s.keyboard.type('wasd xzcrp  och mer')
    ok((await falt.inputValue()) === 'wasd xzcrp  oc' && (await laget(s)).skede === 'resultat', `${n}: bokstäverna hamnar i fältet: "${await falt.inputValue()}"`)
    await s.keyboard.press('ArrowLeft'); await s.keyboard.press('Backspace')
    ok((await falt.inputValue()) === 'wasd xzcrp  c', `${n}: pilarna flyttar i texten`)
    await s.keyboard.press('Enter')
    if (finger) await s.evaluate(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')) })
    await s.waitForSelector('.rr-toppsparat')
    const e = await laget(s)
    ok(e.topp.namn === 'wasd xzcrp c' && e.topp.listor['jul-varv'].some((r) => r.namn === 'wasd xzcrp c') && e.skede === 'resultat', `${n}: Enter sparar, och loppet startar inte om`)
    ok((await status()).at(-1) === 'Sparat som wasd xzcrp c.', `${n}: beskedet läses upp`)
    ok((await fokus(s)) === 'Kör igen' && await s.evaluate(() => !document.querySelector('.rr-ark').style.bottom && !document.querySelector('[data-skriver]')), `${n}: tillbaka på Kör igen`)
    await granska(s, `${n} sparat`); await foto(s, `${n}-sparat`)
    await tryck('Se topplistan'); await foto(s, `${n}-lista-efter`)
    ok(await s.locator('.rr-topprader li[data-min]').count() === 1, `${n}: ens egen rad är markerad`)
    await tryck('Stäng topplistan'); await s.waitForSelector('.rr-resultat')
    await s.keyboard.press('Enter'); await s.waitForTimeout(60)
    ok((await laget(s)).skede !== 'resultat', `${n}: Kör igen svarar direkt efteråt`)
    // Tiden räcker inte
    await s.evaluate(() => T.mal(99.5, 31))
    await s.waitForSelector('.rr-resultat')
    ok(!(await s.locator('.rr-toppruta').count()) && /fattades \d+,\d\d sekunder på varvet och \d+,\d\d sekunder på loppet/.test(await s.locator('.rr-resultat').textContent()), `${n}: hur långt det var kvar`)
    await granska(s, `${n} utanför`); await foto(s, `${n}-utanfor`)
    await s.context().close()
  }
  if (!matt.length) {
    // Första gången, i fri körning, utan namn
    let s = await oppna(390, 844, { arstid: 'dag' })
    await s.evaluate(() => T.mal(92.31, null, 'fri', { forare: 'skata' })); await s.waitForSelector('.rr-toppruta'); await granska(s, 'bullarna'); await foto(s, 'bullar-tomt')
    await s.waitForTimeout(1300); await s.locator('#rr-toppnamn').focus(); await s.keyboard.press('Escape')
    ok((await laget(s)).skede === 'resultat', 'första Esc lämnar fältet'); await s.keyboard.press('Escape')
    ok((await laget(s)).topp.listor['dag-bullar'][0].namn === '' && (await s.locator('.rr-meny').textContent()).includes('Du leder med 1:32,31'), 'utan namn: hemlig förare, och tiden att slå i menyn')
    await s.context().close()
    // Med server
    const server = latsasserver()
    server.listor['jul-varv'] = lista(23.4, 0.3, 'varv'); server.listor['jul-lopp'] = lista(72, 0.5, 'lopp')
    s = await oppna(1280, 720, { server })
    await s.waitForFunction(() => T.topplista.lager.getState().gata['jul-lopp'])
    ok((await s.locator('.rr-meny').textContent()).includes('Att slå: 1:12,00 av Kalle'), 'gatans ledare i menyn')
    await s.evaluate(() => T.mal(77.123, 24.612)); await s.waitForSelector('.rr-toppruta'); await foto(s, 'server-resultat')
    { const t = await s.locator('.rr-topptext').textContent(); ok(/^Plats 5 på gatans topplista/.test(t) && !/Loppet/.test(t), `platsen gäller hela gatan, och det som bara räckte på enheten blandas inte in: ${t}`) }
    server.hur = 'nere'
    await s.locator('#rr-toppnamn').fill('Sven'); await s.getByRole('button', { name: 'Spara' }).click(); await s.waitForTimeout(100)
    ok((await laget(s)).topp.ko.length === 1, 'servern är nere: raden väntar')
    server.hur = 'uppe'
    await s.getByRole('button', { name: 'Se topplistan' }).click()
    await s.waitForFunction(() => !T.topplista.lager.getState().ko.length)
    ok(/hela gatan/.test(await s.locator('.rr-topplista').textContent()) && server.listor['jul-varv'].some((r) => r.namn === 'Sven'), 'den kommer fram när listan öppnas'); await foto(s, 'server-lista')
    await s.context().close()
  }
  await las.close()
  slapp()
  console.log(`       bilderna ligger i ${mapp}`)
}
