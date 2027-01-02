// Provar snöbollskrigets regler och datorspelare utan webbläsare: laddar dem genom Vite och spelar hela matcher, dator mot dator och med påhittade spelare.
//   node verktyg/snokrigprov.mjs                   alla prov, under en minut
//   node verktyg/snokrigprov.mjs mur flagga        bara proven med de orden i namnet
//   node verktyg/snokrigprov.mjs matcher --antal 60    fler matcher av varje sort, för säkrare siffror
//   node verktyg/snokrigprov.mjs --spar ut.json --fro 5 --fran 40    skriver var alla var under 25 sekunder av en match
// Nytt prov: lägg till en rad i PROV längst ner. `ok(villkor, text)` räknar felen.
import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..'), arg = process.argv.slice(2), medVarde = (n, annars) => { const i = arg.indexOf(n); return i < 0 ? annars : arg.splice(i, 2)[1] }
const sparfil = medVarde('--spar', null), fro0 = +medVarde('--fro', 1), fran = +medVarde('--fran', 40), antal = +medVarde('--antal', 8), ARSTID = medVarde('--arstid', null)
const server = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [], entries: [] }, cacheDir: resolve(rot, 'node_modules/.vite-snokrigprov') })
const las = (f) => server.ssrLoadModule(`/src/spel/snokrig/${f}.ts`)
const Ty = await las('typer'), { skapaFalt } = await las('falt'), { skapaMatch, REGLER } = await las('match'), Fy = await las('fysik'), { motKanten } = await server.ssrLoadModule('/src/varld/gatukant.ts'), { vaggarOchStolpar } = await server.ssrLoadModule('/src/varld/gata/vaggar.ts'), { slump } = await server.ssrLoadModule('/src/varld/slump.ts')
const { PerspectiveCamera, Vector3 } = await import('three'), { skapaSpelkamera } = await las('bild/kamera'), { yta: markhojd } = await las('bild/yta'), { LUT } = await las('styrning')
const { STEG, STILLA, MATT, MATCHTID, FORLANGNING, MEST_BOLLAR, SIGGERING } = Ty, { vinkel, klamp } = Fy
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, hyp = Math.hypot

const falten = {}, faltet = (a) => (falten[a] ??= skapaFalt(a))
const ny = (o = {}, x = {}) => { const val = { arstid: 'jul', nyar: false, svarighet: 'lagom', figur: 'tofsen', siktstod: false, fro: 1, ...o }; return skapaMatch(val, faltet(val.arstid), x) }
/** Flest egna poäng som går att få i en match, räknat i provet "grans". Serverns gräns (KRIG.hogst i server/regler.mjs) får inte vara lägre: verktyg/serverprov.mjs läser talet här. */
const MEST_POANG = 225
/** Styrningar där alla står stilla, utom den man byter ut. */
const alla = (o = {}) => Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i, o[i] ?? STILLA]))
const st = (o) => ({ ...STILLA, ...o })
/** En match där alla står stilla på sina platser och ingen är fredad. Där går det att flytta folk och prova en sak i taget. */
function stilla(o = {}) {
  const m = ny(o)
  while (m.tid < 2) m.steg(alla())
  m.handelser()
  return m
}
const kor = (m, tid, s = () => alla(), varje) => { const h = []; for (let i = 0; i < tid / STEG; i++) { m.steg(s(m, i * STEG)); for (const e of m.handelser()) h.push({ ...e, tid: m.tid }); varje?.(m) } return h }
/** Ställer en spelare någonstans, med riktning. */
const stall = (m, id, x, z, rikt = m.spelare[id].rikt) => Object.assign(m.spelare[id], { x, z, vx: 0, vz: 0, rikt })
/** Undan med alla utom de här. */
const undan = (m, ...kvar) => { let n = 0; for (const s of m.spelare) if (!kvar.includes(s.id)) { const [x, z] = plats(m.falt, 1 + n++ * 0.9, -9); stall(m, s.id, x, z) } }
/** Fältets egna mått till världen: meter framför det röda fortet, och åt höger sett därifrån. */
const plats = (f, fram, hoger) => { const b = f.baser[0], S = Math.sin(f.rikt), C = Math.cos(f.rikt); return [b.x + S * fram - C * hoger, b.z + C * fram + S * hoger] }
const motP = (a, x, z) => Math.atan2(x - a.x, z - a.z)

// --- Påhittade människor ------------------------------------------------------------------------------------------------
/**
 * Någon som spelar som id 0. `slarv` = fel i siktet i radianer, `trog` = sekunder mellan besluten. Ett barn går mest framåt, siktar på den närmaste, duckar aldrig,
 * rör inte höjden i siktet och kramar nya bollar mitt ute på fältet. `hemma` = håller sig bakom den egna muren, `tatt` = springer ända fram innan kastet.
 * En van spelare siktar där målet är på väg, tar skydd och duckar.
 */
function manniska(m, { slarv, trog, van = false, hemma = false, tatt = false, fro = 1 }) {
  const rnd = slump(fro * 91 + 5), s = m.spelare[0], f = m.falt, q = { ...STILLA, rikt: s.rikt }, b = f.baser[0]
  let klocka = 0, dit = plats(f, 3.5, -1), drar = 0.5, fel = 0, mal = null, laddar = false, sida = 1
  return () => {
    klocka -= STEG
    if (s.nersnoad) { const d = hyp(b.varm[0] - s.x, b.varm[1] - s.z); q.kasta = q.gor = q.huk = false; q.rikt = hyp(s.x - b.x, s.z - b.z) > 3 && Math.sin(b.rikt) * (s.x - b.x) + Math.cos(b.rikt) * (s.z - b.z) > 0.5 ? motP(s, ...plats(f, -0.4, sida * 3.4)) : motP(s, ...b.varm); q.gaX = 0; q.gaZ = d > 1.1 ? 1 : 0; return q }
    if (klocka <= 0) {
      klocka = trog * (0.6 + rnd() * 0.8); sida = rnd() < 0.5 ? -1 : 1
      mal = m.spelare.filter((e) => e.lag && !e.nersnoad).map((e) => ({ e, d: hyp(e.x - s.x, e.z - s.z) + rnd() * 3 + (van && e.huk > 0.5 ? 4 : 0) })).sort((a, c) => a.d - c.d)[0]?.e ?? null
      dit = van ? plats(f, 4.1 + rnd() * 0.4, (rnd() < 0.5 ? -2.8 : 2.9) + (rnd() - 0.5)) : plats(f, hemma ? 0.2 + rnd() : 2.6 + rnd() * 5, hemma ? rnd() * 1.6 - 0.8 : -5 + rnd() * 8)
      fel = (rnd() + rnd() - 1) * 2 * slarv
      if (mal) { const d = hyp(mal.x - s.x, mal.z - s.z); drar = klamp((d - 4 + (rnd() - 0.5) * (van ? 1.2 : 5)) / 15, 0.05, 1) }
      laddar = s.bollar > 0 && mal !== null && mal.fredad <= 0 && !(tatt && hyp(mal.x - s.x, mal.z - s.z) > 3)
    }
    const t = mal ? (van ? hyp(mal.x - s.x, mal.z - s.z) / 14 : 0) : 0, vill = mal ? motP(s, mal.x + mal.vx * t, mal.z + mal.vz * t) + fel : b.rikt
    q.rikt = vinkel(q.rikt + klamp(vinkel(vill - q.rikt) * 0.2, -0.08, 0.08))
    if (tatt && mal) { const l = hyp(mal.x - s.x, mal.z - s.z) || 1; dit = [mal.x + ((s.x - mal.x) / l) * 1.8, mal.z + ((s.z - mal.z) / l) * 1.8]; if (l > 3) laddar = false }
    const d = hyp(dit[0] - s.x, dit[1] - s.z), a = vinkel(motP(s, ...dit) - q.rikt)
    q.gaZ = d > 0.4 ? Math.cos(a) * (van ? 1 : 0.8) : 0; q.gaX = d > 0.4 ? -Math.sin(a) * (van ? 1 : 0.8) : 0; q.lut = van ? 0.05 : LUT.start
    if (s.spann > 0 && s.spann >= drar) { laddar = false; if (van) klocka = Math.min(klocka, 0.9) }
    q.kasta = laddar
    q.gor = !laddar && (s.bollar === 0 || (s.gor !== null && s.bollar < (van ? 6 : 3)) || (van && s.bollar < 3 && d < 0.5))
    q.huk = van && !laddar && m.bollar.some((c) => c.av > 3 && hyp(c.x - s.x, c.z - s.z) < 6 && hyp(c.x + c.vx * 0.4 - s.x, c.z + c.vz * 0.4 - s.z) < 2)
    return q
  }
}
/** En hel match. `o.jag` = egenskaper för den påhittade spelaren, annars styr datorn alla. */
function match(o = {}, varje) {
  const m = ny(o, { dator: !o.jag }), jag = o.jag ? manniska(m, { ...o.jag, fro: o.fro ?? 1 }) : null, h = []
  let ner = 0
  while (m.fas !== 'slut') {
    m.steg(jag ? { 0: jag() } : {})
    const e = m.handelser()
    for (const q of e) h.push({ ...q, tid: m.tid })
    for (const s of m.spelare) if (s.nersnoad) ner += STEG
    varje?.(m, e)
  }
  return { m, h, ner, av: (typ, f = () => true) => h.filter((e) => e.typ === typ && f(e)).length }
}

