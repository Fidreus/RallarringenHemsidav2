// Gör data/trakten-hus.json, tabellen över husen runt om (src/varld/trakten/hus.ts): node verktyg/trakten_hus.mjs
// Indata: de uppmätta husen i data/matning/trakten-hus-matt.json, kartans byggnader (data/karta.json) och banornas linjer (data/banor/).
// Ta med en ny bana och kör igen, så kommer husen längs den med.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const ROT = fileURLToPath(new URL('..', import.meta.url))
const las = (f) => JSON.parse(readFileSync(`${ROT}${f}`))
const vite = await createServer({ root: ROT, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
const mod = (f) => vite.ssrLoadModule(`/src/varld/${f}`)
const { husplan, rektanglar, riktning } = await mod('grannar/plan.ts')
const { bakhus } = await mod('gata/husB/runtom.ts')
const { RACKVIDD } = await mod('gata/mark/former.ts')
const { slump } = await mod('slump.ts')

/** Så nära en bana att huset ska vara med. */
const NARA_BANA = 110
// Banornas linjer: data/banor/<id>.json, eller en lista med punkter som anges på kommandoraden
const banor = existsSync(`${ROT}data/banor`) ? readdirSync(`${ROT}data/banor`).filter((f) => f.endsWith('.json')).map((f) => las(`data/banor/${f}`).linje) : []
if (process.argv[2]) banor.push(JSON.parse(readFileSync(process.argv[2])).B)
if (!banor.length) throw new Error('Ingen bana i data/banor. Ange en fil med punkter.')
const punkter = banor.flat()
const narmast = ([x, z]) => punkter.reduce((b, p) => { const d = Math.hypot(p[0] - x, p[1] - z); return d < b[0] ? [d, p] : b }, [Infinity])

const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000
const mitt = (k) => [k.reduce((s, p) => s + p[0], 0) / k.length, k.reduce((s, p) => s + p[1], 0) / k.length]
const enhet = ([x, z]) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l] }
const prick = (a, b) => a[0] * b[0] + a[1] * b[1]
const VADER = { n: [0, -1], o: [1, 0], s: [0, 1], v: [-1, 0] }
const SIDOR = { z1: [0, 1], x1: [1, 0], z0: [0, -1], x0: [-1, 0] }
/** Husets fyra huvudriktningar ur konturen. */
const fyra = (k) => { const v = riktning(k); return [0, 1, 2, 3].map((i) => [Math.cos(v + (i * Math.PI) / 2), Math.sin(v + (i * Math.PI) / 2)]) }
const utmed = (k, d) => { const p = k.map((q) => prick(q, d)); return Math.max(...p) - Math.min(...p) }
const bast = (lista, f) => lista.reduce((a, b) => (f(b) > f(a) ? b : a))

/** Husets ram: origo mitt i konturen och ez åt framsidan. */
function ramen(o, ez) {
  const ex = [ez[1], -ez[0]]
  return { o, ex, ez, in: (p) => [prick([p[0] - o[0], p[1] - o[1]], ex), prick([p[0] - o[0], p[1] - o[1]], ez)], rikt: (d) => [prick(d, ex), prick(d, ez)] }
}
const ruta = (p) => [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))]
/** Sidan (z1 = framsidan) som vetter mest åt ett håll, i husets ram. */
const sidan = (R, d, bara) => { const l = R.rikt(d); return bast((bara ?? Object.keys(SIDOR)).slice(), (s) => prick(SIDOR[s], l)) }
const tvars = (langs) => (langs === 'x' ? ['z0', 'z1'] : ['x0', 'x1'])
const gavlar = (langs) => (langs === 'x' ? ['x0', 'x1'] : ['z0', 'z1'])

