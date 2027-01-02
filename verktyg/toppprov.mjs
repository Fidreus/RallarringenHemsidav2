// Provar spelens topplistor: gokartens och snöbollskrigets regler i node mot en låtsasserver, och gokartens rutor i en webbläsare utan 3D-världen.
//   node verktyg/toppprov.mjs                      reglerna och det som sparas i webbläsaren, ett par sekunder
//   node verktyg/toppprov.mjs --bilder [mapp]      även rutorna (banvalet, pilarna genom menyn och resultatet vid ett varv också), med bilder. Standard: .foto/topp. Med storlekar sist (390x844 1280x720) bara de
//   node verktyg/toppprov.mjs --tavlan [mapp]      bara tavlan i startmenyn. Ligger det bilder i .foto/tavla/bak (jul*.png, dag*.png, 1920x1080 ur menyn utan rutor) visas den mot dem
// Låtsasservern följer kontraktet i docs/SPEL.md och kan gå ner, hänga sig och svara skräp.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer as webbserver } from 'node:http'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, createServer } from 'vite'
import { taLas } from './las.mjs'

const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..'), arg = process.argv.slice(2)
let fel = 0
const ok = (villkor, text) => { if (!villkor) fel++; console.log(`  ${villkor ? 'ok  ' : 'FEL '} ${text}`) }

const vite = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [], entries: [] }, cacheDir: resolve(rot, 'node_modules/.vite-toppprov') })
const ladda = (f) => vite.ssrLoadModule(`/src/spel/gokart/${f}.ts`)
const { rensaNamn, ordna, skapaTopplista, servern, visad, placering, listnamn, banaFor, MEST } = await ladda('topplista'), { minstaTider, skapaLopp } = await ladda('lopp'), { skapaBana } = await ladda('bana'), { dagtext, tidtext } = await ladda('ui/text')