if (sparfil) {
  const ut = { spar: Array.from({ length: 8 }, () => []), handelser: [] }, { m } = match({ fro: fro0, arstid: ARSTID ?? 'jul' }, (m, h) => {
    if (m.tid < fran || m.tid > fran + 25) return
    ut.handelser.push(...h.filter((e) => 'x' in e).map((e) => ({ ...e, tid: m.tid })))
    if (Math.round(m.tid / STEG) % 6 === 0) for (const s of m.spelare) ut.spar[s.id].push([s.x, s.z, s.huk, s.spann, +s.nersnoad])
  })
  writeFileSync(sparfil, JSON.stringify({ falt: m.falt, ...ut }))
  await server.close(); process.exit(0)
}

// --- Prov --------------------------------------------------------------------------------------------------------------------
let fel = 0
const ok = (villkor, text) => { if (!villkor) fel++; console.log(`  ${villkor ? 'ok  ' : 'FEL '} ${text}`) }
const bildAv = (m) => JSON.stringify([m.poang, m.spelare.map((s) => [s.x, s.z, s.rikt, s.bollar, s.sno, s.poang, s.kast]), [...m.liv], m.sigge.x, m.lastare.x])
const MATCHER = []
const PROV = {
  /** Fältet: allt ligger rätt och går att nå. */
  falt() {
    for (const a of ['jul', 'dag']) {
      const f = faltet(a), m = stilla({ arstid: a })
      ok(f.grans.every((p) => motKanten(...p) > 0.5), `${a}: gränsen håller sig på gräset (närmast gatan ${r1(Math.min(...f.grans.map((p) => motKanten(...p))))} m)`)
      ok(f.bitar.every((b) => (b.rad === 0) === (b.under.length === 0)), `${a}: ${f.bitar.length} bitar, alla över marken vilar på något`)
      ok(f.baser.every((b) => b.platser.every(([x, z]) => f.hinder.every((h) => hyp(h.x - x, h.z - z) > h.r + MATT.radie))), `${a}: startplatserna är fria`)
      ok(m.spelare.every((s) => hyp(s.x - f.baser[s.lag].x, s.z - f.baser[s.lag].z) < 3.1), `${a}: alla börjar vid sitt fort`)
      const s = m.spelare[0], x0 = s.x, z0 = s.z; kor(m, 1.3, () => alla({ 0: st({ rikt: f.rikt, gaZ: 1 }) }))
      ok(hyp(s.x - x0, s.z - z0) > 3.5, `${a}: den som går rakt fram från start kommer ut på fältet (${r1(hyp(s.x - x0, s.z - z0))} m på 1,3 s)`)
      // Så stor del av varje bit som vilar på raden under, mätt längs biten
      const vilar = f.bitar.filter((b) => b.rad).map((b) => { let n = 0; const C = Math.cos(b.rikt), S = Math.sin(b.rikt); for (let i = -10; i <= 10; i++) { const x = b.x + C * b.b * 0.05 * i, z = b.z - S * b.b * 0.05 * i; if (b.under.some((u) => { const q = f.bitar[u]; return hyp(q.x - x, q.z - z) < q.b / 2 + 0.06 })) n++ } return n / 21 })
      ok(vilar.every((v) => v > 0.85), `${a}: ingen bit sticker ut i luften (den sämsta vilar på ${Math.round(Math.min(...vilar) * 100)} %)`)
    }
  },
  /** Samma frö och samma styrningar ger samma match, annat frö en annan. */
  lika() {
    const a = match({ fro: 11 }), b = match({ fro: 11 }), c = match({ fro: 12 }), d = match({ fro: 11, jag: { slarv: 0.1, trog: 1 } }), e = match({ fro: 11, jag: { slarv: 0.1, trog: 1 } })
    ok(bildAv(a.m) === bildAv(b.m) && JSON.stringify(a.h) === JSON.stringify(b.h), 'dator mot dator: samma frö, samma match och samma händelser')
    ok(bildAv(d.m) === bildAv(e.m), 'också med en spelare')
    ok(bildAv(a.m) !== bildAv(c.m), 'ett annat frö ger en annan match')
  },
  /** Det går inte att gå igenom något, och ingen fastnar: en envis spelare springer åt slumpade håll rakt in i allt. */
  ga() {
    for (const a of ['jul', 'dag']) {
      const m = ny({ arstid: a, fro: 3 }, { dator: false }), f = m.falt, fy = Fy.skapaFysik(f, m.liv, m.lastare), rnd = slump(8), q = st({})
      let inne = 0, mest = 0, ute = 0, nara = 9, i_ = 0, krock = 0
      const radd = m.spelare.map(() => 0)
      for (let i = 0; i < 180 / STEG; i++) {
        if (i % 40 === 0) { q.rikt = rnd() * 6.28; q.gaZ = 1; q.gaX = (rnd() - 0.5) * 2 }
        m.steg({ 0: q }); m.handelser()
        for (const s of m.spelare) {
          // Det som just lagats eller skjutits in där någon står knuffar ut på en stund
          if (!fy.ledigt(s.x, s.z, MATT.radie - 0.03)) { if (++radd[s.id] > 40) inne++; mest = Math.max(mest, radd[s.id]) } else radd[s.id] = 0
          const k = motKanten(s.x, s.z); nara = Math.min(nara, k); if (k < 0.4) ute++
          for (const o of m.spelare) if (o.id > s.id) { i_++; if (hyp(o.x - s.x, o.z - s.z) < MATT.radie * 1.5) krock++ }
        }
      }
      ok(!inne, `${a}: ingen inne i en vägg eller ett hinder (som längst ${r2(mest * STEG)} s medan en ny mur knuffar undan)`)
      ok(!ute, `${a}: ingen ute på gatan (närmast ${r1(nara)} m)`)
      ok(krock / i_ < 0.002, `${a}: ingen går igenom en annan (${r2((krock / i_) * 100)} % av tiden mycket nära)`)
    }
    // Fart och glid
    const m = stilla(), f = m.falt; undan(m, 0)
    const fart = (o) => { stall(m, 0, ...plats(f, 8, -5), f.rikt); kor(m, 0.9, () => alla({ 0: st({ rikt: f.rikt, ...o }) })); return hyp(m.spelare[0].vx, m.spelare[0].vz) }
    const [fr, ba, si, hu] = [{ gaZ: 1 }, { gaZ: -1 }, { gaX: 1 }, { gaZ: 1, huk: true }].map(fart)
    ok(Math.abs(fr - 3.4) < 0.1 && ba < fr * 0.8 && si < fr * 0.95 && hu < fr * 0.5, `farten framåt ${r1(fr)}, bakåt ${r1(ba)}, åt sidan ${r1(si)}, hukande ${r1(hu)} m/s`)
    stall(m, 0, ...plats(f, 0.5, 0), f.rikt); kor(m, 2, () => alla({ 0: st({ rikt: f.rikt, gaZ: 1 }) }))
    const in_ = hyp(m.spelare[0].x - f.baser[0].x, m.spelare[0].z - f.baser[0].z)
    ok(in_ < 2.1, `muren håller inifrån (${r2(in_)} m från mitten)`)
    const x0 = m.spelare[0].x, z0 = m.spelare[0].z; kor(m, 1.2, () => alla({ 0: st({ rikt: f.rikt + 0.7, gaZ: 1 }) }))
    ok(hyp(m.spelare[0].x - x0, m.spelare[0].z - z0) > 0.8, `den som går snett mot muren glider längs den (${r1(hyp(m.spelare[0].x - x0, m.spelare[0].z - z0))} m på 1,2 s)`)
    // Bara nedersta raden kvar: kliv över
    for (const b of f.bitar) if (b.mur === 0 && b.rad > 0) m.liv[b.id] = 0
    stall(m, 0, ...plats(f, 0.5, 0), f.rikt); kor(m, 1.5, () => alla({ 0: st({ rikt: f.rikt, gaZ: 1 }) }))
    ok(hyp(m.spelare[0].x - f.baser[0].x, m.spelare[0].z - f.baser[0].z) > 3.5, 'en mur med bara nedersta raden kvar går det att kliva över')
  },
  /** Kastets längd, och bågen som slutar där bollen slår ner. */
  kast() {
    const langd = (spann, lut) => { const m = stilla({ arstid: 'dag' }), f = m.falt; m.liv.fill(0); for (const s of m.spelare) if (s.id) stall(m, s.id, ...plats(f, -2, 1 + s.id * 0.7)); const [x, z] = plats(f, -1, -6.5); stall(m, 0, x, z, f.rikt); const h = [...kor(m, spann * Fy.LADDTID + STEG / 2, () => alla({ 0: st({ rikt: f.rikt + 0.05, lut, kasta: true }) })), ...kor(m, 4, () => alla({ 0: st({ rikt: f.rikt + 0.05, lut }) }))], e = h.find((q) => q.typ === 'miss'); return e ? hyp(e.x - x, e.z - z) : 0 }
    const kort = langd(0.02, 0), lang = langd(1, 0), hogt = langd(0.5, 0.6), lagt = langd(0.5, 0)
    ok(kort > 4.5 && kort < 6 && lang > 19 && lang < 21, `kortaste kastet ${r1(kort)} m, längsta ${r1(lang)} m`)
    ok(Math.abs(hogt - lagt) < 1.5, `samma laddning går lika långt med hög båge (${r1(hogt)} mot ${r1(lagt)} m)`)
    let sam = 0, storst = 0, n = 0
    const slag = {}, rnd = slump(4)
    for (const a of ['jul', 'dag']) for (let i = 0; i < 90; i++) {
      const m = stilla({ arstid: a, siktstod: i % 2 === 0 }), f = m.falt, p = m.spelare[0], s = st({ rikt: f.rikt + (rnd() - 0.5) * 1.1, lut: -0.15 + rnd() * 0.9, kasta: true }); stall(m, 0, ...plats(f, rnd() * 6 - 1, rnd() * 9 - 6), s.rikt)
      kor(m, 0.1 + rnd() * 0.9, () => alla({ 0: s }))
      const b = m.siktbana(0)
      if (!b || !p.spann) { ok(false, 'ingen siktbåge'); break }
      const mal = { ...b.mal }, slut = [b.punkter[b.antal * 3 - 3], b.punkter[b.antal * 3 - 2], b.punkter[b.antal * 3 - 1]]
      const e = kor(m, 5, () => alla({ 0: { ...s, kasta: false } })).find((q) => q.typ === 'miss' || q.typ === 'murtraff' || q.typ === 'traff'), d = e ? hyp(e.x - mal.x, e.y - mal.y, e.z - mal.z) : 99
      const typ = !e ? '?' : e.typ === 'murtraff' ? 'mur' : e.typ === 'traff' || e.mot === 'medspelare' || e.mot === 'fredad' ? 'spelare' : e.mot === 'mark' ? 'mark' : 'hinder'
      n++; slag[mal.slag] = (slag[mal.slag] ?? 0) + 1; storst = Math.max(storst, d); if (d < 0.01 && typ === mal.slag && hyp(slut[0] - mal.x, slut[1] - mal.y, slut[2] - mal.z) < 1e-4) sam++
    }
    ok(sam === n, `siktbågen slutar där bollen slår ner i ${sam} av ${n} kast (${Object.entries(slag).map(([k, v]) => `${v} ${k}`).join(', ')}, största felet ${r2(storst * 100)} cm)`)
    // Siktstödet
    let drag = 0
    for (const v of [-0.3, -0.12, -0.05, 0.05, 0.12, 0.3]) { const vr = [false, true].map((siktstod) => { const m = stilla({ siktstod }), s = m.spelare[0]; undan(m, 0, 4); stall(m, 0, ...plats(m.falt, 2, -6)); stall(m, 4, ...plats(m.falt, 12, -6)); const q = st({ rikt: motP(s, m.spelare[4].x, m.spelare[4].z) + v, kasta: true }); kor(m, 0.4, () => alla({ 0: q })); const b = m.siktbana(0); return Math.atan2(b.punkter[6] - b.punkter[0], b.punkter[8] - b.punkter[2]) }); drag = Math.max(drag, Math.abs(vinkel(vr[1] - vr[0]))) }
    ok(drag > 0.02 && drag < 0.09, `siktstödet drar som mest ${r1((drag * 180) / Math.PI)} grader`)
    // Snabba klick: det som kommer medan armen vilar väntar i stället för att försvinna
    const klick = (hz) => { const m = stilla(); let n = 0, k = 0; const h = kor(m, 10, () => { m.spelare[0].bollar = 6; const f = n++ % Math.round(60 / hz); if (!f) k++; return alla({ 0: st({ rikt: m.falt.rikt, lut: LUT.start, kasta: f < 5 }) }) }); return [h.filter((e) => e.typ === 'kast').length, k] }
    const [[a3, b3], [a4, b4]] = [3, 4].map(klick)
    ok(a3 >= b3 - 1 && a4 > a3 * 0.85, `tre klick i sekunden ger ${a3} kast av ${b3}, fyra ger ${a4}`)
    // Slut på bollar, och högst sex
    const m = stilla(), h = kor(m, 12, (_, t) => alla({ 0: st({ rikt: m.falt.rikt, kasta: t % 0.7 < 0.3 }) }))
    ok(h.filter((e) => e.typ === 'kast').length === MEST_BOLLAR && h.some((e) => e.typ === 'tom'), 'sex kast, sedan är det tomt')
    const g = kor(m, 8, () => alla({ 0: st({ gor: true }) }))
    ok(m.spelare[0].bollar === MEST_BOLLAR && g.filter((e) => e.typ === 'gjord').length === MEST_BOLLAR, `sex nya på ${r1(g.filter((e) => e.typ === 'gjord').at(-1).tid - h.at(-1).tid)} s`)
  },
  /** Alldeles intill: siktet pekar på någon, och då ska bollen ta där och inte gå över huvudet. Också på den som hukar, men inte genom en mur. */
  nara() {
    const prova = (d, { lut = LUT.start, gor = false, siktstod = true, fran_ = 0 } = {}) => {
      let t = 0, n = 0; const till = 4 - fran_
      for (const sp of [0.03, 0.2, 0.5, 0.95]) for (const fel of [-0.05, 0, 0.05]) {
        const m = stilla({ siktstod }), r = fran_ ? m.falt.rikt + Math.PI : m.falt.rikt; undan(m, 0, 4); stall(m, fran_, ...plats(m.falt, fran_ ? 4 + d : 4, -6)); stall(m, till, ...plats(m.falt, fran_ ? 4 : 4 + d, -6)); m.spelare[till].bollar = 0
        const o = { [till]: st({ rikt: r + Math.PI, gor }) }, q = (kasta) => alla({ ...o, [fran_]: st({ rikt: r + fel, lut, kasta }) })
        kor(m, 0.5, () => q(false)); const h = [...kor(m, sp * Fy.LADDTID, () => q(true)), ...kor(m, 1.5, () => q(false))]; n++; t += h.some((e) => e.typ === 'traff') ? 1 : 0
      }
      return t / n
    }
    const A = [0.8, 1.5, 2.5, 3.5], pr = (l) => l.map((v) => `${Math.round(v * 100)} %`).join(', ')
    const star = A.map((d) => prova(d)), hukar = A.map((d) => prova(d, { gor: true })), utan = A.map((d) => prova(d, { gor: true, siktstod: false, lut: LUT.min })), fritt = prova(2.5, { siktstod: false }), hogt = prova(2.5, { lut: 0.9 })
    ok(star.every((v) => v > 0.9), `den som står ${A.join(', ')} m bort träffas i ${pr(star)} av kasten utan att man rör höjden`)
    ok(hukar.every((v) => v > 0.9), `den som hukar och kramar: ${pr(hukar)}`)
    ok(utan.every((v) => v > 0.6) && fritt < 0.2, `utan siktstöd får man sikta själv, neråt går det också på den som hukar: ${pr(utan)}`)
    ok(hogt < 0.2, 'den som siktar högt med flit kastar över')
    // Någon på andra sidan en mur: bollen ska över, inte rakt in i den
    const m = stilla({ siktstod: true }), q = m.falt.murar.find((w) => w.slag === 'skydd'), S = Math.sin(q.rikt), C = Math.cos(q.rikt); undan(m, 0, 4)
    stall(m, 0, q.x - S * 1.1, q.z - C * 1.1, q.rikt); stall(m, 4, q.x + S * 0.8, q.z + C * 0.8)
    const o = { 4: st({ huk: true }) }; kor(m, 0.4, () => alla({ ...o, 0: st({ rikt: q.rikt, lut: LUT.start }) })); const h = [...kor(m, 0.1, () => alla({ ...o, 0: st({ rikt: q.rikt, lut: LUT.start, kasta: true }) })), ...kor(m, 2, () => alla({ ...o, 0: st({ rikt: q.rikt, lut: LUT.start }) }))]
    ok(!h.some((e) => e.typ === 'murtraff' && e.av === 0), 'står muren emellan går kastet över den som förut')
    // Datorspelarna kan det också: en blå i sitt fort, och någon som gått in till honom
    for (const gor of [false, true]) {
      let t = 0
      for (let fro = 1; fro <= 12; fro++) {
        const m = stilla({ fro }), b = m.falt.baser[1], S = Math.sin(b.rikt), C = Math.cos(b.rikt); undan(m, 0, 4); stall(m, 4, b.x + S * 0.8, b.z + C * 0.8); stall(m, 0, b.x - S * 0.9, b.z - C * 0.9)
        t += kor(m, 8, () => { const a = alla({ 0: st({ rikt: m.falt.rikt, gor }) }); delete a[4]; m.spelare[0].bollar = 0; return a }).some((e) => e.typ === 'traff' && e.pa === 0) ? 1 : 0
      }
      ok(t >= 7, `en blå träffar den som ${gor ? 'hukar' : 'står'} ett par meter bort i ${t} av 12 försök`)
    }
  },
  /** En träff: vem som kan träffas, och vad som händer efter tre. */
  traff() {
    const skjut = (m, fran_, till) => { const a = m.spelare[fran_], b = m.spelare[till], h = kor(m, 0.35, () => alla({ [fran_]: st({ rikt: motP(a, b.x, b.z) + Math.asin(0.3 / hyp(b.x - a.x, b.z - a.z)), lut: -0.1, kasta: true }) })); h.push(...kor(m, 1.2, () => alla({ [fran_]: st({ rikt: a.rikt, lut: -0.1 }) }))); return h }
    const m = stilla(), s = m.spelare; undan(m, 0, 1, 4)
    stall(m, 0, ...plats(m.falt, 3, -6)); stall(m, 4, ...plats(m.falt, 7.5, -6))
    let h = [1, 2, 3].flatMap(() => skjut(m, 0, 4))
    ok(h.filter((e) => e.typ === 'traff').length === 3 && s[4].nersnoad && h.filter((e) => e.typ === 'traff').at(-1).nersnoad && m.poang[0] === 3 && s[0].poang === 3, 'tre träffar ger tre poäng, och den tredje gör nersnöad')
    h = skjut(m, 0, 4); ok(!h.some((e) => e.typ === 'traff') && m.poang[0] === 3, `den som är nersnöad kan inte träffas (${h.find((e) => e.typ === 'miss')?.mot})`)
    h = kor(m, 1, () => alla({ 4: st({ kasta: true }) })); ok(!h.some((e) => e.typ === 'kast') && s[4].spann === 0, 'och kan inte kasta')
    stall(m, 4, ...m.falt.baser[1].varm); m.spelare[4].x += 0.9; h = kor(m, REGLER.varma + 0.3)
    ok(h.some((e) => e.typ === 'varm') && !s[4].nersnoad && s[4].sno === 0 && s[4].fredad > 0, `varm igen efter ${r1(REGLER.varma)} s vid bordet, och fredad en stund`)
    s[4].fredad = 2; stall(m, 4, ...plats(m.falt, 7.5, -6)); h = skjut(m, 0, 4); ok(h.some((e) => e.mot === 'fredad') && m.poang[0] === 3, 'en fredad träffas inte')
    stall(m, 1, ...plats(m.falt, 7.5, -6)); stall(m, 4, ...plats(m.falt, 14, 0)); s[0].bollar = 6; h = skjut(m, 0, 1); ok(h.some((e) => e.mot === 'medspelare') && s[1].sno === 0 && m.poang[0] === 3, 'en medspelare träffas inte')
  },
  /** Muren rasar där den träffas, allt som vilar på biten följer med, och den lagas nerifrån. */
  mur() {
    for (const a of ['jul', 'dag']) {
      const m = stilla({ arstid: a }), f = m.falt, skydd = f.murar.findIndex((q) => q.slag === 'skydd'), q = f.murar[skydd]; undan(m, 0)
      const bitar = f.bitar.filter((b) => b.mur === skydd), lev = () => bitar.filter((b) => m.liv[b.id] > 0).length, s = m.spelare[0]
      stall(m, 0, q.x - Math.sin(q.rikt) * 4, q.z - Math.cos(q.rikt) * 4)
      const h = []
      for (let i = 0; i < 14; i++) { s.bollar = 6; h.push(...kor(m, 0.1, () => alla({ 0: st({ rikt: q.rikt + 0.07, lut: -0.4, kasta: true }) })), ...kor(m, 0.9, () => alla({ 0: st({ rikt: q.rikt + 0.07, lut: -0.4 }) }))) }
      const t = h.filter((e) => e.typ === 'murtraff'), ras = t.filter((e) => e.rasade.length)
      ok(t.length > 5 && ras.length && ras[0].rasade.includes(ras[0].bit) && t.filter((e) => e.bit === ras[0].bit).length === 3, `${a}: tredje träffen på samma bit fäller den (${t.length} träffar, ${ras.map((e) => e.rasade.length).join(' + ')} bitar rasade av ${bitar.length})`)
      ok(f.bitar.every((b) => m.liv[b.id] <= 0 || b.under.every((u) => m.liv[u] > 0)), `${a}: inget hänger i luften`)
      for (const b of bitar) m.liv[b.id] = 0
      stall(m, 0, q.x - Math.sin(q.rikt) * 0.9, q.z - Math.cos(q.rikt) * 0.9); s.bollar = 6
      ok(m.kanGora(0) === 'mur', `${a}: med sex bollar och en trasig mur intill är det laga man gör`)
      let fri = true
      const l = kor(m, 22, () => alla({ 0: st({ gor: true, rikt: q.rikt }) }), () => { fri &&= f.bitar.every((b) => m.liv[b.id] <= 0 || b.under.every((u) => m.liv[u] > 0)) }).filter((e) => e.typ === 'lagad'), rader = l.map((e) => f.bitar[e.bit].rad)
      ok(fri && rader.every((r, i) => !i || r >= rader[i - 1]) && lev() >= bitar.length - 2, `${a}: lagad bit för bit nerifrån (rad ${rader.join(' ')}), ${lev()} av ${bitar.length} hela`)
      const fort = f.murar.findIndex((q) => q.lag === 1), b0 = f.baser[1]; for (const b of f.bitar) if (b.mur === fort) m.liv[b.id] = 0
      stall(m, 0, b0.x, b0.z + 1.2); ok(m.kanGora(0) === null, `${a}: motståndarnas fort lagar man inte`)
    }
  },
  /** Flaggans alla vägar. */
  flagga() {
    const m = stilla(), f = m.falt, s = m.spelare, [R, B] = f.baser; undan(m, 0, 1, 4)
    for (const i of [0, 1]) stall(m, i, ...plats(f, 5, -6 - i)); stall(m, 4, ...plats(f, 12, 3.5))
    let h; const till = (id, p, t = 0.1) => { stall(m, id, ...p); return kor(m, t) }, typ = (h, t) => h.find((e) => e.typ === t)
    h = till(0, R.flagga); ok(!typ(h, 'flaggtagen') && s[0].bar === null, 'den egna flaggan går inte att ta')
    s[0].nersnoad = true; h = till(0, B.flagga); ok(!typ(h, 'flaggtagen'), 'den nersnöade tar ingen flagga'); s[0].nersnoad = false
    h = kor(m, 0.1); ok(typ(h, 'flaggtagen')?.av === 0 && s[0].bar === 1 && !m.flaggor[1].hemma, 'motståndarnas tas när man går fram till den')
    h = till(0, plats(f, 9, -6)); ok(hyp(m.flaggor[1].x - s[0].x, m.flaggor[1].z - s[0].z) < 1e-6, 'och följer med')
    h = till(0, [R.x, R.z]); ok(typ(h, 'flaggpoang') && m.poang[0] === 5 && s[0].poang === 5 && s[0].flaggor === 1 && m.flaggor[1].hemma && s[0].bar === null, 'hemma i fortet ger den fem poäng, och flaggan är tillbaka')
    const fall = () => { till(0, B.flagga); stall(m, 0, ...plats(f, 9, -6)); s[0].sno = 2; s[0].fredad = 0; stall(m, 4, ...plats(f, 12, -6)); s[4].bollar = 6; const r = motP(s[4], s[0].x, s[0].z) + 0.1; const h = [...kor(m, 0.2, () => alla({ 4: st({ rikt: r, lut: -0.1, kasta: true }) })), ...kor(m, 0.9, () => alla({ 4: st({ rikt: r, lut: -0.1 }) }))]; stall(m, 4, ...plats(f, 12, 3.5)); return h }
    h = fall(); ok(typ(h, 'flaggtappad') && s[0].bar === null && !m.flaggor[1].hemma && m.flaggor[1].ligger > 0, 'den som blir nersnöad tappar den där hen står')
    h = till(4, [m.flaggor[1].x, m.flaggor[1].z]); ok(typ(h, 'flagghemma')?.av === 4 && m.flaggor[1].hemma, 'en blå som rör den blå flaggan tar hem den')
    stall(m, 4, ...plats(f, 12, 3.5)); s[0].nersnoad = false; s[0].sno = 0; h = fall(); stall(m, 0, ...plats(f, 1, -6)); h = kor(m, REGLER.ligger + 0.5); ok(typ(h, 'flagghemma')?.av === null && m.flaggor[1].hemma, `annars går den hem själv efter ${REGLER.ligger} s`)
  },
  /** Sigge kommer, sitter och går, och ingen boll når honom. */
  sigge() {
    let nara = 9, miss = 0, n = 0, fritt = 9, sitter = [], gang = []
    for (let fro = 1; fro <= 6; fro++) {
      const m = ny({ fro, arstid: fro % 2 ? 'jul' : 'dag' }, { dator: false }); let in_ = 0, mot = 0
      // Den röda står och bombar Sigge
      const h = kor(m, 185, (m) => { const s = m.spelare[0], k = m.sigge, d = hyp(k.x - s.x, k.z - s.z); return k.ute ? { 0: st({ rikt: motP(s, k.x, k.z) + 0.05, lut: -0.05, kasta: s.spann < (d - 5) / 15 || s.spann === 0, gor: s.bollar === 0 || s.gor !== null, gaZ: 0 }) } : { 0: st({ rikt: s.rikt }) } }, (m) => {
        if (!m.sigge.ute) return
        for (const q of m.falt.hinder) fritt = Math.min(fritt, hyp(q.x - m.sigge.x, q.z - m.sigge.z) - q.r)
        for (const b of m.bollar) nara = Math.min(nara, hyp(b.x - m.sigge.x, b.y - 0.15, b.z - m.sigge.z))
        for (const s of m.spelare) mot = Math.max(mot, 0.45 - hyp(s.x - m.sigge.x, s.z - m.sigge.z))
      })
      miss += h.filter((e) => e.typ === 'miss' && e.mot === 'sigge').length
      const k = h.filter((e) => e.typ === 'sigge'); n = k.filter((e) => e.gor === 'kommer').length; gang.push(n)
      for (const e of k) { if (e.gor === 'satter sig') in_ = e.tid; if (e.gor === 'gar') sitter.push(e.tid - in_) }
      if (mot > 0.1) ok(false, `någon gick in i Sigge (${r2(mot)} m)`)
    }
    ok(gang.every((g) => g === 1 || g === 2), `ute ${gang.join(', ')} gånger per match`)
    ok(sitter.length && sitter.every((s) => s >= 14.9 && s <= 25.1), `sitter ${sitter.map((s) => Math.round(s)).join(', ')} s`)
    ok(fritt > 0.15, `går fri från allt som står i gräset (närmast ${r2(fritt)} m)`)
    ok(nara >= SIGGERING - 0.001 && miss > 5, `${miss} bollar sprack på ringen, ingen kom närmare än ${r2(nara)} m`)
    // Någon sitter redan där han ska sitta
    const a = ny({ fro: 40 }); let p = null; while (!p) { a.steg(alla()); if (a.handelser().some((e) => e.gor === 'satter sig')) p = [a.sigge.x, a.sigge.z, a.tid] }
    for (const bredvid of [0, 0.4, 0.7]) { const m = ny({ fro: 40 }); while (m.tid < p[2] - 8) m.steg(alla()); m.handelser(); stall(m, 0, p[0] + bredvid, p[1]); const h = kor(m, 20), e = h.find((q) => q.gor === 'satter sig'); ok(e && e.tid - p[2] < 3, `står någon ${bredvid ? `${bredvid} m från platsen` : 'på platsen'} sätter han sig där han är${e ? ` (${r1(e.tid - p[2])} s senare)` : ''}`) }
  },
  /** Johnny: två besök, drivorna, och att maskinen får plats. */
  johnny() {
    for (const a of ['jul', 'dag']) {
      const m = ny({ arstid: a, fro: 4 }, { dator: true }), f = m.falt, { vaggar, stolpar } = vaggarOchStolpar(a), LM = Fy.LASTARMATT, liv0 = [], drivor = f.bitar.filter((b) => f.murar[b.mur].besok !== null)
      const nara = { kropp: 9, blad: 9 }, vad = { kropp: '', blad: '' }; let inne = 0, hopp = 0, vrid = 0, fore = null
      const h = kor(m, 184, () => ({}), (m) => {
        const L = m.lastare
        if (m.tid < 30) liv0.push(...drivor.map((b) => m.liv[b.id]))
        if (!L.ute) { fore = null; return }
        if (fore) { hopp = Math.max(hopp, hyp(L.x - fore.x, L.z - fore.z) / STEG); vrid = Math.max(vrid, Math.abs(vinkel(L.rikt - fore.rikt)) / STEG) }
        fore = { x: L.x, z: L.z, rikt: L.rikt }
        const S = Math.sin(L.rikt), C = Math.cos(L.rikt)
        for (const s of m.spelare) { const p = s.x - L.x, q = s.z - L.z, fr = p * S + q * C, si = Math.abs(p * C - q * S); if (fr < LM.fram && fr > -LM.bak && si < LM.halv) inne++ }
        if (Math.round(m.tid / STEG) % 6) return
        // Mot allt som står vid gatan och på fältet, punkt för punkt runt maskinen. Bladet är bredare men bara längst fram
        for (const [del, halv, z0, z1] of [['kropp', LM.halv, -LM.bak, 2.4], ['blad', LM.blad, 2.4, LM.fram]]) for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / 6) for (const t of [-1, -0.5, 0, 0.5, 1]) {
          const x = L.x + S * z + C * halv * t, y = L.z + C * z - S * halv * t
          const prova = (d, n) => { if (d < nara[del]) { nara[del] = d; vad[del] = `${n} vid ${r1(x)}, ${r1(y)}` } }
          for (const q of stolpar) prova(hyp(q.x - x, q.z - y) - q.r, q.slag)
          for (const q of f.hinder) prova(hyp(q.x - x, q.z - y) - q.r, q.slag)
          for (const q of vaggar) { const ex = q.b[0] - q.a[0], ez = q.b[1] - q.a[1], u = klamp(((x - q.a[0]) * ex + (y - q.a[1]) * ez) / (ex * ex + ez * ez || 1)); prova(hyp(q.a[0] + ex * u - x, q.a[1] + ez * u - y) - (q.tjock ?? 0), q.slag) }
          for (const b of f.bitar) if (b.rad === 0 && f.murar[b.mur].besok === null && m.liv[b.id] > 0) prova(hyp(b.x - x, b.z - y) - 0.35, 'mur')
        }
      }), l = h.filter((e) => e.typ === 'lastare'), lagt = l.filter((e) => e.gor === 'lagger').map((e) => e.tid)
      ok(l.map((e) => e.gor).join(' ') === 'kommer lagger gar kommer lagger gar', `${a}: två besök, drivan läggs vid ${lagt.map(Math.round).join(' och ')} s, borta ${l.filter((e) => e.gor === 'gar').map((e) => Math.round(e.tid)).join(' och ')} s`)
      ok(Math.abs(lagt[0] - 50) < 8 && Math.abs(lagt[1] - 115) < 8 && liv0.every((v) => v === 0), `${a}: ingen driva före första besöket`)
      ok(Object.values(nara).every((d) => d > 0.1), `${a}: maskinen går fri, närmast ${r2(nara.kropp)} m (${vad.kropp}), bladet ${r2(nara.blad)} m (${vad.blad})`)
      ok(hopp < 7.6 && vrid < 2, `${a}: kör mjukt (högst ${r1(hopp)} m/s, svänger högst ${r1(vrid)} rad/s)`)
      ok(!inne, `${a}: ingen av datorspelarna hamnar under den`)
    }
    // Någon som står kvar där drivan ska ligga
    const m = ny({ fro: 4 }), d = m.falt.murar.find((q) => q.besok === 0); while (m.tid < 30) m.steg(alla()); stall(m, 0, d.x, d.z); let inne = 0, langst = 0
    kor(m, 45, () => alla(), (m) => { const L = m.lastare, s = m.spelare[0], S = Math.sin(L.rikt), C = Math.cos(L.rikt), p = s.x - L.x, q = s.z - L.z; langst = Math.max(langst, hyp(s.vx, s.vz)); if (L.ute && Math.abs(p * S + q * C) < 3.6 && Math.abs(p * C - q * S) < 1.4) inne++ })
    const fy = Fy.skapaFysik(m.falt, m.liv, m.lastare)
    ok(!inne && fy.ledigt(m.spelare[0].x, m.spelare[0].z, MATT.radie - 0.03) && langst < 4, `den som står i vägen knuffas undan varsamt (högst ${r1(langst)} m/s)`)
    ok(m.falt.bitar.every((b) => m.falt.murar[b.mur].besok !== 0 || m.liv[b.id] === 1), 'och hela drivan kommer på plats ändå')
  },
  /** Hela matcher, dator mot dator: poäng, flaggor, vinster, rättvisa, och att ingen sitter fast. */
  matcher() {
    let bast = 0
    const roda = [0, 0]
    for (const svarighet of ['lugn', 'lagom', 'vild']) for (const arstid of ARSTID ? [ARSTID] : ['jul', 'dag']) {
      const N = antal * (svarighet === 'lagom' ? 2 : 1), P = [], F = [], v = [0, 0, 0], siffror = { kast: 0, ner: 0, duk: 0 }; let fast = 0, tid = 0
      for (let i = 0; i < N; i++) {
        const var_ = Array.from({ length: 8 }, () => null), t = process.cpuUsage(), x = match({ svarighet, arstid, fro: i * 13 + 7 }, (m) => {
          if (Math.round(m.tid / STEG) % 30 || m.tid < 0) return
          // Fast = vill gå men kommer inte en halvmeter på fyra sekunder. Den som står i skydd, kramar, siktar eller håller sig undan för Johnny gör annat
          for (const s of m.spelare) { const p = (var_[s.id] ??= { x: s.x, z: s.z, n: 0 }); if (hyp(s.x - p.x, s.z - p.z) > 0.5 || (m.lastare.ute && hyp(m.lastare.x - s.x, m.lastare.z - s.z) < 5) || s.huk > 0.5 || s.spann || s.varm || !(s.nersnoad || s.bar !== null)) var_[s.id] = { x: s.x, z: s.z, n: 0 }; else if (++p.n === 8) fast++ }
        })
        tid += process.cpuUsage(t).user / 1000
        MATCHER.push(x); const { m } = x
        P.push(m.poang[0] + m.poang[1]); F.push(x.av('flaggpoang')); v[m.vinnare ?? 2]++; siffror.kast += x.av('kast') / N; siffror.ner += x.ner / N / 8; siffror.duk += x.av('traff') / N
        bast = Math.max(bast, ...m.spelare.map((s) => s.poang))
        if (svarighet === 'lagom') { roda[0] += m.vinnare === 0 ? 1 : m.vinnare === null ? 0.5 : 0; roda[1]++ }
      }
      const medel = P.reduce((a, b) => a + b) / N
      console.log(`  ${svarighet} ${arstid}: ${N} matcher, ${r1(medel)} poäng (${Math.min(...P)}-${Math.max(...P)}), flaggor ${r1(F.reduce((a, b) => a + b) / N)} (${Math.min(...F)}-${Math.max(...F)}), röda ${v[0]} blå ${v[1]} oavgjort ${v[2]}, ${Math.round(siffror.kast)} kast varav ${Math.round((siffror.duk / siffror.kast) * 100)} % träff, nersnöad ${Math.round(siffror.ner)} s var, ${Math.round(tid / N)} ms per match`)
      ok(medel > 20 && medel < (svarighet === 'vild' ? 58 : 46), 'lagom många poäng'); ok(F.reduce((a, b) => a + b) / N < 3, 'och inte för många flaggor'); ok(!fast, `ingen sitter fast${fast ? ` (${fast} gånger)` : ''}`)
    }
    ok(roda[0] / roda[1] > 0.33 && roda[0] / roda[1] < 0.67, `lagom mot lagom: röda vinner ${Math.round((roda[0] / roda[1]) * 100)} % av ${roda[1]}`)
    console.log(`  högsta egna poäng för en datorspelare: ${bast}`)
  },
  /** Poängen stämmer med händelserna, klockan går och förlängningen avgörs av nästa poäng. */
  poang() {
    const matcher = [...MATCHER, ...[21, 22, 23].map((fro) => match({ fro, jag: { slarv: 0.1, trog: 1.5 } }))]
    let fel_ = 0
    for (const [i, x] of matcher.entries()) {
      const { m, av } = x, lag = (l) => (e) => e.av >> 2 === l, rakn = [0, 1].map((l) => av('traff', lag(l)) + 5 * av('flaggpoang', lag(l)))
      const egna = m.spelare.every((s) => s.poang === s.traffar + 5 * s.flaggor && s.traffar === av('traff', (e) => e.av === s.id) && s.kast === av('kast', (e) => e.av === s.id) && s.lagat === av('lagad', (e) => e.av === s.id))
      if (rakn[0] !== m.poang[0] || rakn[1] !== m.poang[1] || !egna) ok(!++fel_, `match ${i}: ${m.poang} på tavlan, ${rakn} räknat ur händelserna`)
    }
    ok(!fel_, `tavlan och de egna poängen stämmer med träffarna och flaggorna i ${matcher.length} matcher`)
    const m = stilla(); m.handelser(); let h = kor(m, MATCHTID - m.tid + 0.5)
    ok(h.some((e) => e.typ === 'forlangning') && m.fas === 'forlangning', 'lika ger förlängning')
    ok([60, 30, 10, 9, 1].every((n) => h.some((e) => e.typ === 'klocka' && e.kvar === n && Math.abs(e.tid - (MATCHTID - n)) < 0.02)), 'klockan ropar vid 60, 30 och 10 till 1')
    undan(m, 0, 4); stall(m, 0, ...plats(m.falt, 3, -6)); stall(m, 4, ...plats(m.falt, 7.5, -6))
    h = [...kor(m, 0.35, () => alla({ 0: st({ rikt: m.falt.rikt + 0.07, lut: -0.1, kasta: true }) })), ...kor(m, 1, () => alla({ 0: st({ rikt: m.falt.rikt + 0.07, lut: -0.1 }) }))]
    ok(m.fas === 'slut' && m.vinnare === 0 && h.some((e) => e.typ === 'slut'), 'nästa poäng vinner')
    h = kor(m, 3, () => alla({ 0: st({ kasta: true, gaZ: 1 }) })); ok(!h.some((e) => e.typ === 'kast') && m.tid > 180, 'efter slutet kastar ingen, men tiden går')
    const o = stilla(); kor(o, MATCHTID + FORLANGNING - o.tid + 0.5); ok(o.fas === 'slut' && o.vinnare === null, 'ingen poäng i förlängningen: oavgjort efter 30 s')
  },
  /** Slutbilden: vinnarna ska synas när resultatet kommer, inte marken eller en stam. */
  slutbild() {
    const p = new Vector3(), syns = [], daliga = []
    let n = 0
    for (const arstid of ['jul', 'dag']) for (const form of [16 / 9, 390 / 844]) for (let fro = 1; fro <= 12; fro++) {
      const m = ny({ arstid, fro }, { dator: true }), k = new PerspectiveCamera(46, form, 0.1, 600), kam = skapaSpelkamera({ kamera: k, spelare: 0 })
      while (m.fas !== 'slut') { m.steg({}); m.handelser() }
      kam.uppdatera(m, [], 0, 1)
      // Fri sikt till huvud och bröst: inom bilden, och ingen stam eller bit av en mur emellan
      const fritt = (s) => [1.05, 1.5].some((h) => {
        const y = k.userData.mark + h, c = k.position
        p.set(s.x, y, s.z).project(k)
        if (Math.abs(p.x) > 0.96 || Math.abs(p.y) > 0.96 || p.z > 1) return false
        const dx = s.x - c.x, dz = s.z - c.z, l2 = dx * dx + dz * dz
        for (const o of m.falt.hinder) { const t = ((o.x - c.x) * dx + (o.z - c.z) * dz) / l2; if (t > 0 && t < 1 && o.h > 1 && hyp(c.x + dx * t - o.x, c.z + dz * t - o.z) < o.r) return false }
        for (let i = 0; i < m.falt.bitar.length; i++) { const b = m.falt.bitar[i], t = ((b.x - c.x) * dx + (b.z - c.z) * dz) / l2; if (m.liv[i] > 0.1 && t > 0 && t < 1 && hyp(c.x + dx * t - b.x, c.z + dz * t - b.z) < b.b * 0.4 && c.y + (y - c.y) * t < b.y + b.h / 2) return false }
        return true
      })
      for (let t = 0; t < 4.6; t += STEG) { m.steg({}); kam.uppdatera(m, m.handelser(), STEG, 1) }
      k.userData.mark = markhojd(m.spelare[0].x, m.spelare[0].z, arstid)
      const antal = m.spelare.filter((s) => (m.vinnare === null || s.lag === m.vinnare) && fritt(s)).length, ner = Math.asin(-k.getWorldDirection(p).y)
      n++; syns.push(antal)
      if (!antal || ner > 0.6) daliga.push(`${arstid} ${form > 1 ? 'dator' : 'telefon'} fro ${fro}: ${antal} syns, ${r2(ner)} rad neråt`)
    }
    console.log(`  i snitt ${r1(syns.reduce((a, b) => a + b, 0) / n)} vinnare syns, och minst två i ${syns.filter((a) => a > 1).length} av ${n}`)
    ok(!daliga.length, `vinnarna syns på slutbilden i ${n} matcher ${daliga.join('; ')}`)
  },
  /** Kompisarna ska inte bli stående med ryggen mitt i bilden för den som siktar. */
  skymmer() {
    const p = new Vector3()
    for (const [namn, fram, hoger] of [['i fortet', 1.3, 0.2], ['bakom ett skydd', 4.1, -2.8], ['ute på fältet', 5.5, 0.5]]) {
      let n = 0, mitt = 0, langst = 0
      for (let fro = 7; fro <= 42; fro += 7) {
        const m = ny({ fro, siktstod: true }), k = new PerspectiveCamera(50, 16 / 9, 0.1, 600), kam = skapaSpelkamera({ kamera: k, spelare: 0 }), s = m.spelare[0], [x, z] = plats(m.falt, fram, hoger)
        let drag = 0, nu = 0
        while (m.tid < MATCHTID) {
          // Står kvar på sin plats, siktar på den närmaste och kastar
          const q = m.spelare.filter((e) => e.lag && !e.nersnoad).sort((a, b) => hyp(a.x - s.x, a.z - s.z) - hyp(b.x - s.x, b.z - s.z))[0], rikt = q ? motP(s, q.x, q.z) : m.falt.rikt, d = hyp(x - s.x, z - s.z), a = motP(s, x, z) - rikt, g = Math.min(1, d * 3)
          drag = (drag + STEG) % 1.6; s.nersnoad = false; s.sno = 0
          m.steg({ 0: st({ rikt, lut: LUT.start, gaZ: Math.cos(a) * g, gaX: -Math.sin(a) * g, kasta: drag < 0.7 && s.bollar > 0, gor: !s.bollar }) })
          kam.uppdatera(m, m.handelser(), STEG, 1)
          if (m.tid < 2) continue
          const C = Math.cos(rikt), S = Math.sin(rikt), pa = (w, h, sida) => p.set(w.x - C * sida, markhojd(w.x, w.z, 'jul') + h, w.z + S * sida).project(k)
          // Stor = mer än en tredjedel av bildens höjd, och ryggen når in till mitten
          const skym = m.spelare.slice(1, 4).some((w) => { if (hyp(w.x - k.position.x, w.z - k.position.z) < 1 || (w.x - k.position.x) * S + (w.z - k.position.z) * C < 0) return false; const h = 1.75 - 0.7 * w.huk, a = pa(w, h, 0).y, b = pa(w, 0.5, 0).y; return a - b > 0.7 && pa(w, 1, -0.24).x < 0.1 && pa(w, 1, 0.24).x > -0.1 })
          n++; if (skym) { mitt++; nu += STEG; langst = Math.max(langst, nu) } else nu = 0
        }
      }
      ok(mitt / n < 0.07 && langst < 4, `${namn}: en kompis står stor mitt i bilden ${r1((mitt / n) * 100)} % av tiden, som längst ${r1(langst)} s`)
    }
  },
  /** Påhittade människor: ett barn ska oftast vinna på lugn, en van spelare ska ha en match på vild. */
  spelare() {
    const prova = (namn, svarighet, jag, N) => { let v = 0, p = 0, bast = 0, l = [0, 0], ner = 0, aj = 0, tjuv = 0; for (let i = 0; i < N; i++) { const { m, h } = match({ svarighet, fro: i * 17 + 3, arstid: i % 2 ? 'dag' : 'jul', siktstod: true, jag }); v += m.vinnare === 0 ? 1 : 0; p += m.spelare[0].poang / N; bast = Math.max(bast, m.spelare[0].poang); l = [l[0] + m.poang[0] / N, l[1] + m.poang[1] / N]; ner += h.filter((e) => e.typ === 'varm' && e.av === 0).length / N; aj += h.filter((e) => e.typ === 'traff' && e.pa === 0).length / N; tjuv += h.some((e) => e.typ === 'flaggtagen' && e.av > 3) ? 1 / N : 0 } console.log(`  ${namn} på ${svarighet}: vinner ${v} av ${N}, ${r1(p)} egna poäng i snitt (mest ${bast}), ${r1(l[0])} mot ${r1(l[1])}, träffad ${r1(aj)} och nersnöad ${r1(ner)} gånger, de blå tar flaggan i ${Math.round(tjuv * 100)} %`); return { v: v / N, p, bast, aj, tjuv } }
    const barn = { slarv: 0.16, trog: 1.9 }, van = { slarv: 0.055, trog: 1.5, van: true }
    const l = prova('barnet', 'lugn', barn, 14)
    ok(l.v >= 0.64, 'ett barn vinner oftast på lugn'); ok(l.aj > 1 && l.aj < 6, 'och blir träffad ibland, men inte jämt')
    const n = prova('barnet som springer ända fram', 'lugn', { ...barn, slarv: 0.1, tatt: true }, 14); ok(n.v >= 0.5 && n.p > 8, 'den som springer ända fram träffar också')
    for (const svarighet of ['lugn', 'lagom']) ok(prova('barnet som stannar hemma', svarighet, { ...barn, hemma: true }, 8).tjuv >= 0.5, 'de blå försöker ta flaggan också när den som spelar stannar hemma')
    prova('barnet', 'lagom', barn, 6); prova('den vana', 'lugn', van, 4)
    const a = prova('den vana', 'lagom', van, 8), b = prova('den vana', 'vild', van, 10)
    ok(a.v >= 0.5, 'en van spelare vinner oftast på lagom'); ok(b.v > 0.1 && b.v < 0.9, 'och får kämpa på vild')
  },
  /** Den högsta poäng en människa kan få. Servern säger nej till allt över den. */
  grans() {
    const tid = MATCHTID + FORLANGNING, R = REGLER
    // En boll i taget: huka (0,12 s), krama, resa sig (0,14 s) och släppa. De sex första har man med sig. Hinner man inte mer än så med allt man har blir det en träff per varv
    const varv = R.krama + 0.12 + 0.14, traffar = MEST_BOLLAR + Math.ceil(tid / varv)
    // En flagga: från motståndarnas stång till det egna fortets mitt, och tillbaka
    const f = faltet('jul'), v = hyp(f.baser[1].flagga[0] - f.baser[0].x, f.baser[1].flagga[1] - f.baser[0].z) - R.flaggnara - R.hemma, tur = v / (R.gang * R.medFlagga) + v / R.gang, flaggor = Math.ceil(tid / tur) * 5
    const grans = Math.ceil(Math.max(traffar, flaggor + MEST_BOLLAR) / 5) * 5
    console.log(`  bara träffar: högst ${traffar} (en boll var ${r2(varv)} s i ${tid} s). Bara flaggor: högst ${flaggor} (en tur tar ${r1(tur)} s)`)
    ok(flaggor / tid < 1 / varv, 'träffar ger mer i sekunden än flaggor, så ingen blandning går högre')
    ok(grans === MEST_POANG, `högst ${grans} poäng för en spelare i en match${grans === MEST_POANG ? '' : `, men MEST_POANG säger ${MEST_POANG}: ändra det här och KRIG.hogst i server/regler.mjs`}. En match tar minst ${MATCHTID} s`)
  }
}
const valda = Object.entries(PROV).filter(([n]) => !arg.length || arg.some((a) => n.includes(a)))
const t0 = Date.now()
for (const [n, f] of valda) { console.log(`\n${n}`); try { f() } catch (e) { ok(false, `kraschade: ${e.stack}`) } }
console.log(`\n${fel ? `${fel} FEL` : 'allt grönt'} på ${r1((Date.now() - t0) / 1000)} s`)
await server.close()
process.exit(fel ? 1 : 0)
