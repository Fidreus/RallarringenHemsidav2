// Hämtar OpenStreetMap-data runt Rallarringen och skriver:
//   data/karta.json  – geometri i lokala meter för 3D-världen
//   docs/karta.svg   – översiktskarta med husnummer och fasadfärg
// Kör: node scripts/bygg-karta.mjs [sparad-osm.json]
import { readFileSync, writeFileSync } from 'node:fs'

const ORIGO = { E: 487920, N: 6307620 } // SWEREF 99 TM. x = öst, z = söder (three.js), 1 enhet = 1 m
const BBOX = '14.7965,56.9095,14.8060,56.9145'
const GATA = 'Rallarringen'

// WGS84 -> SWEREF 99 TM (Gauss-Krüger, Lantmäteriets formler)
function sweref(lat, lon) {
  const a = 6378137, f = 1 / 298.257222101, e2 = f * (2 - f), n = f / (2 - f)
  const ah = (a / (1 + n)) * (1 + n ** 2 / 4 + n ** 4 / 64), k0 = 0.9996, r = Math.PI / 180
  const A = e2, B = (5 * e2 ** 2 - e2 ** 3) / 6, C = (104 * e2 ** 3 - 45 * e2 ** 4) / 120, D = (1237 * e2 ** 4) / 1260
  const p = lat * r, l = (lon - 15) * r, s = Math.sin(p) ** 2
  const ps = p - Math.sin(p) * Math.cos(p) * (A + B * s + C * s ** 2 + D * s ** 3)
  const xi = Math.atan2(Math.tan(ps), Math.cos(l)), et = Math.atanh(Math.cos(ps) * Math.sin(l))
  const b = [n / 2 - (2 * n ** 2) / 3 + (5 * n ** 3) / 16, (13 * n ** 2) / 48 - (3 * n ** 3) / 5, (61 * n ** 3) / 240]
  let N = xi, E = et
  b.forEach((v, i) => {
    const k = 2 * (i + 1)
    N += v * Math.sin(k * xi) * Math.cosh(k * et)
    E += v * Math.cos(k * xi) * Math.sinh(k * et)
  })
  return { E: k0 * ah * E + 500000, N: k0 * ah * N }
}