// --- Låtsasservern -----------------------------------------------------------------------------------------
/** Så lite som en riktig server behöver göra. `hur`: uppe, nere (500), hanger (svarar aldrig), skrap (en webbsida). */
function latsasserver({ minst = { varv: 14, lopp: 42, bullar: 20 }, perMinut = 20 } = {}) {
  const s = { hur: 'uppe', stora: true, krig: true, listor: {}, anrop: [], tider: [] }
  /** Ger [kod, svar]. */
  s.svara = (metod, url, text) => {
    const lista = new URL(url, 'http://topp').searchParams.get('lista'), [, slag, stor] = /^(?:dag|jul)-(varv|lopp|bullar)(-stora)?$/.exec(lista ?? '') ?? [], krig = /^(?:dag|jul)-snokrig-(lugn|lagom|vild)$/.test(lista ?? '')
    s.anrop.push(`${metod} ${lista}`)
    if (s.hur === 'nere') return [500, 'trasig']
    if (s.hur === 'skrap') return [200, '<!doctype html><title>Logga in på nätet</title>']
    if (krig ? !s.krig : !slag || (stor && !s.stora)) return [400, '{}'] // `stora` eller `krig` falskt: en server från före
    const rader = (s.listor[lista] ??= [])
    if (metod === 'GET') return [200, JSON.stringify({ rader })]
    let r
    try { r = JSON.parse(text) } catch { return [400, '{}'] }
    const duger = krig ? Number.isInteger(r.poang) && r.poang >= 1 && r.poang <= 200 : r.tid >= (stor ? 120 : minst[slag]) && r.tid <= 3600
    if (typeof r.id !== 'string' || r.id.length > 40 || typeof r.namn !== 'string' || rensaNamn(r.namn) !== r.namn || !duger || !(r.nar <= Date.now() + 6e4)) return [422, '{}']
    s.tider = s.tider.filter((t) => t > Date.now() - 6e4)
    if (s.tider.length >= perMinut) return [429, '{}']
    s.tider.push(Date.now())
    if (!rader.some((o) => o.id === r.id)) s.listor[lista] = [...rader, r].sort((a, b) => (krig ? b.poang - a.poang : a.tid - b.tid) || a.nar - b.nar).slice(0, 10)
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
    kor(nyast, null, 90, 'Ny', { lage: 'fri' }); await gammal.hamta('gatan', 'jul')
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
      await t.hamta('gatan', 'jul')
      kor(t, 25, 80, 'Kalle'); void t.hamta('gatan', 'jul')
      await vanta(() => !t.lager.getState().ko.length); await vila(60)
      ok(namnen(t, 'jul-varv').join() === 'Kalle' && namnen(t, 'jul-lopp').join() === 'Kalle', `${vad}: den nya tiden står kvar på båda listorna`)
    }
    const m = minnet(), s = trogserver(1, 1), flik = (o) => skapaTopplista({ lagring: () => m, server: s, ...o }), a = flik(), b = flik(), l = latslopp(), jag = kart(27)
    a.anmal(l, jag); await b.hamta('gatan', 'jul'); await vila(20)
    ok(!s.listor['jul-varv'] && b.lager.getState().ko.length === 1, 'en annan flik skickar inte raden medan loppet pågår')
    jag.bastaVarv = 24.5; a.anmal(l, jag); a.skriv('Kalle'); a.spara()
    ok(await vanta(() => !a.lager.getState().ko.length) && s.listor['jul-varv'].length === 1 && s.listor['jul-varv'][0].namn === 'Kalle' && s.listor['jul-varv'][0].tid === 24.5, 'så det bästa varvet kommer fram, med rätt namn')
    a.anmal(latslopp(), kart(26)); await flik({ klocka: () => Date.now() + 36e5 + 1 }).hamta('gatan', 'jul')
    ok(await vanta(() => s.listor['jul-varv'].length === 2), 'en flik som stängdes mitt i ett lopp: raden skickas av nästa efter en timme')
    // Gatans lista kommer först efter målgången, och enheten har tio bättre tider
    const e = minnet(); e.setItem('rallarrallyt-topp', JSON.stringify({ namn: 'Förr', listor: { 'jul-varv': Array.from({ length: 10 }, (_, i) => rad(20 + i / 10)) }, ko: [] }))
    const q = trogserver(1, 1), t = skapaTopplista({ lagring: () => e, server: q }), nu = () => t.lager.getState(), p = () => placering(nu(), 'varv', nu().nya, nu().nya.rader.varv)
    kor(t, 30, null, undefined)
    ok(p().plats === null && p().kvar > 0, 'för långsam för enheten medan gatans lista är okänd')
    await t.hamta('gatan', 'jul')
    ok(p().gata && p().plats === 1 && !q.listor['jul-varv'], 'men får sin plats, och sitt namnfält, när gatans lista kommer')
    t.skriv('Kalle'); t.spara()
    ok(await vanta(() => !nu().ko.length) && q.listor['jul-varv']?.[0].namn === 'Kalle', 'och skickas med namnet man valde')
  },
  async servern() {
    const s = latsasserver(), adress = await s.starta(), m = minnet(), ny = (minne = m) => skapaTopplista({ lagring: () => minne, server: servern(adress, 250) }), t = ny(), nu = () => t.lager.getState()
    s.listor['jul-varv'] = Array.from({ length: 10 }, (_, i) => rad(24 + i, { namn: `G${i}` }))
    kor(t, 25.5, null, undefined)
    ok(visad(nu(), 'jul-lopp').vantar && !visad(nu(), 'jul-varv').vantar, 'innan servern svarat går det inte att säga att en lista är tom')
    ok(!visad(nu(), 'jul-varv').gata && placering(nu(), 'varv', nu().nya, nu().nya.rader.varv).plats === 1, 'enhetens lista visas direkt')
    await t.hamta('gatan', 'jul')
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
      await t.hamta('gatan', 'jul')
      ok(nu().ko.length === 1 && visad(nu(), 'jul-varv').gata, `${vad}: den gamla listan finns kvar`)
      s.hur = 'uppe'
      await t.hamta('gatan', 'jul')
      ok(!nu().ko.length && !nu().tyst && s.listor['jul-varv'].some((r) => r.namn === `Under ${hur}`), 'uppe igen: raden kommer fram')
      s.listor['jul-varv'] = s.listor['jul-varv'].filter((r) => r.namn !== `Under ${hur}`)
      await t.hamta('gatan', 'jul')
    }
    // Sidan stängs medan servern är nere, och öppnas en annan dag
    s.hur = 'nere'
    kor(t, 22, 70, 'Sen'); await vanta(() => nu().tyst)
    s.hur = 'uppe'
    const t2 = ny()
    ok(t2.lager.getState().ko.length === 2, 'kön överlever att sidan stängs')
    await t2.hamta('gatan', 'jul')
    ok(!t2.lager.getState().ko.length && s.listor['jul-varv'][0].namn === 'Sen' && s.listor['jul-lopp'][0].namn === 'Sen', 'och skickas nästa gång')
    ok(!visad(t2.lager.getState(), 'jul-bullar').vantar && visad(t2.lager.getState(), 'dag-varv').vantar && !visad(skapaTopplista({ lagring: minnet }).lager.getState(), 'jul-varv').vantar, 'tom på riktigt när den svarat, och alltid utan server')
    { s.hur = 'nere'; const t3 = ny(minnet()); await t3.hamta('gatan', 'jul'); s.hur = 'uppe'; ok(!visad(t3.lager.getState(), 'jul-varv').vantar && visad(t3.lager.getState(), 'dag-varv').vantar, 'svarar den inte gäller enhetens lista, även om den är tom') }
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
    s.tider = []; await g.hamta('gatan', 'jul')
    ok(s.listor['jul-varv'][0].namn === 'Ivrig', 'och kommer fram sedan')
    // Långsamt svar på en gammal fråga
    let slapp; const sen = { hamta: () => new Promise((r) => { slapp = () => r([]) }), skicka: async (_, r) => ({ rader: [r], plats: 1 }) }, o = skapaTopplista({ lagring: minnet, server: sen }), h = o.hamta('gatan', 'jul')
    kor(o, 25, null, 'Kvick'); await vanta(() => !o.lager.getState().ko.length)
    slapp(); await Promise.race([h, new Promise((r) => setTimeout(r, 50))])
    ok(namnen(o, 'jul-varv').join() === 'Kvick', 'ett gammalt svar skriver inte över ett nytt')
    s.stang()
  },

  // --- Snöbollskriget: src/spel/snokrig/topplista.ts och lager.ts ------------------------------------------------
  async kriget() {
    const { skapaKrigstopp, ordna, visad, placering, listnamn, arMin, MEST } = await ladda('../snokrig/topplista')
    const match = (poang, o = {}, jag = {}) => ({ val: { arstid: 'jul', svarighet: 'lagom', ...o }, spelare: [{ manniska: true, figur: 'flatan', poang, ...jag }] })
    const spela = (t, poang, namn, o) => { t.anmal(match(poang, o)); if (namn !== undefined) { t.skriv(namn); t.spara() } }
    const L = 'jul-snokrig-lagom', namn = (t, l = L) => visad(t.lager.getState(), l).rader.map((r) => r.namn), r = (poang, o = {}) => ({ id: `k${poang}-${o.nar ?? 1}`, namn: 'Kalle', figur: 'luvan', poang, nar: 1, ...o })
    ok(listnamn('dag', 'vild') === 'dag-snokrig-vild' && listnamn('jul', 'lugn') === 'jul-snokrig-lugn', 'listornas namn')
    const l = ordna([r(7), r(20), r(12, { nar: 9, namn: 'sen' }), r(12, { nar: 2, namn: 'först' }), r(20)])
    ok(l.map((o) => o.poang).join() === '20,12,12,7' && l[1].namn === 'först', 'mest poäng först, vid lika den som var först, samma id en gång')
    const m = minnet(), t = skapaKrigstopp({ lagring: () => m }), s = () => t.lager.getState(), en = match(12)
    t.anmal(en); t.anmal(en)
    ok(s().listor[L].length === 1 && s().nya.rad.poang === 12 && !s().nya.klar, 'raden står på enhetens lista direkt, och en match ger en rad')
    t.skriv('  Kalle '); t.spara(); t.skriv('Lisa'); t.spara()
    ok(namn(t).join() === 'Kalle' && s().nya.klar && arMin(s(), L, s().listor[L][0]), 'Spara sätter namnet, en gång')
    spela(t, 15); spela(t, 0)
    ok(namn(t).join() === 'Kalle,Kalle' && s().utkast === 'Kalle' && s().nya === null, 'nästa match sparar den förra, och noll poäng anmäls inte')
    t.anmal(match(30, {}, { manniska: false }))
    ok(s().listor[L].length === 2, 'datorn hamnar aldrig på listan')
    spela(t, 5, 'A', { arstid: 'dag', svarighet: 'vild' })
    ok(namn(t, 'dag-snokrig-vild').join() === 'A' && !namn(t, 'jul-snokrig-vild').length && namn(t).length === 2, 'varje årstid och svårighet för sig')
    for (let i = 0; i < 12; i++) spela(t, 20 + i, `Nr ${i}`)
    spela(t, 18)
    const p = placering(s(), s().nya)
    ok(s().listor[L].length === MEST && p.plats === null && p.kvar === 22 - 18 + 1, `för få poäng: ${p.kvar} till fattas till plats tio`)
    ok(namn(skapaKrigstopp({ lagring: () => m }), L).length === MEST, 'listan finns kvar nästa gång')
    const a = skapaKrigstopp({ lagring: () => m }), b = skapaKrigstopp({ lagring: () => m })
    spela(a, 3, 'B', { arstid: 'dag' }); spela(b, 4, 'C', { arstid: 'dag' }); spela(a, 2, 'D', { arstid: 'dag' })
    ok(namn(a, 'dag-snokrig-lagom').join() === 'C,B,D', 'två flikar skriver inte över varandra')
    // Namnet från gokartens lista, första gången. Dess nyckel läses bara
    const g = minnet(); g.setItem('rallarrallyt-topp', JSON.stringify({ namn: 'Gokartaren', listor: {}, ko: [] }))
    const forr = g.getItem('rallarrallyt-topp'), k = skapaKrigstopp({ lagring: () => g })
    ok(k.lager.getState().namn === 'Gokartaren' && k.lager.getState().utkast === 'Gokartaren', 'den som kört gokart har sitt namn ifyllt')
    spela(k, 8, 'Nytt')
    ok(g.getItem('rallarrallyt-topp') === forr && skapaKrigstopp({ lagring: () => g }).lager.getState().namn === 'Nytt', 'och byter det här utan att gokartens ändras')
    for (const text of ['{trasig', 'null', '7', '[]', '{"listor":7,"ko":{},"namn":5}', '{"listor":{"jul-snokrig-lagom":"x","jul-varv":[1]},"ko":[null,{"lista":"x"},{"lista":"jul-snokrig-lagom"}]}']) {
      const m = minnet(); m.setItem('rallarkriget-topp', text)
      let gick = true
      try { const t = skapaKrigstopp({ lagring: () => m }); spela(t, 6, 'Kalle'); gick = namn(t).join() === 'Kalle' && JSON.parse(m.getItem('rallarkriget-topp')).namn === 'Kalle' } catch (e) { gick = false; console.log(e) }
      ok(gick, `trasigt minne: ${text.slice(0, 40)}`)
    }
    const sparrad = skapaKrigstopp({ lagring: () => { throw new Error('SecurityError') } })
    spela(sparrad, 6, 'Kalle'); spela(sparrad, 9, 'Lisa')
    ok(namn(sparrad).join() === 'Lisa,Kalle', 'spärrad lagring: listan gäller tills sidan stängs')
  },
  async krigsservern() {
    const { skapaKrigstopp, servern, visad, placering } = await ladda('../snokrig/topplista')
    const s = latsasserver(), adress = await s.starta(), m = minnet(), t = skapaKrigstopp({ lagring: () => m, server: servern(adress, 250) }), nu = () => t.lager.getState(), L = 'jul-snokrig-lugn'
    const spela = (poang, namn) => { t.anmal({ val: { arstid: 'jul', svarighet: 'lugn' }, spelare: [{ manniska: true, figur: 'rutan', poang }] }); if (namn !== undefined) { t.skriv(namn); t.spara() } }
    s.listor[L] = Array.from({ length: 10 }, (_, i) => ({ id: `g${i}`, namn: `G${i}`, figur: 'tofsen', poang: 10 + i, nar: 1 }))
    spela(15)
    ok(visad(nu(), 'jul-snokrig-vild').vantar && placering(nu(), nu().nya).plats === 1 && !visad(nu(), L).gata, 'innan servern svarat visas enhetens lista')
    await t.hamta('jul'); await t.tomKo()
    const p = placering(nu(), nu().nya)
    ok(p.gata && p.plats === 6 && s.anrop.filter((a) => a.startsWith('GET')).join() === 'GET jul-snokrig-lugn,GET jul-snokrig-lagom,GET jul-snokrig-vild' && !s.anrop.some((a) => a.startsWith('POST')), 'sedan gatans, och raden skickas inte förrän namnet är bestämt')
    t.skriv('Kalle'); t.spara()
    ok(await vanta(() => !nu().ko.length) && s.listor[L].some((r) => r.namn === 'Kalle' && r.poang === 15), 'Spara skickar den')
    spela(5, 'Lite')
    ok(!nu().ko.length, 'det som inte räcker till listan skickas inte')
    for (const [hur, vad] of [['nere', 'trasig server'], ['skrap', 'en webbsida i stället för svar'], ['hanger', 'en server som inte svarar']]) {
      s.hur = hur; spela(30, vad.slice(0, 5)); await vanta(() => nu().tyst)
      ok(nu().ko.length === 1 && nu().tyst, `${vad}: raden väntar`)
      s.hur = 'uppe'; s.tider = []; await t.hamta('jul'); await vanta(() => !nu().ko.length)
      ok(!nu().ko.length && !nu().tyst, 'och kommer fram sedan')
    }
    // En server från före snöbollskriget: 400 betyder vänta
    s.krig = false; spela(40, 'Förr'); await vila(40)
    spela(41, 'Sen'); await t.hamta('jul'); await vila(80) // det som redan är på väg ska hinna få sitt svar
    ok(nu().ko.length === 2 && !nu().tyst, 'äldre server: raderna väntar, och ingen kastas')
    s.krig = true; s.tider = []; await t.tomKo()
    ok(!nu().ko.length && s.listor[L][0].poang === 41 && s.listor[L][1].poang === 40, 'uppdaterad server: båda kommer fram')
    spela(500, 'Fusk'); await vanta(() => !nu().ko.length)
    ok(!nu().ko.length && !s.listor[L].some((r) => r.poang === 500), 'en rad som nekas slängs')
    s.stang()
  },
  async krigslagret() {
    const { useKrig, lasKrig, krig, kopplaMotor, visaResultat, visaMatare, kopplaMatare, matchval, andraVal, anmalEnhet } = await ladda('../snokrig/lager')
    ok(lasKrig().val.figur === 'tofsen' && lasKrig().val.svarighet === 'lugn' && lasKrig().val.siktstod && lasKrig().val.ljud, 'första gången: Tofsen, lugn, siktstöd och ljud')
    andraVal({ siktstod: false }); anmalEnhet('tangentbord'); const utan = matchval().siktstod
    anmalEnhet('pek')
    ok(!utan && matchval().siktstod, 'med tummarna är siktstödet alltid på')
    let startade = 0, pausad = 0
    krig.oppna('jul') // före kopplingen, som på sidan: öppnandet släpper en gammal motor
    kopplaMotor({ starta: () => { startade++ }, paus: () => { pausad++ }, fortsatt() {}, avsluta() {}, ljud() {} })
    const match = (poang, vinnare) => {
      const val = matchval()
      return { val, vinnare, poang: [vinnare === 0 ? 9 : 3, vinnare === 1 ? 9 : 3], spelare: [0, 1, 2, 3, 4, 5, 6, 7].map((id) => ({ id, lag: id < 4 ? 0 : 1, manniska: !id, figur: val.figur, poang: id ? id % 3 : poang, traffar: id % 3, kast: 20, flaggor: 0, lagat: 2 })) }
    }
    const spela = async (poang, vinnare) => { krig.starta(); await vila(5); visaResultat(match(poang, vinnare)); const r = lasKrig().resultat; krig.tillMenyn(); return r }
    const a = await spela(6, 0)
    ok(a.forra === null && a.stampel === 'Första segern' && a.rader.length === 8 && a.rader[0].jag && a.rader.every((r, i) => !i || a.rader[i - 1].poang >= r.poang) && a.prova.val.svarighet === 'lagom', 'första segern: ingen förra, raderna bäst först, och förslag om lagom')
    const b = await spela(9, 0), c = await spela(2, 1), k = lasKrig().rekord.jul.lugn
    ok(b.forra === 6 && b.rekord && b.stampel === 'Nytt rekord' && c.forra === 9 && !c.rekord && !c.stampel && k.poang === 9 && k.vinster === 2 && k.matcher === 3 && !lasKrig().rekord.dag.lugn, 'rekorden: flest poäng, vinster och matcher, per årstid och svårighet')
    let sedda = 0
    kopplaMatare(() => { sedda++ }); visaMatare({}, [], 0.016)
    krig.starta(); await vila(5)
    const igang = lasKrig().skede
    krig.paus('Fliken var gömd')
    ok(sedda === 1 && startade === 4 && igang === 'kor' && useKrig.getState().skede === 'paus' && lasKrig().pausorsak === 'Fliken var gömd' && pausad >= 1, 'mätarna ropas på, och paus med orsak')
    krig.avsluta()
    ok(!lasKrig().oppet && lasKrig().skede === 'meny', 'avsluta stänger')
  }
}
// --- Flera banor, och det som sparas i webbläsaren --------------------------------------------------------------
/** Ett lopp som reglerna ser det, på en viss bana. */
const banlopp = (bana, o = {}) => ({ ...latslopp({ bana, ...o }), bana: { id: bana }, minst: bana === 'gatan' ? MINST : { varv: 128, lopp: 128 } })
/** En ny flik: modulerna körs om och läser webbläsarens minne på nytt. */
const flik = async () => { vite.moduleGraph.invalidateAll(); return { L: await ladda('lager'), T: await ladda('topplista') } }
/** Kör ett helt lopp genom spellagret, som motorn gör: varvet, och sedan resultatet. */
function korLagret(L, bana, lage, tid, { arstid = 'jul', data = null, forare = 'rav' } = {}) {
  const jag = { id: 0, forare, manniska: true, bastaVarv: tid, mal: tid, plats: 1 }
  const lopp = { ...banlopp(bana, { lage, arstid }), karts: [jag], ordning: [0], hittade: [], tid, nyttSpoke: () => (data ? { tid, forare, arstid, data } : null) }
  L.useSpel.setState({ skede: 'kor' })
  L.visaMatare(lopp, [{ typ: 'varv', kart: 0, varv: 1, tid, rekord: false }], 0)
  L.visaResultat(lopp)
}
const minnesbild = (m) => JSON.stringify([...m.m].filter(([n]) => n.includes('stora')).sort())

