// Provar snöbollskrigets ljud (src/spel/snokrig/ljud.ts): att varje händelse hörs, att inget slår i taket, att inga noder läcker över en hel match och att allt tystnar.
// node verktyg/krigsljudprov.mjs [mapp]     Med en mapp sparas proven som wav-filer där.
// Ljudet räknas fram i en webbläsare utan bild, med en låtsad match. Delar lås med de andra verktygen.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { taLas } from './las.mjs'
import { pw } from './lasare.mjs'
const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..').replaceAll('\\', '/'), mapp = process.argv[2]
const fel = [], ska = (vad, ok) => { if (!ok) { fel.push(vad); console.log('FEL', vad) } }

const kod = (await build({
  root: rot, logLevel: 'error', configFile: `${rot}/vite.config.ts`, build: { write: false, minify: false, lib: { entry: 'krigsljud-start', formats: ['es'] }, rollupOptions: { output: { codeSplitting: false } } },
  plugins: [{ name: 'start', enforce: 'pre', resolveId: (s) => (s.endsWith('krigsljud-start') ? '\0start' : null), load: (id) => (id === '\0start' ? `export { skapaLjud } from '${rot}/src/spel/snokrig/ljud.ts'` : null) }]
}))[0].output.find((o) => o.type === 'chunk').code