// ---- De uppmätta husen ----
const VIT = '#ecebe4'
/** Hur långt taket går ut: [vid långsidan, vid gaveln]. */
const UT = { villaLang: [0.5, 0.18], villaGavel: [0.5, 0.18], parhus: [0.5, 0.18], loftgang: [0.5, 0.3], radhus: [0.45, 0.25], vitVilla: [0.45, 0.3], plommon: [0.45, 0.25], gronVilla: [0.4, 0.3], villaNorr: [0.4, 0.3], carport: [0.12, 0.12], dubbelgarage: [0.25, 0.2], forrad: [0.2, 0.2], bod: [0.2, 0.15], garage: [0.2, 0.15], hoghus: [0.25, 0.25], lamell: [0.3, 0.25], loftgangHog: [0.35, 0.3], tegel: [0.45, 0.35], affar: [0.25, 0.25], gulvit: [0.45, 0.35] }
const VAN = { villaLang: 2, villaGavel: 2, parhus: 2, loftgang: 2, radhus: 2, vitVilla: 1, plommon: 2, gronVilla: 1, villaNorr: 1, carport: 1, dubbelgarage: 1, forrad: 1, bod: 1, garage: 1 }

/** Vart framsidan (entrén) vetter. Se data/matning för hur husen ligger. */
function framat(h, k, o, nockD) {
  const F = fyra(k), tillBanan = enhet([narmast(o)[1][0] - o[0], narmast(o)[1][1] - o[1]]), at = (d, ur = F) => bast(ur, (f) => prick(f, d))
  // Långsidorna ligger tvärs husets långa håll
  const lang = () => { const l = bast(F, (f) => (nockD ? Math.abs(prick(f, nockD)) : utmed(k, f))); return F.filter((f) => Math.abs(prick(f, l)) < 0.5) }
  switch (h.typ) {
    case 'villaLang': case 'parhus': return at(tillBanan, lang())
    case 'villaGavel': return at(VADER.s, lang())
    case 'carport': return at(tillBanan, F.filter((f) => !lang().includes(f)))
    case 'dubbelgarage': return at(tillBanan, nockD ? F.filter((f) => Math.abs(prick(f, nockD)) > 0.5) : F)
    case 'loftgang': case 'loftgangHog': return at(h.loftgang)
    case 'radhus': return at(h.id > 778086000 ? VADER.n : VADER.o, lang())
    case 'vitVilla': {
      const bak = h.vinkel ? enhet([mitt(h.vinkel)[0] - o[0], mitt(h.vinkel)[1] - o[1]]) : h.uterum && VADER[h.uterum.sida] ? VADER[h.uterum.sida] : VADER.v
      const l = lang()
      return at([-bak[0], -bak[1]], l)
    }
    case 'plommon': case 'gronVilla': return at(VADER.v, lang())
    case 'villaNorr': return at(VADER.s, lang())
    case 'hoghus': return at(VADER.n)
    default: return at(tillBanan)
  }
}

