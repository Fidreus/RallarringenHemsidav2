// Provar gokartspelets regler utan webbläsare: laddar dem genom Vite och kör banan fram och tillbaka.
//   node verktyg/spelprov.mjs                    alla prov
//   node verktyg/spelprov.mjs varvtid sladd      bara proven med de orden i namnet
//   node verktyg/spelprov.mjs --karta ut.json    skriver banan och en förares spår till en fil för verktyg/spelbana.py. --fri = öppna gatan, --jul = vinter
// Nytt prov: lägg till en rad i PROV längst ner. `ok(villkor, text)` räknar felen.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..'), arg = process.argv.slice(2)
const flagga = (n) => { const i = arg.indexOf(n); return i < 0 ? null : arg.splice(i, 1)[0] }, medVarde = (n) => { const i = arg.indexOf(n); return i < 0 ? null : arg.splice(i, 2)[1] }
const server = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [], entries: [] }, cacheDir: resolve(rot, 'node_modules/.vite-spelprov') })
const las = (f) => server.ssrLoadModule(`/src/spel/gokart/${f}.ts`)
const { STEG, FORARE, KARTMATT, TOPPFART } = await las('typer'), Fy = await las('fysik'), Ba = await las('bana'), { slump } = await server.ssrLoadModule('/src/varld/slump.ts'), { former, ruta, tillVarlden } = await server.ssrLoadModule('/src/varld/gata/husB/form.ts'), husB = former()
const { skapaFysik, nyKart, vinkel, ratt } = Fy

const [karta0, gata0] = ['karta', 'gata'].map((f) => JSON.parse(readFileSync(resolve(rot, `data/${f}.json`), 'utf8')))
export const bana = (arstid = 'dag', lage = 'lopp') => Ba.skapaBana(arstid, lage)

// --- Förare för proven -----------------------------------------------------------------------------------
const styrning = (o = {}) => ({ styr: 0, gas: 0, broms: 0, sladd: false, sak: false, bakat: false, tillbaka: false, ...o })
/** Följer bästa spåret genom att sikta en bit framför sig. `sladd` = sladdar i kurvor, `tangent` = bara fullt utslag eller inget, som på tangentbord. */
export function foljare(b, { broms = false, sladd = false, fram = 0.36, tangent = false, arstid = 'dag' } = {}) {
  let hall = 0
  return (k) => {
    const n = b.punkter.length, ds = b.langd / n, om = (m) => b.punkter[Math.floor(((k.s + m) % b.langd) / ds) % n]
    const L = 2.4 + fram * Math.max(0, k.fart), q = om(L), p = b.punkt(k.s + L, q.spar), dx = p.x - k.x, dz = p.z - k.z, d = Math.hypot(dx, dz) || 1
    // I en sladd går karten snett: sikta med farten, inte med nosen
    const kurs = k.sladd ? Math.atan2(-k.vx, -k.vz) : k.rikt, fel = vinkel(Math.atan2(-dx, -dz) - kurs), gir = (-2 * Math.sin(fel) / d) * Math.max(3, k.fart)
    let styr = ratt(k, gir * 1.05, arstid)
    if (tangent) styr = Math.abs(styr) < 0.25 ? 0 : Math.sign(styr)
    const ut = styrning({ styr, gas: 1 })
    if (broms && !k.sladd && k.fart > om(4).fart + 0.8) { ut.gas = 0; if (k.fart > om(4).fart + 2) ut.broms = 1 }
    if (sladd) {
      // In i kurvan i god tid, ut när den rätar ut sig
      let krok = 0, kvar = 0
      for (let m = 0; m < 14; m += 2) { krok += om(k.fart * 0.25 + m).krok / 7; kvar += om(m * 0.6).krok / 7 }
      if (!hall && Math.abs(krok) > 0.05 && k.fart > 7.5) hall = -Math.sign(krok)
      else if (hall && Math.abs(kvar) < 0.045 && k.sladdtid > 0.3) hall = 0
      if (hall) { ut.sladd = true; ut.broms = 0; ut.gas = 1; if (!k.sladd) ut.styr = hall }
    }
    return ut
  }
}
/** Kör en ensam kart och ger varvtider, spår och händelser. */
export function kor(b, forare, { arstid = 'dag', vem = 'rav', varv = 3, tid = 200, hjalpratt = false, start } = {}) {
  const f = skapaFysik(b, { arstid, hjalpratt }), k = nyKart(0, vem, true, start ?? b.start[0]), h = [], spar = [], tider = [], traffar = []
  let fore = 0, sen = 0, varvnr = -1, topp = 0
  for (let i = 0; i < tid / STEG && tider.length < varv; i++) {
    f.steg([k], { 0: forare(k, i * STEG) }, h)
    if (i > 0 && fore > b.langd * 0.75 && k.s < b.langd * 0.25) { varvnr++; if (varvnr > 0) tider.push(i * STEG - sen); sen = i * STEG }
    fore = k.s; topp = Math.max(topp, k.fart)
    if (i % 6 === 0) spar.push([k.x, k.z, k.fart, k.s, k.y])
    for (const e of h) if (e.typ === 'krock' || e.typ === 'turbo' || e.typ === 'gnista') traffar.push({ ...e, t: i * STEG, s: k.s })
    h.length = 0
  }
  return { tider, spar, traffar, topp, kart: k }
}
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100

// --- Karta -------------------------------------------------------------------------------------------------
const karta = medVarde('--karta'), fri = flagga('--fri'), jul = flagga('--jul')
if (karta) {
  const b = bana(jul ? 'jul' : 'dag', fri ? 'fri' : 'lopp'), nx = 510, nz = 480, ruta = 0.5, x0 = -135, z0 = -145, slag = ['gras', 'asfalt', 'sten', 'grus', 'rabatt']
  let rutor = ''
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) rutor += slag.indexOf(b.underlag(x0 + (i + 0.5) * ruta, z0 + (j + 0.5) * ruta))
  const arstid = jul ? 'jul' : 'dag', a = kor(b, foljare(b, { arstid }), { varv: 1, arstid }), s = kor(b, foljare(b, { sladd: true, arstid }), { varv: 1, arstid })
  mkdirSync(dirname(resolve(karta)), { recursive: true })
  writeFileSync(karta, JSON.stringify({ bana: b, mark: { nx, nz, ruta, x0, z0, slag, rutor }, spar: fri ? [] : [{ farg: '#2040ff', punkter: a.spar }, { farg: '#ff20e0', punkter: s.spar }] }))
  console.log(`${karta}: ${r1(b.langd)} m, ${b.vaggar.length} väggar, ${b.stolpar.length} stolpar, varvtid ${a.tider.map(r2)} / med sladd ${s.tider.map(r2)}`)
  await server.close()
  process.exit(0)
}