/** Körs i webbläsaren: räknar fram ett prov. */
async function rakna(o) {
  const { skapaLjud } = await import('/ljud.js'), takt = o.takt ?? 32000, c = new OfflineAudioContext(2, Math.round(o.sek * takt), takt), ute = new Set()
  let kallor = 0, flest = 0
  for (const namn of Object.getOwnPropertyNames(BaseAudioContext.prototype).filter((n) => /^create(?!Buffer$|PeriodicWave)/.test(n))) {
    const gor = c[namn].bind(c)
    c[namn] = (...a) => {
      const n = gor(...a), koppla = n.connect.bind(n), loss = n.disconnect.bind(n)
      n.connect = (...b) => { ute.add(n); return koppla(...b) }
      n.disconnect = (...b) => { ute.delete(n); return loss(...b) }
      if (n.start) { const start = n.start.bind(n); n.start = (...b) => { kallor++; flest = Math.max(flest, kallor); n.addEventListener('ended', () => kallor--); return start(...b) } }
      return n
    }
  }
  const ljud = skapaLjud({ arstid: o.arstid ?? 'jul', ctx: c })
  ljud.starta()
  ljud.musik = !!(o.meny || o.helmatch || o.rytm) // annars ska bara det som provas höras
  const fasta = ute.size
  ljud.oron = { x: 0, y: 3, z: -3, hx: -1, hz: 0 }
  // Den låtsade matchen: spelaren i origo, sju andra omkring
  const spelare = Array.from({ length: 8 }, (_, id) => ({ id, lag: id < 4 ? 0 : 1, x: id ? (id % 2 ? -1 : 1) * (1 + id) : 0, z: id > 3 ? 12 : id ? 1 : 0, vx: 0, vz: 0, huk: 0, gor: null, varm: 0, nersnoad: false }))
  const m = { fas: 'match', kvar: o.kvar ?? 180, spelare, bollar: [], falt: { baser: [{ varm: [1, -1] }, { varm: [0, 14] }] }, sigge: { x: 2, z: 5 }, lastare: { ute: false, x: 14, z: 6, fart: 0, blad: 0 } }
  if (o.meny) { ljud.meny(true); await new Promise((r) => setTimeout(r, 1500)) }
  const dt = 1 / 30, boll = (id) => ({ id, av: 5, x: 0.5, y: 1.6, z: 2.4, vx: 0, vy: 0.5, vz: -18, alder: 0 })
  let n = 0
  const R = (a) => { const q = Math.sin(a * 91.7) * 43758.5; return q - Math.floor(q) }
  const hel = () => {
    const t = n * dt
    m.kvar = Math.max(0, 180 - t)
    m.fas = t < 180 ? 'match' : t < 184 ? 'forlangning' : 'slut'
    for (const s of spelare) { s.vx = Math.sin(t * 0.7 + s.id) * 3; s.vz = Math.cos(t * 0.5 + s.id * 2) * 2; s.gor = R(Math.floor(t) + s.id * 13) < 0.12 ? (s.id % 2 ? 'boll' : 'mur') : null; s.nersnoad = (t + s.id * 5) % 40 < 4; s.varm = s.nersnoad ? 0.5 : 0 }
    m.lastare = { ute: t > 40 && t < 65, x: 14 - (t - 40) * 0.4, z: 6, fart: t < 55 ? 3 : -2, blad: t < 55 ? 1 : 0 }
    m.bollar = [boll(Math.floor(t * 3))]
    const h = [], nytt = (v) => Math.floor((t + dt) / v) > Math.floor(t / v), av = n % 8, pa = (n + 3) % 8, p = { av, pa, x: R(n) * 8 - 4, y: 1, z: R(n + 1) * 10, vx: 0, vy: 0, vz: 1 }
    if (nytt(0.4)) h.push({ typ: 'kast', ...p, kraft: R(n) })
    if (nytt(0.9)) h.push({ typ: 'traff', ...p, nersnoad: R(n) < 0.3 })
    if (nytt(0.7)) h.push({ typ: 'murtraff', ...p, bit: 1, rasade: R(n) < 0.4 ? [1, 2, 3] : [] })
    if (nytt(1.1)) h.push({ typ: 'miss', ...p, mot: ['mark', 'hinder', 'sigge', 'medspelare', 'fredad'][n % 5] })
    if (nytt(1.7)) h.push({ typ: 'gjord', av, antal: 3 }, { typ: 'lagad', av: pa, bit: 1 }, { typ: 'tom', av: 0 })
    if (nytt(13)) h.push({ typ: 'flaggtagen', av, lag: n % 2 }, { typ: 'flaggtappad', av, lag: n % 2, x: 1, z: 4 })
    if (nytt(17)) h.push({ typ: 'flaggpoang', av, lag: av < 4 ? 1 : 0 }, { typ: 'flagghemma', lag: 0, av: null }, { typ: 'varm', av: 0 }, { typ: 'sigge', gor: 'kommer' })
    if (t >= 170 && t < 180 && nytt(1)) h.push({ typ: 'klocka', kvar: Math.ceil(180 - t) })
    if (n === 1) h.push({ typ: 'start' })
    if (Math.abs(t - 180) < dt / 2) h.push({ typ: 'forlangning' })
    if (Math.abs(t - 184) < dt / 2) h.push({ typ: 'slut', vinnare: 0 })
    return t < 184.5 ? h : []
  }
  const steg = () => {
    n++
    let h = []
    if (o.helmatch) h = hel()
    else {
      if (n === 3) {
        h = o.handelser ?? []
        if (o.bollar) m.bollar = [boll(1)]
        for (const [i, s] of Object.entries(o.spelare ?? {})) Object.assign(spelare[i], s)
        if (o.lastare) Object.assign(m.lastare, o.lastare)
      }
      if (n === Math.round((o.till ?? 1.2) / dt)) { for (const s of spelare) Object.assign(s, { vx: 0, vz: 0, gor: null, varm: 0 }); m.lastare.ute = false }
    }
    const t = n * dt
    if (o.paus && Math.abs(t - o.paus) < dt / 2) ljud.paus(true)
    if (o.meny && Math.abs(t - o.meny) < dt / 2) ljud.meny(false)
    if (o.rytm && t > o.sek - 1) m.fas = 'slut'
    ljud.uppdatera(m, h, o.stilla ? 0 : dt, 1)
  }
  for (let i = 1; i * dt < o.sek - 0.05; i++) void c.suspend(i * dt).then(() => { steg(); void c.resume() })
  const b = await c.startRendering(), v = b.getChannelData(0), hh = b.getChannelData(1)
  let topp = 0, ev = 0, eh = 0, sist = 0, starkast = 0
  for (let i = 0; i < v.length; i++) { const a = Math.max(Math.abs(v[i]), Math.abs(hh[i])); topp = Math.max(topp, a); if (a > 0.003) sist = i / takt; ev += v[i] ** 2; eh += hh[i] ** 2 }
  for (let i = 0, f = Math.round(takt / 10); i + f <= v.length; i += f >> 1) { let e = 0; for (let k = 0; k < f; k++) e += (v[i + k] ** 2 + hh[i + k] ** 2) / 2; starkast = Math.max(starkast, Math.sqrt(e / f)) }
  await new Promise((r) => setTimeout(r, 200))
  const kvar = ute.size - fasta
  ljud.kasta()
  let text = ''
  if (o.spara) {
    const ut = new Int16Array(v.length * 2)
    for (let i = 0; i < v.length; i++) { ut[i * 2] = v[i] * 32767; ut[i * 2 + 1] = hh[i] * 32767 }
    const u = new Uint8Array(ut.buffer)
    for (let i = 0; i < u.length; i += 32768) text += String.fromCharCode(...u.subarray(i, i + 32768))
    text = btoa(text)
  }
  return { topp, starkast, sist, sida: (eh - ev) / (ev + eh + 1e-12), flest, kvar, efter: ute.size, wav: text, takt }
}

