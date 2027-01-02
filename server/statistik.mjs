// Statistiken: hur många som besöker sidan och vad de gör. Allt räknas och sparas här på servern, och inget pekar ut någon: ingen ip-adress,
// ingen namnrad från webbläsaren, inget namn och inget husnummer i raden om ett enskilt besök. Vad som får komma in står i statistikregler.mjs.
// Går något fel här märker besökaren och topplistan inget av det.
//   statistik/2027-01-02.json    en dag: summorna, och en rad för varje besök. Raderna tas bort efter 30 dagar, summorna är kvar
//   statistik/adress.txt         den hemliga adressen, om servern har hittat på den själv
//
// Sidan skickar hela besöket varje gång (samma id), så ett tappat meddelande eller en omstart gör inget. En dag ligger i minnet så länge den
// kan få fler besök och skrivs ner var 30:e sekund (server.mjs). Två servrar på samma mapp skriver över varandras sista halvminut, mer händer inte.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { datum, skriv } from './disk.mjs'
import { ANDRA, granskaBesok, KANDA, KODER, LANGST } from './statistikregler.mjs'

/** Så många dagar sparas raderna, och så många besök visas ett och ett. */
const DAGAR = 30, SENASTE = 100
/** Så många olika besökare måste ha åkt till ett hus samma dag, och till så många olika hus, innan det syns vilka hus det var. Annars går det att se vem som åkte vart. */
const MINST_AKARE = 5, MINST_HUS = 3
/** En sida som många använder visas alltid med namn. Från andra måste så många besök i perioden ha kommit, annars räknas de ihop. */
const MINST_FRAN = 3
/** Ett besök pågår så länge det har hört av sig den senaste stunden, i ms. Sidan skickar minst en gång i minuten. */
const NYSS = 90_000
/** En påhittad flod av besök får inte fylla minnet eller disken: så många rader sparas per dag, så många besök därutöver blir ihågkomna, så många saker de gjort och så många olika sidor de kom ifrån. */
const MEST = { rader: 3000, losa: 1000, steg: 150_000, varifran: 100 }
const ADRESS = /^[a-z0-9-]{16,64}$/, TECKEN = 'abcdefghijkmnpqrstuvwxyz23456789'
/** En egen adress som är för lätt att gissa: färre än två siffror, eller ett ord som var och en provar först. */
const LATT = /^\D*\d?\D*$|rallarringen|statistik|besok/

const hash = (...data) => data.reduce((h, d) => h.update(d), createHash('sha256')).digest()
/** 24 tecken ur 32 som inte går att blanda ihop: 120 bitar. */
const hittaPa = () => [...randomBytes(24)].map((b, i) => (i && i % 6 === 0 ? '-' : '') + TECKEN[b & 31]).join('')
const klockslag = (ms) => `${datum(ms)}T${new Date(ms).toTimeString().slice(0, 5)}`
/** Är dagen slut också för dem som kom strax före midnatt? Då får dess hus visas, och därför räknas inga fler: annars syns det vem som åkte till det nya. */
const husenKlara = (d, ms) => d < datum(ms - LANGST * 1000)

/** Lägger ihop två träd med antal. Det som blir noll försvinner. */
function plus(till, fran, ganger = 1) {
  for (const [k, v] of Object.entries(fran)) {
    if (typeof v === 'object') plus((till[k] ??= {}), v, ganger)
    else if (!(till[k] = (till[k] ?? 0) + v * ganger)) delete till[k]
  }
  return till
}
/** Tiden i steg, så att en dags tider blir en kort lista som det går att ta medianen ur också när raderna är borta. */
const trappa = (sek) => { const s = sek < 300 ? 1 : sek < 1200 ? 10 : 60; return Math.round(sek / s) * s }
/** Det mittersta talet i { tal: antal }. */
function median(antal) {
  const alla = Object.entries(antal ?? {}).map(([t, n]) => [Number(t), n]).sort((a, b) => a[0] - b[0]), n = alla.reduce((s, [, m]) => s + m, 0)
  const nr = (i) => { for (const [t, m] of alla) if ((i -= m) < 0) return t; return 0 }
  return Math.round((nr((n - 1) >> 1) + nr(n >> 1)) / 2)
}
/** Det som ett besök lägger till i dagens summor. Husen och sidan man kom ifrån räknas för sig, för de står inte alltid kvar i besöket. `akte` = åkte till något hus. */
function bidrag(b) {
  const val = {}
  for (const [, kod, varde] of b.spar) if (kod !== 'hus') { if (varde === null) val[kod] = 1; else (val[kod] ??= {})[varde] = 1 }
  return {
    besok: 1, spelade: val.kor || val.krig ? 1 : 0, timme: { [Number(b.start.slice(11, 13))]: 1 }, tid: { [trappa(b.sek)]: 1 }, enhet: { [b.enhet]: 1 }, val, ...(b.spar.some(([, kod]) => kod === 'hus') && { akte: 1 }),
    ...(b.laddat !== null && { laddat: { [b.enhet]: { [b.laddat]: 1 } } }), ...(b.niva && { niva: { [b.niva]: 1 } })
  }
}

