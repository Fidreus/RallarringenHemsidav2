// Provar ljudet på nyår (src/varld/nyar/ljud.ts): fördröjning och riktning, att inget läcker, och att det aldrig slår i taket.
// node verktyg/ljudprov.mjs [mapp]     Med en mapp sparas proven som wav-filer där.
// Först med en låtsad ljudkälla i Node, sedan räknas ljudet fram på riktigt i en webbläsare utan bild. Delar lås med de andra verktygen.
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, createServer } from 'vite'
import { taLas } from './las.mjs'
const require = createRequire(import.meta.url), rot = resolve(dirname(fileURLToPath(import.meta.url)), '..'), mapp = process.argv[2]
const fel = [], ska = (vad, ok) => { if (!ok) { fel.push(vad); console.log('FEL', vad) } }
const cet = (s) => Date.parse(`${s}+01:00`)

// En ljudkälla av låtsas: räknar noder, minns när allt startar och låter klockan gå när provet säger till ---------------------
class Lats {
  sampleRate = 48000; currentTime = 0; state = 'running'; ute = new Set(); starter = []; #slut = []
  close() {}
  #nod(o = {}) {
    const c = this, n = { ...o, till: new Set(), connect(x) { n.till.add(x); c.ute.add(n); return x }, disconnect() { n.till.clear(); c.ute.delete(n) } }
    return n
  }
  #param = (value = 0) => { const p = { value }; for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues']) p[m] = (v) => { if (!Number.isFinite(v) || (m[0] === 'e' && !(v > 0))) throw new Error(`${m}(${v})`); return p }; return p }
  #kalla(o) {
    const c = this, n = this.#nod({ ...o, onended: null, start(t) { n.nar = t; c.starter.push(n) }, stop(t = c.currentTime) { n.slut = t; if (!c.#slut.includes(n)) c.#slut.push(n) } })
    return n
  }
  createGain() { return this.#nod({ gain: this.#param(1) }) }
  createBiquadFilter() { return this.#nod({ type: '', frequency: this.#param(350), Q: this.#param(1) }) }
  createStereoPanner() { return this.#nod({ pan: this.#param() }) }
  createConvolver() { return this.#nod({ normalize: true, buffer: null }) }
  createWaveShaper() { return this.#nod({ curve: null }) }
  createDynamicsCompressor() { return this.#nod(Object.fromEntries(['threshold', 'knee', 'ratio', 'attack', 'release'].map((k) => [k, this.#param()]))) }
  createOscillator() { return this.#kalla({ type: '', frequency: this.#param(440) }) }
  createBufferSource() { return this.#kalla({ buffer: null, playbackRate: this.#param(1), loop: false }) }
  createBuffer(k, n, takt) { const d = Array.from({ length: k }, () => new Float32Array(n)); return { duration: n / takt, length: n, sampleRate: takt, getChannelData: (i) => d[i] } }
  ga(dt) { this.currentTime += dt; for (const n of this.#slut.filter((n) => n.slut <= this.currentTime)) { this.#slut.splice(this.#slut.indexOf(n), 1); n.onended?.() } }
}
const server = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: `${rot}/node_modules/.vite-ljudprov` })
const { Nyarsljud, ROSTER } = await server.ssrLoadModule('/src/varld/nyar/ljud.ts'), { Tabla, REPRIS, PROGRAM } = await server.ssrLoadModule('/src/varld/nyar/tabla.ts')
const ORA = { x: 0, y: 2, z: 0, hx: 1, hz: 0 }
/** En tyst kväll med egen klocka, där bara det som provet skjuter upp låter. */
function kvall(start = '2026-12-30T20:00:00', tyst = true) {
  const k = { nu: cet(start) }, c = new Lats(), t = new Tabla(5, () => k.nu), ut = c.createGain(), l = new Nyarsljud(c, ut), fasta = c.ute.size
  if (tyst) t.mangd = 0
  return { c, t, l, fasta, k, kor(sek, dt = 1 / 60, se) { for (let s = 0; s < sek; s += dt) { k.nu += dt * 1000; t.stega(dt); l.stega(t, ORA); c.ga(dt); se?.() } } }
}
const tillPanna = (n) => { for (let x = n, i = 0; i < 12; i++) { if (x.pan) return x.pan.value; x = [...x.till][0] } }
// Ljuden räknas fram ett i taget så att bilden inte stannar: tyst så länge, och sedan låter bara det som är nytt
{
  let steg = 0, langst = 0, forra = performance.now()
  const matare = setInterval(() => { steg++; langst = Math.max(langst, performance.now() - forra); forra = performance.now() }, 1), p = kvall()
  p.t.skjut({ slag: 'smallare', x: 6, z: 0, y: 0, mx: 6, my: 0.2, mz: 0, stig: 0.21, fro: 5 }, 0.05); p.kor(1)
  ska('något låter innan ljuden är klara', !p.c.starter.length)
  await p.l.redo; clearInterval(matare); p.kor(0.1)
  ska('det som redan smällt låter i efterhand', !p.c.starter.length)
  p.t.skjut({ slag: 'smallare', x: 6, z: 0, y: 0, mx: 6, my: 0.2, mz: 0, stig: 0.21, fro: 5 }, 0.05); p.kor(1)
  ska('tyst fast ljuden är klara', p.c.starter.length > 0)
  ska(`ljuden räknas fram på en gång (${steg} pauser)`, steg >= 8)
  console.log(`ljuden: ${steg} pauser medan de räknas fram, längsta steget ${langst.toFixed(0)} ms`)
}
// Smällen kommer när ljudet hunnit fram, från rätt håll
for (const [x, y] of [[40, 60], [-120, 70], [240, 60], [6, 0.2]]) {
  const p = kvall(), slag = y < 1 ? 'smallare' : 'pion', d = Math.hypot(x, y - 2)
  p.kor(0.2)
  p.t.skjut({ slag, x, z: 0, y: 0, mx: x, my: y, mz: 0, stig: 1 })
  let vid = 0, n, sida
  p.kor(2, 1 / 60, () => { if (!vid && p.t.smallar.length) { vid = p.c.currentTime; n = p.c.starter.filter((n) => n.buffer?.duration > (y < 1 ? 0.5 : 3)).at(-1); sida = n && tillPanna(n) } })
  ska(`${d.toFixed(0)} m: smällen hörs efter ${(n?.nar - vid).toFixed(3)} s i stället för ${(d / 343).toFixed(3)}`, n && Math.abs(n.nar - vid - Math.max(0.004, d / 343)) < 0.03)
  ska(`${x} m åt sidan hörs på fel sida`, Math.sign(sida) === Math.sign(x))
  p.kor(8)
  ska(`${slag}: ${p.l.antal} röster och ${p.c.ute.size - p.fasta} noder kvar`, !p.l.antal && p.c.ute.size === p.fasta)
}
// Hela tolvslaget: aldrig för många röster, tolv klockslag i jämn takt, och tomt efteråt
{
  const p = kvall('2026-12-30T20:00:00', false)
  let flest = 0
  p.t.repris()
  p.kor(REPRIS + PROGRAM + 4, 1 / 30, () => { flest = Math.max(flest, p.l.antal) })
  const slag = p.c.starter.filter((n) => Math.abs(n.buffer?.duration - 5.5) < 0.01).map((n) => n.nar), mellan = slag.slice(1).map((t, i) => t - slag[i])
  ska(`${slag.length} klockslag`, slag.length === 12)
  ska(`klockan slår ojämnt: ${mellan.map((m) => m.toFixed(2))}`, Math.max(...mellan) - Math.min(...mellan) < 0.02)
  ska(`första klockslaget ${slag[0] - REPRIS} s efter tolv`, Math.abs(slag[0] - REPRIS) < 0.08)
  ska(`${flest} röster samtidigt`, flest <= ROSTER + 6)
  p.t.mangd = 0
  p.kor(14)
  ska(`efter tolvslaget: ${p.l.antal} röster och ${p.c.ute.size - p.fasta} noder kvar`, !p.l.antal && p.c.ute.size === p.fasta)
  console.log(`tolvslaget: ${p.c.starter.length} ljud, som mest ${flest} röster samtidigt`)
}
// En timme över tolvslaget, med tårtor, saluter, fontäner och smällare varje minut: inget samlas på hög, och efter fyrtio flikbyten är det också tomt
{
  const p = kvall('2026-12-31T23:57:00', false)
  let flest = 0, noder = 0, ljud = 0
  for (let m = 0; m < 60; m++) {
    p.t.tarta(-29, -21, 14, 'folket', 5); p.t.salut(5, 5, 1); p.t.skjut({ slag: 'fontan', x: 3, z: 3 }, 3)
    for (let i = 0; i < 6; i++) p.t.skjut({ slag: i % 2 ? 'smallare' : 'snopuff', fran: 'nisse', x: i * 5, z: 3 }, i * 7 + 1)
    p.kor(60, 1 / 30, () => { flest = Math.max(flest, p.l.antal); noder = Math.max(noder, p.c.ute.size); ljud += p.c.starter.length; p.c.starter.length = 0 })
  }
  p.t.mangd = 0; p.kor(30)
  ska(`en timme: ${p.l.antal} röster och ${p.c.ute.size - p.fasta} noder kvar`, !p.l.antal && p.c.ute.size === p.fasta)
  ska(`en timme: ${flest} röster och ${noder} noder samtidigt`, flest <= ROSTER + 6 && noder < 260)
  for (let i = 0; i < 40; i++) { p.t.salut(5, 5, 1); p.kor(2.2); p.l.tysta(); p.c.ga(0.3); p.c.state = 'suspended'; p.kor(3); p.c.state = 'running'; p.kor(0.4) }
  p.kor(30)
  ska(`flikbyten: ${p.l.antal} röster och ${p.c.ute.size - p.fasta} noder kvar`, !p.l.antal && p.c.ute.size === p.fasta)
  console.log(`en timme: ${ljud} ljud, som mest ${flest} röster och ${noder} noder samtidigt`)
}
// Tyst när den ombeds, inget på kö medan ljudet sover, och inget gammalt när det vaknar
{
  const p = kvall()
  for (let i = 0; i < 6; i++) p.t.skjut({ slag: 'pion', x: i * 9, z: 5 }, i * 0.2)
  p.kor(3.5)
  p.l.tysta(); p.c.ga(0.5)
  ska(`tysta lämnar ${p.l.antal} röster`, !p.l.antal)
  p.c.state = 'suspended'
  p.t.skjut({ slag: 'pion', x: 5, z: 5, stig: 1 })
  const fore = p.c.starter.length
  p.kor(4)
  p.c.state = 'running'; p.kor(1)
  ska('ljud på kö från när det sov', p.c.starter.length === fore)
  p.t.skjut({ slag: 'pion', x: 5, z: 5, stig: 1 }); p.kor(2)
  ska('ljudet kommer inte tillbaka', p.c.starter.length > fore)
  p.l.kasta()
  ska(`kasta lämnar ${p.c.ute.size} noder`, !p.c.ute.size)
}
await server.close()

// På riktigt ------------------------------------------------------------------------------------------
const kod = (await build({
  root: rot, logLevel: 'error', configFile: `${rot}/vite.config.ts`, build: { write: false, minify: false, lib: { entry: 'ljudprov-start', formats: ['es'] } },
  plugins: [{ name: 'start', enforce: 'pre', resolveId: (s) => (s.endsWith('ljudprov-start') ? '\0start' : null), load: (id) => (id === '\0start' ? `export { Nyarsljud } from '${rot}/src/varld/nyar/ljud.ts'; export { Tabla } from '${rot}/src/varld/nyar/tabla.ts'` : null) }]
}))[0].output.find((o) => o.type === 'chunk').code
let pw
try { pw = require('playwright') } catch { pw = require(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright') }
const slapp = await taLas(), lasare = await pw.chromium.launch()
if (mapp) mkdirSync(mapp, { recursive: true })
try {
  const s = await (await lasare.newContext()).newPage()
  s.on('pageerror', (e) => ska(`kod: ${e.message}`, false))
  await s.route('**/*', (r) => (r.request().url().endsWith('.js') ? r.fulfill({ contentType: 'text/javascript', body: kod }) : r.fulfill({ contentType: 'text/html', body: '<!doctype html>' })))
  await s.goto('http://prov.local/')
  /** Räknar fram `sek` sekunder. `skott` = [om sekunder, beställning]. `small` = bara en smäll, utan raketen före. Ger nivåer, och hela ljudet om det ska sparas. */
  const rakna = (o) => s.evaluate(async (o) => {
    const { Nyarsljud, Tabla } = await import('/ljud.js'), takt = 44100, c = new OfflineAudioContext(2, Math.round(o.sek * takt), takt), t0 = performance.now(), l = new Nyarsljud(c, c.destination), bygge = performance.now() - t0
    let nu = Date.parse('2026-12-30T20:00:00+01:00'), sist = 0, flest = 0
    const t = new Tabla(5, () => nu), dt = 1 / 30
    if (!o.repris) t.mangd = 0
    for (const [om, b] of o.skott ?? []) t.skjut(b, om + 0.001)
    if (o.repris) t.repris()
    if (o.small) t.smallar.push({ nr: 2, tid: 0.001, z: 0, slag: 'pion', fran: 'himlen', farg: [1, 1, 1], styrka: 0.8, ...o.small })
    const steg = () => { nu += dt * 1000; t.stega(dt); if (nu - t0) l.stega(t, o.ora); flest = Math.max(flest, l.antal) }
    for (let n = 1; n * dt < o.sek - 0.1; n++) void c.suspend(n * dt).then(() => { steg(); void c.resume() })
    const b = await c.startRendering(), v = b.getChannelData(0), h = b.getChannelData(1)
    let topp = 0, kvadrat = 0, forst = -1, ev = 0, eh = 0
    for (let i = 0; i < v.length; i++) { const a = Math.max(Math.abs(v[i]), Math.abs(h[i])); if (a > topp) { topp = a; sist = i / takt } if (forst < 0 && a > 0.004) forst = i / takt; kvadrat += (v[i] ** 2 + h[i] ** 2) / 2; ev += v[i] ** 2; eh += h[i] ** 2 }
    // Hur ljust det är: andelen av styrkan ovanför ungefär 3 kHz
    let y = 0, hogt = 0
    for (let i = 0; i < v.length; i++) { y += ((v[i] + h[i]) / 2 - y) * 0.35; hogt += ((v[i] + h[i]) / 2 - y) ** 2 }
    // Den högsta halvsekunden
    let starkast = 0
    for (let i = 0; i + takt / 2 < v.length; i += takt / 4) { let e = 0; for (let k = 0; k < takt / 2; k++) e += (v[i + k] ** 2 + h[i + k] ** 2) / 2; starkast = Math.max(starkast, Math.sqrt(e / (takt / 2))) }
    const ut = new Int16Array(v.length * 2)
    if (o.spara) for (let i = 0; i < v.length; i++) { ut[i * 2] = v[i] * 32767; ut[i * 2 + 1] = h[i] * 32767 }
    let text = ''
    if (o.spara) { const u = new Uint8Array(ut.buffer); for (let i = 0; i < u.length; i += 32768) text += String.fromCharCode(...u.subarray(i, i + 32768)); text = btoa(text) }
    return { topp, rms: Math.sqrt(kvadrat / v.length), starkast, forst, toppvid: sist, ljust: hogt / ((ev + eh) / 2 + 1e-12), vikt: (eh - ev) / (ev + eh + 1e-12), flest, bygge, wav: text }
  }, { ora: ORA, spara: !!mapp, ...o })
  const spara = (namn, r) => {
    if (!mapp) return
    const d = Buffer.from(r.wav, 'base64'), h = Buffer.alloc(44)
    h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(176400, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40)
    writeFileSync(`${mapp}/${namn}.wav`, Buffer.concat([h, d]))
  }
  const visa = (namn, r) => { spara(namn, r); console.log(`${namn}: topp ${r.topp.toFixed(3)}, starkaste halvsekunden ${r.starkast.toFixed(3)}, först vid ${r.forst.toFixed(2)} s, ljust ${(r.ljust * 100).toFixed(1)} %, sida ${r.vikt.toFixed(2)}`); return r }
  const upp = (slag, x, y, o = {}) => [0, { slag, x, z: 0, y: 0, mx: x, my: y, mz: 0, stig: 0.21, fro: 5, storlek: 17, ...o }]
  const nara = visa('smäll-40m', await rakna({ sek: 5, small: { x: 20, y: 36 } })), mitt = visa('smäll-90m', await rakna({ sek: 5, small: { x: -60, y: 70 } })), bort = visa('smäll-260m', await rakna({ sek: 5, small: { x: 250, y: 70 } }))
  ska('smällen blir inte svagare med avståndet', nara.starkast > mitt.starkast * 1.2 && mitt.starkast > bort.starkast * 1.5)
  ska('smällen blir inte mörkare med avståndet', nara.ljust > mitt.ljust * 1.2 && mitt.ljust > bort.ljust * 1.5)
  ska('riktningen hörs inte', bort.vikt > 0.3 && mitt.vikt < -0.15)
  const smallare = visa('smällare-8m', await rakna({ sek: 2, skott: [upp('smallare', 8, 0.1)] })), duns = visa('snöpuff-8m', await rakna({ sek: 2, skott: [upp('snopuff', 8, 0.1)] }))
  ska('smällaren är inte torrare och ljusare än dunsen i snön', smallare.ljust > duns.ljust * 3)
  visa('knaster-70m', await rakna({ sek: 5, skott: [upp('knaster', 20, 65)] }))
  visa('raket-visslar-25m', await rakna({ sek: 6, skott: [[0, { slag: 'krysantemum', x: 25, z: 0, y: 0, mx: 30, my: 62, mz: 0, fro: 7 }]] }))
  visa('raket-fräser-25m', await rakna({ sek: 6, skott: [[0, { slag: 'krysantemum', x: 25, z: 0, y: 0, mx: 30, my: 62, mz: 0, fro: 11 }]] }))
  visa('fontän-10m', await rakna({ sek: 6, skott: [[0, { slag: 'fontan', x: 10, z: 0, langd: 4 }]] }))
  const allt = visa('tolvslaget', await rakna({ sek: 216, repris: true, ora: { x: -52, y: 9, z: 22, hx: 0.88, hz: 0.47 } }))
  console.log(`tolvslaget: som mest ${allt.flest} röster, i snitt ${allt.rms.toFixed(3)}. Banden tog ${allt.bygge.toFixed(0)} ms att räkna fram`)
  for (const [n, r] of Object.entries({ nara, mitt, bort, smallare, duns, allt })) ska(`${n}: ${r.topp.toFixed(3)} slår i taket`, r.topp < 0.9)
  ska(`tolvslaget är för svagt: ${allt.starkast.toFixed(3)}`, allt.starkast > 0.08)
} finally { await lasare.close(); slapp() }
console.log(fel.length ? `${fel.length} fel` : 'Inga fel')
process.exit(fel.length ? 1 : 0)