Object.assign(PROV, {
  banorna() {
    ok(listnamn('gatan', 'jul', 'varv') === 'jul-varv' && listnamn('stora', 'dag', 'lopp') === 'dag-lopp-stora' && banaFor('dag-lopp-stora') === 'stora' && banaFor('jul-bullar') === 'gatan', 'gatans listor heter som förut, andra har banan sist')
    const m = minnet(), t = skapaTopplista({ lagring: () => m }), kord = (bana, lage, tid) => { t.anmal(banlopp(bana, { lage }), kart(tid, lage === 'tid' ? null : tid)); t.skriv('K'); t.spara() }
    const listor = () => Object.entries(t.lager.getState().listor).filter(([, r]) => r.length).map(([l]) => l).sort().join()
    kord('gatan', 'lopp', 80)
    ok(listor() === 'jul-lopp,jul-varv' && !m.m.has('rallarrallyt-topp-stora'), 'gatan som förut, och ingen nyckel för en bana man inte kört')
    const gatan = m.getItem('rallarrallyt-topp')
    kord('stora', 'lopp', 200)
    ok(listor() === 'jul-lopp,jul-lopp-stora,jul-varv', 'ett lopp på Stora varvet fyller bara loppets lista')
    kord('stora', 'tid', 190)
    ok(listor() === 'jul-lopp,jul-lopp-stora,jul-varv,jul-varv-stora', 'och tidskörning bara varvets')
    kord('stora', 'fri', 300)
    ok(listor().split(',').length === 4, 'fri körning har ingen lista där')
    ok(JSON.stringify(JSON.parse(m.getItem('rallarrallyt-topp')).listor) === JSON.stringify(JSON.parse(gatan).listor) && !m.getItem('rallarrallyt-topp').includes('stora'), 'gatans nyckel har bara gatans listor')
    ok(Object.keys(JSON.parse(m.getItem('rallarrallyt-topp-stora'))).join() === 'listor,ko', 'Stora varvet har en egen nyckel')
    ok(skapaTopplista({ lagring: () => m }).lager.getState().listor['jul-varv-stora'][0].tid === 190, 'som läses nästa gång')
  },
  /** Sidan är ny men servern backad: raderna för Stora varvet väntar, resten går som vanligt. */
  async backadServer() {
    const s = latsasserver({ perMinut: 1e9 }), adress = await s.starta(), m = minnet(), t = skapaTopplista({ lagring: () => m, server: servern(adress, 250) }), nu = () => t.lager.getState()
    s.stora = false
    t.anmal(banlopp('stora'), kart(200, 200)); t.skriv('Stor'); t.spara()
    await t.hamta('stora', 'jul')
    ok(nu().ko.length === 1 && !nu().tyst && !visad(nu(), 'jul-lopp-stora').vantar && visad(nu(), 'jul-lopp-stora').rader.length === 1, '400 på Stora varvet: raden väntar, och listan räknas inte som tyst')
    kor(t, 26, 80, 'Kort')
    ok(await vanta(() => nu().ko.length === 1) && s.listor['jul-lopp'][0].namn === 'Kort', 'gatans rader går iväg, fast de står efter i kön')
    await t.hamta('gatan', 'jul')
    s.hur = 'nere'
    for (let i = 0; i < 45; i++) kor(t, 25 - i / 100, null, 'Full')
    ok(nu().ko.filter((k) => k.lista === 'jul-varv').length === 40 && nu().ko.some((k) => k.lista === 'jul-lopp-stora'), 'en full kö för gatan tränger inte ut den')
    await vanta(() => nu().tyst); await vila(100)
    s.hur = 'uppe'; s.stora = true
    await t.hamta('gatan', 'jul')
    ok(await vanta(() => !nu().ko.some((k) => k.lista === 'jul-lopp-stora')) && s.listor['jul-lopp-stora'][0].namn === 'Stor', 'uppdaterad igen: raden kommer fram')
    const n = skapaTopplista({ lagring: minnet, server: servern(adress, 250) })
    s.tider = []
    n.anmal({ ...banlopp('stora'), minst: { varv: 1, lopp: 1 } }, kart(5, 5)); n.skriv('Fusk'); n.spara()
    ok(await vanta(() => !n.lager.getState().ko.length) && !s.listor['jul-lopp-stora'].some((r) => r.namn === 'Fusk'), 'men ett riktigt nej (422) gäller där också')
    s.stang()
  },
  async rekorden() {
    const m = minnet(), sparat = { val: { lage: 'tid', forare: 'alg', svarighet: 'vild', hjalpratt: true, ljud: false }, rekord: { dag: { varv: { tid: 25.5, forare: 'alg' }, lopp: {}, bullar: 3, bullartid: null, med: {} }, jul: { varv: { tid: 30.25, forare: 'rav' }, lopp: { lugn: { plats: 2, tid: 95, forare: 'rav' } }, bullar: 0, bullartid: null, med: { rav: { varv: 30.25, lopp: {} } } } }, sett: 2, saksett: {} }
    m.setItem('rallarrallyt', JSON.stringify(sparat)); m.setItem('rallarrallyt-spoke2-jul', '{"tid":30.25,"forare":"rav","arstid":"jul","data":[1,2,3,4,5,6,7,8]}')
    globalThis.localStorage = m
    let { L } = await flik()
    const r = () => L.lasSpel().rekord
    ok(r().gatan.dag.varv.tid === 25.5 && r().gatan.jul.lopp.lugn.plats === 2 && r().stora.jul.varv === null && L.lasSpel().val.bana === 'gatan' && L.lasSpoke('jul').tid === 30.25, 'det gamla minnet läses som gatans, och Stora varvet är tomt')
    L.andraVal({ bana: 'stora' })
    const gatan = JSON.stringify(sparat.rekord)
    ok(JSON.stringify(JSON.parse(m.getItem('rallarrallyt')).rekord) === gatan && Object.keys(JSON.parse(m.getItem('rallarrallyt'))).join() === 'val,rekord,sett,saksett', 'gatans nyckel skrivs i samma form, med oförändrade rekord')
    korLagret(L, 'stora', 'tid', 190.5, { data: [1.23456, 2.005, -3.14159, 3.14159, 100.555, 0, 7.001, -1.23456] })
    korLagret(L, 'stora', 'lopp', 201)
    const sp = JSON.parse(m.getItem('rallarrallyt-stora-spoke1-jul'))
    ok(sp.bana === 'stora' && sp.data.join() === '1.23,2.01,-3.14,3.142,100.56,0,7,-1.235' && L.lasSpoke('jul', 'stora').tid === 190.5, `spöket har egen nyckel, läget i hundradelar och riktningen i tusendelar (${sp.data.slice(0, 4)})`)
    ok(JSON.parse(m.getItem('rallarrallyt-stora')).rekord.jul.varv.tid === 190.5 && JSON.parse(m.getItem('rallarrallyt-stora')).rekord.jul.lopp.lagom.tid === 201 && JSON.stringify(JSON.parse(m.getItem('rallarrallyt')).rekord) === gatan && L.lasSpoke('jul').tid === 30.25, 'rekorden på Stora varvet rör inte gatans')
    ;({ L } = await flik())
    ok(r().stora.jul.varv.tid === 190.5 && r().gatan.jul.varv.tid === 30.25 && L.lasSpel().val.bana === 'stora' && L.loppval().rekord === null, 'allt finns kvar nästa gång, också vald bana')
    L.andraVal({ lage: 'tid' }); L.sattArstid('jul')
    ok(L.loppval().rekord === 190.5 && L.loppval().spoke.tid === 190.5 && L.loppval().bana === 'stora', 'och loppet får banans rekord och spöke')
    // Ett långt spöke som inte får plats
    const full = minnet(), tak = full.setItem
    full.setItem = (n, v) => { if (v.length > 4000) throw new Error('QuotaExceededError'); tak(n, v) }
    globalThis.localStorage = full
    ;({ L } = await flik())
    korLagret(L, 'stora', 'tid', 180, { data: Array(8000).fill(1.5) })
    ok(JSON.parse(full.getItem('rallarrallyt-stora')).rekord.jul.varv.tid === 180 && !full.getItem('rallarrallyt-stora-spoke1-jul') && JSON.parse(full.getItem('rallarrallyt-topp-stora')).listor['jul-varv-stora'][0].tid === 180 && L.lasSpoke('jul', 'stora').tid === 180, 'får spöket inte plats sparas rekordet och raden ändå, och spöket gäller tills sidan stängs')
    delete globalThis.localStorage
  },
  /** Spelets egen kod från före banorna, i en flik som stått öppen. Den sparar, och inget nytt får försvinna. */
  async gammalFlik() {
    const till = resolve(rot, `.foto/gammal-flik-${process.pid}`), git = (f) => spawnSync('git', ['-C', rot, 'show', `c4dfebe:src/spel/gokart/${f}.ts`], { encoding: 'utf8' })
    if (git('lager').status !== 0) return console.log('  --   den gamla koden går inte att hämta ur git här')
    mkdirSync(`${till}/spel/gokart`, { recursive: true })
    try {
      for (const f of ['lager', 'topplista', 'typer']) writeFileSync(`${till}/spel/gokart/${f}.ts`, git(f).stdout)
      const m = minnet()
      globalThis.localStorage = m
      const gl = (f) => vite.ssrLoadModule(`/.foto/gammal-flik-${process.pid}/spel/gokart/${f}.ts`)
      vite.moduleGraph.invalidateAll()
      const G = { L: await gl('lager'), T: await gl('topplista') }
      korLagret(G.L, 'gatan', 'tid', 29, { data: [1, 2, 3, 4, 5, 6, 7, 8] }); G.T.topplista.skriv('Gammal'); G.T.topplista.spara()
      const { L, T } = await flik()
      L.andraVal({ bana: 'stora' })
      korLagret(L, 'stora', 'tid', 190, { data: [1, 2, 3, 4, 5, 6, 7, 8] }); T.topplista.skriv('Ny'); T.topplista.spara()
      const fore = minnesbild(m)
      ok(fore.includes('rallarrallyt-stora-spoke1-jul') && fore.includes('rallarrallyt-topp-stora') && JSON.parse(fore).length === 3, 'den nya fliken har rekord, spöke och topplista för Stora varvet')
      // Den gamla fliken vet inget om det och skriver över sina egna nycklar
      G.L.andraVal({ svarighet: 'vild' }); G.L.spel.sett()
      korLagret(G.L, 'gatan', 'tid', 28, { data: [1, 2, 3, 4, 5, 6, 7, 8] }); G.T.topplista.skriv('Gammal'); G.T.topplista.spara()
      await G.T.topplista.hamta('jul')
      ok(minnesbild(m) === fore, 'en gammal flik som sparar rör inget av det')
      const ny = await flik(), s = ny.L.lasSpel()
      ok(s.rekord.stora.jul.varv.tid === 190 && ny.L.lasSpoke('jul', 'stora').tid === 190 && s.rekord.gatan.jul.varv.tid === 28 && ny.L.lasSpoke('jul').tid === 28 && ny.T.useTopp.getState().listor['jul-varv-stora'][0].namn === 'Ny' && ny.T.useTopp.getState().listor['jul-varv'].length === 2, 'nästa nya flik ser både det gamla och det nya')
    } finally { rmSync(till, { recursive: true, force: true }); delete globalThis.localStorage }
  }
})
for (const [namn, prov] of Object.entries(PROV)) { console.log(namn); try { await prov() } catch (e) { fel++; console.log('  FEL ', e) } }
await vite.close()
const bild = arg.findIndex((a) => a === '--bilder' || a === '--tavlan')
if (bild >= 0) { console.log('rutorna'); await rutorna(resolve(/^\d+x\d+$/.test(arg[bild + 1] ?? '1x1') ? `${rot}/.foto/topp` : arg[bild + 1]), arg[bild] === '--tavlan') }
console.log(fel ? `\n${fel} fel` : '\nAllt stämmer')
process.exit(fel ? 1 : 0)