function uppmatt(h) {
  if (h.delar) return hoghus(h)
  const k = h.kontur, o = mitt(h.vagg ?? k), nockD = h.nocklinje && enhet([h.nocklinje[1][0] - h.nocklinje[0][0], h.nocklinje[1][1] - h.nocklinje[0][1]])
  const R = ramen(o, framat(h, h.vagg ?? k, o, nockD)), ut = UT[h.typ], gissat = []
  let rutor
  if (h.vagg) rutor = [ruta(h.vagg.map(R.in))]
  else {
    // Konturen är ungefär takets ytterkant: väggen ligger strax innanför
    const inat = h.typ === 'loftgang' ? 0.4 : 0.15
    rutor = rektanglar(k.map(R.in)).map((q) => [q.x0 + inat, q.x1 - inat, q.z0 + inat, q.z1 - inat])
  }
  if (!rutor.length) return null
  const langsAv = (r, d) => (d ? (Math.abs(R.rikt(d)[0]) > 0.7 ? 'x' : 'z') : r[1] - r[0] >= r[3] - r[2] ? 'x' : 'z')
  const slag = h.platt ? 'platt' : h.typ === 'carport' || (h.typ === 'forrad' && h.hog) ? 'pulpet' : 'sadel'
  const delar = rutor.map((r, i) => {
    const langs = langsAv(r, i ? null : nockD), d = { r: r.map(r2), fot: h.takfot, nock: slag === 'platt' ? h.takfot : h.nock ?? h.takfot + 1, slag, langs, ut: slag === 'platt' ? [0.1, 0.1] : ut }
    if (slag === 'pulpet') d.hog = sidan(R, VADER[h.hog ?? 'n'], tvars(langs))
    return d
  })
  if (h.vinkel) {
    // Den utskjutande delen går in i huvuddelen
    const v = ruta(h.vinkel.map(R.in)), m = delar[0].r
    if (v[3] <= m[2] + 0.6) v[3] = m[2] + 1; else if (v[2] >= m[3] - 0.6) v[2] = m[3] - 1
    delar.push({ r: v.map(r2), fot: h.takfot, nock: r2(h.takfot + (h.nock - h.takfot) * 0.85), slag: 'sadel', langs: delar[0].langs === 'x' ? 'z' : 'x', ut: [0.4, 0.25] })
  }
  if (h.typ === 'carport') {
    // Öppen mot gatan, förråd i andra änden
    const d = delar[0], [a, b] = gavlar(d.langs), mot = prick(SIDOR[a], R.rikt(enhet([narmast(o)[1][0] - o[0], narmast(o)[1][1] - o[1]]))) > 0 ? a : b, lang = d.langs === 'x' ? d.r[1] - d.r[0] : d.r[3] - d.r[2]
    d.oppen = [mot, r2(Math.max(2, lang - 2.6))]
  }
  if (h.typ === 'dubbelgarage') { const d = delar[0]; d.oppen = ['z1', r2(d.r[3] - d.r[2] - 0.35)] }
  if (h.osaker) gissat.push('mått', 'färg')
  const ute = { id: h.id, typ: h.typ, ram: [...o.map(r2), ...R.ez.map((x) => +x.toFixed(4))], kontur: k, delar, vaningar: h.vaningar ?? VAN[h.typ] ?? 1, fasad: h.fasad, tak: h.tak }
  if (h.accent) ute.accent = h.accent
  if (h.uterum) ute.uterum = { sida: h.uterum.sida === 'vinkel' ? 'z0' : sidan(R, VADER[h.uterum.sida]), tak: h.uterum.tak }
  if (h.sol) ute.sol = { sida: sidan(R, VADER[h.sol.sida], tvars(delar[0].langs)), rader: h.sol.rader }
  if (gissat.length) ute.gissat = gissat
  return ute
}

/** Höga husen: kroppar med egna färger, givna som hörn i världen. */
function hoghus(h) {
  const alla = h.delar.flatMap((d) => d.ruta), o = mitt(alla), F = fyra(h.delar[0].ruta), R = ramen(o, bast(F, (f) => -f[1]))
  // Namnen i indatan: 'bak' = gaveln mot norr, 'u0' = mot väster, 'v1' = nedåt i husets egen ram
  const VAGA = { bak: VADER.n, u0: VADER.v, v1: VADER.s }
  const delar = h.delar.map((k) => ({ r: ruta(k.ruta.map(R.in)).map(r2), fot: h.takfot, nock: h.nock, slag: 'sadel', langs: Math.abs(R.rikt(k.langs)[0]) > 0.7 ? 'x' : 'z', ut: UT.hoghus, fasad: k.fasad, ...(k.glas ? { glas: k.glas.split(',').map((s) => sidan(R, VAGA[s])) } : {}) }))
  return { id: h.id, typ: 'hoghus', ram: [...o.map(r2), ...R.ez.map((x) => +x.toFixed(4))], kontur: h.delar[0].ruta, delar, vaningar: h.vaningar, fasad: delar[0].fasad, tak: h.tak, gissat: ['fasaderna mot söder och öster'] }
}