// --- Prov ----------------------------------------------------------------------------------------------------
let fel = 0
const ok = (villkor, text) => { if (!villkor) fel++; console.log(`  ${villkor ? 'ok  ' : 'FEL '} ${text}`) }
const PROV = {
  /** Banan hänger ihop, allt ligger där en kart når det och inget står i vägen. */
  bana() {
    for (const [arstid, lage] of [['dag', 'lopp'], ['jul', 'lopp'], ['dag', 'fri']]) {
      const t = process.cpuUsage(), b = bana(arstid, lage), ms = process.cpuUsage(t).user / 1000, P = b.punkter, n = P.length
      console.log(`  ${arstid} ${lage}: ${r1(b.langd)} m, ${b.vaggar.length} väggar, ${b.stolpar.length} stolpar, ${b.losa.length} lösa, byggd på ${r1(ms)} ms`)
      ok(b.langd > 290 && b.langd < 340, 'cirka 310 m')
      const yta = P.reduce((s, p, i) => s + p.x * P[(i + 1) % n].z - P[(i + 1) % n].x * p.z, 0)
      ok(yta > 0, 'medurs sett uppifrån')
      ok(P.every((p, i) => { const q = P[(i + 1) % n]; return Math.abs(Math.hypot(q.x - p.x, q.z - p.z) - 2) < 0.15 }), 'två meter mellan punkterna')
      ok(P.every((p) => p.vanster + p.hoger > 1.9 && ['asfalt', 'sten'].includes(b.underlag(p.x, p.z))), `minst 1,9 m fri körbana (smalast ${P.map((p) => [r1(p.vanster + p.hoger), Math.round(p.s)]).sort((a, c) => a[0] - c[0]).slice(0, 4).map(([a, c]) => `${a} vid ${c}`).join(', ')})`)
      ok(P.every((p) => p.spar > -p.vanster - 0.01 && p.spar < p.hoger + 0.01 && p.fart > 6), `bästa spåret inom kanterna, farten ${r1(Math.min(...P.map((p) => p.fart)))}-${r1(Math.max(...P.map((p) => p.fart)))} m/s`)
      const fri = (x, z, r) => { const q = b.nara(x, z, r); return q.vaggar.every((w) => avstand(x, z, w) > r + (w.tjock ?? Fy.TJOCK[w.slag])) && q.stolpar.every((s) => Math.hypot(s.x - x, s.z - z) > r + s.r) }
      ok(b.start.every((s) => fri(s.x, s.z, 0.9)), 'startrutorna är fria')
      const hart = (x, z) => ['asfalt', 'sten'].includes(b.underlag(x, z))
      ok(b.paket.every((s) => fri(s.x, s.z, 0.5) && hart(s.x, s.z)), 'paketen är fria')
      ok(b.turbo.every((s) => fri(s.x, s.z, 0.8) && hart(s.x, s.z)), 'turboplattorna är fria')
      ok(b.losa.filter((l) => l.slag === 'sopkarl').length === 3, 'alla tre sopkärlen står ute')
      for (const l of b.losa) if (!fri(l.x, l.z, 0.05)) ok(false, `${l.slag} ${r1(l.x)}, ${r1(l.z)} sitter i en vägg`)
      const instangd = b.gomda.filter(([x, z]) => !fri(x, z, 0.62))
      ok(b.gomda.length === 10 && !instangd.length, `tio gömda bullar går att nå ${instangd.map((g) => g.map(r1))}`)
      // Fyll från mållinjen: når fyllningen långt från vägen finns det ett hål i staket, häck eller band. Sidogatorna räknas bara i loppet
      const lackor = nabart(b).rutor.filter(([x, z]) => lage === 'fri' ? x < -102 || x > 111 || z > 96 || z < -141 : Math.abs(b.narmast(x, z).sida) > 8.2 && z < 4)
      ok(!lackor.length, `banan är tät ${lackor.slice(0, 5).map((g) => g.map(r1)).join('  ')}`)
      const N = b.narmast(P[40].x + 1, P[40].z), p = b.punkt(N.s, N.sida)
      ok(Math.hypot(p.x - P[40].x - 1, p.z - P[40].z) < 0.05, 'narmast och punkt är varandras omvändning')
    }
  },
  /** Det som syns i världen ska gå att krocka med, och det man krockar med ska synas. Banans egna halmbalar och band ritar spelet. */
  async varlden() {
    const { EGNA, GEMENSAMT, TOMTER, iVarlden } = await server.ssrLoadModule('/src/varld/gata/data.ts'), { HINDER } = await server.ssrLoadModule('/src/varld/gata/prylar/hinder.ts'), { PLATSER } = await server.ssrLoadModule('/src/varld/gata/jul/platser.ts'), { GRANNBILAR } = await server.ssrLoadModule('/src/varld/bilar/platser.ts'), { BILMATT } = await server.ssrLoadModule('/src/varld/bilar/matt.ts')
    const klot = (vad, x, z, r) => ({ vad, x, z, d: (a, b) => Math.hypot(a - x, b - z) - r }), lada = (vad, x, z, v, l, b) => { const c = Math.cos(v), s = Math.sin(v); return { vad, x, z, d: (a, e) => { const u = Math.abs((a - x) * c + (e - z) * s) - l / 2, w = Math.abs((e - z) * c - (a - x) * s) - b / 2; return Math.hypot(Math.max(0, u), Math.max(0, w)) + Math.min(0, Math.max(u, w)) } } }
    const hack = (h) => h.linje.slice(1).map(([x, z], i) => { const [a, b] = h.linje[i]; return lada('häck', (a + x) / 2, (b + z) / 2, Math.atan2(z - b, x - a), Math.hypot(x - a, z - b), Math.max(0.55, h.bredd ?? 1.2)) })
    const stolpar = [...gata0.husA.flatMap((h) => (EGNA.has(h.nr) ? [] : (h.entre?.stolpar ?? []).map(([X, Z]) => iVarlden(h.plats, X, Z)))), ...husB.flatMap((f) => f.fack.flatMap((o) => o.stolpar.map((p) => tillVarlden(f.ram, p))))]
    for (const [arstid, lage] of [['dag', 'lopp'], ['jul', 'lopp'], ['dag', 'fri'], ['jul', 'fri']]) {
      const b = bana(arstid, lage), ting = [...HINDER.filter((h) => h.h >= 0.16).map((h) => (h.form === 'cirkel' ? klot(h.slag, h.x, h.z, h.r) : lada(h.slag, h.x, h.z, h.v, h.l, h.b))), ...stolpar.map(([x, z]) => klot('stolpe', x, z, 0.1)), ...GRANNBILAR.map((q) => lada('bil', q.x, q.z, Math.atan2(Math.cos(q.yaw), Math.sin(q.yaw)), BILMATT[q.modell].langd, BILMATT[q.modell].bredd))]
      for (const t of [...TOMTER, { ...GEMENSAMT, nr: 0, buskar: [] }]) {
        for (const q of t.trad) ting.push(klot('träd', q.x, q.z, q.slag === 'tuja' ? q.kronradie : 0.15))
        if (!EGNA.has(t.nr)) { ting.push(...t.hackar.flatMap(hack)); for (const q of t.buskar) if (q.hojd > 0.5 && !t.trad.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 0.8)) ting.push(klot('buske', q.x, q.z, q.art === 'tall' ? 0.2 : q.radie)) }
      }
      if (arstid === 'jul') for (const [nr, slag, x, z, matt] of PLATSER) if (slag !== 'marschall') ting.push(klot(slag, x, z, slag === 'gran' ? (nr ? matt * 0.3 : 2.1) : 0.4))
      // Karten är en halv meter bred åt varje håll från sin mittpunkt. Några decimeter in i ett yvigt bladverk är som det ska
      const { rutor } = nabart(b), igenom = ting.filter((t) => rutor.some(([x, z]) => Math.hypot(x - t.x, z - t.z) < 60 && t.d(x, z) < (/träd|buske|häck/.test(t.vad) ? 0.1 : 0.3)))
      ok(!igenom.length, `${arstid} ${lage}: inget av ${ting.length} föremål går att köra igenom ${igenom.map((t) => `${t.vad} ${r1(t.x)}, ${r1(t.z)}`).join('  ')}`)
      const naer = ([x, z], m) => ting.some((t) => t.d(x, z) < m), i66 = (x, z) => { const { x: x0, z: z0, rotY } = Ba.RAM66, X = (x - x0) * Math.cos(rotY) - (z - z0) * Math.sin(rotY), Z = (x - x0) * Math.sin(rotY) + (z - z0) * Math.cos(rotY); return X > -30 && X < 32 && Z > -45 && Z < 22 }
      const osynliga = [...b.stolpar.filter((s) => s.slag !== 'skylt').map((s) => [s.slag, [s.x, s.z]]), ...b.vaggar.filter((w) => !/hus|halm|grans/.test(w.slag)).flatMap((w) => [0.1, 0.5, 0.9].map((t) => [w.slag, [w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t]]))].filter(([, p]) => !i66(...p) && !naer(p, 0.05))
      ok(!osynliga.length, `${arstid} ${lage}: allt man krockar med syns ${osynliga.map(([s, p]) => `${s} ${p.map(r1)}`).join('  ')}`)
    }
  },
  /** Samma mått som världen ritar. */
  async matt() {
    const text = readFileSync(resolve(rot, 'src/varld/plats.ts'), 'utf8'), h = /HUS66 = \{ x: ([-\d.]+), z: ([-\d.]+), rotY: ([\d.]+)/.exec(text)
    ok(h && Ba.RAM66.x === +h[1] && Ba.RAM66.z === +h[2] && Ba.RAM66.rotY === +h[3], 'husramen är samma som i plats.ts')
  },
  /** Full gas och bästa spåret ska räcka för ett hyggligt varv. */
  varvtid() {
    const b = bana()
    const rad = (namn, f, val) => { const r = kor(b, f, { varv: 3, ...val }), n = r.traffar.filter((e) => e.typ === 'krock' && e.mot !== 'losdel'); console.log(`  ${namn}: ${r.tider.map(r2).join('  ')}  topp ${r1(r.topp)}  krockar ${n.map((e) => `${Math.round(e.s)}m ${e.slag} ${r1(e.styrka)}`).join(', ') || '-'}`); return r }
    const a = rad('full gas            ', foljare(b)), l = rad('lyfter och bromsar  ', foljare(b, { broms: true })), s = rad('sladdar             ', foljare(b, { sladd: true }))
    rad('tangentbord         ', foljare(b, { tangent: true })); const h = rad('bara gas, hjälpratt ', () => styrning({ gas: 1 }), { hjalpratt: true })
    for (const vem of Object.keys(FORARE)) rad(`sladdar, ${vem.padEnd(11)}`, foljare(b, { sladd: true }), { vem })
    const bj = bana('jul'), v = rad('vinter, full gas    ', foljare(bj, { arstid: 'jul' }), { arstid: 'jul' }); rad('vinter, sladdar     ', foljare(bj, { sladd: true, arstid: 'jul' }), { arstid: 'jul' })
    const m = (r) => Math.min(...r.tider)
    ok(m(a) > 23 && m(a) < 34, `full gas ${r2(m(a))} s`)
    ok(m(s) < m(l) - 0.4 && m(s) < m(a) - 0.4, `sladd lönar sig: ${r2(m(a))} -> ${r2(m(s))} s`)
    ok(h.tider.length === 3, 'hjälpratten tar sig runt med bara gasen')
    ok(v.tider.length === 3 && m(v) > m(a) && m(v) < 38, `vinter ${r2(m(v))} s`)
  },
  /** Känslan i siffror: gas, broms, svängradier, sladd, hopp. Skrivs ut så att man ser vad en ändring gör. */
  kansla() {
    const plan = tomBana(), steg = (k, f, st, n, h = []) => { for (let i = 0; i < n; i++) f.steg([k], { 0: st }, h); return h }
    const ny = (fart = 0, arstid = 'dag') => { const f = skapaFysik(plan, { arstid }), k = nyKart(0, 'rav', true, { x: 0, z: 0, rikt: 0 }); f.steg([k], {}, []); k.vz = -fart; return [k, f] }
    let [k, f] = ny(), t = 0, t9 = 0
    for (; t < 6; t += STEG) { f.steg([k], { 0: styrning({ gas: 1 }) }, []); if (!t9 && k.fart > 0.9 * TOPPFART) t9 = t }
    console.log(`  0-90 % på ${r2(t9)} s, toppfart ${r1(k.fart)}`)
    let z = k.z, i = 0
    while (k.fart > 0.2 && i++ < 1000) f.steg([k], { 0: styrning({ broms: 1 }) }, [])
    console.log(`  stannar på ${r1(z - k.z)} m, ${r2(i * STEG)} s`)
    const cirkel = (arstid, o) => { const [k, f] = ny(12, arstid); steg(k, f, styrning({ gas: 1, ...o }), 480); let v = 0, w = 0, snitt = 0, x = 0; for (let i = 0; i < 240; i++) { const a = Math.atan2(k.vx, k.vz); f.steg([k], { 0: styrning({ gas: 1, ...o }) }, []); w += Math.abs(vinkel(Math.atan2(k.vx, k.vz) - a)); v += Math.hypot(k.vx, k.vz) * STEG; snitt += k.fart / 240; x += Math.abs(vinkel(Math.atan2(-k.vx, -k.vz) - k.rikt)) / 240 } return `R ${r1(v / w)} m i ${r1(snitt)} m/s, ${Math.round((x * 180) / Math.PI)} grader snett` }
    for (const a of ['dag', 'jul']) { console.log(`  ${a}: fullt rattutslag  ${cirkel(a, { styr: 1 })}`); console.log(`  ${a}: sladd in i kurvan ${cirkel(a, { styr: 1, sladd: true })}`) }
    // Sladd rakt fram och utåt: starta med ratten åt höger, släpp eller vänd sedan
    for (const [namn, styr] of [['ratten rakt', 0], ['ratten ut  ', -1]]) { const [k, f] = ny(13); steg(k, f, styrning({ gas: 1, styr: 1, sladd: true }), 60); steg(k, f, styrning({ gas: 1, styr, sladd: true }), 60); const a = Math.atan2(k.vx, k.vz), h = steg(k, f, styrning({ gas: 1, styr, sladd: true }), 60); console.log(`  dag: sladd, ${namn}  R ${r1((k.fart * 0.5) / Math.abs(vinkel(Math.atan2(k.vx, k.vz) - a)))} m`); ok(k.sladd === 1, 'sladden håller i sig') }
    ;[k, f] = ny(13)
    const h = steg(k, f, styrning({ gas: 1, styr: 0.5, sladd: true }), 240)
    ok(h.some((e) => e.typ === 'hopp') && h.some((e) => e.typ === 'sladdstart'), 'knapp och ratt ger skutt och sladd')
    ok(h.filter((e) => e.typ === 'gnista').length === 2, 'två nivåer gnistor på två sekunder')
    const fore = k.fart; steg(k, f, styrning({ gas: 1 }), 60, h)
    ok(h.some((e) => e.typ === 'turbo') && k.fart > fore + 2, `turbo när man släpper: ${r1(fore)} -> ${r1(k.fart)} m/s`)
    ;[k, f] = ny(13); f.snurra(k, 1.1); const r0 = k.rikt; steg(k, f, styrning({ gas: 1 }), 133)
    ok(k.snurr === 0 && Math.abs(vinkel(k.rikt - r0)) < 0.05 && k.fart > 0.5, `snurr: ett helt varv, ${r1(k.fart)} m/s kvar`)
  },
  /** Hoppet över triangeln: bara den som har turbo kommer över balarna. */
  ramp() {
    const b = bana(), r = b.ramper[0], c = Math.cos(r.rikt), s = Math.sin(r.rikt)
    const hoppa = (fart, turbo) => {
      const f = skapaFysik(b, { arstid: 'dag' }), k = nyKart(0, 'rav', true, { x: r.x + s * 3.2, z: r.z + c * 3.2, rikt: r.rikt }), h = []
      f.steg([k], {}, []); k.vx = -s * fart; k.vz = -c * fart
      if (turbo) f.turbo(k, turbo, h)
      let hogst = 0, x0 = null, langd = 0
      for (let i = 0; i < 300; i++) { f.steg([k], { 0: styrning({ gas: 1 }) }, h); if (k.luft && x0 === null) x0 = [k.x, k.z]; hogst = Math.max(hogst, k.y); if (x0 && !k.luft && !langd) langd = Math.hypot(k.x - x0[0], k.z - x0[1]) }
      const volt = h.some((e) => e.typ === 'krock' && e.slag === 'halm'), over = k.x < -41
      console.log(`  ${fart} m/s${turbo ? ` + turbo ${turbo} s` : ''}: ${r1(langd)} m långt, ${r1(hogst)} m högt, ${volt ? 'slår i balarna' : 'går fritt'}, slutar vid ${r1(k.x)}, ${r1(k.z)}`)
      return [over, volt]
    }
    const [a, b1, c1] = [hoppa(8), hoppa(9.5), hoppa(11)], [d, e] = [hoppa(9.5, 0.4), hoppa(9.5, 1.3)]
    ok([a, b1, c1].every(([over, volt]) => over && volt), 'utan turbo slår man i balarna och voltar över')
    ok([d, e].every(([over, volt]) => over && !volt), 'med turbo bär det fritt över')
    // Hela genvägen mot vanliga vägen: tiden från 238 m till 25 m in på nästa varv
    const sladd_ = [[-17.5, 6], [-20.8, 12], [-23.6, 15.6], [-27.6, 16.4], [-32.3, 17], [-34.9, 15.5], [-39, 13.2], [-42.6, 9], [-43.8, 3], [-44.6, -4], [-45.5, -14]]
    // Utan sladd får man bromsa och ta svängen in mot rampen vidare
    const vid_ = [[-17.6, 8.2], [-20.9, 14], [-24.2, 18], [-27.4, 19.3], [-32.3, 17], ...sladd_.slice(5)]
    const strack = (genvag, turbo, sladd, vag = sladd_, nar = 0.5) => {
      const f = skapaFysik(b, { arstid: 'dag' }), k = nyKart(0, 'rav', true, b.punkt(200)), vanlig = foljare(b, { sladd: sladd && !genvag }), h = []
      let i = 1, t0 = 0, brann = false
      for (let n = 0; n < 40 / STEG; n++) {
        let st = vanlig(k)
        if (genvag && k.s > 251 || (genvag && i > 1)) {
          // Nästa punkt när den är nära, eller när karten redan är förbi den
          while (i < vag.length - 1 && (Math.hypot(vag[i][0] - k.x, vag[i][1] - k.z) < 2.6 || (i > 5 && vag[i][1] > k.z))) i++
          const dx = vag[i][0] - k.x, dz = vag[i][1] - k.z, d = Math.hypot(dx, dz), kurs = k.sladd ? Math.atan2(-k.vx, -k.vz) : k.rikt, fel = vinkel(Math.atan2(-dx, -dz) - kurs)
          st = styrning({ gas: 1, styr: ratt(k, (-2 * Math.sin(fel) / d) * Math.max(3, k.fart) * 1.1, 'dag') })
          if (sladd ? i === 2 && k.fart > 11.5 : i <= 4 && k.fart > (i < 3 ? 9.5 : 8)) { st.gas = 0; st.broms = 0.6 }
          if (sladd && i >= 2 && i <= 4) { st.sladd = true; if (!k.sladd) st.styr = 1 }
          if (turbo && !brann && i >= 4 && Math.abs(vinkel(k.rikt - r.rikt)) < nar) { f.turbo(k, turbo, h); brann = true }
          if (i === vag.length - 1) i = vag.length
          if (i >= vag.length) { st = vanlig(k); i = vag.length; genvag = false }
        }
        f.steg([k], { 0: st }, h)
        if (!t0 && k.s > 238) t0 = n
        if (t0 && k.s > 25 && k.s < 60 && k.x < -30) return (n - t0) * STEG
      }
      return Infinity
    }
    const [v, sl, g0, g1, g2] = [strack(false), strack(false, 0, true), strack(true, 0, false, vid_), Math.min(...[0.2, 0.35, 0.5, 0.7].map((nar) => strack(true, 1.3, false, vid_, nar))), strack(true, 0, true)] // bullen provas i fyra lägen, den bästa räknas
    console.log(`  238 m -> 25 m: vägen ${r2(v)} s, vägen med sladd ${r2(sl)} s, genvägen utan turbo ${r2(g0)} s, med bulle ${r2(g1)} s, med sladdturbo ${r2(g2)} s`)
    ok(g1 < v - 0.3 && Math.min(g1, g2) < sl, 'genvägen lönar sig med turbo, även mot den som sladdar vägen runt')
    ok(g0 > v + 0.3, 'och kostar utan')
  }
}
Object.assign(PROV, {
  /** Sex kartar kör på måfå i tio minuter: inga NaN, ingen genom väggar, samma frö ger samma lopp. */
  slumpkorning() {
    for (const [arstid, lage] of [['dag', 'lopp'], ['jul', 'fri']]) {
      const b = bana(arstid, lage), hus = husen()
      const kora = (fro, sek, kolla) => {
        const r = slump(fro), f = skapaFysik(b, { arstid }), karts = Object.keys(FORARE).map((v, i) => nyKart(i, v, true, b.start[i])), st = karts.map(() => styrning()), nasta = karts.map(() => 0), h = [], antal = {}
        const var_ = new Set()
        let ute_ = null, topp = 0, trasig = 0, ute = 0, ihus = 0, igenom = 0, spar = 0
        const fx = karts.map((k) => k.x), fz = karts.map((k) => k.z)
        for (let n = 0; n < sek / STEG; n++) {
          for (const k of karts) {
            if (n >= nasta[k.id]) { nasta[k.id] = n + (0.15 + r() * 1.3) / STEG; const u = r(); Object.assign(st[k.id], { styr: r() < 0.5 ? Math.round(r() * 2 - 1) : r() * 2 - 1, gas: u < 0.86 ? 1 : 0, broms: u > 0.9 ? 1 : 0, sladd: r() < 0.35 }) }
            const u = r(); if (u < 0.0004) f.snurra(k, 1.1); else if (u < 0.001) f.turbo(k, 1.3, h); else if (u < 0.0012) k.fika = 2
          }
          f.steg(karts, st, h)
          for (const k of karts) {
            spar = (Math.imul(spar, 31) + Math.round(k.x * 1e4) + Math.round(k.z * 1e4)) | 0
            if (!kolla) continue
            topp = Math.max(topp, Math.hypot(k.vx, k.vz))
            if (![k.x, k.y, k.z, k.rikt, k.vx, k.vy, k.vz, k.fart, k.nick, k.krang, k.s, k.sida, k.hjul].every(Number.isFinite)) trasig++
            if (n % 20 === 0 && (lage === 'fri' ? k.x < -103 || k.x > 112 || k.z > 97 || k.z < -142 : k.z < 4 && Math.abs(k.sida) > 9)) { ute++; ute_ ??= `${r1(k.x)},${r1(k.z)}` }
            for (const w of b.nara(k.x, k.z, 1).vaggar) if (korsar(fx[k.id], fz[k.id], k.x, k.z, w) && !(Fy.LAG[w.slag] && k.y > 0.2)) igenom++
            if (n % 20 === 0) { const j = hus.find((h) => inne(k.x, k.z, h.p, h.marg)); if (j) { ihus++; var_.add(`nr ${j.nr} vid ${Math.round(k.x)},${Math.round(k.z)}`) } }
            fx[k.id] = k.x; fz[k.id] = k.z
          }
          if (kolla) for (const e of h) antal[e.typ] = (antal[e.typ] ?? 0) + 1
          h.length = 0
        }
        return { topp, trasig, ute, ute_, ihus, igenom, spar, antal, var_, losa: f.losa }
      }
      const a = kora(7, 600, true)
      console.log(`  ${arstid} ${lage}: topp ${r1(a.topp)} m/s, ${Object.entries(a.antal).map(([k, v]) => `${k} ${v}`).join(', ')}`)
      ok(!a.trasig, `inga NaN (${a.trasig})`); ok(!a.ihus && !a.igenom, `ingen i ett hus (${a.ihus}${[...a.var_].slice(0, 6).map((v) => ' ' + v)}) eller genom en vägg (${a.igenom})`); ok(!a.ute, `ingen utanför banan (${a.ute}${a.ute_ ? ' först vid ' + a.ute_ : ''})`); ok(a.topp < 24, 'rimliga farter')
      ok(a.losa.every((l) => [l.x, l.y, l.z, l.rx, l.ry, l.rz].every(Number.isFinite)), 'lösa saker är hela')
      const t = performance.now(), c = kora(3, 60), ms = performance.now() - t, d = kora(3, 60), e = kora(4, 60)
      ok(c.spar === d.spar && c.spar !== e.spar, 'samma indata ger exakt samma resultat')
      ok(ms / (60 / STEG) < 0.2, `${r1((ms / (60 / STEG)) * 1000)} mikrosekunder per steg med sex kartar`)
    }
  },
  /** Knuffar efter tyngd, vindsug, och lösa saker som flyger och kommer tillbaka. */
  narkamp() {
    const plan = tomBana(), sida = (a, b) => {
      const f = skapaFysik(plan, { arstid: 'dag' }), k = [nyKart(0, a, true, { x: 0, z: 0, rikt: 0 }), nyKart(1, b, true, { x: 1.3, z: 0, rikt: 0 })], h = []
      f.steg(k, {}, []); k[0].vz = k[1].vz = -12; k[0].vx = 4; k[1].vx = -4
      for (let i = 0; i < 60; i++) f.steg(k, { 0: styrning({ gas: 1 }), 1: styrning({ gas: 1 }) }, h)
      return [-k[0].x, k[1].x - 1.3, h.filter((e) => e.typ === 'krock').length, Math.min(k[0].fart, k[1].fart)]
    }
    const [tung, latt, n, fart] = sida('alg', 'ekorre'), [lika1, lika2] = sida('rav', 'rav')
    console.log(`  älgen flyttas ${r2(tung)} m, ekorren ${r2(latt)} m, två lika ${r2(lika1)} och ${r2(lika2)} m, farten efteråt ${r1(fart)} m/s`)
    ok(latt > tung + 0.1 && Math.abs(lika1 - lika2) < 0.02 && n >= 2 && fart > 10, 'den lätta flyger längst och ingen tappar farten')
    {
      const f = skapaFysik(plan, { arstid: 'dag' }), k = [nyKart(0, 'rav', true, { x: 0, z: 0, rikt: 0 }), nyKart(1, 'rav', true, { x: 0.3, z: 5, rikt: 0 })], h = []
      f.steg(k, {}, []); k[0].vz = k[1].vz = -13
      let t = 0
      while (t < 3 && !h.some((e) => e.typ === 'turbo')) { f.steg(k, { 0: styrning({ gas: 1 }), 1: styrning({ gas: 1 }) }, h); t += STEG }
      ok(t > 0.8 && t < 1.4 && h.at(-1).kart === 1, `vindsuget ger turbo efter ${r2(t)} s`)
    }
    {
      const b = bana(), f = skapaFysik(b, { arstid: 'dag' }), l = f.losa[0], l0 = { ...l }, h = [], k = nyKart(0, 'rav', true, { x: l.x, z: l.z + 4, rikt: 0 })
      f.steg([k], {}, []); k.vz = -10
      let bort = 0, hogt = 0
      for (let i = 0; i < 16 / STEG; i++) { if (i === 90) f.placera(k, b.start[0].x, b.start[0].z, 0); f.steg([k], {}, h); bort = Math.max(bort, Math.hypot(l.x - l0.x, l.z - l0.z)); hogt = Math.max(hogt, l.y) }
      ok(h.some((e) => e.mot === 'losdel') && bort > 2 && l.x === l0.x && l.z === l0.z && l.hel, `konen flyger ${r1(bort)} m bort och ${r1(hogt - l0.y)} m upp, och står på sin plats igen`)
    }
  },
  /** Sex förare av olika slag tre varv tillsammans. Alla ska komma runt, trängseln till trots. */
  falt() {
    for (const arstid of ['dag', 'jul']) {
      const b = bana(arstid), f = skapaFysik(b, { arstid }), karts = Object.keys(FORARE).map((v, i) => nyKart(i, v, i === 0, b.start[i])), h = [], fore = karts.map(() => 0), varv = karts.map(() => -1), mal = karts.map(() => null), st = [], antal = {}
      const forare = karts.map((_, i) => foljare(b, { arstid, sladd: i % 2 === 0, broms: i % 3 === 0, fram: 0.3 + i * 0.03 }))
      for (let n = 0; n < 130 / STEG && mal.includes(null); n++) {
        karts.forEach((k, i) => { st[i] = forare[i](k) })
        f.steg(karts, st, h)
        for (const e of h) { const t = e.typ === 'krock' ? `krock ${e.mot}` : e.typ; antal[t] = (antal[t] ?? 0) + 1 }
        h.length = 0
        karts.forEach((k, i) => { if (fore[i] > b.langd * 0.75 && k.s < b.langd * 0.25 && ++varv[i] === 3) mal[i] = n * STEG; fore[i] = k.s })
      }
      console.log(`  ${arstid}: i mål ${mal.map((m, i) => `${karts[i].forare} ${m === null ? `ute vid ${r1(karts[i].x)}, ${r1(karts[i].z)}` : r1(m)}`).join(', ')}   ${Object.entries(antal).map(([k, v]) => `${k} ${v}`).join(', ')}`)
      ok(!mal.includes(null), 'alla sex går i mål utan hjälp')
    }
  },
  /** Den lilla rampen på västra skänkeln: sladdknappen i luften ger en liten turbo vid landningen, och även i full turbo landar man på banan. */
  gupp() {
    const b = bana(), r = b.ramper[1], hopp = (fart, trick, turbo) => {
      const f = skapaFysik(b, { arstid: 'dag' }), k = nyKart(0, 'rav', true, { x: r.x + Math.sin(r.rikt) * 4, z: r.z + Math.cos(r.rikt) * 4, rikt: r.rikt }), h = []
      f.steg([k], {}, []); k.vx = -Math.sin(r.rikt) * fart; k.vz = -Math.cos(r.rikt) * fart
      if (turbo) f.turbo(k, turbo)
      let luft = 0
      while (luft < 1 && !h.some((e) => e.typ === 'landning')) { f.steg([k], { 0: styrning({ gas: 1, sladd: trick && k.luft && luft > 0.1 }) }, h); if (k.luft) luft += STEG }
      return { luft, s: k.s, sida: k.sida, turbo: h.some((e) => e.typ === 'turbo') || k.turbo > (turbo ?? 0) }
    }
    const a = hopp(13, false), t = hopp(13, true), m = hopp(17, true, 1.3)
    console.log(`  13 m/s: ${r2(a.luft)} s i luften, landar vid ${r1(a.s)} m. I full turbo ${r2(m.luft)} s och ${r1(m.s)} m, ${r1(m.sida)} m åt sidan`)
    ok(a.luft > 0.25 && a.luft < 0.8 && !a.turbo && t.turbo, 'trick i luften ger turbo, annars inte')
    ok(m.s < 72 && Math.abs(m.sida) < 3.5, 'landar på vägen även i full fart')
  },
  /** Hårnålen med full gas i 13 m/s: med sladd ska man komma runt fortare än utan, och ingen ska behöva bromsa helt. */
  harnal() {
    const b = bana(), runt = (o) => {
      const f = skapaFysik(b, { arstid: 'dag' }), k = nyKart(0, 'rav', true, b.punkt(265, b.punkter[132].spar)), forare = foljare(b, o), h = []
      f.steg([k], {}, []); k.vx = -Math.sin(k.rikt) * 13; k.vz = -Math.cos(k.rikt) * 13
      let t = 0, lagst = 99, small = 0
      for (; t < 10 && !(k.s > 15 && k.s < 100); t += STEG) { f.steg([k], { 0: forare(k) }, h); lagst = Math.min(lagst, Math.hypot(k.vx, k.vz)) }
      for (const e of h) if (e.typ === 'krock') small = Math.max(small, e.styrka)
      return { t, lagst, small }
    }
    const a = runt({}), s = runt({ sladd: true }), l = runt({ broms: true })
    for (const [n, r] of [['full gas', a], ['sladd   ', s], ['bromsar ', l]]) console.log(`  ${n}: ${r2(r.t)} s till 15 m efter mål, lägsta fart ${r1(r.lagst)} m/s, hårdaste smällen ${r1(r.small)}`)
    ok(s.t < a.t - 0.3 && s.t < l.t - 0.3 && s.lagst > 7, 'sladden vinner och farten hålls över halva toppfarten')
    ok(s.small < 0.5, 'och utan hård smäll')
  },
  /**
   * Från en slumpad plats och riktning, mot bästa spåret. Den som kör in i något och står still backar en stund med ratten åt andra
   * hållet, längre för varje gång, som en människa gör. Då ska alla komma loss. Hur många som klarar det utan att backa skrivs ut för jämförelsens skull.
   */
  fastnar() {
    for (const [arstid, lage] of [['dag', 'lopp'], ['dag', 'fri'], ['jul', 'lopp']]) {
      const b = bana(arstid, lage), nadd = nabart(b)
      const prova = (backar) => {
        const r = slump(11), fast = []
        for (let n = 0; n < 400;) {
          const p = b.punkt(r() * b.langd, (r() - 0.5) * 14), rikt = r() * 6.28
          if (!nadd(p.x, p.z)) continue
          n++
          const f = skapaFysik(b, { arstid }), k = nyKart(0, 'rav', true, { ...p, rikt }), folj = foljare(b, { arstid }), h = []
          let still = 0, back = 0, ggr = 0, x = 0, z = 0, st
          for (let i = 0; i < 20 / STEG; i++) {
            st = folj(k)
            still = Math.abs(k.fart) < 0.7 ? still + STEG : 0
            if (backar && still > 0.7) { back = 0.9 + 0.5 * ggr++; still = 0 }
            if (back > 0) { back -= STEG; st = styrning({ broms: 1, styr: ggr % 3 ? -st.styr : st.styr }) }
            f.steg([k], { 0: st }, h); h.length = 0
            if (i === Math.round(14 / STEG)) { x = k.x; z = k.z }
          }
          if (Math.hypot(k.x - x, k.z - z) < 8) fast.push([p, rikt, k])
        }
        return fast
      }
      const utan = prova(false), med = prova(true)
      console.log(`  ${arstid} ${lage}: av 400 slumpade lägen sitter ${utan.length} fast utan att backa, ${med.length} med  ${med.slice(0, 8).map(([p, , k]) => `${r1(p.x)},${r1(p.z)} -> ${r1(k.x)},${r1(k.z)}`).join('  ')}`)
      // Föraren siktar rakt mot spåret och hittar inte ut ur fickan bakom rampen eller en trädgård med en enda öppning. Där får man vända själv, eller trycka på tillbaka
      const ficka = med.filter(([, , k]) => k.x > -41 && k.x < -20 && k.z > 5 && k.z < 27).length
      ok(med.length - ficka <= (lage === 'fri' ? 40 : 12), `den som backar kommer loss (${ficka} av dem i fickan vid rampen)`)
    }
  }
})
// --- Loppet ------------------------------------------------------------------------------------------------------
//   LOPP=300 node verktyg/spelprov.mjs svarighet     fler lopp än de vanliga, för säkrare siffror
const { skapaLopp } = await las('lopp'), { skapaForare } = await las('forare'), Sa = await las('saker')
const LOPP = Number(process.env.LOPP) || 0
const loppval = (o = {}) => ({ lage: 'lopp', forare: 'rav', svarighet: 'lagom', varv: 3, arstid: 'dag', hjalpratt: false, fro: 1, spoke: null, ...o })
/**
 * Påhittade spelare. De ser läget en stund för sent, styr med tangenter eller spak, vinglar och gör bort sig ibland.
 *   barn    håller bara gasen nere, hjälpratten på. Trycker på sakknappen när det kommer något
 *   foljer  bara gas, håller sig ungefär på vägen, ingen sladd, tar det som råkar ligga i vägen
 *   ovan    kan spela lite: siktar på paket, lyfter gasen i kurvorna, sladdar sällan
 *   van     sladdar varje kurva, rivstartar, siktar på paket och plattor
 *   duktig  som van men snabbare i fingrarna och utan misstag
 * Alla utom de två första väjer för det mesta för fläckar.
 */