const osm = process.argv[2]
  ? JSON.parse(readFileSync(process.argv[2], 'utf8'))
  : await fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${BBOX}`).then((r) => {
      if (!r.ok) throw new Error(`OSM svarade ${r.status}`)
      return r.json()
    })

const rund = (v) => Math.round(v * 100) / 100
const noder = new Map(), vagar = []
for (const e of osm.elements) {
  if (e.type === 'node') {
    const s = sweref(e.lat, e.lon)
    noder.set(e.id, { p: [rund(s.E - ORIGO.E), rund(ORIGO.N - s.N)], tags: e.tags ?? {} })
  } else if (e.type === 'way') vagar.push({ ...e, tags: e.tags ?? {} })
}
const linje = (w) => w.nodes.map((id) => noder.get(id).p)

// Adressnoderna sitter på husväggen (entrén) och delas med byggnadens kontur
const entre = new Map()
for (const [id, n] of noder) if (n.tags['addr:street'] === GATA) entre.set(id, { nr: Number(n.tags['addr:housenumber']), p: n.p })

const byggnader = vagar.filter((w) => w.tags.building).map((w) => {
  const e = w.nodes.map((id) => entre.get(id)).find(Boolean)
  return { id: w.id, slag: w.tags.building, ...(e && { nr: e.nr, entre: e.p }), kontur: linje(w).slice(0, -1) }
})
// Garage/uthus som delar hörn med ett hus på gatan hör till det huset
const nodTillNr = new Map()
for (const w of vagar) {
  const b = byggnader.find((x) => x.id === w.id && x.nr)
  if (b) w.nodes.forEach((n) => nodTillNr.set(n, b.nr))
}
for (const w of vagar) {
  const b = byggnader.find((x) => x.id === w.id)
  if (b && !b.nr) { const n = w.nodes.find((id) => nodTillNr.has(id)); if (n) b.horTill = nodTillNr.get(n) }
}

const vagData = vagar.filter((w) => w.tags.highway).map((w) => ({
  id: w.id, slag: w.tags.highway, ...(w.tags.name && { namn: w.tags.name }),
  ...(w.tags.surface && { yta: w.tags.surface }), ...(w.tags.tunnel && { tunnel: true }), linje: linje(w)
}))
const hinder = vagar.filter((w) => w.tags.barrier).map((w) => ({ id: w.id, slag: w.tags.barrier, linje: linje(w) }))
const ytor = vagar.filter((w) => ['landuse', 'landcover', 'natural', 'leisure', 'amenity'].some((k) => w.tags[k]))
  .map((w) => ({ id: w.id, slag: w.tags.landuse ?? w.tags.landcover ?? w.tags.natural ?? w.tags.leisure ?? w.tags.amenity, kontur: linje(w) }))

const { hus } = JSON.parse(readFileSync(new URL('../data/hus.json', import.meta.url), 'utf8'))
const iKarta = byggnader.filter((b) => b.nr).map((b) => b.nr).sort((a, b) => a - b)
const iKatalog = hus.map((h) => h.nr).sort((a, b) => a - b)
if (String(iKarta) !== String(iKatalog)) throw new Error(`Kartan och hus.json har olika nummer:\n${iKarta}\n${iKatalog}`)

writeFileSync(new URL('../data/karta.json', import.meta.url), JSON.stringify({
  _licens: '© OpenStreetMaps bidragsgivare, ODbL 1.0 – openstreetmap.org/copyright',
  origo: { ...ORIGO, crs: 'EPSG:3006', axlar: 'x = öst, z = söder, meter' }, byggnader, vagar: vagData, hinder, ytor
}).replace(/\},\{"id"/g, '},\n{"id"') + '\n')

// --- Översiktskarta ---
const [x0, z0, W, H] = [-135, -185, 295, 400]
const farg = new Map(hus.map((h) => [h.nr, h]))
const d = (p) => p.map((q) => q.join(',')).join(' ')
const bredd = { residential: 5.5, tertiary: 7.5, service: 4, cycleway: 3, path: 2.5, footway: 1.8 }
const lum = (h) => [1, 3, 5].reduce((s, i, k) => s + parseInt(h.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0)
const mitt = (k) => [0, 1].map((i) => (Math.min(...k.map((p) => p[i])) + Math.max(...k.map((p) => p[i]))) / 2)
let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${z0} ${W} ${H}" width="${W * 4}" height="${H * 4}" font-family="sans-serif">
<rect x="${x0}" y="${z0}" width="${W}" height="${H}" fill="#cfdcbc"/>\n`
for (const v of [...vagData].sort((a, b) => (bredd[a.slag] ?? 2) - (bredd[b.slag] ?? 2)))
  s += `<polyline points="${d(v.linje)}" fill="none" stroke="${v.namn === GATA ? '#7d8287' : '#a9adb0'}" stroke-width="${bredd[v.slag] ?? 2}" stroke-linejoin="round" stroke-linecap="round"/>\n`
for (const h of hinder) s += `<polyline points="${d(h.linje)}" fill="none" stroke="${h.slag === 'hedge' ? '#4f7a3a' : '#7a6a58'}" stroke-width="1"/>\n`
for (const b of byggnader) {
  const h = farg.get(b.nr ?? b.horTill)
  s += `<polygon points="${d(b.kontur)}" fill="${h?.hex ?? '#b9b4ad'}" stroke="${h ? '#8c3b2a' : '#8f8a84'}" stroke-width="${b.nr ? 0.8 : 0.4}"/>\n`
}
for (const b of byggnader.filter((b) => b.nr)) {
  const [x, y] = mitt(b.kontur), h = farg.get(b.nr)
  s += `<text x="${x}" y="${y + 1.8}" font-size="5.5" font-weight="700" text-anchor="middle" fill="${lum(h.hex) > 130 ? '#111' : '#fff'}">${b.nr}${h.sakerhet === 'lag' ? '?' : ''}</text>\n`
}
s += `<text x="${x0 + 4}" y="${z0 + 9}" font-size="7" font-weight="700">Rallarringen: avläst fasadfärg per hus</text>
<text x="${x0 + 4}" y="${z0 + 16}" font-size="4">Norr uppåt. ? = osäker färg. Rutan nere till höger är 20 m bred.</text>
<rect x="${x0 + W - 26}" y="${z0 + H - 12}" width="20" height="2" fill="#111"/>
<text x="${x0 + 4}" y="${z0 + H - 4}" font-size="3.5">© OpenStreetMaps bidragsgivare (ODbL)</text>\n</svg>\n`
writeFileSync(new URL('../docs/karta.svg', import.meta.url), s)

const gata = vagData.filter((v) => v.namn === GATA)
const langd = gata.reduce((t, v) => t + v.linje.slice(1).reduce((u, p, i) => u + Math.hypot(p[0] - v.linje[i][0], p[1] - v.linje[i][1]), 0), 0)
console.log({ byggnader: byggnader.length, adresser: iKarta.length, garage: byggnader.filter((b) => b.horTill).length, vagar: vagData.length, hinder: hinder.length, gatlangd_m: Math.round(langd) })