/** Rutorna i en tom sida, med riktiga tryck. Ett låtsaslopp går i mål genom samma väg som ett riktigt. */
async function rutorna(mapp, baraTavlan) {
  const { pw } = await import('./lasare.mjs'), ut = `${mapp}/bygge`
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
ram.id = 'ram'
ram.style.cssText = 'position:fixed;inset:0;background:' + (arstid === 'jul' ? '#1c2a40' : '#7f8f6c')
document.body.append(ram)
lager.kopplaMotor({ starta() {}, paus() {}, fortsatt() {}, avsluta() {}, ljud() {} })
lager.spel.oppna(arstid)
const FORARE = ['rav', 'alg', 'igelkott', 'skata', 'ekorre', 'gravling']
/** Ett färdigt lopp, med mig på den plats tiden ger. */
const mal = (tid, varv, lage = 'lopp', o = {}, bana = 'gatan') => {
  const jag = { id: 0, forare: o.forare ?? 'rav', manniska: true, bastaVarv: varv, mal: tid }, andra = lage === 'lopp' ? FORARE.filter((f) => f !== jag.forare).map((forare, i) => ({ id: i + 1, forare, manniska: false, bastaVarv: 25.2 + i / 3, mal: 78 + i * 1.7 })) : []
  const karts = [jag, ...andra], ordning = [...karts].sort((a, b) => a.mal - b.mal).map((k) => k.id)
  karts.forEach((k) => { k.plats = ordning.indexOf(k.id) + 1 })
  const lopp = { bana: { id: bana }, val: { lage, forare: jag.forare, svarighet: 'lagom', hjalpratt: false, varv: bana === 'gatan' ? 3 : 1, arstid, ...o }, karts, ordning, hittade: lage === 'fri' ? Array(10).fill(true) : [], tid, minst: { varv: 13.8, lopp: 41.4, bullar: 21.8 }, nyttSpoke: () => null }
  lager.andraVal({ lage, bana })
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
  const oppna = async (w, h, { finger = w < 900, arstid = 'jul', minne, server, lugn, klocka } = {}) => {
    const c = await las.newContext({ locale: 'sv-SE', viewport: { width: w, height: h }, hasTouch: finger, isMobile: finger, reducedMotion: lugn ? 'reduce' : undefined }), s = await c.newPage()
    if (klocka) await s.clock.install()
    s.setDefaultTimeout(8000)
    s.on('pageerror', (e) => ok(false, `kod: ${e.message}`))
    await s.addInitScript(([minne, server]) => { if (minne && !localStorage.getItem('rallarrallyt-topp')) localStorage.setItem('rallarrallyt-topp', JSON.stringify(minne)); if (server) globalThis.TOPPADRESS = '/topp' }, [minne, !!server])
    await s.route('**/*', async (r) => {
      const u = new URL(r.request().url()), f = u.pathname === '/' ? '/index.html' : u.pathname
      if (f === '/topp') { await server.drojer; const [status, body] = server.svara(r.request().method(), u.href, r.request().postData()); return r.fulfill({ status, body }) }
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
  try { await tavlan() } catch (e) { ok(false, `tavlan: ${e.stack}`) }
  if (baraTavlan) { await las.close(); slapp(); return console.log(`       bilderna ligger i ${mapp}`) }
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
    await s.locator('.rr-segment label', { hasText: 'Sommar' }).click(); await granska(s, `${n} dag`); await foto(s, `${n}-lista-dag`)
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
    ok((await laget(s)).topp.listor['dag-bullar'][0].namn === '' && (await s.locator('.rr-meny').textContent()).includes('Hemlig förare (du) 1:32,31'), 'utan namn: hemlig förare, överst på tavlan i menyn')
    await s.context().close()
    // Med server
    const server = latsasserver()
    server.listor['jul-varv'] = lista(23.4, 0.3, 'varv'); server.listor['jul-lopp'] = lista(72, 0.5, 'lopp')
    s = await oppna(1280, 720, { server })
    await s.waitForFunction(() => T.topplista.lager.getState().gata['jul-lopp'])
    ok(/^Topplista\. Snabbaste loppet\. Gatan, alla förare$/.test(await s.locator('.rr-tavla:visible').getAttribute('aria-label')) && (await s.locator('.rr-tavla:visible li').first().textContent()).includes('Kalle 1:12,00'), 'gatans ledare på tavlan i menyn')
    await s.evaluate(() => T.mal(77.123, 24.612)); await s.waitForSelector('.rr-toppruta'); await foto(s, 'server-resultat')
    { const t = await s.locator('.rr-topptext').textContent(); ok(/^Plats 5 på topplistan för gatan/.test(t) && !/Loppet/.test(t), `platsen gäller hela gatan, och det som bara räckte på enheten blandas inte in: ${t}`) }
    server.hur = 'nere'
    await s.locator('#rr-toppnamn').fill('Sven'); await s.getByRole('button', { name: 'Spara' }).click(); await s.waitForTimeout(100)
    ok((await laget(s)).topp.ko.length === 1, 'servern är nere: raden väntar')
    server.hur = 'uppe'
    await s.getByRole('button', { name: 'Se topplistan' }).click()
    await s.waitForFunction(() => !T.topplista.lager.getState().ko.length)
    ok(/på gatan, bland alla som kört/.test(await s.locator('.rr-topplista').textContent()) && server.listor['jul-varv'].some((r) => r.namn === 'Sven'), 'den kommer fram när listan öppnas'); await foto(s, 'server-lista')
    await s.context().close()
  }
  if (!matt.length) { await banorna(); await pilarna() }
  await las.close()
  slapp()
  console.log(`       bilderna ligger i ${mapp}`)

  /** Banvalet: allt som står i rutorna följer den valda banan, och inget flyttar sig när man byter. */
  async function banorna() {
    for (const [w, h] of [[1280, 720], [390, 844], [844, 390], [667, 375]]) {
      const n = `${w}x${h} banor`, s = await oppna(w, h)
      const laget = () => s.evaluate(() => ['.rr-falt', '.rr-titel', '.rr-banrad', '.rr-segment', '.rr-forarrad', '.rr-sista', '.rr-knapprad'].map((q) => { const r = document.querySelector(`.rr-ark ${q}`).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join() }).join(' '))
      for (const lage of ['lopp', 'tid', 'fri']) {
        await s.evaluate((lage) => T.lager.andraVal({ bana: 'gatan', lage }), lage); await s.waitForTimeout(420)
        const fore = await laget()
        await s.locator('.rr-banrad label', { hasText: 'Stora varvet' }).click(); await s.waitForTimeout(420)
        ok((await laget()) === fore && (await s.evaluate(() => T.lager.lasSpel().val.bana)) === 'stora', `${n}: inget flyttar sig när banan byts i ${lage}`)
        await granska(s, `${n} Stora varvet ${lage}`); await foto(s, `${w}x${h}-stora-${lage}`)
      }
      ok(!(await s.locator('.rr-sista .rr-bullrad').count()) && /Kör hela vägen runt i din egen takt/.test(await s.locator('.rr-meny').textContent()), `${n}: fri körning utan gömda bullar`)
      await s.getByRole('button', { name: 'Topplista', exact: true }).click(); await s.waitForSelector('.rr-topplista')
      const flikar = () => s.locator('.rr-topplista .rr-segment label').allTextContents()
      ok((await s.locator('input[name="rr-listbana"]:checked').getAttribute('value')) === 'stora' && !(await flikar()).some((t) => /Bullar|Pepparkakor/.test(t)), `${n}: listan börjar på menyns bana, utan bullar`)
      await granska(s, `${n} listan`); await foto(s, `${w}x${h}-stora-lista`)
      await s.locator('.rr-topplista .rr-segment label', { hasText: 'Gatan' }).click()
      await s.locator('.rr-topplista .rr-segment label', { hasText: 'Pepparkakor' }).click()
      await s.locator('.rr-topplista .rr-segment label', { hasText: 'Stora varvet' }).click()
      ok((await s.locator('input[name="rr-lista"]:checked').getAttribute('value')) === 'varv' && (await s.evaluate(() => T.lager.lasSpel().val.bana)) === 'stora', `${n}: byte av bana i listan: en lista som banan saknar blir varvet, och menyns val står kvar`)
      await s.keyboard.press('Escape'); await s.waitForSelector('.rr-meny')
      // Ett varv: tiden står en enda gång
      for (const lage of ['lopp', 'tid']) {
        await s.evaluate((lage) => T.mal(171.42, 171.42, lage, {}, 'stora'), lage); await s.waitForSelector('.rr-resultat')
        const kolumner = await s.locator('.rr-resultat tbody tr:first-child > *').count(), text = await s.locator('.rr-resultat .rr-val').textContent()
        ok(kolumner === (lage === 'lopp' ? 3 : 0) && !/Dina varv|Bästa varv/.test(text) && !(await s.locator('.rr-varvlista').count()), `${n}: resultatet i ${lage} utan dubbla tider`)
        await granska(s, `${n} resultatet ${lage}`); await foto(s, `${w}x${h}-stora-resultat-${lage}`)
        await s.evaluate(() => T.lager.spel.tillMenyn()); await s.waitForSelector('.rr-meny')
      }
      await s.context().close()
    }
  }

  /** Pil upp och ner går genom menyns grupper i ordning, och sidledes byter man inom gruppen. */
  async function pilarna() {
    for (const [w, h] of [[1280, 720], [390, 844], [320, 568], [844, 390]]) {
      const s = await oppna(w, h), tvar = h < 521
      const nu = () => s.evaluate(() => { const e = document.activeElement; return e.type === 'radio' ? e.name.slice(3) : e.type === 'checkbox' ? 'koppling' : e.textContent.trim() })
      /** Grupperna i den ordning de nås. Kopplingarna ligger på sin egen rad bara på smala skärmar. */
      const ga = async (tangent, till) => {
        const v = [await nu()]
        for (let i = 0; i < 9 && v.at(-1) !== till; i++) { await s.keyboard.press(tangent); const x = await nu(); if (x !== v.at(-1)) v.push(x) }
        return v.filter((x) => x !== 'koppling').join(' > ')
      }
      for (const [lage, grupper] of [['lopp', ['lage', 'forare', 'svar']], ['fri', ['lage', 'forare']]]) {
        await s.evaluate((lage) => T.lager.andraVal({ bana: 'gatan', lage, forare: 'rav' }), lage)
        await s.locator('.rr-meny button[type=submit]').focus()
        const upp = [...grupper].reverse(), toppen = tvar ? 'lage' : 'bana', vagUpp = await ga('ArrowUp', toppen)
        ok(vagUpp === ['Kör', ...upp, ...(tvar ? [] : ['bana'])].join(' > '), `${w}x${h} pil upp i ${lage}: ${vagUpp}`)
        const vagNer = await ga('ArrowDown', 'Kör')
        ok(vagNer === [...(tvar ? [] : ['bana']), ...grupper, 'Kör'].join(' > '), `${w}x${h} pil ner i ${lage}: ${vagNer}`)
        // Banan: en vågrät rad. På en telefon på tvären står den till vänster om Kör
        if (tvar) await s.keyboard.press('ArrowLeft')
        else await ga('ArrowUp', 'bana')
        ok((await nu()) === 'bana', `${w}x${h} banvalet nås i ${lage}`)
        await s.keyboard.press('ArrowRight')
        ok((await s.evaluate(() => T.lager.lasSpel().val.bana)) === 'stora', `${w}x${h} pil höger väljer nästa bana`)
      }
      await s.context().close()
    }
  }

  /** Tavlan i startmenyn: rätt lista, bytet, och att den aldrig ligger i vägen. */
  async function tavlan() {
    const LAGEN = [['lopp', 'lopp', 'Snabbaste loppet'], ['tid', 'varv', 'Snabbaste varvet'], ['fri', 'bullar', 'Snabbast till alla tio']], bakmapp = `${rot}/.foto/tavla/bak`, bak = existsSync(bakmapp) ? readdirSync(bakmapp).sort() : []
    const minne = { namn: 'Lisa', ko: [], listor: { 'jul-lopp': lista(75.4, 0.93, 'lopp').map((r, i) => (i === 5 ? { ...r, namn: 'W'.repeat(14) } : r)), 'jul-varv': lista(24.4, 0.31, 'varv').slice(0, 2), 'dag-lopp': lista(74.1, 1.1, 'lopp').slice(0, 4), 'dag-varv': lista(23.8, 0.4, 'varv').reverse().map((r, i, a) => ({ ...r, tid: a[9 - i].tid })), 'dag-bullar': lista(92.3, 7.7, 'bullar') } }
    const tavla = (s) => s.locator('.rr-tavla:visible')
    /** Det som syns på tavlan just nu, och var. */
    const las = (s) => s.evaluate(() => {
      const t = [...document.querySelectorAll('.rr-tavla')].filter((e) => e.getClientRects().length), ram = (e) => { const { left, top, right, bottom } = e.getBoundingClientRect(); return { left, top, right, bottom } }
      if (t.length !== 1) return { antal: t.length }
      const a = ram(t[0]), falt = t[0].closest('.rr-falt'), syns = (e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible' && !e.closest('.rr-dold'), li = [...t[0].querySelectorAll('li')].filter((e) => syns(e) && ram(e).left < a.right - 1), rubrik = t[0].querySelector('.rr-rulle > :not(.rr-rullut) > .rr-tavlrubrik')
      const spill = [...t[0].querySelectorAll('.rr-tavltom, .rr-tavltom span, .rr-tavlledig span')].filter(syns).filter((e) => { const r = ram(e), i = ram(e.closest('.rr-rulle')); return i.left < a.right - 1 && (r.top < i.top - 0.6 || r.bottom > i.bottom + 0.6 || r.right > i.right + 0.6 || e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).display !== 'inline') }).map((e) => e.textContent)
      const text = [rubrik, ...li].flatMap((e) => [...e.querySelectorAll('b, p, span')]).filter((e) => syns(e) && !e.children.length && e.textContent.trim()), hel = (e) => { const r = ram(e); return r.top >= a.top - 0.6 && r.bottom <= a.bottom + 0.6 && r.left >= a.left - 0.6 && r.right <= a.right + 0.6 }
      const i = { rubrik: rubrik.querySelector('b').textContent, etikett: t[0].ariaLabel, gammalt: t[0].querySelectorAll('.rr-rullut').length, rader: li.map((e) => e.querySelector('.rr-rulle > :not(.rr-rullut)')).map((e) => [e.querySelector('.rr-tavlnamn b')?.textContent, e.querySelector('.rr-tavltid')?.textContent].filter(Boolean).join(' ')).filter(Boolean), min: li.flatMap((e, i) => (e.querySelector('[data-min]') ? [i + 1] : [])), platser: li.length }
      const krock = (b) => [rubrik, ...li].some((e) => [e, ...e.querySelectorAll('.rr-tavlplats, .rr-tavlnamn, .rr-tavltid, .rr-tavlrubrik > *')].some((e) => { if (falt && e.matches('li, .rr-tavlrubrik')) return false; const r = ram(e); return r.left < b.right - 0.5 && r.right > b.left + 0.5 && r.top < b.bottom - 0.5 && r.bottom > b.top + 0.5 }))
      return {
        antal: 1, ...i, a, falt: !!falt, spill, tom: [...t[0].querySelectorAll('.rr-tavltom, .rr-tavlkort')].filter(syns).length, ut: [rubrik, ...li].filter((e) => !hel(e)).length, utanfor: falt ? !(a.bottom <= ram(falt).bottom + 0.6 && a.right <= ram(falt).right + 0.6 && a.top >= ram(falt).top - 0.6) : !(a.right <= innerWidth && a.bottom <= innerHeight && a.top >= 0 && a.left >= ram(document.querySelector('.rr-ark')).right),
        kapat: text.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' || e.parentElement.scrollWidth > e.parentElement.clientWidth + 1 && !e.matches('.rr-tavlnamn b')).map((e) => e.textContent).filter((t) => t.length < 14), brutet: text.filter((e) => e.getClientRects().length > 1 || ram(e).bottom - ram(e).top > parseFloat(getComputedStyle(e).fontSize) * 3).map((e) => e.textContent),
        horn: falt ? [...falt.querySelectorAll('.rr-horn')].filter(syns).filter((e) => krock(ram(e))).length : 0, for_sma: text.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 13).map((e) => e.textContent),
        stilla: ['.rr-falt', '.rr-titel', '.rr-banrad', '.rr-segment', '.rr-forarrad', '.rr-sista', '.rr-knapprad'].map((q) => Object.values(ram(document.querySelector(`.rr-ark ${q}`))).map(Math.round).join()).join(' ') + ' ' + Object.values(a).map(Math.round).join(), kor: ram(document.querySelector('.rr-stor')).bottom <= innerHeight, under: t[0].contains(document.elementFromPoint((a.left + a.right) / 2, (a.top + a.bottom) / 2)) || !!t[0].querySelector('button, input, a, [tabindex]')
      }
    })
    const ratt = (m, arstid, [, slag, namn]) => { const l = minne.listor[`${arstid}-${slag}`] ?? []; return m.rubrik === namn && m.rader.length === Math.min(l.length, m.platser) && m.rader.every((r, i) => r.startsWith(l[i].namn || 'Hemlig förare') && r.endsWith(tidtext(l[i].tid))) && m.min.join() === l.flatMap((r, i) => (r.namn === 'Lisa' && i < m.platser ? [i + 1] : [])).join() }
    // Rutan på en telefon är lägre än skärmen när sidans rad syns under: 372x769, 357x592, 342x565, 302x493, 828x336 och 651x321 är 390x844, 375x667, 360x640, 320x568, 844x390 och 667x375 på riktigt, 624x306 en liten telefon på tvären. 1252x640 är 1280x720
    for (const [w, h] of matt.length ? matt : [[1920, 1080], [1280, 720], [1252, 640], [1024, 768], [1000, 1300], [900, 521], [844, 390], [740, 360], [828, 336], [667, 375], [651, 321], [624, 306], [560, 320], [390, 844], [372, 769], [360, 640], [357, 592], [342, 565], [320, 568], [302, 493], [768, 1024], [700, 560]]) {
      for (const arstid of ['jul', 'dag']) {
        const n = `${w}x${h}-tavla-${arstid}`, s = await oppna(w, h, { minne, arstid }), start = (await lugnt(s), await las(s)), bakom = bak.filter((f) => f.startsWith(arstid))
        if (start.antal !== 1) { ok(false, `${n}: ${start.antal} tavlor syns`); continue }
        ok(start.falt === (w < 900 || h < 521) && (await fokus(s)) === 'Kör' && !start.under, `${n}: ${start.platser} platser ${start.falt ? 'i affischen' : 'bredvid arket'}, inget att trycka på och fokus på ${await fokus(s)}`)
        await s.locator('.rr-meny input[name="rr-lage"]').first().focus()
        for (const [i, l] of LAGEN.entries()) {
          if (i) {
            await s.keyboard.press('ArrowRight')
            const vag = await s.evaluate(() => { const a = document.getAnimations().filter((a) => a.effect.target?.closest?.('.rr-tavla')); return [a.length, Math.max(...a.map((a) => a.effect.getComputedTiming().endTime))] })
            ok(vag[0] > 0 && vag[1] <= 350, `${n}: ${l[2]} rullar in på ${Math.round(vag[1])} ms`)
            await s.waitForTimeout(420)
          }
          const f = bakom[i % Math.max(1, bakom.length)]
          if (f) await s.evaluate((b) => { ram.style.background = `url(${b}) -14px -14px / 1920px 1080px` }, `data:image/png;base64,${readFileSync(`${bakmapp}/${f}`).toString('base64')}`)
          const m = await las(s)
          ok(ratt(m, arstid, l) && !m.gammalt, `${n}: ${l[2]}, ${m.rader.length} rader${m.min.length ? `, min på plats ${m.min}` : ''}`)
          for (const [vad, fel] of [['utanför', m.utanfor || m.ut], ['kapat', m.kapat.length], ['på två rader', m.brutet.length], ['som sticker ut ur raden', m.spill.length], ['för litet', m.for_sma.length], ['som krockar med hörnen', m.horn]]) if (fel) ok(false, `${n}: något ${vad} i ${l[2]} ${JSON.stringify([m.kapat, m.brutet, m.spill, m.for_sma, m.a])}`)
          ok(m.kor && m.stilla === start.stilla, `${n}: inget annat flyttar sig, och Kör syns${m.stilla === start.stilla ? '' : `\n${start.stilla}\n${m.stilla}`}`)
          await foto(s, `${n}-${l[0]}`)
        }
        // Tomma listor, som när gatan är ny, i samtliga lägen. Och med rekord, Vild och hjälpratt: då är texterna i menyn som längst
        await s.evaluate((a) => {
          T.topplista.lager.setState({ listor: {} })
          T.lager.useSpel.setState((s) => ({ val: { ...s.val, svarighet: 'vild', hjalpratt: true, forare: 'igelkott' }, rekord: { ...s.rekord, [a]: { varv: { tid: 24.612, forare: 'igelkott' }, lopp: { vild: { plats: 1, tid: 77.123, forare: 'igelkott' } }, bullar: 10, bullartid: 101.22, med: { igelkott: { varv: 24.612, lopp: { vild: { plats: 1, tid: 77.123 } } } } } } }))
        }, arstid)
        const tomma = []
        for (const [lage] of LAGEN) { await s.evaluate((lage) => T.lager.andraVal({ lage }), lage); await s.waitForTimeout(420); tomma.push(await las(s)); if (lage === 'fri') await foto(s, `${n}-tom`) }
        const brister = tomma.flatMap((m) => [...m.spill, ...m.kapat, ...m.brutet, ...m.for_sma, ...(m.utanfor || m.ut ? ['utanför'] : []), ...(m.tom === 1 && !m.rader.length ? [] : ['inget besked'])])
        ok(!brister.length, `${n}: tomma listor, beskedet får plats${brister.length ? ` INTE: ${brister.join(' | ')}` : ''}`)
        ok(tomma.every((m) => m.stilla === tomma[0].stilla), `${n}: inget flyttar sig med rekord, Vild och hjälpratt${tomma.map((m) => (m.stilla === tomma[0].stilla ? '' : `\n${m.stilla}`)).join('')}`)
        await s.context().close()
      }
    }
    if (matt.length) return
    // Avbruten växling: bara den valda listan får finnas kvar, hur fort man än bläddrar
    let s = await oppna(1280, 720, { minne })
    await s.locator('.rr-meny input[name="rr-lage"]').first().focus()
    for (const [tangenter, l] of [['ArrowRight ArrowRight', 2], ['ArrowLeft ArrowLeft', 0], ['ArrowRight ArrowLeft', 0], ['ArrowRight ArrowRight ArrowLeft', 1]]) {
      for (const t of tangenter.split(' ')) { await s.keyboard.press(t); await s.waitForTimeout(70) }
      ok((await las(s)).rubrik === LAGEN[l][2], `rubriken är rätt mitt i vågen: ${LAGEN[l][2]}`)
      await s.waitForTimeout(420)
      const m = await las(s)
      ok(ratt(m, 'jul', LAGEN[l]) && !m.gammalt && !(await s.evaluate(() => document.getAnimations().filter((a) => a.effect.target?.closest?.('.rr-tavla') && a.playState === 'running').length)), `avbruten växling: bara ${LAGEN[l][2]} är kvar`)
    }
    // Till och från en tom lista: raderna börjar rulla där de står, fast beskedet är två rader högt
    const oversta = (del) => s.evaluate((del) => [...document.querySelectorAll('.rr > .rr-tavla li')].slice(0, 3).map((li) => { const e = li.querySelector(`.rr-rulle > ${del} > :is(.rr-tavlrad, .rr-tavltom)`), r = e?.getBoundingClientRect(), i = e?.closest('.rr-rulle').getBoundingClientRect(); return e ? [r.top, r.bottom, Math.min(i.bottom, r.bottom)].map(Math.round).join() : '' }).join(' '), del)
    for (const [fran, till] of [['lopp', 'fri'], ['fri', 'lopp']]) {
      await s.evaluate((lage) => T.lager.andraVal({ lage }), fran); await s.waitForTimeout(420)
      const fore = await oversta('div')
      await s.evaluate((lage) => { T.lager.andraVal({ lage }) }, till)
      await s.evaluate(() => { for (const a of document.getAnimations()) if (a.effect.target?.closest?.('.rr-rulle')) { a.pause(); a.currentTime = 0 } })
      const inne = await s.evaluate(() => [...document.querySelectorAll('.rr > .rr-tavla .rr-rulle[data-rullar]')].filter((e) => e.lastElementChild.getBoundingClientRect().top < e.getBoundingClientRect().bottom - 0.6).length)
      ok(fore.length > 5 && (await oversta('.rr-rullut')) === fore && !inne, `från ${fran} till ${till} börjar utan ryck: ${fore}`)
      await s.evaluate(() => document.getAnimations().forEach((a) => a.finish())); await s.waitForTimeout(420)
    }
    await s.evaluate(() => T.lager.andraVal({ lage: 'tid' })); await s.waitForTimeout(420)
    // Handkontrollen, och sidans Dag och Jul
    await s.evaluate(() => { const knappar = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })); window.PAD = knappar; navigator.getGamepads = () => [{ connected: true, buttons: knappar, axes: [0, 0, 0, 0] }] })
    await s.waitForTimeout(100); await s.evaluate(() => { PAD[15] = { pressed: true, value: 1 } }); await s.waitForTimeout(120); await s.evaluate(() => { PAD[15] = { pressed: false, value: 0 } }); await s.waitForTimeout(420)
    ok(ratt(await las(s), 'jul', LAGEN[2]), 'handkontrollen växlar tavlan')
    await s.evaluate(() => T.lager.useSpel.setState({ arstid: 'dag' })); await s.waitForTimeout(420)
    ok(ratt(await las(s), 'dag', LAGEN[2]), 'tavlan följer sidans Dag och Jul')
    for (const namn of ['Topplista', 'Så kör du']) { await s.getByRole('button', { name: namn, exact: true }).click(); ok((await las(s)).antal === 0, `borta när ${namn} är öppen`); await s.keyboard.press('Escape'); await s.waitForSelector('.rr-meny') }
    ok(await s.getByRole('region', { name: 'Topplista. Snabbast till alla tio. Gatan, den här enheten' }).getByRole('listitem').count() === 10 && !(await s.locator('.rr-tavla [aria-live], .rr-tavla [role=status]').count()), 'en märkt lista som inte läses upp av sig själv')
    await s.context().close()
    // Mindre rörelse
    s = await oppna(1280, 720, { minne, lugn: true })
    await s.locator('.rr-meny input[name="rr-lage"]').first().focus(); await s.keyboard.press('ArrowRight')
    ok(ratt(await las(s), 'jul', LAGEN[1]) && await s.evaluate(() => !document.getAnimations().some((a) => a.effect.target?.closest?.('.rr-rulle')) && ![...document.querySelectorAll('.rr-rullut')].some((e) => e.getClientRects().length)), 'mindre rörelse: listan byts utan att rulla')
    await s.context().close()
    // Innan servern svarat står inget om att listan är tom
    const server = latsasserver()
    let svara; server.drojer = new Promise((r) => { svara = r })
    server.listor['jul-lopp'] = lista(72, 0.5, 'lopp').slice(0, 4)
    s = await oppna(1280, 720, { server })
    await s.waitForTimeout(300)
    { const m = await las(s); ok(!m.tom && !m.rader.length && m.etikett === 'Topplista. Snabbaste loppet. Gatan, alla förare', `medan svaret dröjer: bara lediga platser, "${m.etikett}"`) }
    svara(); await s.waitForFunction(() => document.querySelector('.rr > .rr-tavla li').textContent.includes('Kalle')); await s.waitForTimeout(420)
    ok((await las(s)).rader.length === 4, 'sedan rullar gatans tider in')
    await s.evaluate(() => T.lager.andraVal({ lage: 'fri' })); await s.waitForTimeout(420)
    ok((await las(s)).tom === 1, 'och beskedet kommer när en lista är tom på riktigt')
    await s.context().close()
    // Grannens nya tid dyker upp av sig själv
    server.listor['jul-lopp'] = lista(72, 0.5, 'lopp').slice(0, 4)
    s = await oppna(1280, 720, { server, klocka: true })
    const fragor = () => server.anrop.filter((a) => a === 'GET jul-lopp').length
    await s.waitForFunction(() => T.topplista.lager.getState().gata['jul-lopp'])
    server.listor['jul-lopp'] = [{ ...lista(70, 1, 'ny')[0], namn: 'Granne' }, ...server.listor['jul-lopp']]
    const forst = fragor()
    await s.clock.fastForward(5e4)
    ok(fragor() === forst, 'listan hämtas inte om för ofta')
    await s.clock.fastForward(11e3); await s.waitForFunction(() => document.querySelector('.rr > .rr-tavla li').textContent.includes('Granne'))
    ok(fragor() === forst + 1, 'grannens nya tid dyker upp inom en minut')
    await s.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })); await s.clock.fastForward(125e3)
    ok(fragor() === forst + 1, 'men inte när fliken är gömd')
    await s.context().close()
    await kontrasten()
  }

  /** Textens kontrast mot det värsta som finns bakom: hela ytan i en enda färg. Bilden tas en gång med bokstäver och en gång utan, så att det syns vad som ligger under och intill dem. */
  async function kontrasten() {
    for (const [arstid, w, h, farger] of [['jul', 1280, 720, { 'snö i skymning': '#aeadc6', 'snö under lyktan': '#f7ebd4', natthimmel: '#1c2a40', vitt: '#fff' }], ['dag', 1280, 720, { 'ljus asfalt': '#c4bfb8', himmel: '#9fc0e6', gräsmatta: '#6f8a4c', 'moln och vita väggar': '#fff' }], ['jul', 390, 844, { 'affischen och stolparna': '' }], ['dag', 390, 844, { 'affischen och stolparna': '' }]]) {
      const s = await oppna(w, h, { arstid, minne: { namn: 'x', ko: [], listor: { [`${arstid}-lopp`]: lista(75.4, 0.93, 'lopp') } } })
      for (const [vad, farg] of Object.entries(farger)) {
        if (farg) await s.evaluate((f) => { ram.style.background = f }, farg)
        await lugnt(s); await s.waitForTimeout(100)
        const rutor = await s.evaluate(() => [...document.querySelectorAll('.rr-tavla')].filter((e) => e.getClientRects().length).flatMap((t) => [...t.querySelectorAll('.rr-tavlnamn b, .rr-tavltid, .rr-tavlrubrik b, .rr-tavlrubrik span')]).filter((e) => { const r = e.getBoundingClientRect(), t = e.closest('.rr-tavla').getBoundingClientRect(); return r.width && r.left < t.right }).map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round) }))
        const med = await s.screenshot({ scale: 'css' }), tag = await s.addStyleTag({ content: '.rr-tavla * { color: transparent !important }' }), utan = await s.screenshot({ scale: 'css' })
        await tag.evaluate((e) => e.remove())
        const minst = await s.evaluate(async ([bilder, rutor]) => {
          const [med, utan] = await Promise.all(bilder.map(async (b64) => { const i = new Image(); i.src = `data:image/png;base64,${b64}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return c }))
          const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), ljus = (c, r) => { const d = c.getImageData(...r).data; return Array.from({ length: d.length / 4 }, (_, i) => 0.2126 * lin(d[i * 4]) + 0.7152 * lin(d[i * 4 + 1]) + 0.0722 * lin(d[i * 4 + 2])) }
          return Math.min(...rutor.map((r) => {
            const [, , b, h] = r, text = ljus(med, r), bak = ljus(utan, r), intill = []
            for (let y = 1; y < h - 1; y++) for (let x = 1; x < b - 1; x++) if ([-1, 0, 1].some((v) => [-1, 0, 1].some((u) => { const i = (y + v) * b + x + u; return text[i] > 0.6 && text[i] - bak[i] > 0.3 }))) intill.push(bak[y * b + x])
            intill.sort((a, b) => a - b)
            return (0.955 + 0.05) / (intill[Math.floor(intill.length * 0.98)] + 0.05)
          }))
        }, [[med.toString('base64'), utan.toString('base64')], rutor])
        ok(rutor.length > 5 && minst >= 4.5, `${arstid}: texten mot ${vad} har minst ${minst.toFixed(1)} till 1`)
      }
      await s.context().close()
    }
  }
}