const antalDuger = (v) => (typeof v === 'object' && v ? Object.values(v).every(antalDuger) : Number.isFinite(v))
const radDuger = (b) => typeof b?.id === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(b.start) && Number.isFinite(b.sek) && Array.isArray(b.spar) && b.spar.every(Array.isArray)
/** En rad på varje rad i filen, så att den går att läsa för den som öppnar den. */
const somText = (d, summor, rader) => `{"v":1,"dag":"${d}","summor":${JSON.stringify(summor)},"besok":[\n${rader.map(({ sedd, ...b }) => JSON.stringify(b)).join(',\n')}\n]}\n`

/**
 * `val` = STATISTIK: tomt (servern hittar på en adress), en egen adress eller `av`. Ger null om ingen statistik ska föras.
 * `nu` = klockan, och `vanta` = så länge efter starten väntar städningen, i ms: en dator som just startat kan ha fel datum.
 */
export function skapaStatistik(mapp, { val = '', nu = Date.now, vanta = 600_000, logg = console.error } = {}) {
  val = val.trim()
  if (val.toLowerCase() === 'av') return null
  if (val && (!ADRESS.test(val) || LATT.test(val))) { logg('STATISTIK duger inte, så ingen statistik förs. Den ska vara tom, av eller en egen adress som är svår att gissa: 16 till 64 tecken, bara a till z, siffror och bindestreck, minst två siffror, och inte rallarringen, statistik eller besok.'); return null }
  const hem = join(mapp, 'statistik'), dagar = new Map(), gamla = new Map(), startad = performance.now(), slut = `.${randomBytes(4).toString('hex')}.ny`
  let adress = val, skriver = null, stadat = '', klagat = ''

  const spara = async (fil, text, mode) => { await mkdir(hem, { recursive: true }); await skriv(hem, fil, text, { slut, mode }) }
  /** Datumen som har en fil, äldst först. */
  const filerna = async () => (await readdir(hem).catch((e) => { if (e.code === 'ENOENT') return []; throw e })).map((f) => /^(\d{4}-\d\d-\d\d)\.json$/.exec(f)?.[1]).filter(Boolean).sort()

  /** Läser en dag. Är filen trasig läggs den undan. Går den inte att öppna blir det ett fel, och då rörs den inte. */
  async function las(d) {
    const fil = `${d}.json`, text = await readFile(join(hem, fil), 'utf8').catch((e) => { if (e.code === 'ENOENT') return null; throw e })
    if (text === null) return { summor: {}, rader: [] }
    try {
      const v = JSON.parse(text)
      if (v.v === 1 && antalDuger(v.summor) && v.besok.every(radDuger)) return { summor: v.summor, rader: v.besok }
    } catch { /* trasig */ }
    const undan = `${d}.trasig-${datum(nu()).replaceAll('-', '')}-${randomBytes(3).toString('hex')}.json`
    await rename(join(hem, fil), join(hem, undan))
    logg(`Statistiken för ${d} var trasig och ligger nu i statistik/${undan}. Den dagen räknas om från noll.`)
    return { summor: {}, rader: [] }
  }
  /** En dag som kan få fler besök. `losa` = de som inte får plats som rader, `sedda` = dagens besökare och `akare` = de av dem som åkt till ett hus. De finns bara i minnet, och slumptalet skrivs aldrig ner. */
  function dagen(d) {
    if (!dagar.has(d)) dagar.set(d, las(d).then(({ summor, rader }) => ({
      d, summor, rader: new Map(rader.map((b) => [b.id, b])), losa: new Map(), steg: rader.reduce((n, b) => n + b.spar.length, 0), sedda: new Set(), akare: new Set(), slump: randomBytes(16), nytt: false
    })).catch((e) => { dagar.delete(d); throw e }))
    return dagar.get(d)
  }
  /** Dagarna i minnet som går att läsa. */
  const iMinnet = async () => (await Promise.allSettled(dagar.values())).map((r) => r.value).filter(Boolean)

  async function bytAdress() {
    if (val) throw new Error('adressen står i STATISTIK i .env. Ändra den där, eller töm raden så hittar servern på en')
    const ny = hittaPa()
    await spara('adress.txt', `${ny}\n`, 0o600)
    return (adress = ny)
  }
  async function hamtaAdress() {
    if (adress) return
    const text = await readFile(join(hem, 'adress.txt'), 'utf8').catch((e) => { if (e.code === 'ENOENT') return ''; throw e })
    if (ADRESS.test(text.trim())) adress = text.trim()
    else await bytAdress()
  }
  /** Skriver ner det som är nytt, och släpper dagar som inte kan få fler besök. */
  async function skrivDagarna() {
    for (const dag of await iMinnet()) {
      if (dag.nytt) {
        dag.nytt = false
        try { await spara(`${dag.d}.json`, somText(dag.d, dag.summor, [...dag.rader.values()])) } catch (e) { dag.nytt = true; throw e }
      }
      if (!dag.nytt && ![datum(nu()), datum(nu(), 1)].includes(dag.d)) { dagar.delete(dag.d); gamla.set(dag.d, dag.summor) }
    }
  }
  /** En gång om dagen: raderna om enskilda besök tas bort ur filer som är äldre än 30 dagar, och ur filer från en dag då klockan gick långt före. */
  async function stada() {
    if (stadat === datum(nu()) || performance.now() - startad < vanta) return
    let fel = null
    for (const fil of await readdir(hem)) {
      const [, d, hel] = /^(\d{4}-\d\d-\d\d)(\.json$)?/.exec(fil) ?? []
      if (!d || dagar.has(d) || (d > datum(nu(), DAGAR) && d < datum(nu(), -DAGAR))) continue
      // En fil som inte går får inte stoppa de andra. Den provas igen nästa gång
      try {
        if (!hel) { await rm(join(hem, fil), { force: true }); continue }
        const { summor, rader } = await las(d)
        if (rader.length) await spara(fil, somText(d, summor, []))
        gamla.set(d, summor)
      } catch (e) { fel ??= Object.assign(e, { stad: `Gamla besök i statistik/${fil} går inte att städa: ${e.message}.` }) }
    }
    if (fel) throw fel
    stadat = datum(nu())
  }
  /** Allt som ska göras med filerna, en gång åt gången. Ett steg som inte går stoppar inte de andra, och loggen får veta det en gång för varje fel. */
  const skrivNu = () => (skriver ??= (async () => {
    let fel = ''
    for (const steg of [hamtaAdress, () => dagen(datum(nu())), skrivDagarna, stada]) await steg().catch((e) => { fel ||= e.stad ?? `Statistiken går inte att spara just nu: ${e.message}. Sidan och topplistan påverkas inte.` })
    if (fel !== klagat) logg(fel || 'Statistiken går att spara och städa igen.')
    klagat = fel
  })().finally(() => { skriver = null }))

  return {
    /** Är det här den hemliga adressen? Det tar lika lång tid hur fel det än är. */
    arAdressen: (text) => timingSafeEqual(hash(text), hash(adress)) && !!adress,
    adress: () => adress,
    bytAdress,
    skrivNu,
    /** Städar efter en avbruten skrivning och läser in det som finns. */
    async oppna() {
      for (const f of await readdir(hem).catch(() => [])) if (f.endsWith('.ny')) await rm(join(hem, f), { force: true }).catch(() => {})
      await skrivNu()
    },
    /** Väntar tills allt är sparat. */
    async klart() { await skriver; await skrivNu() },

    /** Räknar ett besök, eller resten av ett som redan är räknat. `vem` används bara för att se om besökaren är ny i dag, och om den är ny bland dem som åkt till ett hus. `nyttBesok` körs när det är nytt, och kastar om den som skickar har haft för många. Ger orsaken om besöket inte duger. */
    async tagEmot(v, { vem, egen, nyttBesok }) {
      const { besok: nytt, fel } = granskaBesok(v, egen)
      if (fel) return fel
      // Ett besök hör till dagen då det började, också när klockan har passerat tolv
      const ms = nu(), [idag, igar] = await Promise.all([dagen(datum(ms)), dagen(datum(ms, 1)).catch(() => null)])
      // Härifrån och ner görs allt i ett svep, så att två meddelanden om samma besök aldrig går in i varandra
      const dag = [idag, igar].find((o) => o?.rader.has(nytt.id) || o?.losa.has(nytt.id)) ?? idag, { summor, losa } = dag, besokare = hash(dag.slump, vem).toString('base64').slice(0, 16)
      const raknaVem = (slag, mangd) => { if (!mangd.has(besokare)) { mangd.add(besokare); plus(summor, { [slag]: 1 }) } }
      let b = dag.rader.get(nytt.id) ?? losa.get(nytt.id)
      if (b) plus(summor, bidrag(b), -1)
      else {
        nyttBesok?.()
        // Sidan man kom ifrån räknas en gång, här. I raden om besöket står den bara om den är en som många använder
        const start = klockslag(ms - nytt.sek * 1000), sidor = summor.fran ?? {}, kand = !nytt.fran || KANDA.includes(nytt.fran), manga = !kand && !Object.hasOwn(sidor, nytt.fran) && Object.keys(sidor).length >= MEST.varifran
        plus(summor, { fran: { [manga ? ANDRA : nytt.fran]: 1 } })
        b = { id: nytt.id, start: start.startsWith(dag.d) ? start : `${dag.d}T00:00`, sek: 0, enhet: nytt.enhet, fran: kand ? nytt.fran : ANDRA, laddat: null, niva: null, spar: [] }
        if (dag.rader.size < MEST.rader) dag.rader.set(b.id, b)
        else losa.set(b.id, b)
        raknaVem('besokare', dag.sedda)
      }
      // Den som skickade för längst sedan glöms först. Kommer den tillbaka räknas den en gång till
      if (losa.delete(b.id)) losa.set(b.id, b)
      if (losa.size > MEST.losa) { const [id, bort] = losa.entries().next().value; losa.delete(id); dag.steg -= bort.spar.length }
      // Det som redan är sparat av besöket står först i det som skickas, så resten är nytt. Därför behöver ingen minnas vilka hus som är räknade
      const gjort = dag.steg < MEST.steg ? nytt.spar : [], hus = gjort.map(([, kod, nr]) => (kod === 'hus' ? nr : null))
      const nyaHus = husenKlara(dag.d, ms) ? [] : hus.filter((nr, i) => nr !== null && i >= b.spar.length && hus.indexOf(nr) === i)
      for (const nr of nyaHus) plus(summor, { val: { hus: { [nr]: 1 } } })
      if (nyaHus.length && !b.spar.some(([, kod]) => kod === 'hus')) raknaVem('akare', dag.akare)
      for (const [sek, kod, varde] of gjort.slice(b.spar.length)) { b.spar.push([sek, kod, kod === 'hus' ? null : varde]); dag.steg++ }
      if (dag.steg >= MEST.steg && !dag.fullt) { dag.fullt = true; logg(`Statistiken för ${dag.d} är full, troligen av påhittade besök. Resten av dagen räknas besöken, men inte vad de gjorde.`) }
      Object.assign(b, { sek: Math.max(b.sek, nytt.sek), laddat: nytt.laddat ?? b.laddat, niva: nytt.niva ?? b.niva, sedd: nytt.borta ? 0 : ms })
      plus(summor, bidrag(b))
      dag.nytt = true
    },

    /** Siffrorna för de senaste `antal` dagarna, till statistik.html. `steg` säger om `perdag` har en post per dag eller per vecka (med måndagens datum). */
    async siffror(antal) {
      const ms = nu(), finns = new Set(await filerna()), minnet = await iMinnet()
      const nara = minnet.filter((o) => o.summor.besok), forsta = [...finns, ...nara.map((o) => o.d), datum(ms)].sort()[0]
      const summorna = async (d) => {
        const dag = minnet.find((o) => o.d === d)
        if (dag) return dag.summor
        if (!gamla.has(d) && finns.has(d)) await las(d).then(({ summor }) => gamla.set(d, summor), () => {}) // går den inte att läsa nu får nästa fråga försöka
        return gamla.get(d) ?? {}
      }
      const perioden = async (forst) => { const d = Array.from({ length: antal }, (_, i) => datum(ms, forst - i)); return { d, s: await Promise.all(d.map(summorna)) } }
      const stora = (t) => ({ besokare: t.besokare ?? 0, besok: t.besok ?? 0, tid: median(t.tid), spelade: t.spelade ?? 0 })

      const husenSyns = (d, s) => husenKlara(d, ms) && s.akare >= MINST_AKARE && Object.keys(s.val?.hus ?? {}).length >= MINST_HUS
      const nuet = await perioden(antal - 1), fore = await perioden(2 * antal - 1), total = nuet.s.reduce((t, s, i) => plus(t, husenSyns(nuet.d[i], s) ? s : { ...s, val: { ...s.val, hus: {} } }), {})
      const steg = antal > 60 ? 'vecka' : 'dag', perdag = new Map()
      nuet.d.forEach((d, i) => {
        const [ar, man, dag] = d.split('-').map(Number), denna = new Date(ar, man - 1, dag, 12), nyckel = steg === 'dag' ? d : datum(+denna, (denna.getDay() + 6) % 7), post = perdag.get(nyckel) ?? { dag: nyckel, besokare: 0, besok: 0 }
        perdag.set(nyckel, { dag: nyckel, besokare: post.besokare + (nuet.s[i].besokare ?? 0), besok: post.besok + (nuet.s[i].besok ?? 0) })
      })
      const { fel = {}, ...val } = { ...Object.fromEntries(Object.entries(KODER).map(([kod, varden]) => [kod, varden ? {} : 0])), ...total.val }
      const fran = {}
      for (const [v, n] of Object.entries(total.fran ?? {})) plus(fran, { [v && !KANDA.includes(v) && n < MINST_FRAN ? ANDRA : v]: n })
      const igang = (b) => Math.abs(ms - b.sedd) < NYSS, senaste = []
      for (const d of nuet.d.slice(-DAGAR).reverse()) {
        if (senaste.length >= SENASTE) break
        const dag = minnet.find((o) => o.d === d), rader = dag ? [...dag.rader.values(), ...dag.losa.values()] : finns.has(d) ? (await las(d).catch(() => ({ rader: [] }))).rader : []
        senaste.push(...rader.reverse().sort((a, b) => b.start.localeCompare(a.start)))
      }
      return {
        nu: klockslag(ms), dagar: antal, steg, justnu: minnet.flatMap((o) => [...o.rader.values(), ...o.losa.values()]).filter(igang).length,
        summa: stora(total), forra: fore.d[0] >= forsta ? stora(fore.s.reduce((t, s) => plus(t, s), {})) : null,
        perdag: [...perdag.values()], pertimme: Array.from({ length: 24 }, (_, t) => total.timme?.[t] ?? 0),
        val, akte: total.akte ?? 0, enhet: total.enhet ?? {}, fran, laddat: Object.fromEntries(Object.entries(total.laddat ?? {}).map(([enhet, tider]) => [enhet, median(tider)])), niva: total.niva ?? {}, fel,
        senaste: senaste.slice(0, SENASTE).map((b) => ({ start: b.start, sek: b.sek, enhet: b.enhet, fran: b.fran, igang: igang(b), spar: b.spar }))
      }
    }
  }
}
