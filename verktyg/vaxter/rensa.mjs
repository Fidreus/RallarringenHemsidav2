/**
 * Tar bort de kort ur src/varld/vaxter/skog.json (verktyg/vaxter/plats.py) som hamnat fel sedan husen runt om blev riktiga hus.
 *
 *   node verktyg/vaxter/rensa.mjs
 *
 * plats.py ser bara kartans konturer. Här tas det bort som står i ett hus i data/trakten-hus.json eller har kronan i väggen, och de
 * höga barrträden mellan husen på Olsbergsvägen, där det på riktigt bara står trädgårdsträd. Kör om efter plats.py. Gör ingenting två gånger.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const rot = new URL('../..', import.meta.url).pathname, fil = `${rot}src/varld/vaxter/skog.json`, las = (f) => JSON.parse(readFileSync(f, 'utf8'))
const LADOR = las(`${rot}data/trakten-hus.json`).hus.flatMap((h) => h.delar.map((d) => ({ ram: h.ram, r: d.r })))
/** Meter till närmaste vägg, 0 inne i huset. */
const tillHus = (x, z) => LADOR.reduce((m, { ram: [ox, oz, ax, az], r: [x0, x1, z0, z1] }) => { const dx = x - ox, dz = z - oz, X = dx * az - dz * ax, Z = dx * ax + dz * az; return Math.min(m, Math.hypot(Math.max(x0 - X, X - x1, 0), Math.max(z0 - Z, Z - z1, 0))) }, 1e9)
/** Kronans radie som del av höjden: gran, tall, björk, rund. */
const KRONA = { g: 0.2, t: 0.2, b: 0.24, r: 0.4 }
const OLSBERG = [-108, 48, -385, -210]
const alla = las(fil), kvar = alla.filter(([s, x, z, h]) => tillHus(x, z) > h * KRONA[s] && !('gt'.includes(s) && h > 9 && x > OLSBERG[0] && x < OLSBERG[1] && z > OLSBERG[2] && z < OLSBERG[3]))
writeFileSync(fil, JSON.stringify(kvar))
console.log(`${alla.length} kort, ${alla.length - kvar.length} borttagna`)