// ---- Kartans övriga hus, i samma stil som de enkla hus de ersätter (gata/husB/runtom.ts) ----
const karta = las('data/karta.json').byggnader
function ur(b, egna) {
  const { h, trakt } = b, r = slump(h.id % 100003), smatt = b.yta < 45, { o, ez } = h.plats, byggnad = karta.find((q) => q.id === h.id), k = byggnad.kontur.map((p) => p.map(r2))
  const bas = { id: h.id, ram: [...o.map(r2), ...ez.map((x) => +x.toFixed(4))], kontur: k, gissat: ['färg', 'höjd', 'tak', 'fönster'] }
  const rutor = (ut) => h.delar.map((d) => ({ d, r: [d.x0 + ut[1], d.x1 - ut[1], d.z0 + ut[0], d.z1 - ut[0]] }))
  if (egna) {
    const R = ramen(o, ez), inne = rektanglar(k.map(R.in)).map((q) => ({ d: q }))
    const delar = inne.map(({ d }) => { const langs = d.x1 - d.x0 >= d.z1 - d.z0 ? 'x' : 'z', ut = UT[egna.typ], gx = langs === 'x' ? ut[1] : ut[0], gz = langs === 'x' ? ut[0] : ut[1]; return { r: [d.x0 + gx, d.x1 - gx, d.z0 + gz, d.z1 - gz].map(r2), fot: egna.takfot, nock: egna.typ === 'affar' ? egna.takfot : egna.nock, slag: egna.typ === 'affar' ? 'platt' : 'sadel', langs, ut: egna.typ === 'affar' ? [0.25, 0.25] : ut } })
    if (egna.typ === 'affar') {
      // Det platta taket har en rest del med brunrött sadeltak mitt på
      const m = delar[0].r, bx = (m[1] - m[0]) * 0.5, bz = (m[3] - m[2]) * 0.4, cx = (m[0] + m[1]) / 2, cz = (m[2] + m[3]) / 2, langs = bx > bz ? 'x' : 'z'
      delar.push({ r: [cx - bx / 2, cx + bx / 2, cz - bz / 2, cz + bz / 2].map(r2), fot: egna.takfot + 0.2, nock: egna.nock, slag: 'sadel', langs, ut: [0.3, 0.3], takfarg: '#7a4035' })
    }
    const { karta: _, takfot, nock, ...rest } = egna
    return { ...bas, ...rest, delar, gissat: ['fönster'] }
  }
  if (trakt === 'radhus') {
    const garage = !smatt && (h.slag === 'garage' || r() < 0.04)
    r()
    const fasad = ['#2a2826', '#312d2a', '#262729'][Math.floor(r() * 3)], hogx = r() < 0.5 ? 'x1' : 'x0', hogz = r() < 0.5 ? 'z1' : 'z0'
    const delar = h.delar.map((d, i) => { const bred = d.x1 - d.x0 > d.z1 - d.z0, stor = (d.x1 - d.x0) * (d.z1 - d.z0) > 55, fot = smatt ? 2.1 : stor ? 2.65 : 2.35, stig = smatt ? 0.25 : stor ? 0.75 : 0.35; return { r: [d.x0 + 0.12, d.x1 - 0.12, d.z0 + 0.12, d.z1 - 0.12].map(r2), fot: r2(fot + i * 0.02), nock: r2(fot + stig), slag: 'pulpet', langs: bred ? 'x' : 'z', ut: [0.12, 0.12], hog: bred ? hogz : hogx } })
    return { ...bas, typ: smatt ? 'bod' : garage ? 'garage' : 'svartRadhus', delar, vaningar: 1, fasad, tak: '#585a5c' }
  }
  // Stora byggnader med flera våningar (kartan säger lägenheter): tegel i tre till fyra våningar
  const lagenheter = byggnad.slag === 'apartments' && b.yta > 250, bod = byggnad.slag === 'garage' || byggnad.slag === 'shed'
  const tva = !smatt && !bod && (trakt === 'falu' || trakt === 'langa' || b.yta > 150), ladan = trakt === 'villa' && r() < 0.3
  const fasad = lagenheter ? (r() < 0.5 ? '#8a4636' : '#b89570') : trakt === 'falu' ? '#7c2d24' : trakt === 'langa' ? ['#e6d9ae', '#e9e4d4', '#e3cf9a', '#e8e6df'][Math.floor(r() * 4)] : ['#8b2c22', '#e6e3d8', '#8b2c22', '#d9c48c', '#5d6a6c', '#3a3a3c', '#e2ddcf', '#a9a596'][Math.floor(r() * 8)]
  const tak = lagenheter ? '#5f4038' : trakt === 'falu' ? '#6f554d' : trakt === 'langa' ? '#a35a45' : r() < 0.3 ? '#4a4644' : '#8f5447'
  const ut = smatt ? [0.25, 0.2] : [0.5, 0.35]
  const delar = rutor([0, 0]).map(({ d }) => { const bred = d.x1 - d.x0 >= d.z1 - d.z0, kort = Math.min(d.x1 - d.x0, d.z1 - d.z0), fot = smatt ? 2.2 : lagenheter ? 10.5 : tva && kort > 5.5 ? 5.2 : 2.6, tan = smatt ? 0.4 : ladan ? 0.85 : trakt === 'langa' || lagenheter ? 0.42 : 0.5, gx = bred ? ut[1] : ut[0], gz = bred ? ut[0] : ut[1]; return { r: [d.x0 + gx, d.x1 - gx, d.z0 + gz, d.z1 - gz].map(r2), fot, nock: r2(fot + (kort / 2) * tan), slag: 'sadel', langs: bred ? 'x' : 'z', ut } })
  return { ...bas, typ: smatt ? 'bod' : bod ? 'garage' : lagenheter ? 'gulvit' : trakt === 'falu' ? 'falu' : trakt === 'langa' ? 'langa' : 'villa', delar, vaningar: lagenheter ? 4 : tva ? 2 : 1, fasad, tak }
}