const SPELARE = {
  barn: { sen: 0.3, blind: true, sak: 2.5, fel: 0 },
  foljer: { sen: 0.24, tangent: true, vingel: 0.8, sak: 2, fel: 0.05, mitt: true },
  ovan: { sen: 0.17, tangent: true, vingel: 0.45, sak: 1.2, fel: 0.03, lyfter: true, paket: true, sladd: 0.15, vajer: 0.5 },
  van: { sen: 0.12, vingel: 0.2, sak: 0.7, fel: 0.01, lyfter: true, paket: true, plattor: true, sladd: 0.95, rivstart: 0.7, vajer: 0.7 },
  duktig: { sen: 0.07, vingel: 0.08, sak: 0.4, fel: 0, lyfter: true, paket: true, plattor: true, sladd: 1, rivstart: 0.9, vajer: 0.85 }
}
function spelaren(slag, lopp, fro) {
  const S = SPELARE[slag], b = lopp.bana, k = lopp.karts[0], r = slump(fro + 99), n = b.punkter.length, L = b.langd, minne = [], sen = Math.round(S.sen / STEG), vid = (s) => b.punkter[Math.floor((((s % L) + L) % L) / (L / n)) % n], varv = (d) => ((d + 1.5 * L) % L) - L / 2
  const paket = b.paket.map((p) => b.narmast(p.x, p.z)), plattor = b.turbo.map((p) => b.narmast(p.x, p.z)), nu = styrning(), arstid = lopp.val.arstid
  let hall = 0, kurva = false, fastFel = 0, felstyr = 0, sakt = 0, sida = 0
  const f1 = r() * 6, f2 = 0.4 + r() * 0.5, start = r() < (S.rivstart ?? 0) ? -0.2 - r() * 0.8 : S.rivstart ? 0.1 : -3
  return () => {
    const t = lopp.tid
    minne.push([k.x, k.z, k.rikt, k.fart, k.s, k.vx, k.vz, k.sladd]); if (minne.length > sen) minne.shift()
    // Man ser det som var nyss, men räknar i huvudet ut ungefär var karten är nu
    const [x0, z0, rikt0, fart, s0, vx, vz, sladd] = minne[0], T = S.sen * 0.8, gir = minne.length > 8 ? vinkel(minne[8][2] - rikt0) / (8 * STEG) : 0, x = x0 + vx * T, z = z0 + vz * T, rikt = rikt0 + gir * T, s = s0 + fart * T
    Object.assign(nu, { styr: 0, gas: t > start ? 1 : 0, broms: 0, sladd: false, sak: false })
    if (k.sak && k.lottar <= 0) { if (sakt === 0) sakt = t; const bra = Math.abs(vid(k.s + 8).krok) < 0.04 || !/bull/.test(k.sak); if (t - sakt > S.sak && (bra || S.blind) && Math.floor(t * 4) % 2) nu.sak = true } else sakt = 0
    if (S.blind) return nu
    const L1 = 3 + 0.42 * Math.max(0, fart), q = vid(s + L1)
    let vill = (S.mitt ? (q.hoger - q.vanster) / 2 : q.spar) + S.vingel * Math.sin(t * f2 + f1) * 1.4
    const sikta = (lista, ledig) => { let bast = 2.6; lista.forEach((p, i) => { const d = varv(p.s - s); if (d > 2 && d < 24 && ledig(i) && Math.abs(p.sida - k.sida) < bast) { bast = Math.abs(p.sida - k.sida); vill = p.sida } }) }
    if (S.plattor) sikta(plattor, () => true)
    if (S.paket && !k.sak && k.lottar <= 0) sikta(paket, (i) => !lopp.paket[i])
    if (S.vajer) for (const f of lopp.foremal) if (f.slag === 'pol' && (f.id * 37) % 100 < S.vajer * 100 && Math.hypot(f.x - k.x, f.z - k.z) < 15) { const q = b.narmast(f.x, f.z), d = varv(q.s - s); if (d > 0 && Math.abs(vill - q.sida) < 2) vill = q.sida + 2 * (q.sida > (vid(s + d).hoger - vid(s + d).vanster) / 2 ? -1 : 1) }
    // Den som kan köra lite åker inte rakt in i den framför
    if (S.vajer) for (const o of lopp.karts) if (o !== k) { const d = varv(o.s - s); if (d > 1.2 && d < 7 && Math.abs(vill - o.sida) < 1.4) vill = o.sida + 1.7 * (o.sida > (vid(s + d).hoger - vid(s + d).vanster) / 2 ? -1 : 1) }
    sida += (vill - sida) * 0.03
    const forbi = lopp.sigge ? Fy.runtSigge(lopp.sigge, b.langd, k, s + L1, sida) : sida // alla väjer för Sigge
    const p = b.punkt(s + L1, Math.max(Math.min(forbi, q.hoger - 0.7), 0.7 - q.vanster)), dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 1, fel = vinkel(Math.atan2(-dx, -dz) - (sladd ? Math.atan2(-vx, -vz) : rikt))
    nu.styr = ratt(k, ((-2 * Math.sin(fel)) / d) * Math.max(3, fart) * 1.05, arstid)
    if (S.tangent) nu.styr = Math.abs(nu.styr) < 0.22 ? 0 : Math.sign(nu.styr)
    if (S.lyfter && !k.sladd && fart > vid(s + 5).fart * (arstid === 'jul' ? 0.87 : 1) + 0.5) nu.gas = 0
    let krok = 0, kvar = 0
    for (let m = 0; m < 14; m += 2) { krok += vid(s + fart * 0.25 + m).krok / 7; kvar += vid(s + m * 0.6).krok / 7 }
    if (Math.abs(krok) > 0.05) { if (!kurva && fart > 7.5) { kurva = true; if (r() < (S.sladd ?? 0)) hall = -Math.sign(krok) } } else if (Math.abs(kvar) < 0.045) kurva = false
    if (hall && ((Math.abs(kvar) < 0.045 && k.sladdtid > 0.3) || fart < 5)) hall = 0
    if (hall) { nu.sladd = true; nu.gas = 1; if (!k.sladd) nu.styr = hall }
    // Ibland blir det fel: tummen halkar en halv sekund
    if (fastFel > 0) { fastFel -= STEG; nu.styr = felstyr; nu.sladd = false } else if (t > 0 && r() < S.fel * STEG) { fastFel = 0.35 + r() * 0.35; felstyr = r() * 2 - 1 }
    // Kör man in i något backar man
    if (Math.abs(k.fart) < 0.7 && t > 2 && k.snurr <= 0) { if ((nu.still = (nu.still ?? 0) + STEG) > 0.8) nu.back = 0.9 } else nu.still = 0
    if (nu.back > 0) { nu.back -= STEG; nu.gas = 0; nu.broms = 1; nu.styr = -nu.styr; nu.sladd = false }
    return nu
  }
}
/** Ett helt lopp utan bild. `slag` = en av SPELARE, eller null när datorn kör även kart 0. */
function ettLopp(val, slag, kolla, extra) {
  const lopp = skapaLopp(val, bana(val.arstid, val.lage), { dator: !slag, ...extra }), spelare = slag && spelaren(slag, lopp, val.fro), in_ = {}, r = { lopp, antal: {}, saker: {}, traff: 0, jagTraff: 0, lyft: 0, jagLyft: 0, om: 0, knuff: 0, varvtider: [], steg: 0, klunga: 0, prov: 0, tata: 0, kort: 0 }
  lopp.hoppaOver()
  let forra = null
  const start = lopp.karts[0].plats
  while (lopp.fas !== 'slut' && r.steg < 500 / STEG) {
    if (spelare) in_[0] = spelare()
    lopp.steg(in_)
    r.steg++
    kolla?.(lopp, r)
    for (const h of lopp.handelser()) {
      r.antal[h.typ] = (r.antal[h.typ] ?? 0) + 1
      if (h.typ === 'krock' && h.mot === 'kart') r.knuff += 0.5
      if (h.typ === 'sigge') { const n = h.vad === 'stopp' ? 'topp' : 'pinner'; r[`sigges${n}`] = (r[`sigges${n}`] ?? 0) + 1; if (slag && !h.kart) r[`jagS${n}`] = (r[`jagS${n}`] ?? 0) + 1 }
      if (h.typ === 'anvande') r.saker[h.sak] = (r.saker[h.sak] ?? 0) + 1
      else if (h.typ === 'traff') { r.traff++; if (!h.kart) r.jagTraff++ } else if (h.typ === 'tillbaka') { r.lyft++; if (!h.kart) r.jagLyft++; (r.lyftVid ??= []).push([lopp.karts[h.kart].forare, Math.round(lopp.karts[h.kart].s)]) } else if (h.typ === 'varv') r.varvtider.push([h.kart, h.tid])
    }
    // Omkörningar och trängsel mäts tio gånger i sekunden
    if (lopp.fas === 'kor' && r.steg % 12 === 0) {
      if (lopp.tid > 8) {
        const o = lopp.karts.map((k) => k.plats)
        if (forra) for (let a = 0; a < 6; a++) for (let c = a + 1; c < 6; c++) if ((o[a] - o[c]) * (forra[a] - forra[c]) < 0) r.om++
        forra = o
        const S = lopp.karts.map((k) => k.strack).sort((a, c) => c - a)
        r.prov++
        r.tata += S[0] - S[5]
        if (S[0] - S[5] < 14) r.klunga++
      }
    }
  }
  r.plats = lopp.karts[0].plats
  r.start = start
  r.vinnare = lopp.karts[lopp.ordning[0]].forare
  r.tider = lopp.karts.map((k) => k.mal)
  return r
}
Object.assign(PROV, {
  /** Hur bra de påhittade spelarna är när de kör ensamma. En människa första gången bör ligga mellan foljer och ovan. */
  spelare() {
    for (const [slag, o] of [['barn', { hjalpratt: true }], ['foljer'], ['ovan'], ['van'], ['duktig'], ['ovan', { arstid: 'jul' }]]) {
      const tider = [], krock = []
      for (let i = 0; i < 6; i++) { const r = ettLopp(loppval({ lage: 'tid', fro: 50 + i, ...o }), slag); tider.push(...r.varvtider.slice(1).map((v) => v[1])); krock.push((r.antal.krock ?? 0) / 3) }
      console.log(`  ${slag.padEnd(7)}${o?.arstid ?? ''} varv ${r1(Math.min(...tider))}-${r1(Math.max(...tider))} s, snitt ${r1(snitt(tider))}, smällar per varv ${r1(snitt(krock))}`)
    }
  }
})
const snitt = (l) => l.reduce((a, b) => a + b, 0) / (l.length || 1)
/** Många lopp i rad, med ny slump och ny förare varje gång. */
function mangaLopp(antal, val, slag) {
  const alla = [], vem = Object.keys(FORARE)
  for (let i = 0; i < antal; i++) alla.push(ettLopp(loppval({ ...val, fro: 1000 + i * 7, forare: val.forare ?? vem[i % 6] }), slag))
  return alla
}
const PLATSER = (alla) => [1, 2, 3, 4, 5, 6].map((p) => Math.round((100 * alla.filter((r) => r.plats === p).length) / alla.length))
Object.assign(PROV, {
  /** Bara datorförare: blir det ett lopp? Spridning, omkörningar, vem som vinner, vem som fastnar, vad som används. */
  datorlopp() {
    const N = LOPP || 12, vunnit = {}, saker7 = new Set(); let totalt = 0
    for (const [svarighet, arstid] of [['lugn', 'dag'], ['lagom', 'dag'], ['vild', 'dag'], ['vild', 'jul']]) {
      const alla = mangaLopp(N, { svarighet, arstid }, null), vinster = {}, tider = {}, saker = {}, vem = Object.keys(FORARE), n = (f) => r1(snitt(alla.map(f)))
      for (const r of alla) { vinster[r.vinnare] = (vinster[r.vinnare] ?? 0) + 1; r.lopp.karts.forEach((k) => (tider[k.forare] ??= []).push(k.mal)); for (const [s, a] of Object.entries(r.saker)) saker[s] = (saker[s] ?? 0) + a / N }
      const sprid = snitt(alla.map((r) => Math.max(...r.tider) - Math.min(...r.tider))), lapp = snitt(alla.map((r) => { const t = [...r.tider].sort((a, b) => a - b); return t[1] - t[0] }))
      console.log(`  ${svarighet} ${arstid}: vinnaren ${n((r) => Math.min(...r.tider))} s, sist ${r1(sprid)} s efter, tvåan ${r1(lapp)} s efter. Per lopp: omkörningar ${n((r) => r.om)}, träffar ${n((r) => r.traff)}, lyfta ${r2(snitt(alla.map((r) => r.lyft)))}, fältet ${n((r) => r.tata / r.prov)} m långt, tätt ihop ${Math.round(100 * snitt(alla.map((r) => r.klunga / r.prov)))} % av tiden, knuffar ${n((r) => r.knuff)}`)
      console.log(`    vinster ${vem.map((f) => `${f} ${Math.round((100 * (vinster[f] ?? 0)) / N)} %`).join(', ')}   snittid ${vem.map((f) => r1(snitt(tider[f]))).join(' ')}`)
      console.log(`    saker ${Object.entries(saker).sort((a, b) => b[1] - a[1]).map(([s, a]) => `${s} ${r1(a)}`).join(', ')}   lyfta vid ${alla.flatMap((r) => r.lyftVid ?? []).slice(0, 12).map(([f, s]) => `${f} ${s}`).join(', ') || '-'}`)
      ok(alla.every((r) => r.lopp.fas === 'slut' && !r.tider.includes(null)), 'alla lopp tar slut med alla i mål')
      ok(snitt(alla.map((r) => r.om)) > 10 && sprid > 2 && sprid < 14, 'det byts platser hela tiden, och fältet hänger ihop utan att klumpa sig')
      ok(snitt(alla.map((r) => r.lyft)) < 0.35, 'nästan ingen behöver lyftas tillbaka')
      for (const f of vem) vunnit[f] = (vunnit[f] ?? 0) + (vinster[f] ?? 0)
      for (const x in saker) saker7.add(x)
      totalt += N
    }
    const mest = Math.max(...Object.values(vunnit)) / totalt, minst = Math.min(...Object.values(vunnit)) / totalt
    ok(mest <= (N < 40 ? 0.36 : 0.3) && minst > 0.03, `ingen förare vinner för ofta: ${Object.entries(vunnit).map(([f, a]) => `${f} ${Math.round((100 * a) / totalt)}`).join(', ')} % av ${totalt} lopp`)
    ok(saker7.size === 7, 'datorförarna använder alla sju sakerna')
  },
  /** Så går det för olika spelare i varje svårighet. */
  svarighet() {
    const N = LOPP || 10, ut = {}, slack = N < 40 ? 20 : 0
    for (const [svarighet, slag, o] of [['lugn', 'barn', { hjalpratt: true }], ['lugn', 'foljer'], ['lugn', 'ovan'], ['lagom', 'foljer'], ['lagom', 'ovan'], ['lagom', 'van'], ['vild', 'foljer'], ['vild', 'ovan'], ['vild', 'van'], ['vild', 'duktig'], ['lagom', 'ovan', { arstid: 'jul' }]]) {
      const alla = mangaLopp(N, { svarighet, ...o }, slag), p = PLATSER(alla), jag = alla.map((r) => r.lopp.karts[0].mal).filter((m) => m !== null), andra = alla.map((r) => Math.min(...r.tider.slice(1)))
      ut[`${svarighet} ${slag}${o?.arstid ?? ''}`] = { vinst: p[0], plats: snitt(alla.map((r) => r.plats)), alla }
      console.log(`  ${svarighet.padEnd(5)} ${(slag + (o?.arstid ? ' jul' : '')).padEnd(9)} vinner ${String(p[0]).padStart(3)} %  snittplats ${r1(snitt(alla.map((r) => r.plats)))}  platser ${p.join('/')}  egen tid ${r1(snitt(jag))} s, bäste motståndare ${r1(snitt(andra))} s, träffad ${r1(snitt(alla.map((r) => r.jagTraff)))} ggr, lyft ${r1(snitt(alla.map((r) => r.jagLyft)))}`)
      if (!alla.every((r) => r.lopp.fas === 'slut' && r.lopp.karts[0].mal !== null)) ok(false, 'alla lopp tar slut med spelaren i mål')
      ut[`${svarighet} ${slag}${o?.arstid ?? ''}`].efter = snitt(jag) - snitt(andra)
    }
    const v = (n) => ut[n].vinst
    ok(v('lugn barn') >= 90, `lugn: ett barn med hjälpratt som bara gasar vinner ${v('lugn barn')} % av loppen`)
    ok(v('lugn foljer') >= 40 - slack, `lugn: den som bara gasar och följer vägen vinner ${v('lugn foljer')} %`)
    for (const n of ['lagom ovan', 'lagom ovanjul']) ok(v(n) >= 22 - slack && v(n) <= 50 + slack, `${n.replace('jul', ' i snö')} vinner ${v(n)} %, ungefär vart tredje`)
    ok(v('vild ovan') <= 10 && v('vild foljer') <= 5 && v('vild duktig') >= 40 - slack, `vild kräver sladd och turbo: ovan ${v('vild ovan')} %, van ${v('vild van')} %, duktig ${v('vild duktig')} %`)
    ok(['lugn', 'lagom', 'vild'].every((x) => ut[`${x} foljer`].efter < 20), `den som bara följer vägen är i mål ${['lugn', 'lagom', 'vild'].map((x) => r1(ut[`${x} foljer`].efter)).join(' / ')} s efter bästa motståndaren`)
    return ut
  }
})
/** Ett lopp steg för steg med en egen styrning. `vid(lopp, h)` får varje händelse, `klar(lopp)` avbryter. */
function regellopp(val, styr, { vid, klar, tid = 500, hoppa = true, extra } = {}) {
  const lopp = skapaLopp(loppval(val), bana(val.arstid ?? 'dag', val.lage ?? 'lopp'), extra), alla = [], in_ = {}
  if (hoppa) lopp.hoppaOver()
  for (let i = 0; i < tid / STEG && !klar?.(lopp, alla); i++) {
    in_[0] = styr?.(lopp.karts[0], lopp) ?? styrning()
    lopp.steg(in_)
    for (const h of lopp.handelser()) { const e = { ...h, t: lopp.tid }; alla.push(e); vid?.(lopp, e) }
  }
  return { lopp, alla, antal: (typ, kart) => alla.filter((h) => h.typ === typ && (kart === undefined || h.kart === kart)).length }
}
const bakat = (st = {}) => styrning({ broms: 1, ...st })
/** Två kartar på raksträckan utanför nr 40-talet, för att prova sakerna en och en. */
function duell(isar = 8, { svarighet = 'lagom', lage = 'lopp', antal = 2, s0 = 20 } = {}) {
  const b = bana('dag', 'lopp'), fysik = skapaFysik(b, { arstid: 'dag', hjalpratt: false }), saker = Sa.skapaSaker(b, fysik, { lage, svarighet }, slump(5)), ut = [], alla = []
  const karts = Array.from({ length: antal }, (_, i) => { const s = s0 + isar * (antal - 1 - i), p = b.punkt(s, b.punkter[Math.floor((s / b.langd) * b.punkter.length)].spar), k = nyKart(i, Object.keys(FORARE)[i], i === 0, p); Object.assign(k, { s, strack: s, plats: i + 1 }); return k }), f = foljare(b, { broms: true }), inn = {}
  let t = 20
  // Alla håller bästa spåret, `still` = kartar som står
  const steg = (sek, still = [], kolla) => { for (let i = 0; i < sek / STEG; i++) { t += STEG; for (const k of karts) { inn[k.id] = still.includes(k.id) ? styrning({ broms: k.fart > 0.3 ? 1 : 0 }) : f(k) } fysik.steg(karts, inn, ut); for (const k of karts) { const q = b.narmast(k.x, k.z); k.strack += q.s - k.s; k.s = q.s; k.sida = q.sida } saker.steg(karts, t, ut); for (const h of ut) alla.push({ ...h, t }); ut.length = 0; if (kolla?.()) return } }
  const anv = (id, sak, bak = false) => { saker.ge(karts[id], sak); const r = saker.anvand(karts[id], karts, bak, t, ut); for (const h of ut) alla.push({ ...h, t }); ut.length = 0; return r }
  return { b, fysik, saker, karts, steg, anv, alla, har: (typ, kart) => alla.some((h) => h.typ === typ && (kart === undefined || h.kart === kart)), nar: (typ, kart) => alla.find((h) => h.typ === typ && (kart === undefined || h.kart === kart)) }
}
Object.assign(PROV, {
  /** Inflygningen, nedräkningen och rivstarten. */
  start() {
    const r = regellopp({}, null, { hoppa: false, klar: (l) => l.tid > 0.5 }), rk = r.alla.filter((h) => h.typ === 'rakna')
    ok(rk.map((h) => h.n).join() === '3,2,1,0' && rk.every((h) => Math.abs(h.t + h.n) < 0.02), `räknar 3, 2, 1, kör på sekunden (${rk.map((h) => r2(h.t)).join(' ')})`)
    const l = skapaLopp(loppval(), bana()), t0 = l.tid; let n = 0
    while (l.fas === 'inflygning') { l.steg({}); n++ }
    ok(Math.abs(n * STEG - 5.5) < 0.05 && Math.abs(l.tid + 3.6) < 0.05, `inflygningen tar ${r1(n * STEG)} s från ${r1(t0)}`)
    const still = skapaLopp(loppval(), bana()), x0 = still.karts.map((k) => k.x)
    still.hoppaOver(); for (let i = 0; i < 3.5 / STEG; i++) still.steg({ 0: styrning({ gas: 1 }) })
    ok(still.fas === 'nedrakning' && still.karts.every((k, i) => Math.abs(k.x - x0[i]) < 0.05), 'ingen tjuvstartar')
    const riv = (fore, o = {}) => { const q = regellopp({ ...o }, (k, l) => styrning({ gas: l.tid > -fore ? 1 : 0 }), { klar: (l) => l.tid > 1.5 }), h = q.alla.find((h) => h.typ === 'rivstart' && h.kart === 0); return { h: h?.lyckad, m: q.lopp.karts[0].strack, turbo: q.antal('turbo', 0) } }
    const sen = riv(-0.1), direkt = riv(0.01), lugnt = riv(0.01, { svarighet: 'lugn' }), perfekt = riv(0.6), okej = riv(0.2), tidig = riv(2.5, { svarighet: 'vild' }), vildsen = riv(-0.1, { svarighet: 'vild' }), lagom = riv(2.5), lugn = riv(2.5, { svarighet: 'lugn' }), hjalp = riv(2.5, { hjalpratt: true })
    ok(perfekt.h === true && okej.h === true && perfekt.m > okej.m && okej.m > sen.m, `rivstart i rätt ögonblick ger mest: efter 1,5 s ${r1(perfekt.m - sen.m)} m längre än den som väntar, lite sent ${r1(okej.m - sen.m)} m`)
    ok(tidig.h === false && tidig.m < vildsen.m && vildsen.m - tidig.m < 12, `på vild gör för tidig gas att hjulen spinner, ${r1(vildsen.m - tidig.m)} m efter`)
    ok(lagom.h === undefined && Math.abs(lagom.m - direkt.m) < 1, 'på lagom missar man bara rivstarten')
    ok(lugn.h === undefined && hjalp.h === undefined && Math.abs(lugn.m - lugnt.m) < 1 && Math.abs(hjalp.m - direkt.m) < 1, 'på lugn och med hjälpratt straffas ingen för att hålla gasen nere')
  },
  /** Varven går inte att lura. */
  varvrakning() {
    const b = bana('dag', 'tid'), f = foljare(b, { broms: true }), L = b.langd
    // Fram och tillbaka över linjen
    let ner = false
    const fram = regellopp({ lage: 'tid' }, (k, l) => { if (k.strack > 14) ner = true; if (k.strack < -6) ner = false; return ner ? bakat() : f(k) }, { tid: 60 })
    ok(fram.antal('varv') === 0, `en minut fram och tillbaka över mållinjen ger ${fram.antal('varv')} varv`)
    // Vänder direkt och kör åt fel håll
    const om = (k) => { const p = b.punkt(k.s - 6, 0), fel = vinkel(Math.atan2(-(p.x - k.x), -(p.z - k.z)) - k.rikt); return styrning({ gas: 1, styr: Math.max(-1, Math.min(1, fel * -1.5)) }) }
    const fel = regellopp({ lage: 'tid' }, (k, l) => om(k), { tid: 60 })
    ok(fel.antal('varv') === 0 && fel.antal('tillbaka') > 2 && fel.alla.length > 0, `en minut åt fel håll ger inga varv, och man vänds rätt ${fel.antal('tillbaka')} gånger`)
    // Tillbaka-knappen om och om igen vinner ingenting
    let tryck = 0
    const lat = regellopp({ lage: 'tid' }, () => styrning({ tillbaka: tryck++ % 60 < 30 }), { tid: 40 })
    ok(lat.lopp.karts[0].strack < 0 && lat.antal('varv') === 0, `tillbaka-knappen 80 gånger flyttar karten ${r1(lat.lopp.karts[0].strack)} m, alltså inte framåt`)
    // Genom väggen till andra sidan: räknas inte förrän man är tillbaka
    const l = skapaLopp(loppval({ lage: 'tid' }), b); l.hoppaOver()
    const k = l.karts[0]; let flyttad = false, varv = 0
    // Hinner över linjen, men inte det hela varv som krävs efter det
    for (let i = 0; i < 30 / STEG; i++) { if (!flyttad && k.strack > 60) { flyttad = true; const p = b.punkt(173, 0); k.x = p.x; k.z = p.z; k.rikt = p.rikt; k.vx = k.vz = 0 } l.steg({ 0: f(k) }); for (const h of l.handelser()) if (h.typ === 'varv') varv++ }
    ok(varv === 0, `den som tar sig 110 m längre fram utan att köra dit får inget varv (${varv})`)
    // Ett ärligt varv räknas en gång, på rätt sträcka
    const arlig = regellopp({ lage: 'tid', varv: 3 }, (k) => f(k), { klar: (l) => l.fas === 'slut' }), v = arlig.alla.filter((h) => h.typ === 'varv')
    ok(v.map((h) => h.varv).join() === '1,2,3' && arlig.antal('sistaVarvet') === 1 && arlig.antal('mal') === 1 && Math.abs(v.reduce((a, h) => a + h.tid, 0) - arlig.lopp.karts[0].mal) < 0.001, `tre ärliga varv: ${v.map((h) => r2(h.tid)).join(' ')} s, tillsammans sluttiden ${r2(arlig.lopp.karts[0].mal)}`)
    ok(Math.abs(arlig.lopp.karts[0].bastaVarv - Math.min(...v.map((h) => h.tid))) < 1e-9, 'bästa varvet stämmer')
  },
  /** Avåkningar i tre vinklar längs hela banan, åt båda hållen och rakt in i det som står där. Den som gasar ska vidare utan att lyftas. */
  fickor() {
    for (const arstid of ['dag', 'jul']) {
      const b = bana(arstid), stallen = []; let n = 0
      for (let s = 0; s < b.langd; s += 2) for (const sida of [-1, 1]) for (const g of [20, 35, 50]) {
        const f = skapaFysik(b, { arstid }), k = nyKart(0, 'rav', true, { x: 0, z: 0, rikt: 0 }), p = b.punkt(s, 0), hem = foljare(b, { arstid })
        k.x = p.x; k.z = p.z; k.rikt = p.rikt - (sida * g * Math.PI) / 180; k.vx = -Math.sin(k.rikt) * 12; k.vz = -Math.cos(k.rikt) * 12
        let still = 0, small = false
        for (let i = 0; i < 6 / STEG && still < 2; i++) { const h = []; f.steg([k], { 0: { ...(small ? hem(k) : styrning()), gas: 1 } }, h); small ||= i > 90 || h.some((e) => e.typ === 'krock'); if (k.snurr <= 0 && !k.luft) still = Math.abs(k.fart) < 0.8 ? still + STEG : Math.abs(k.fart) > 1.5 ? 0 : still }
        n++
        if (still >= 2) stallen.push(`${r1(k.x)},${r1(k.z)}`)
      }
      ok(stallen.length <= n * 0.005, `${arstid}: av ${n} avåkningar kilas ${stallen.length} fast i två sekunder ${stallen.slice(0, 6).join('  ')}`)
    }
  },
  /** Den som sitter fast, vänt fel eller gett upp får hjälp, och loppet tar alltid slut. */
  tillbaka() {
    const b = bana('dag', 'tid'), f = foljare(b, { broms: true }), pa = (k) => Math.abs(k.sida) < 4.6 && ['asfalt', 'sten'].includes(k.underlag)
    let t = 0, fore = 0
    const tryck = (sek, o = {}) => regellopp({ lage: 'tid' }, (k, l) => { t = l.tid; if (t > 10 && t < 10.02) fore = k.strack; return { ...f(k), ...(o.stilla && t > 8 ? { gas: 0, broms: k.fart > 0.5 ? 1 : 0 } : {}), tillbaka: t > 10 && t < 10 + sek } }, { klar: (l, a) => l.tid > (o.tid ?? 11) || a.some((h) => h.typ === 'tillbaka') })
    ok(tryck(0.2).antal('tillbaka') === 0, 'råkar man nudda knappen i full fart åt rätt håll händer inget')
    ok(tryck(0.2, { stilla: true }).antal('tillbaka') === 1, 'men står man still räcker ett tryck')
    const knapp = tryck(1), k = knapp.lopp.karts[0]
    ok(knapp.antal('tillbaka') === 1 && pa(k) && k.fred > 1 && fore - k.strack < 6, `knappen lyfter tillbaka till vägen, ${r1(fore - k.strack)} m bakom`)
    // Rakt in i balarna med gasen i botten
    let vand = false
    const s0 = regellopp({ lage: 'tid' }, (k, l) => { if (l.tid > 6 && !vand) { vand = true; k.rikt += Math.PI / 2 } return vand ? styrning({ gas: 1 }) : f(k) }, { tid: 20, klar: (l, a) => a.some((h) => h.typ === 'tillbaka') || (l.tid > 6.6 && l.karts[0].fart > 4) }), loss = s0.lopp.tid - 6
    ok(loss < 5, `den som står med nosen i kanten och gasar är i fart igen efter ${r1(loss)} s, ${s0.antal('tillbaka') ? 'lyft' : 'utan att lyftas'}`)
    // Ingen vid datorn, ett barn som bara håller gasen, en som kör i ring
    for (const [vad, styr] of [['ingen håller i ratten', null], ['bara gas, ingen ratt', () => styrning({ gas: 1 })], ['kör i ring', () => styrning({ gas: 1, styr: 1 })], ['backar hela tiden', () => bakat()], ['håller in tillbaka-knappen', () => styrning({ gas: 1, tillbaka: true })]]) {
      const r = regellopp({ svarighet: 'lugn' }, styr, { klar: (l) => l.fas === 'slut' }), { karts, tid, fas } = r.lopp
      ok(fas === 'slut' && tid < 425 && karts.slice(1).every((k) => k.mal !== null), `${vad}: loppet slut efter ${Math.round(tid)} s, ${karts[0].mal === null ? `spelaren kom ${r1(karts[0].strack / b.langd)} varv` : `spelaren i mål på plats ${karts[0].plats}`}, lyft ${r.antal('tillbaka', 0)} gånger`)
    }
  },
  /** De sju sakerna, en i taget. */
  saker() {
    const d0 = (d) => Math.hypot(d.karts[0].x - d.karts[1].x, d.karts[0].z - d.karts[1].z)
    { const d = duell(); d.steg(1.5); d.anv(0, 'bulle'); d.steg(0.6); ok(d.har('turbo', 0) && d.karts[0].fart > TOPPFART + 1.5 && !d.karts[0].sak, `kanelbullen: ${r1(d.karts[0].fart)} m/s, sedan tom hand`) }
    { const d = duell(), k = d.karts[0], kvar = []; d.steg(1); d.saker.ge(k, 'bullar'); for (let i = 0; i < 4; i++) { d.saker.anvand(k, d.karts, false, 20, []); kvar.push(k.sak ? k.antal : 0); d.steg(0.5) } ok(kvar.join() === '2,1,0,0' && !k.sak, `tre bullar räcker till tre (${kvar.join(' ')})`) }
    { const d = duell(9); d.steg(1); d.anv(1, 'boll'); d.steg(2); const h = d.nar('traff'); ok(h?.kart === 0 && h.av === 1 && h.med === 'boll', `vattenballongen framåt träffar den nio meter fram efter ${r1(h?.t - 21)} s`) }
    { const d = duell(6); d.steg(1); d.anv(0, 'boll', true); d.steg(2); ok(d.nar('traff')?.kart === 1, 'vattenballongen bakåt träffar den som ligger bakom') }
    { const d = duell(12); d.steg(1); d.anv(0, 'boll'); d.steg(2); ok(d.nar('traff')?.kart === 1, 'den som leder behöver inte hålla in titta bakåt: finns bara någon bakom flyger den dit') }
    { const d = duell(9, { s0: 45 }), v = []; d.karts[0].rikt -= 0.7; d.steg(0.05, [0, 1]); d.anv(0, 'boll'); let forra = null; d.steg(4, [0, 1], () => { const f = d.saker.foremal[0]; if (f) { if (forra !== null && Math.abs(vinkel(f.rikt - forra)) > 0.15) v.push(f.id); forra = f.rikt } return !f }); ok(v.length >= 1 && v.length <= 5 && !d.saker.foremal.length, `den studsar mot kanten ${v.length} gånger och spricker sedan`) }
    { const d = duell(9, { s0: 45 }); d.steg(1); d.anv(0, 'pol'); const p = d.saker.foremal[0], q = d.b.narmast(p.x, p.z), v = d.b.punkt(q.s - 7, q.sida); d.fysik.placera(d.karts[1], v.x, v.z, Math.atan2(v.x - p.x, v.z - p.z)); d.steg(2.5); const h = d.nar('traff'); ok(h?.kart === 1 && h.med === 'pol', 'fläcken: den bakom kör i den'); const d2 = duell(9); d2.steg(1); d2.anv(0, 'pol'); d2.steg(16, [0, 1]); ok(!d2.saker.foremal.length, 'fläcken torkar upp av sig själv') }
    { const d = duell(30, { antal: 3 }); d.steg(1); d.anv(2, 'klippare'); d.steg(8); const h = d.nar('traff'); ok(h?.kart === 1 && h.med === 'klippare' && !d.har('traff', 0) && !d.har('traff', 2), `gräsklipparen hinner ifatt den närmast framför efter ${r1(h?.t - 21)} s och lämnar resten i fred`) }
    { const d = duell(45); d.steg(1); d.anv(1, 'klippare'); let langst = 0; d.steg(9.5, [], () => { const f = d.saker.foremal[0]; if (f) langst = Math.max(langst, Math.abs(d.b.narmast(f.x, f.z).sida)); return d.har('traff') }); ok(langst < 5, `den håller sig på vägen, som mest ${r1(langst)} m från mitten`) }
    { const d = duell(9); d.steg(1); d.anv(0, 'vast'); d.anv(1, 'boll'); d.steg(2); ok(d.har('skyddad', 0) && !d.har('traff'), 'reflexvästen stoppar ballongen'); d.karts[0].vast = 0; d.anv(1, 'boll'); d.steg(2); ok(d.nar('traff')?.kart === 0, 'och utan väst träffar nästa') }
    { const d = duell(9, { antal: 3 }); d.steg(1); d.karts[0].vast = 5; d.anv(2, 'fika'); const hann = d.karts.map((k) => k.fika); d.steg(1.2); ok(hann.join() === '0,2,0' && d.har('skyddad', 0) && d.har('fikapaus', 1) && d.karts[1].fart < d.karts[2].fart - 2, `fikapaus: den framför saktar in till ${r1(d.karts[1].fart)} m/s, den med väst och den som bjöd kör på`); d.steg(4); ok(d.karts[1].fart > 10, 'efteråt är farten tillbaka') }
    { const d = duell(9); d.steg(1); d.anv(1, 'boll'); d.steg(1, [], () => d.har('traff')); const t1 = d.nar('traff').t; d.anv(1, 'boll'); d.steg(1); const n = d.alla.filter((h) => h.typ === 'traff').length; d.steg(1.6); ok(n === 1 && d.karts[0].snurr <= 0 && d.karts[0].fart > 5, `en träff i taget: fredad efteråt, och i fart igen inom 2,6 s`) }
    { const d = duell(); d.karts[0].lottar = 1; ok(!d.saker.anvand(d.karts[0], d.karts, false, 20, []), 'inget händer medan lotteriet snurrar') }
    { // Paketet: tas en gång, är borta tre sekunder, ger en sak efter lotteriet
      const d = duell(4), p = d.b.paket[0]; d.fysik.placera(d.karts[0], p.x, p.z, 0); d.steg(0.02, [0, 1]); const tom = d.saker.paket[0]; d.steg(1.3, [0, 1]); const fick = d.karts[0].sak; d.fysik.placera(d.karts[0], p.x + 30, p.z, 0); d.steg(1.9, [0, 1]); ok(tom > 2.9 && fick && d.saker.paket[0] === 0, `paketet ger ${fick} och är tillbaka efter tre sekunder`) }
  },
  /** Lotteriet är snällare mot den som ligger efter. */
  lotteri() {
    const d = duell(12, { antal: 6 }), N = 1500, fart = [], fika = [], forsvar = []
    for (let p = 0; p < 6; p++) { const k = d.karts[p], n = {}; for (let i = 0; i < N; i++) { k.sak = null; k.lottar = STEG / 2; const ut = []; d.saker.steg(d.karts, 1000 + p * 1e5 + i * 30, ut); const h = ut.find((h) => h.typ === 'fick'); n[h.sak] = (n[h.sak] ?? 0) + 1 } const a = (s) => Math.round((100 * (n[s] ?? 0)) / N); fart.push(a('bullar') + a('klippare')); fika.push(a('fika')); forsvar.push(a('pol') + a('vast')); console.log(`  plats ${p + 1}: ${Object.keys(n).sort((x, y) => n[y] - n[x]).map((s) => `${s} ${a(s)}`).join(', ')}`) }
    ok(fart[0] === 0 && fart[5] > 40 && fart[5] > fart[2] && fart[2] > fart[0], `tre bullar och klippare: ${fart.join('/')} % från första till sista plats`)
    ok(forsvar[0] > 40 && forsvar[5] < 12, `fläck och väst: ${forsvar.join('/')} %`)
    ok(fika.slice(0, 4).every((x) => !x) && fika[5] > 5, `fikapausen delas bara ut till de två sista: ${fika.join('/')} %`)
  },
  /** Spöket spelas in, sparas, kör i kapp sig självt och slås. */
  spoke() {
    const b = bana('dag', 'tid'), f = foljare(b, { broms: true }), g = foljare(b, { broms: true, sladd: true }), min = (r) => Math.min(...r.alla.filter((h) => h.typ === 'varv').map((h) => h.tid))
    const ett = regellopp({ lage: 'tid', varv: 2 }, (k) => f(k), { klar: (l) => l.fas === 'slut' }), s = ett.lopp.nyttSpoke()
    ok(s && Math.abs(s.tid - min(ett)) < 1e-6 && Math.abs(s.data.length / 4 - s.tid * 20) < 3 && s.data.every(Number.isFinite), `bästa varvet sparas: ${r2(s?.tid)} s i ${s?.data.length / 4} lägen, ${Math.round(JSON.stringify(s.data.map((x) => Math.round(x * 100) / 100)).length / 1024)} kB`)
    ok(ett.alla.filter((h) => h.typ === 'varv')[0].rekord, 'första varvet är ett rekord')
    ok(ett.lopp.paket.every((p) => p > 0) && ett.alla.filter((h) => h.typ === 'paket').length === 0, 'inga paket i tidskörningen, bara bullarna')
    // Kör om samma varv: då ska spöket ligga i karten
    let langst = 0, sedd = 0
    const igen = regellopp({ lage: 'tid', varv: 2, spoke: s }, (k, l) => { const q = l.spokeLage; if (q && k.varv === 0) { sedd++; if (s.tid === ett.alla.find((h) => h.typ === 'varv').tid) langst = Math.max(langst, Math.hypot(q.x - k.x, q.z - k.z)) } return f(k) }, { klar: (l) => l.fas === 'slut' })
    const forst = b.narmast(s.data[0], s.data[2]).s, slut = b.narmast(s.data.at(-4), s.data.at(-2)).s
    ok(Math.min(forst, b.langd - forst) < (s.tid === ett.alla.find((h) => h.typ === 'varv').tid ? 4 : 0.2) && Math.min(slut, b.langd - slut) < 1.2, `inspelningen börjar och slutar vid linjen (${r2(forst)} och ${r2(slut)} m)`)
    ok(sedd > 1000 && langst < 1.2, `spöket syns, och samma körning ligger som mest ${r2(langst)} m ifrån`)
    ok(igen.alla.filter((h) => h.typ === 'varv').every((h) => !h.rekord) || igen.lopp.nyttSpoke()?.tid < s.tid, 'lika fort är inget rekord')
    ok(!regellopp({ lage: 'tid', varv: 1, rekord: s.tid - 1 }, (k) => f(k), { klar: (l) => l.fas === 'slut' }).alla.some((h) => h.typ === 'varv' && h.rekord), 'har spöket försvunnit ur minnet gäller ändå den sparade tiden')
    const fort = regellopp({ lage: 'tid', varv: 2, spoke: s }, (k) => g(k), { klar: (l) => l.fas === 'slut' })
    ok(fort.lopp.nyttSpoke()?.tid < s.tid && fort.alla.some((h) => h.typ === 'varv' && h.rekord), `den som sladdar slår det: ${r2(fort.lopp.nyttSpoke()?.tid)} s`)
  },
  /** Fri körning: inga varv, ingen nedräkning, slut när alla tio är hittade. */
  frikorning() {
    // Bullarna läggs på rad längs gatan, så att provet hinner köra förbi alla. Att de riktiga går att nå provas i `bana`
    const b = bana('dag', 'fri'), rad = { ...b, gomda: b.gomda.map((_, i) => { const s = 15 + i * 10, p = b.punkt(s, b.punkter[Math.floor((s / b.langd) * b.punkter.length)].spar); return [p.x, p.z] }) }, l = skapaLopp(loppval({ lage: 'fri' }), rad), alla = [], f = foljare(b, { broms: true }), kvar = new Set(rad.gomda.map((_, i) => i))
    ok(l.karts.length === 1 && l.fas === 'inflygning', 'ensam på gatan')
    l.hoppaOver()
    for (let n = 0; l.fas !== 'slut' && n < 90 / STEG; n++) { l.steg({ 0: f(l.karts[0]) }); for (const h of l.handelser()) { alla.push({ ...h }); if (h.typ === 'hittade') kvar.delete(h.nr) } }
    const hitt = alla.filter((h) => h.typ === 'hittade')
    ok(hitt.length === b.gomda.length && !kvar.size && hitt.at(-1).kvar === 0 && l.fas === 'slut' && l.karts[0].mal > 0, `${hitt.length} gömda bullar, sedan är det klart`)
    ok(!alla.some((h) => h.typ === 'varv' || h.typ === 'sistaVarvet') && !alla.some((h) => h.typ === 'rakna' && h.n > 0), 'inga varv och ingen nedräkning')
    for (let n = 0; n < 6 / STEG; n++) l.steg({ 0: styrning() })
    ok(Math.abs(l.karts[0].fart) < 0.1, `efteråt stannar karten och backar inte iväg (${r2(l.karts[0].fart)} m/s)`)
    // Fast bakom ett hus: tillbaka till asfalten
    for (const ggr of [1, 2]) {
      const r = regellopp({ lage: 'fri' }, (k, l) => styrning({ gas: 1, styr: l.tid > 4 ? 0.6 : 0, tillbaka: (l.tid > 9 && l.tid < 9.8) || (l.tid > 13 && l.tid < 13.8) }), { klar: (l, a) => a.filter((h) => h.typ === 'tillbaka').length >= ggr || l.tid > 14.5 }), k = r.lopp.karts[0], q = b.start[0]
      ok(r.antal('tillbaka') === ggr && /asfalt|sten/.test(b.underlag(k.x, k.z)) && Math.hypot(k.x - q.x, k.z - q.z) > 3, `tillbaka-knappen ställer en på hård mark i närheten, gång ${ggr}, inte vid starten`)
    }
  },
  /** Samma frö ger samma lopp, inga konstiga tal, och räkningen hinns med. */
  hallbart() {
    const kor1 = (fro) => { const r = ettLopp(loppval({ svarighet: 'vild', fro }), 'van', (l) => { for (const k of l.karts) if (!Number.isFinite(k.x + k.z + k.y + k.fart + k.rikt + k.strack)) throw new Error('inte ett tal') }); return r.tider.map((t) => t.toFixed(4)).join() }
    const a = kor1(42), c = kor1(42), d = kor1(43)
    ok(a === c && a !== d, 'samma frö ger exakt samma lopp, ett annat ger ett annat')
    const l = skapaLopp(loppval({ svarighet: 'vild' }), bana(), { dator: true }); l.hoppaOver()
    for (let i = 0; i < 10 / STEG; i++) { l.steg({}); l.handelser() }
    let varst = 0; const t0 = performance.now()
    for (let i = 0; i < 40 / STEG; i++) { const t = performance.now(); l.steg({}); l.handelser(); varst = Math.max(varst, performance.now() - t) }
    const us = ((performance.now() - t0) / (40 / STEG)) * 1000
    ok(us < 400, `${Math.round(us)} µs per steg med sex datorförare, alltså ${r2((us * 2) / 1000)} ms per bild i 60 b/s (värsta steget ${r1(varst)} ms)`)
  }
})
/** Vart en kart kan ta sig från mållinjen: fyllning i rutor om en halv meter mot banans egna väggar. */
function nabart(b) {
  const R = 0.5, W = 510, H = 480, x0 = -135, z0 = -145, nadd = new Uint8Array(W * H), cell = (x, z) => Math.floor((z - z0) / R) * W + Math.floor((x - x0) / R)
  const fri = (c) => { const x = x0 + ((c % W) + 0.5) * R, z = z0 + (Math.floor(c / W) + 0.5) * R, q = b.nara(x, z, 1); return q.vaggar.every((w) => avstand(x, z, w) > 0.58 + (w.tjock ?? Fy.TJOCK[w.slag])) && q.stolpar.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + 0.58) }
  const ko = [cell(b.punkter[0].x, b.punkter[0].z)]
  nadd[ko[0]] = 1
  while (ko.length) { const c = ko.pop(); for (const d of [c - 1, c + 1, c - W, c + W]) if (d > 0 && d < W * H && !nadd[d] && fri(d)) { nadd[d] = 1; ko.push(d) } }
  const rutor = []
  nadd.forEach((n, c) => { if (n) rutor.push([x0 + ((c % W) + 0.5) * R, z0 + (Math.floor(c / W) + 0.5) * R]) })
  return Object.assign((x, z) => nadd[cell(x, z)] === 1, { rutor })
}
const korsar = (ax, az, bx, bz, w) => { const s = (px, pz, qx, qz, x, z) => (qx - px) * (z - pz) - (qz - pz) * (x - px), [cx, cz] = w.a, [dx, dz] = w.b; return s(ax, az, bx, bz, cx, cz) * s(ax, az, bx, bz, dx, dz) < 0 && s(cx, cz, dx, dz, ax, az) * s(cx, cz, dx, dz, bx, bz) < 0 }
/** Husen att inte vara inne i: de uppmätta väggarna ur gata.json, annars kartans konturer som följer takfoten 0,6 m utanför väggen. Carportar går att köra in i. */
const husen = () => {
  const { x, z, rotY } = Ba.RAM66, c = Math.cos(rotY), s = Math.sin(rotY), ut = [], ram = (nr, p, o, ex, ez) => ut.push({ nr, marg: 0, p: p.map(([X, Z]) => [o[0] + X * ex[0] + Z * ez[0], o[1] + X * ex[1] + Z * ez[1]]) }), lada = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
  for (const X of [[-3.82, 9.97], [18.03, 28]]) ram(X[0] < 0 ? 66 : 64, lada(...X, -10.39, 0), [x, z], [c, -s], [s, c])
  for (const h of gata0.husA) if (![64, 66, 68].includes(h.nr)) {
    const { o, ex, ez, s } = h.plats, e = ex.map((v) => v * s); ram(h.nr, lada(0, 9.97, -10.39, 0), o, e, ez); if (h.garage?.slag === 'garage') ram(h.nr, lada(h.garage.X0, 0, h.garage.Z0, h.garage.Z1), o, e, ez)
  }
  for (const f of husB) for (const d of f.delar) for (const r of d.rum) ut.push({ nr: f.hus.nr, marg: 0, p: ruta(r).map((p) => tillVarlden(f.ram, p)) })
  const har = new Set([64, 66, 68, ...ut.map((h) => h.nr)])
  return [...ut, ...karta0.byggnader.filter((h) => !har.has(h.nr ?? h.horTill)).map((h) => ({ nr: h.nr ?? h.horTill, p: h.kontur, marg: 0.5 }))]
}
/** Inne i en månghörning och minst `marg` meter från kanten. */
const inne = (x, z, p, marg) => { let i = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) { if (marg && avstand(x, z, { a: p[a], b: p[b] }) < marg) return false; if (p[a][1] > z !== p[b][1] > z && x < ((p[b][0] - p[a][0]) * (z - p[a][1])) / (p[b][1] - p[a][1]) + p[a][0]) i = !i } return i }
/** Ett oändligt asfaltsfält utan väggar. */
const tomBana = () => { const p = { x: 0, z: 0, s: 0, tx: 0, tz: -1, vanster: 99, hoger: 99, krok: 0, spar: 0, fart: 15 }; return { id: 'gatan', regler: {}, korsar: false, bredast: 3.25, dack: [], hopp: [], delningar: [], genvag: null, siggefri: null, sigge: [], tak: () => Infinity, profil: () => 0, langd: 1, punkter: [p], start: [], vaggar: [], stolpar: [], losa: [], ramper: [], turbo: [], paket: [], gomda: [], narmast: (x, z, g, ut = {}) => Object.assign(ut, { s: 0, sida: 0, i: 0 }), punkt: () => ({ x: 0, z: 0, rikt: 0 }), underlag: () => 'asfalt', hojd: () => 0, nara: () => ({ vaggar: [], stolpar: [] }) } }
const avstand = (x, z, w) => { const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], t = Math.max(0, Math.min(1, ((x - w.a[0]) * ex + (z - w.a[1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - w.a[0] - ex * t, z - w.a[1] - ez * t) }

/** Från Sigge till närmaste punkt på kartens rektangel, meter. */
const tillKart = (k, S) => { const dx = S.x - k.x, dz = S.z - k.z, c = Math.cos(k.rikt), s = Math.sin(k.rikt), fram = -dx * s - dz * c, sida = dx * c - dz * s; return Math.hypot(Math.max(0, Math.abs(fram) - KARTMATT.langd / 2), Math.max(0, Math.abs(sida) - KARTMATT.bredd / 2)) }
Object.assign(PROV, {
  /** Sigge på banan: ingen rör honom, ingen fastnar, och han gör samma sak varje gång. */
  sigge() {
    const b = bana('jul'), RADIE = 0.36 // så långt når svansen när han sitter
    for (const p of b.sigge) {
      const m = b.punkt(p.s, 0), langt = b.punkt(p.s - 25, 0)
      const skymd = b.vaggar.some((w) => korsar(langt.x, langt.z, m.x, m.z, w)), fri = [-1, 1].every((at) => { for (let ds = -6; ds <= 6; ds++) { const q = b.punkt(p.s + ds, at * 2.2), n = b.nara(q.x, q.z, 1.5); if (n.vaggar.some((w) => avstand(q.x, q.z, w) < 0.75 + (w.tjock ?? Fy.TJOCK[w.slag])) || n.stolpar.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 0.75 + o.r)) return false } return true })
      const luft = (q) => { const n = b.nara(q.x, q.z, 2); return Math.min(9, ...n.vaggar.map((w) => avstand(q.x, q.z, w) - (w.tjock ?? Fy.TJOCK[w.slag])), ...n.stolpar.map((o) => Math.hypot(o.x - q.x, o.z - q.z) - o.r)) }, hemma = Math.min(...p.hem.flatMap((h) => [0, 1.5].map((ds) => luft(b.punkt(p.s + ds, h)))))
      ok(hemma > 0.3, `plats ${p.s}: hemma vid kanten har han ${r2(hemma)} m till närmaste häck eller stolpe`)
      const sk = b.narmast(p.skylt.x, p.skylt.z)
      ok(!skymd && fri, `plats ${p.s}: fri sikt 25 m och fritt på båda sidor`)
      ok(p.s - sk.s > 24 && Math.abs(sk.sida) > 3.4 && !b.vaggar.some((w) => avstand(p.skylt.x, p.skylt.z, w) < 0.1 + (w.tjock ?? 0)), `skylten står ${r1(p.s - sk.s)} m före, ${r1(sk.sida)} m från mitten`)
    }
    // 40 lopp: alla svårigheter, båda årstiderna, bara datorer eller med en spelare av varje slag
    const N = LOPP || 40, sorter = [['lugn', 'dag', null], ['lagom', 'jul', null], ['vild', 'dag', null], ['vild', 'jul', null], ['lugn', 'jul', 'barn', { hjalpratt: true }], ['lagom', 'jul', 'foljer'], ['vild', 'jul', 'van'], ['lagom', 'dag', 'ovan']]
    let narmast = 99, axel = 99, besok = 0, tidigast = 99, stopp = 0, stoppJag = 0, spinner = 0, spinnerJag = 0, lyft = 0, still = 0, fler = 0, forsta = Infinity, sittplats = 0, sittid = 0, traffar = 0
    const med = {}, utan = {}, per = {}
    for (let i = 0; i < N; i++) {
      const [svarighet, arstid, slag, o] = sorter[i % sorter.length], val = loppval({ svarighet, arstid, fro: 3000 + i * 13, forare: Object.keys(FORARE)[i % 6], ...o }), sta = Array(6).fill(0), namn = `${svarighet} ${arstid} ${slag ?? 'dator'}`
      const r = ettLopp(val, slag, (l, r) => {
        const S = l.sigge
        for (const k of l.karts) {
          if (Math.abs(k.x - S.x) + Math.abs(k.z - S.z) > 14) continue
          const d = tillKart(k, S)
          if (d < narmast) narmast = d
          if (l.tid > 2 && Math.abs(k.fart) < 0.7 && Math.hypot(k.x - S.x, k.z - S.z) < 8) { if ((sta[k.id] += STEG) > 2) still++ } else sta[k.id] = 0
        }
        if (S.ute && (r.ut ??= 0) !== S.besok) { r.ut = S.besok; besok++; const forst = Math.max(...l.karts.map((k) => k.strack)); tidigast = Math.min(tidigast, l.tid); forsta = Math.min(forsta, forst); }
        if (S.ute && S.fart === 0 && Math.abs(S.sida) < 1) sittid += STEG
      })
      const u = ettLopp(val, slag, null, { utanSigge: true })
      per[namn] ??= { med: [], utan: [] }
      r.tider.forEach((t, id) => { if (slag && !id) { (med[slag] ??= []).push(t); (utan[slag] ??= []).push(u.tider[0]) } })
      per[namn].med.push(snitt(r.tider.slice(slag ? 1 : 0))); per[namn].utan.push(snitt(u.tider.slice(slag ? 1 : 0)))
      stopp += r.siggestopp ?? 0; stoppJag += r.jagStopp ?? 0; spinner += r.siggespinner ?? 0; spinnerJag += r.jagSpinner ?? 0
      lyft += (r.lyftVid ?? []).filter(([, s]) => b.sigge.some((p) => Math.abs(s - p.s) < 12)).length
      if (r.lopp.fas !== 'slut' || r.tider.includes(null)) fler++
    }
    const alla = Object.values(per), p1 = snitt(alla.flatMap((q) => q.med)), p0 = snitt(alla.flatMap((q) => q.utan))
    console.log(`  ${N} lopp: ${r1(besok / N)} besök per lopp, tidigast efter ${r1(tidigast)} s med den främsta vid ${Math.round(forsta)} m, sitter ${r1(sittid / besok)} s. Datorförarna: ${r2((stopp - stoppJag) / N)} sladdar runt honom och ${r2((spinner - spinnerJag) / N)} tätt förbi per lopp. Spelarna: ${stoppJag} och ${spinnerJag}`)
    for (const [n, q] of Object.entries(per)) console.log(`    ${n.padEnd(18)} datorförarna ${r1(snitt(q.med))} s mot ${r1(snitt(q.utan))} utan honom (${r2((snitt(q.med) / snitt(q.utan) - 1) * 100)} %)`)
    for (const s in med) console.log(`    ${s.padEnd(18)} själv ${r1(snitt(med[s]))} s mot ${r1(snitt(utan[s]))} (${r2((snitt(med[s]) / snitt(utan[s]) - 1) * 100)} %)`)
    ok(narmast > RADIE, `ingen rör honom på ${N} lopp: som närmast ${r2(narmast)} m från kartens kant till hans mitt`)
    ok(besok / N >= 1.8, `han kommer ut ${r1(besok / N)} gånger per lopp`)
    ok(forsta > 100, 'aldrig vid starten eller i första kurvan')
    ok(!still && !lyft && !fler, `ingen fastnar vid honom (stillastående ${still}, lyfta ${lyft}, lopp som inte blev klara ${fler})`)
    ok((stopp - stoppJag) / N < 0.5, 'datorförarna hinner väja, i två köer')
    ok(p1 / p0 < 1.02, `tiderna ändras ${r2((p1 / p0 - 1) * 100)} %`)
  },
  /** Den som försöker: rakt på, snett, baklänges, i luften, med turbo och i sladd. Och allt man kan kasta på honom. */
  siggefred() {
    const katt = (b, s, sida = 0) => { const p = b.punkt(s, sida); return { x: p.x, z: p.z, vx: 0, vz: 0, rikt: 0, s, sida, fart: 0, svang: 0, hallning: 'sitt', blick: [0, 0], ute: true, mal: sida, besok: 1 } }
    for (const arstid of ['dag', 'jul']) {
      const b = bana(arstid)
      /** En kart ställs `bort` meter före honom med farten v, `at` meter åt sidan och nosen `snett` radianer fel, och kör `sek` sekunder. */
      const kor1 = (S, med, { v = 13, at = 0, snett = 0, bort = 22, sek = 4, st = { gas: 1 }, gor, spar = false }) => {
        const f = skapaFysik(b, { arstid }), h = [], m = b.punkt(S.s, S.sida), r = m.rikt, k = nyKart(0, 'rav', true, { x: m.x + Math.sin(r) * bort + Math.cos(r) * at, z: m.z + Math.cos(r) * bort - Math.sin(r) * at, rikt: r + snett })
        if (med) f.fredad = S
        f.steg([k], {}, []); k.vx = -Math.sin(k.rikt) * v; k.vz = -Math.cos(k.rikt) * v
        gor?.(f, k, h)
        let nara = 99, fram = 0, framme = null, topp = 0
        for (let i = 0; i < sek / STEG; i++) {
          f.steg([k], { 0: styrning(typeof st === 'function' ? st(k, i * STEG) : st) }, h)
          nara = Math.min(nara, tillKart(k, S)); topp = Math.max(topp, Math.hypot(k.vx, k.vz))
          fram = -(k.x - S.x) * Math.sin(r) - (k.z - S.z) * Math.cos(r)
          if (framme === null && fram > 30) framme = i * STEG
        }
        return { nara, fram, framme, h: h.filter((e) => e.typ === 'sigge').map((e) => e.vad), k, sida: (k.x - S.x) * Math.cos(r) - (k.z - S.z) * Math.sin(r), v: Math.hypot(k.vx, k.vz) }
      }
      const S = katt(b, 239.7, -0.1), kostar = [], varst = { nara: 99 }
      let fast = 0, n = 0, inget = 0
      for (const v of [3, 5, 7, 9, 11, 13.5, 16, 17.8]) for (let at = -1.6; at <= 1.6; at += 0.1) for (const snett of [-0.3, -0.12, 0, 0.12, 0.3]) for (const st of [{ gas: 1 }, { gas: 1, sladd: true, styr: 0.6 }]) {
        const o = { v, at: at + snett * 14, snett, bort: 14, sek: 4, st, gor: v > 13.5 ? (f, k, h) => f.turbo(k, 1, h) : undefined }, r = kor1(S, true, o)
        n++
        if (r.nara < varst.nara) Object.assign(varst, r, { o })
        if (!snett && !st.sladd && r.fram < 4) fast++
        if (!snett && !st.sladd && Math.abs(at) < 0.75 && v > 6.5 && !r.h.includes('stopp')) inget++
      }
      ok(varst.nara > 0.36, `${arstid}: ${n} försök att köra på honom, som närmast ${r2(varst.nara)} m från kartens kant till hans mitt (${JSON.stringify(varst.o).slice(0, 90)})`)
      ok(!fast && !inget, `den som kör rakt på bromsas och sladdar runt, ingen blir stående (${fast}, ${inget})`)
      for (const at of [-0.6, -0.2, 0, 0.3, 0.7]) kostar.push(kor1(S, true, { at, bort: 20, sek: 8 }).framme - kor1(S, false, { at, bort: 20, sek: 8 }).framme)
      const e = kor1(S, true, { at: 0.2, sek: 2.6 })
      ok(kostar.every((t) => t > 0.6 && t < 1.5), `det kostar ${kostar.map(r2).join(' ')} s`)
      ok(e.h.join() === 'stopp' && Math.abs(vinkel(e.k.rikt - b.punkt(e.k.s).rikt)) < 0.35, `efteråt pekar nosen längs vägen (${r2(vinkel(e.k.rikt - b.punkt(e.k.s).rikt))} rad)`)
      // Baklänges, från sidan över gräset, i luften, i ett snurr och i trängsel
      const andra = { backar: { v: -5, bort: 6, st: { broms: 1 }, snett: Math.PI }, 'från sidan': { bort: 0.1, at: -4.4, snett: -Math.PI / 2, v: 7 }, 'från andra hållet': { bort: -20, at: 0.1, snett: Math.PI, v: 13 }, 'i luften': { bort: 7, v: 14, gor: (f, k) => { k.y += 1.2 } }, snurrar: { bort: 8, v: 16, gor: (f, k) => f.snurra(k, 1.1) }, knuffas: { bort: 4, v: 12, gor: (f, k) => { k.fred = 9 } } }
      for (const [namn, o] of Object.entries(andra)) { const r = kor1(S, true, o); if (r.nara <= 0.36) ok(false, `${namn}: ${r2(r.nara)} m`) }
      // Tätt förbi
      const f1 = kor1(S, true, { at: 1.55, sek: 2.2 }), f2 = kor1(S, true, { at: 2.4, sek: 2.2 }), f3 = kor1(S, true, { at: 1.55, v: 5, st: {}, sek: 4 })
      ok(f1.h.join() === 'spinner' && f1.v > 14 && !f2.h.length && !f3.h.length, `tätt förbi i fart ger en liten turbo (${r1(f1.v)} m/s), på håll eller sakta inget`)
      const S2 = { ...S, ute: false }, f4 = kor1(S2, true, { at: 1.55, sek: 2.2 })
      ok(!f4.h.length, 'inte när han sitter vid vägkanten')
      // Sex kartar på måfå i tre minuter, studsande runt honom
      {
        const f = skapaFysik(b, { arstid }), r = slump(8), karts = Object.keys(FORARE).map((v, i) => nyKart(i, v, true, b.punkt(213 + i * 3, i % 2 ? 1.5 : -1.5))), st = karts.map(() => styrning()), h = [], S = katt(b, 239.7, 0.1)
        let nara = 99, nasta = karts.map(() => 0), trasig = 0
        f.fredad = S
        for (let n = 0; n < 180 / STEG; n++) {
          for (const k of karts) {
            if (n >= nasta[k.id]) { nasta[k.id] = n + (0.15 + r() * 0.8) / STEG; const mot = vinkel(Math.atan2(k.x - S.x, k.z - S.z) - k.rikt); Object.assign(st[k.id], { styr: r() < 0.75 ? -Math.sign(mot) : r() * 2 - 1, gas: r() < 0.9 ? 1 : 0, broms: r() < 0.08 ? 1 : 0, sladd: r() < 0.25 }) }
            const u = r(); if (u < 0.0006) f.snurra(k, 1.1); else if (u < 0.0016) f.turbo(k, 1.3, h)
          }
          f.steg(karts, st, h)
          for (const k of karts) { nara = Math.min(nara, tillKart(k, S)); if (!Number.isFinite(k.x + k.z + k.vx + k.vz + k.rikt)) trasig++ }
        }
        ok(nara > 0.36 && !trasig, `sex kartar som jagar honom i tre minuter: ${h.filter((e) => e.vad === 'stopp').length} sladdar, närmast ${r2(nara)} m`)
      }
    }
    // Sakerna studsar runt honom
    for (const sak of ['boll', 'klippare', 'pol']) {
      const d = duell(30, { s0: 215.2 }), S = katt(d.b, 229.2, -0.2)
      d.fysik.fredad = S
      if (sak === 'boll') { const p = d.b.punkt(218.2, 0); d.fysik.placera(d.karts[1], p.x, p.z, Math.atan2(p.x - S.x, p.z - S.z)); d.karts[1].s = 218.2 }
      if (sak === 'pol') { const p = d.b.punkt(227.8, -0.2); d.fysik.placera(d.karts[1], d.b.punkt(231.2, -0.2).x, d.b.punkt(231.2, -0.2).z, p.rikt); d.karts[1].s = 231.2 }
      d.anv(1, sak)
      let nara = 99, efter = 0
      d.steg(sak === 'pol' ? 3 : 4, [0, 1], () => { const f = d.saker.foremal[0]; if (f) { const a = Math.hypot(f.x - S.x, f.z - S.z); nara = sak === 'pol' ? a : Math.min(nara, a); efter = d.b.narmast(f.x, f.z).s } })
      ok(nara > (sak === 'pol' ? 1.6 : 0.8), `${sak} studsar eller glider undan, som närmast ${r2(nara)} m${sak === 'klippare' ? `, och åker vidare till ${r1(efter)} m` : ''}`)
      if (sak === 'klippare') ok(efter > 238.2, 'gräsklipparen kommer förbi honom')
    }
  },
  /** Fri körning: han strosar och sätter sig, och håller sig borta från väggar. Tidskörning: han tittar bara på, tiderna är desamma. */
  siggefri() {
    const b = bana('jul', 'fri'), S0 = []
    let nara = 99, vagg = 99, gick = 0, satt = 0, mitt = 0, bytt = 0, forra = null, hopp = 0, fore = null
    for (const fro of [1, 2, 3]) {
      fore = null
      const f = foljare(b, { broms: true, arstid: 'jul' })
      regellopp({ lage: 'fri', arstid: 'jul', fro }, (k) => f(k), { tid: 240, klar: (l) => {
        const S = l.sigge
        nara = Math.min(nara, tillKart(l.karts[0], S))
        if (fore) hopp = Math.max(hopp, Math.hypot(S.x - fore[0], S.z - fore[1]))
        fore = [S.x, S.z]
        if (S.fart > 0) gick += S.fart * STEG; else { satt += STEG; if (Math.abs(S.sida) < 1.5) mitt += STEG }
        if (S.hallning !== forra) { bytt++; forra = S.hallning; for (const w of b.nara(S.x, S.z, 1.5).vaggar) vagg = Math.min(vagg, avstand(S.x, S.z, w)) }
        S0.push(S.s)
        return false
      } })
    }
    ok(nara > 0.36, `fri körning, tolv minuter: ingen rör honom (${r2(nara)} m)`)
    ok(gick > 60 && satt > 100 && mitt > 60 && hopp < 0.02, `han går ${Math.round(gick)} m, sitter ${Math.round(satt)} s, varav ${Math.round(mitt)} s mitt på vägen, och hoppar aldrig (${r2(hopp)} m)`)
    ok(vagg > 0.4, `och går inte in i något (${r2(vagg)} m)`)
    const kor2 = (utanSigge) => { const f = foljare(bana('jul'), { sladd: true, arstid: 'jul' }); return regellopp({ lage: 'tid', arstid: 'jul' }, (k) => f(k), { klar: (l) => l.fas !== 'kor' && l.tid > 1, extra: { utanSigge } }) }
    const med = kor2(false), utan = kor2(true)
    ok(!med.lopp.sigge.ute && Math.abs(med.lopp.sigge.sida) > 3 && med.lopp.karts[0].mal === utan.lopp.karts[0].mal, `tidskörning: han sitter vid kanten och tiden är densamma, ${r2(med.lopp.karts[0].mal)} s`)
    // Samma frö ger samma promenad
    const ga = (fro) => { let h = 0; ettLopp(loppval({ fro, svarighet: 'vild' }), 'van', (l) => { h = (Math.imul(h, 31) + Math.round(l.sigge.x * 1e4) + Math.round(l.sigge.z * 1e4) + Math.round(l.karts[3].x * 1e4)) | 0 }); return h }
    const [a, c, d] = [ga(5), ga(5), ga(6)]
    ok(a === c && a !== d, 'samma frö ger samma promenad, ett annat en annan')
  },
  /** Snön plogas efter en avskrift av banan (varld/mark/plogfri.ts). Flyttas banan utan den kör karten i en snövall. */
  async plogfri() {
    const { KORLINJE, BALAR } = await server.ssrLoadModule('/src/varld/mark/plogfri.ts'), { tillRam } = await server.ssrLoadModule('/src/varld/gata/mark/former.ts'), b = bana('jul')
    const till = (linjer, x, z) => { let d = 99; const p = tillRam(x, z); for (const l of linjer) for (let i = 1; i < l.length; i++) { const [a, c] = [l[i - 1], l[i]], ex = c[0] - a[0], ez = c[1] - a[1], t = Math.min(1, Math.max(0, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) / (ex * ex + ez * ez))); d = Math.min(d, Math.hypot(p[0] - a[0] - ex * t, p[1] - a[1] - ez * t)) } return d }
    const mitt = Math.max(...b.punkter.map((p) => till([KORLINJE], p.x, p.z))), halm = Math.max(...b.vaggar.filter((v) => v.slag === 'halm').map((v) => till(BALAR, (v.a[0] + v.b[0]) / 2, (v.a[1] + v.b[1]) / 2)))
    ok(mitt < 0.5, `mittlinjen är högst ${r2(mitt)} m från den plogade linjen`)
    ok(halm < 0.8, `halmbalarna är högst ${r2(halm)} m från de avskrivna raderna`)
  }
})

// --- Nattloppet på nyår ------------------------------------------------------------------------------------------
const Ny = await las('nyar'), { vagljus, tillStracka, underTak } = await las('vagljus'), { Tabla } = await server.ssrLoadModule('/src/varld/nyar/tabla.ts'), { FEST, AVFYRNING } = await server.ssrLoadModule('/src/varld/nyar/platser.ts')
/** En tablå som bara antecknar. */
const anteckna = (o = {}) => ({ mangd: 1, skede: 'vanlig', saluter: [], skott: [], avbojda: [], salut(x, z, kraft) { this.saluter.push({ x, z, kraft }) }, skjut(b, om = 0) { this.skott.push({ ...b, om }); return this.skott.length }, avboj(f) { this.avbojda.push(f) }, ...o })
/** Ett helt lopp med nattloppets fyrverkerier. Händelserna går att läsa en gång per steg, så loppet körs här i stället för i ettLopp. */
function nattlopp(val, slag, t, { forut = null, kolla, extra } = {}) {
  const l = skapaLopp(val, Ba.skapaBana(val.arstid, val.lage, true), { dator: !slag, ...extra }), sp = slag && spelaren(slag, l, val.fro), n = Ny.skapaNattlopp(t, () => forut), in_ = {}, mal = []
  l.hoppaOver()
  for (let i = 0; i < 500 / STEG && l.fas !== 'slut'; i++) {
    if (sp) in_[0] = sp()
    l.steg(in_)
    const h = l.handelser()
    n.handelser(l, h)
    for (const e of h) if (e.typ === 'mal') mal.push({ ...e, saluter: t.saluter?.length ?? 0 })
    if (kolla?.(l, n, h) === false) break
  }
  return { lopp: l, natt: n, mal }
}
/** En ljudkälla av låtsas: räknar det som är inkopplat, och minns vart varje reglage är på väg. */
class Latsasljud {
  sampleRate = 8000; currentTime = 0; state = 'suspended'; destination = {}; ute = new Set(); startade = 0; #slut = new Set()
  async resume() { this.state = 'running' }
  async suspend() { this.state = 'suspended' }
  async close() { this.state = 'closed' }
  #nod(o = {}) { const c = this, n = { ...o, till: new Set(), connect(x) { n.till.add(x); c.ute.add(n); return x }, disconnect() { n.till.clear(); c.ute.delete(n) } }; return n }
  #varde(value = 0) {
    const p = { value, mal: value, cancelScheduledValues: () => p }
    for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime']) p[m] = (v) => { if (!Number.isFinite(v) || (m[0] === 'e' && !(v > 0))) throw new Error(`${m}(${v})`); p.mal = v; return p }
    return p
  }
  #kalla(o) { const c = this, n = this.#nod({ ...o, onended: null, start() { c.startade++ }, stop(t = 0) { n.slut = Math.max(t, c.currentTime); c.#slut.add(n) } }); return n }
  createGain() { return this.#nod({ gain: this.#varde(1) }) }
  createBiquadFilter() { return this.#nod({ frequency: this.#varde(350), Q: this.#varde(1) }) }
  createStereoPanner() { return this.#nod({ pan: this.#varde() }) }
  createConvolver() { return this.#nod() }
  createWaveShaper() { return this.#nod() }
  createDynamicsCompressor() { return this.#nod(Object.fromEntries(['threshold', 'knee', 'ratio', 'attack', 'release'].map((k) => [k, this.#varde()]))) }
  createPeriodicWave() { return {} }
  createOscillator() { return this.#kalla({ frequency: this.#varde(440), detune: this.#varde(), setPeriodicWave() {} }) }
  createBufferSource() { return this.#kalla({ playbackRate: this.#varde(1) }) }
  createBuffer(k, n, takt) { const d = Array.from({ length: k }, () => new Float32Array(n)); return { duration: n / takt, length: n, sampleRate: takt, numberOfChannels: k, getChannelData: (i) => d[i] } }
  ga(dt) { this.currentTime += dt; for (const n of this.#slut) if (n.slut <= this.currentTime) { this.#slut.delete(n); n.onended?.() } }
}
Object.assign(PROV, {
  /** Saluten vid målgången: en för en själv, kraft efter placering och rekord, en liten för ledaren, och ingenting när loppet lämnas. */
  nyarsalut() {
    const kraft = (plats, tid, forut, o = {}) => Ny.malkraft({ lage: 'lopp', rekord: null, ...o }, plats, tid, o.basta ?? null, forut), efter = [1, 2, 3, 4, 5, 6].map((p) => kraft(p, 90, 80))
    ok(efter[0] === 1 && efter.every((k, i) => !i || k < efter[i - 1]) && efter[5] > 0.1, `sämre placering ger mindre salut: ${efter}`)
    ok(kraft(6, 79, 80) === 1 && kraft(3, 90, null) === efter[2], 'nytt rekord ger allt även för den som kom sist, men första loppet är inget rekord')
    ok(kraft(1, 0, null, { lage: 'tid', rekord: 30, basta: 29 }) === 1 && kraft(1, 0, null, { lage: 'tid', rekord: 30, basta: 31 }) < 0.5 && kraft(1, 0, null, { lage: 'tid', rekord: null, basta: 31 }) < 0.5, 'tidskörning: full salut bara när varvrekordet slås')
    const sedda = new Set()
    for (const [slag, svarighet, fro] of [['duktig', 'lugn', 1], ['van', 'lagom', 2], ['ovan', 'vild', 3], ['foljer', 'vild', 4]]) {
      const t = anteckna(), r = nattlopp(loppval({ arstid: 'jul', svarighet, fro }), slag, t, { forut: 1 }), jag = r.lopp.karts[0], e = r.mal.find((m) => m.kart === 0), egna = t.saluter.filter((s) => s.kraft >= 0.2), ledare = t.saluter.filter((s) => s.kraft < 0.2)
      sedda.add(jag.plats)
      ok(egna.length === 1 && egna[0].kraft === efter[e.plats - 1] && ledare.length === (e.plats === 1 ? 0 : 1), `${slag} kom ${e.plats}:a: en salut med kraft ${egna.map((s) => s.kraft)}${ledare.length ? `, och ledaren fick en liten (${ledare[0].kraft})` : ''}`)
      ok(e.plats === 1 || (t.saluter[0] === ledare[0] && r.mal[0].plats === 1), 'saluterna kommer i rätt ordning')
      const start = t.skott.filter((s) => s.slag !== 'fontan'), fontaner = t.skott.filter((s) => s.slag === 'fontan')
      ok(start.length === 2 && fontaner.length >= 2 && fontaner.length <= 4, `två raketer vid starten och ${fontaner.length} fontäner efter mållinjen`)
      ok(t.skott.every((s) => s.fran === 'malet') && t.mangd === 1, 'allt går att avboka, och dånet runt om är som förut')
      ok(r.natt.mot && r.natt.mot.x === egna[0].x, 'kameran får veta var det smäller')
      r.natt.avbryt()
      ok(t.avbojda.join() === 'malet' && r.natt.mot === null, 'när loppet lämnas avbokas det som väntar')
    }
    ok(sedda.size >= 2, `proven gav olika placeringar: ${[...sedda]}`)
    const t = anteckna(), r = nattlopp(loppval({ arstid: 'jul', lage: 'tid' }), 'van', t)
    ok(t.saluter.length === 1 && t.saluter[0].kraft === 0.4 && r.mal.length === 1, 'tidskörning: en salut')
  },
  /** Med den riktiga tablån: ett avbrutet lopp smäller inte efteråt, och ett nytt börjar om. */
  nyaravbrott() {
    const klockan = Date.parse('2026-12-30T20:00:00+01:00'), t = new Tabla(5, () => klockan), n = Ny.skapaNattlopp(t, () => null), b = Ba.skapaBana('jul', 'lopp', true)
    const l = { bana: b, tid: 80, val: loppval({ arstid: 'jul' }), karts: [{ ...nyKart(0, 'rav', true, b.start[0]), id: 0, mal: null, plats: 1, bastaVarv: 25, varv: 3 }] }, malet = () => t.igang.filter((q) => q.nr && q.fran === 'malet').length
    n.handelser(l, [{ typ: 'mal', kart: 0, plats: 1, tid: 80 }])
    for (let i = 0; i < 60; i++) t.stega(1 / 60)
    const fore = malet()
    n.avbryt()
    for (let i = 0; i < 60 * 12; i++) t.stega(1 / 60)
    ok(fore > 0 && malet() === 0 && t.smallar.filter((s) => s.fran === 'malet').length <= fore, `${fore} skott hann iväg, resten kom aldrig`)
    // Den som lämnar medan lamporna räknar ner får inte lämna himlen tyst efter sig
    n.handelser(l, [{ typ: 'rakna', n: 3 }])
    const tyst = t.mangd
    n.avbryt()
    ok(tyst === 0 && t.mangd === 1, 'lugnt på himlen medan lamporna räknar ner, som vanligt om man ger sig av')
  },
  /** Det riktiga tolvslaget mitt i ett lopp: loppet blir exakt detsamma, och det stora fyrverkeriet är orört av loppet. */
  nyartolvslag() {
    const tolv = Date.parse('2027-01-01T00:00:00+01:00'), val = loppval({ arstid: 'jul', fro: 7 })
    const summa = (r) => r.lopp.karts.map((k) => [k.x, k.z, k.rikt, k.mal, k.plats].join()).join(' ')
    const utan = nattlopp(val, 'van', anteckna())
    let t
    const klocka = (fran) => { t = new Tabla(5, () => fran + t0 * 1000); return t }
    let t0 = 0
    for (const [namn, fran] of [['mitt i loppet', tolv - 40e3], ['medan lamporna räknar ner', tolv - 2e3]]) {
      t0 = 0
      klocka(fran)
      let ner = 0, lagsta = 1, smallde = 0
      const r = nattlopp(val, 'van', t, { kolla: () => { t0 += STEG; t.stega(STEG); if (t.skede === 'tolvslag') { ner++; lagsta = Math.min(lagsta, t.mangd) } smallde = Math.max(smallde, t.igang.filter((q) => q.nr && q.fran === 'tolvslag').length) } })
      ok(summa(r) === summa(utan) && ner > 60 / STEG * 0.5, `${namn}: loppet slutar exakt likadant`)
      ok(lagsta === 1 && smallde > 3, `${namn}: hela fyrverkeriet visas (${smallde} samtidigt som mest)`)
    }
    const a = anteckna({ skede: 'nedrakning' }), n = Ny.skapaNattlopp(a, () => null), b = Ba.skapaBana('jul', 'lopp', true)
    n.handelser({ bana: b, tid: 0, val, karts: [{ varv: 0, s: 1, plats: 1, mal: null }] }, [{ typ: 'rakna', n: 2 }, { typ: 'rakna', n: 0 }])
    ok(!a.skott.length && a.mangd === 1, 'i nedräkningen skjuter loppet inga egna raketer')
  },
  /** Ingen kör på grannarna eller tårtorna, ljusen längs vägen står rätt, och julens bana är orörd. */
  nyarbana() {
    ok(Ba.skapaBana('jul', 'lopp', true) === Ba.skapaBana('jul', 'lopp') && Ba.skapaBana('jul', 'fri', true) !== Ba.skapaBana('jul', 'fri'), 'loppets bana är julens. Bara den fria har ett eget band')
    const s = JSON.stringify(Ba.skapaBana('jul', 'fri').vaggar)
    ok(s === JSON.stringify(Ba.skapaBana('jul', 'fri', false).vaggar) && s !== JSON.stringify(Ba.skapaBana('jul', 'fri', true).vaggar), 'julens fria bana är orörd')
    for (const lage of ['lopp', 'fri']) {
      const b = Ba.skapaBana('jul', lage, true), { rutor } = nabart(b), narmast = (p) => Math.min(...rutor.map(([x, z]) => Math.hypot(x - p.x, z - p.z)))
      const [f, a] = [narmast(FEST), narmast(AVFYRNING)]
      ok(f > FEST.r + 0.5 && a > AVFYRNING.r + 0.5, `${lage}: närmast grannarna kommer man ${r1(f - FEST.r)} m, närmast tårtorna ${r1(a - AVFYRNING.r)} m`)
      ok(b.gomda.every(([x, z]) => rutor.some(([u, w]) => Math.hypot(u - x, w - z) < 0.8)), `${lage}: alla pepparkakor går att nå`)
      const v = vagljus(b), iBanan = (q, r) => rutor.some(([x, z]) => Math.hypot(x - q.x, z - q.z) < r)
      ok(v.marschaller.length > 15 && !v.marschaller.some((m) => lage === 'lopp' && iBanan(m, 0.3)), `${lage}: ${v.marschaller.length} marschaller${lage === 'lopp' ? ', ingen där man kan köra' : ''}`)
      ok(v.marschaller.every((m) => b.vaggar.every((w) => !/halm|hack|staket/.test(w.slag) || tillStracka(m.x, m.z, w.a, w.b) > 1.2)), 'ingen eld nära halm, häck eller trä')
      ok(v.kappar.length > 50 && v.kappar.every((k) => { const p = b.narmast(k.x, k.z), q = b.punkter[Math.floor((p.s / b.langd) * b.punkter.length) % b.punkter.length]; return Math.abs(p.sida) > (p.sida < 0 ? q.vanster : q.hoger) - 0.5 }), `${v.kappar.length} snökäppar, alla utanför asfalten`)
      const fotter = [-1, 1].map((q) => Ny.fot(b, q)), iHus = (q) => { const m = b.punkt(b.narmast(q.x, q.z).s, 0); return underTak(q.x, q.z, 0.4) || b.vaggar.some((w) => w.slag === 'hus' && korsar(m.x, m.z, q.x, q.z, w)) }
      ok(![...fotter, ...v.marschaller].some(iHus), `${lage}: ingen eld står inne i ett hus`)
      ok(fotter.every((p) => (lage === 'fri' || !iBanan(p, 0.8)) && Math.hypot(p.x - FEST.x, p.z - FEST.z) > FEST.r + 6), `${lage}: fontänerna står utanför banan (${fotter.map((p) => `${r1(p.x)}, ${r1(p.z)}`).join(' och ')})`)
      const t = anteckna(), n = Ny.skapaNattlopp(t, () => null)
      n.handelser({ bana: b, tid: 0, val: loppval({ arstid: 'jul' }), karts: [{ id: 0, varv: 0, s: 1, plats: 1, mal: null, bastaVarv: null }] }, [{ typ: 'rakna', n: 0 }, { typ: 'mal', kart: 0, plats: 1, tid: 80 }])
      const fran = [...t.skott, ...t.saluter].map((q) => Math.abs(b.narmast(q.x, q.z).sida))
      ok(Math.min(...fran) > 23, `${lage}: raketerna startar minst ${Math.round(Math.min(...fran))} m från vägen`)
    }
  },
  /** Fri körning: den sista pepparkakan firas med en salut. */
  nyarfri() {
    const t = anteckna(), n = Ny.skapaNattlopp(t, () => null), b = Ba.skapaBana('jul', 'fri', true), l = { bana: b, tid: 60, val: loppval({ arstid: 'jul', lage: 'fri' }), karts: [{ id: 0, x: 10, z: -72, rikt: 0, varv: 0, s: 1, plats: 1, mal: null, bastaVarv: null }] }
    n.handelser(l, [{ typ: 'rakna', n: 0 }, { typ: 'hittade', kart: 0, nr: 1, kvar: 4 }])
    ok(!t.saluter.length && !t.skott.length, 'inget för en pepparkaka bland andra')
    n.handelser(l, [{ typ: 'hittade', kart: 0, nr: 2, kvar: 0 }])
    ok(t.saluter.length === 1 && t.saluter[0].kraft === 1 && t.saluter[0].z < -110, 'en full salut framför nosen när alla är hittade')
  },
  /** Paus medan lamporna räknar ner: himlen står inte tyst under tiden, och kommer tolvslaget visas hela. Den som bett om mindre rörelse får en mindre salut. */
  nyarpaus() {
    const tolv = Date.parse('2027-01-01T00:00:00+01:00'), b = Ba.skapaBana('jul', 'lopp', true), l = { bana: b, tid: -1, val: loppval({ arstid: 'jul' }), karts: [{ id: 0, varv: 0, s: 1, plats: 1, mal: null, bastaVarv: null }] }
    let nu = tolv - 14e3
    const t = new Tabla(5, () => nu), n = Ny.skapaNattlopp(t, () => null)
    n.handelser(l, [{ typ: 'rakna', n: 2 }])
    const raknar = t.mangd
    n.vila()
    let stora = 0
    for (let i = 0; i < 60 * 24; i++) { nu += 1000 / 60; t.stega(1 / 60); stora = Math.max(stora, t.igang.filter((q) => q.nr && q.fran === 'tolvslag').length) }
    ok(raknar === 0 && t.mangd === 1 && t.skede === 'tolvslag' && stora > 3, `paus på tvåan: mängden ${raknar} medan det räknas ner, ${t.mangd} i pausen, och ${stora} av de stora på en gång`)
    n.handelser(l, [{ typ: 'rakna', n: 1 }])
    ok(t.mangd === 1, 'fortsätter man under tolvslaget rörs det inte')
    const a = anteckna(), m = Ny.skapaNattlopp(a, () => null)
    m.vila(); m.handelser(l, [{ typ: 'rakna', n: 3 }]); m.vila(); m.handelser(l, [{ typ: 'rakna', n: 2 }])
    const igen = a.mangd
    m.handelser(l, [{ typ: 'rakna', n: 0 }])
    ok(igen === 0 && a.mangd === 1, 'och annars blir det lugnt igen tills lamporna slocknar')
    const halv = anteckna({ mangd: 0.5 })
    Ny.skapaNattlopp(halv, () => null).handelser(l, [{ typ: 'mal', kart: 0, plats: 1, tid: 80 }])
    ok(halv.saluter[0].kraft === 0.5, 'med mindre rörelse blir en seger en halv salut')
  },
  /** Ljudet: inget ligger kvar efter tio lopp, tyst i pausen och när det är avslaget, och tomt när spelet stängs. */
  async nyarljud() {
    const forut = [globalThis.window, globalThis.document], ORON = { x: 0, y: 1.5, z: 0, hx: 1, hz: 0 }
    let c
    globalThis.window = { AudioContext: class { constructor() { return (c = new Latsasljud()) } }, setTimeout, clearTimeout }
    globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} }
    try {
      const ljud = (await las('ljud')).skapaLjud({ arstid: 'jul', musik: false })
      let nu = Date.parse('2026-12-30T20:00:00+01:00')
      const t = new Tabla(5, () => nu), ga = (sek, niva) => { for (let i = 0; i < sek * 60; i++) { nu += 1000 / 60; t.stega(1 / 60); ljud.smallar(t, niva); c.ga(1 / 60) } }
      ljud.starta(); ljud.oron = ORON
      await new Promise((r) => setTimeout(r))
      ljud.smallar(t, 1) // hämtar ljuden
      await server.ssrLoadModule('/src/varld/nyar/ljud.ts'); await new Promise((r) => setTimeout(r, 50))
      const fore = new Set(c.ute)
      ljud.smallar(t, 1)
      const ut = [...c.ute].find((n) => !fore.has(n)), kvar = []
      for (let varv = 1; varv <= 10; varv++) {
        const l = skapaLopp(loppval({ arstid: 'jul', fro: varv }), Ba.skapaBana('jul', 'lopp', true), { dator: true }), n = Ny.skapaNattlopp(t, () => null)
        l.hoppaOver()
        for (let i = 0; i < 200 * 60 && l.fas !== 'slut'; i++) {
          l.steg({}); l.steg({})
          const h = l.handelser(), k = l.karts[0]
          n.handelser(l, h)
          ORON.x = k.x; ORON.z = k.z
          ljud.uppdatera(l, h, 1 / 60, 0)
          ga(1 / 60, 1)
        }
        n.avbryt(); ljud.tyst()
        t.mangd = 0; ga(16, 1); t.mangd = 1 // tills det sista skottet har tystnat
        kvar.push(c.ute.size)
      }
      ok(c.startade > 2000 && kvar.every((n) => n === kvar[0]), `tio lopp och ${c.startade} ljud: ${kvar[0]} noder kvar efter det första, ${kvar[9]} efter det sista`)
      const hors = ut.gain.mal
      ga(1, 0)
      ok(hors > 0 && ut.gain.mal === 0, `nivån är ${hors} i loppet och ${ut.gain.mal} i pausen`)
      ljud.pa = false
      await new Promise((r) => setTimeout(r, 420)) // tonar ut och somnar
      const innan = c.startade, skjut = () => { for (let i = 0; i < 6; i++) t.skjut({ slag: 'pion', x: ORON.x + 40, z: ORON.z, stig: 1 }, i * 0.5) }
      skjut(); ga(6, 1)
      const av = c.startade - innan
      ljud.pa = true
      await new Promise((r) => setTimeout(r))
      ga(0.1, 1)
      const gamla = c.startade - innan
      skjut(); ga(6, 1)
      ok(!av && !gamla && c.startade > innan, `avslaget: ${av} ljud på sex sekunder, ${gamla} gamla när det slås på, sedan hörs de igen (${c.startade - innan})`)
      t.mangd = 0; ga(16, 1)
      ljud.kasta()
      ok(c.state === 'closed' && !c.ute.size, `när spelet stängs är ${c.ute.size} noder kvar`)
    } finally { [globalThis.window, globalThis.document] = forut }
  }
})

// --- De långa banorna ------------------------------------------------------------------------------------------------------------
// Samma prov för alla banor utom gatan (se banprov.mjs): först provbanan, som inte finns i spelet, sedan alla i banor/lista.ts som är byggda.
//   node verktyg/spelprov.mjs lang            alla prov på alla långa banor
//   BANA=stora node verktyg/spelprov.mjs lang  bara en av dem. BANA=prov är provbanan
const { banprov } = await import('./banprov.mjs'), { ritning: PROVRITNING, PLATSER: PROVPLATSER } = await import('./provbana.mjs'), { byggBana } = await las('banor/bygge'), { BANID } = await las('banor/lista')
const lang = banprov({ ok, fysik: Fy, lopp: await las('lopp'), saker: Sa, typer: await las('typer'), slump }), provbanor = new Map()
const provbanan = (arstid = 'dag', lage = 'lopp') => { const n = `${arstid} ${lage}`; if (!provbanor.has(n)) provbanor.set(n, byggBana(PROVRITNING, arstid, lage, false)); return provbanor.get(n) }
const LANGA = [['prov', provbanan], ...BANID.filter((id) => id !== 'gatan' && Ba.arByggd(id)).map((id) => [id, (arstid = 'dag', lage = 'lopp') => Ba.skapaBana(arstid, lage, false, id)])].filter(([id]) => !process.env.BANA || process.env.BANA === id)
/** Samma slinga med två meter mellan punkterna. */
const jamn = (l) => { const ut = []; let kvar = 0; l.forEach((a, i) => { const c = l[(i + 1) % l.length], d = Math.hypot(c[0] - a[0], c[1] - a[1]); for (; kvar < d; kvar += 2) ut.push(a.map((v, j) => v + ((c[j] - v) * kvar) / d)); kvar -= d }); return ut.slice(0, kvar < 1 ? undefined : -1) }
const paAlla = (f) => () => { for (const [id, bygg] of LANGA) { console.log(`  ${id}`); f(bygg, id) } }
Object.assign(PROV, {
  langform: paAlla((b) => { for (const [arstid, lage] of [['dag', 'lopp'], ['jul', 'lopp'], ['dag', 'fri']]) { lang.form(b(arstid, lage)); lang.tat(b(arstid, lage)) } }),
  /** En bana med bara en linje: inga paket, ramper, genvägar, delningar, bullar eller Sigge. */
  langenkel() {
    const slinga = (skala = 1) => Array.from({ length: 180 }, (_, i) => { const v = (i / 180) * 2 * Math.PI, d = (55 + 12 * Math.sin(3 * v)) * skala; return [d * Math.sin(v), -d * Math.cos(v), 3] })
    const enkel = byggBana({ id: 'stora', utanVarlden: true, mark: () => 0, linje: slinga() }, 'dag', 'lopp', false)
    ok(!enkel.korsar && enkel.vaggar.every((w) => w.slag === 'grans'), `${r1(enkel.langd)} m, ${enkel.vaggar.length} bitar band`)
    const nekas = (ritning, vad) => { let sagt = ''; try { byggBana({ id: 'stora', utanVarlden: true, mark: () => 0, linje: slinga(), ...ritning }, 'dag', 'lopp', false) } catch (e) { sagt = e.message } ok(sagt.startsWith('Banan stora: '), `${vad} går inte att bygga: "${sagt}"`) }
    nekas({ linje: slinga(0.12) }, 'en för tvär kurva')
    nekas({ hopp: [{ kant: 100 }] }, 'ett hopp över ingenting')
    nekas({ linje: jamn(slinga(10)), hopp: [{ kant: 100, landning: 118 }] }, 'ett för långt hopp')
    nekas({ paket: [{ s: 50, sidor: [4.2] }] }, 'ett paket i bandet')
    nekas({ omgivning: { murar: [[[-70, -44], [70, -44]]] } }, 'en mur tvärs över vägen')
    nekas({ linje: slinga().filter((_, i) => i % 4 === 0) }, 'en för gles linje')
    nekas({ linje: slinga().map(([x, z]) => [x, z]) }, 'en linje utan bredd')
    nekas({ delningar: [{ fran: 60, till: 50, sida: 1 }] }, 'en delning som slutar före den börjar')
    nekas({ linje: slinga().map(([x, z]) => [x, z, 1.8]), delningar: [{ fran: 50, till: 60, sida: 1 }] }, 'en delning på en smal stig')
    nekas({ halm: [[[-6, -1.35], [-3, -1.35]]] }, 'halm på startrutorna')
    nekas({ genvag: { s: 100, ramp: 0, bage: 8, efter: [], senast: 0 } }, 'en genväg över en ramp som inte finns')
    const om = byggBana({ id: 'stora', utanVarlden: true, mark: () => 0, linje: slinga(), paket: [{ s: -30, sidor: [0] }], sigge: [{ s: 200, hem: [-4, 4], varning: 80, fran: 0, skylt: [170, 3.8] }, { s: 90, hem: [-4, 4], varning: 80, fran: 0, skylt: [60, 3.8] }] }, 'dag', 'lopp', false)
    ok(Math.abs(om.paket[0].s - (om.langd - 30)) < 1e-6 && om.sigge[0].s === 90, 'sträckor före mållinjen räknas om, och Siggeplatserna ställs i ordning')
    lang.tat(enkel)
    lang.helaLopp(enkel, { fron: [1, 2], varv: 2 })
    lang.spelaren(enkel)
  },
  /** En åtta: banan korsar sig själv i samma plan. Där är det öppet, alla är i vägen för varandra, och den som svänger fel kommer tillbaka. */
  langplan() {
    // Två cirklar som möts i mållinjens motsats: en lemniskata, 3,2 m till kanten
    const N = 230, atta = Array.from({ length: N }, (_, i) => { const v = (i / N) * 2 * Math.PI + 0.6; return [70 * Math.sin(v), 38 * Math.sin(2 * v), 3.2] }), b = byggBana({ id: 'stora', utanVarlden: true, mark: () => 0, linje: jamn(atta), paket: [{ s: 60, sidor: [-1, 1] }] }, 'dag', 'lopp', false)
    const [K] = lang.plankorsningar(b), f = Fy.skapaFysik(b, { arstid: 'dag' }), h = []
    ok(!!K && b.korsar, `${r1(b.langd)} m, korsar sig vid ${Math.round(K.a)} och ${Math.round(K.b)}`)
    lang.tat(b)
    const karts = [lang.stall(b, f, K.a - 10, 0, { id: 0, fart: 9 }), lang.stall(b, f, K.b - 10, 0, { id: 1, fart: 9, vem: 'alg' })], kor = karts.map(() => lang.folj(b, { fart: 9 }))
    for (let i = 0; i < 2 / STEG; i++) f.steg(karts, { 0: kor[0](karts[0]), 1: kor[1](karts[1]) }, h)
    ok(h.some((e) => e.typ === 'krock' && e.mot === 'kart'), 'två som möts i korsningen krockar')
    // Hoppar in på den andra vägen och kör vidare där
    for (const lage of ['tid', 'fri']) {
      const s0 = K.a - 4, l = skapaLopp({ lage, forare: 'rav', svarighet: 'lagom', varv: 1, arstid: 'dag', hjalpratt: false, fro: 3, spoke: null }, { ...b, start: b.start.map(() => ({ ...b.punkt(s0), s: s0 })) }), k = l.karts[0]
      l.hoppaOver()
      let egen = K.b + 6, lyft = null, borta = 0
      for (let i = 0; i < 14 / STEG && lyft === null; i++) {
        egen = b.narmast(k.x, k.z, Math.floor((egen / b.langd) * b.punkter.length) % b.punkter.length).s
        const p = b.punkt(egen + 6), fel = Fy.vinkel(Math.atan2(k.x - p.x, k.z - p.z) - k.rikt)
        l.steg({ 0: { styr: Math.max(-1, Math.min(1, -3 * fel)), gas: k.fart < 8 ? 1 : 0, broms: 0, sladd: false, sak: false, bakat: false, tillbaka: false } })
        if (Math.abs(k.s - egen) < 1 && Math.abs(k.s - K.a) > 20) borta += STEG
        if (l.handelser().some((e) => e.typ === 'tillbaka')) lyft = k.s
      }
      ok(borta > 1 && (lage === 'fri' ? lyft === null : lyft !== null && Math.abs(lyft - K.a) < 12), lage === 'fri' ? 'i fri körning får man svänga in på den andra vägen' : `den som svänger fel lyfts tillbaka till korsningen (${lyft === null ? 'aldrig' : Math.round(lyft)})`)
    }
    lang.helaLopp(b, { fron: [1, 2], varv: 2 })
  },
  langvaningar: paAlla((b) => { lang.vaningar(b('dag'), 'dag'); lang.vaningar(b('jul'), 'jul') }),
  langskilda() {
    paAlla((b) => lang.skilda(b()))()
    // Bollen nere i tunneln märker inte Sigge på vägen ovanpå, och en ramp får inte stå där: den har bara en våning
    const nere = PROVPLATSER.genom, uppe = PROVPLATSER.ovanpa, b = byggBana({ ...PROVRITNING, losa: [{ slag: 'boll', s: nere, sida: 0 }], paket: [], turbo: [] }, 'dag', 'lopp', false), p = b.punkt(nere)
    const rullar = (katt) => { const f = Fy.skapaFysik(b, { arstid: 'dag' }), k = lang.stall(b, f, nere - 8, 0, { fart: 9 }), kor = lang.folj(b); f.fredad = katt; for (let i = 0; i < 1.6 / STEG; i++) f.steg([k], { 0: kor(k) }, []); const l = f.losa.find((o) => o.slag === 'boll'); return `${r2(l.x)}, ${r2(l.z)}` }
    const katt = (s) => ({ x: p.x, z: p.z + 2, y: b.hojd(p.x, p.z, b.profil(s)), s, sida: 0, vx: 0, vz: 0, ute: true, besok: 1, mal: 0 })
    ok(rullar(null) === rullar(katt(uppe)) && rullar(null) !== rullar(katt(nere)), 'bollen i tunneln märker inte Sigge på vägen ovanpå, men när han sitter i vägen')
    let sagt = ''
    try { byggBana({ ...PROVRITNING, ramper: [{ s: uppe, sida: 0 }] }, 'dag', 'lopp', false) } catch (e) { sagt = e.message }
    ok(sagt.includes('tunnel'), `en ramp ovanpå tunneln går inte att bygga: "${sagt}"`)
  },
  langhopp: paAlla((b) => lang.hoppen(b())),
  langspelare: paAlla((b) => lang.spelaren(b())),
  langlopp: paAlla((b, id) => lang.helaLopp(b(), { fron: id === 'prov' ? [1, 2, 3, 4] : [1, 2], varv: id === 'prov' ? 2 : undefined }))
})

const valda = Object.entries(PROV).filter(([namn]) => !arg.length || arg.some((a) => namn.includes(a)))
for (const [namn, prov] of valda) { console.log(namn); const t = performance.now(); try { await prov() } catch (e) { fel++; console.log('  FEL ', e) } console.log(`       ${Math.round(performance.now() - t)} ms`) }
console.log(fel ? `\n${fel} fel` : '\nAllt stämmer')
await server.close()
process.exit(fel ? 1 : 0)