const slapp = await taLas(), lasare = await pw.chromium.launch()
if (mapp) mkdirSync(mapp, { recursive: true })
try {
  const s = await (await lasare.newContext()).newPage()
  s.on('pageerror', (e) => ska(`kod: ${e.message}`, false))
  await s.route('**/*', (r) => (r.request().url().endsWith('.js') ? r.fulfill({ contentType: 'text/javascript', body: kod }) : r.fulfill({ contentType: 'text/html', body: '<!doctype html>' })))
  await s.goto('http://prov.local/')
  const prov = async (namn, o) => {
    const r = await s.evaluate(rakna, { sek: 3, spara: !!mapp, ...o })
    if (mapp) {
      const d = Buffer.from(r.wav, 'base64'), h = Buffer.alloc(44)
      h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(r.takt, 24); h.writeUInt32LE(r.takt * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40)
      writeFileSync(`${mapp}/${namn}.wav`, Buffer.concat([h, d]))
    }
    console.log(`${namn}: topp ${r.topp.toFixed(3)}, starkaste tiondelen ${r.starkast.toFixed(3)}, tyst efter ${r.sist.toFixed(2)} s, sida ${r.sida.toFixed(2)}, ${r.flest} källor`)
    ska(`${namn}: ${r.topp.toFixed(3)} slår i taket`, r.topp < 0.9)
    ska(`${namn}: ${r.kvar} noder kvar`, r.kvar <= 0)
    ska(`${namn}: ${r.efter} noder efter kasta`, r.efter === 0)
    return r
  }
  const p = { av: 0, pa: 5, x: 0, y: 1, z: 2, vx: 0, vy: 0, vz: 1 }, jag = { ...p, av: 5, pa: 0, z: 0 }
  // Varje ljud för sig. I sommaren ska samma händelser också höras, fåglarna undantagna
  const ett = {
    kast: { handelser: [{ typ: 'kast', ...p, kraft: 0.8 }] },
    'träff-mig': { handelser: [{ typ: 'traff', ...jag, nersnoad: false }] },
    nersnöad: { handelser: [{ typ: 'traff', ...jag, nersnoad: true }] },
    'träff-annan': { handelser: [{ typ: 'traff', ...p, nersnoad: false }] },
    'poff-mark': { handelser: [{ typ: 'miss', ...p, mot: 'mark' }] },
    ras: { handelser: [{ typ: 'murtraff', ...p, bit: 1, rasade: [1, 2, 3] }] },
    sigge: { handelser: [{ typ: 'miss', ...p, mot: 'sigge' }] },
    'boll-förbi': { bollar: true },
    stegen: { spelare: { 0: { vx: 3 } } },
    krama: { spelare: { 0: { gor: 'boll' } } },
    lagar: { spelare: { 0: { gor: 'mur' } } },
    choklad: { spelare: { 0: { varm: 0.5, nersnoad: true } } },
    lastare: { lastare: { ute: true, x: 6, z: 2, fart: 3, blad: 1 } },
    backpip: { lastare: { ute: true, x: 6, z: 2, fart: -2, blad: 0 } },
    'flaggan-tagen': { handelser: [{ typ: 'flaggtagen', av: 0, lag: 1 }] },
    varning: { handelser: [{ typ: 'flaggtagen', av: 5, lag: 0 }] },
    'fem-poäng': { handelser: [{ typ: 'flaggpoang', av: 0, lag: 1 }], sek: 4 },
    tick: { handelser: [{ typ: 'klocka', kvar: 5 }] },
    start: { handelser: [{ typ: 'start' }] },
    slut: { handelser: [{ typ: 'slut', vinnare: 0 }], sek: 5, paus: 0.15 }
  }
  for (const arstid of ['jul', 'dag']) for (const [namn, o] of Object.entries(ett)) {
    const r = await prov(`${namn}-${arstid}`, { arstid, stilla: false, kvar: 170, ...o, ...(arstid === 'dag' ? { spara: false } : {}) })
    ska(`${namn}-${arstid} hörs inte (${r.starkast.toFixed(4)})`, r.starkast > 0.012) // över fåglarna i sommaren
  }
  const v = await prov('poff-vänster', { handelser: [{ typ: 'miss', ...p, x: 5, mot: 'mark' }] }), h = await prov('poff-höger', { handelser: [{ typ: 'miss', ...p, x: -5, mot: 'mark' }] }), bort = await prov('poff-bort', { handelser: [{ typ: 'miss', ...p, z: 25, mot: 'mark' }] })
  ska('riktningen hörs inte', v.sida < -0.3 && h.sida > 0.3)
  ska('avståndet hörs inte', bort.starkast < v.starkast * 0.5)
  // Paus tystar allt, även det som stod på kö
  const paus = await prov('paus', { sek: 4, paus: 0.4, spelare: { 0: { vx: 3, gor: 'boll' } }, lastare: { ute: true, x: 6, z: 2, fart: -2, blad: 1 }, till: 9, handelser: [{ typ: 'flaggpoang', av: 0, lag: 1 }] })
  ska(`paus: låter fortfarande vid ${paus.sist.toFixed(2)} s`, paus.sist < 1.2)
  for (const arstid of ['jul', 'dag']) {
    const meny = await prov(`meny-${arstid}`, { arstid, sek: 24, meny: 20, stilla: true, spara: !!mapp })
    ska(`menyslingan är för svag eller för stark: ${meny.starkast.toFixed(3)}`, meny.starkast > 0.03 && meny.starkast < 0.35)
    ska(`menyslingan går inte runt eller tystnar inte (${meny.sist.toFixed(1)} s)`, meny.sist > 19.5 && meny.sist < 22)
  }
  // Rytmen tilltar mot slutet
  const lugn = await prov('rytm-lugn', { rytm: true, sek: 6, kvar: 120, till: 99 }), hets = await prov('rytm-slutet', { rytm: true, sek: 6, kvar: 5, till: 99 })
  ska(`rytmen tilltar inte: ${lugn.starkast.toFixed(3)} mot ${hets.starkast.toFixed(3)}`, hets.starkast > lugn.starkast * 1.3)
  // En hel match med allt på en gång
  const t0 = Date.now(), m = await prov('match', { sek: 192, takt: 22050, helmatch: true })
  console.log(`hel match: ${((Date.now() - t0) / 1000).toFixed(1)} s att räkna fram`)
  ska(`${m.flest} källor samtidigt`, m.flest <= 75)
  ska(`matchen tystnar inte (${m.sist.toFixed(1)} s)`, m.sist < 191.5)
} finally { await lasare.close(); slapp() }
console.log(fel.length ? `${fel.length} fel` : 'Inga fel')
process.exit(fel.length ? 1 : 0)