// ---- Sätt ihop ----
const matt = las('data/matning/trakten-hus-matt.json')
const hus = matt.hus.map(uppmatt).filter(Boolean)
const tagna = new Set(hus.map((h) => h.id))
const inuti = (k, [x, z]) => { let t = false; k.forEach((a, i) => { const b = k[(i + 1) % k.length]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) t = !t }); return t }
// Kartans hus som inte hör till gatan, inom räckvidden för de enkla husen eller nära en bana
const enkla = new Set(bakhus(RACKVIDD).map((b) => b.h.id))
for (const b of bakhus(1e4)) {
  const { h } = b
  if (tagna.has(h.id) || matt.hus.some((q) => q.vagg && inuti(q.vagg, h.plats.o))) continue
  if (!enkla.has(h.id) && narmast(h.plats.o)[0] > NARA_BANA) continue
  const egna = matt.karta.find((q) => q.karta === h.id), ut = ur(b, egna)
  if (!ut.delar.length) continue
  hus.push(ut); tagna.add(h.id)
}
// Uppmätta kartbyggnader som de enkla husen aldrig tog med (för stora eller utanför)
for (const egna of matt.karta) {
  if (tagna.has(egna.karta)) continue
  const h = husplan(1e4).ovriga.find((q) => q.id === egna.karta)
  if (h) hus.push(ur({ h, trakt: 'villa', yta: 500 }, egna))
}
writeFileSync(`${ROT}data/trakten-hus.json`, '{\n "_om": "Husen runt om (src/varld/trakten/hus.ts). Gjord av verktyg/trakten_hus.mjs: rätta i data/matning/trakten-hus-matt.json och kör om. ram = [x, z, framåt x, framåt z]; delar.r = väggarna [x0, x1, z0, z1] i husets ram (z1 = framsidan); fot och nock över golvet.",\n "hus": [\n' + hus.map((h) => '  ' + JSON.stringify(h)).join(',\n') + '\n ]\n}\n')
console.log(`${hus.length} hus`, hus.reduce((a, h) => ((a[h.typ] = (a[h.typ] ?? 0) + 1), a), {}))
await vite.close()
