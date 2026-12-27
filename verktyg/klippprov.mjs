// Provar gräset framför nr 12 utan webbläsare: en påhittad klippare går i raka rader fram och tillbaka över mattan (klippning/grasrutor.ts).
//   node verktyg/klippprov.mjs
// Kontrollerar att raderna blir hela också i fyra bilder i sekunden, att ett hopp inte lämnar någon rand, att inget klipps med motorn av eller nosen uppe,
// att varannan rad pekar åt andra hållet, att det mesta är kort när rundan är klar och långt när nästa börjar, och vad det kostar per bild.
// Sist provas gräset mot regins riktiga klippare i drygt två rundor. KLIPP_REGI=sekunder, 0 hoppar över det.
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
// Egen cache: annars rensas den för en utvecklingsserver som är igång
const server = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: `${rot}/node_modules/.vite-klippprov` })
globalThis.self ??= globalThis; globalThis.window ??= globalThis
const las = (f) => server.ssrLoadModule(`/src/varld/${f}`)
const { Rutnat, RUTA, RAMEN, VAXTTID, vaxt, innanfor, tillMattan, paMattan } = await las('liv/klippning/grasrutor.ts'), { Klipp, TAL } = await las('liv/klippning/grasklipp.ts'), { Runda } = await las('liv/klippning/grasrunda.ts'), { Bana, nyttProv } = await las('liv/klippning/bana.ts'), { nyKlippning, KLIPPARE, MATTA, SKAP } = await las('liv/klippning/matt.ts'), { ur12, UTE12 } = await las('liv/vagar.ts'), { hojd } = await las('gata/hojd.ts')
let fel = 0
const prov = (namn, ok, vad = '') => { if (!ok) fel++; console.log(`${ok ? 'ok ' : 'FEL'} ${namn}${vad !== '' ? `: ${vad}` : ''}`) }, pc = (v) => `${Math.round(v * 100)} %`
/** Alla rutor på mattan som inte ligger under elskåpen, med mitten i ramen. */
const RUTOR = []
for (let X = RAMEN.x0 + RUTA / 2; X < RAMEN.x1; X += RUTA) for (let Z = RAMEN.z0 + RUTA / 2; Z < RAMEN.z1; Z += RUTA) if (innanfor(X, Z) > 0 && !SKAP.some(([a, b, c, d]) => Math.abs(X - a) < c && Math.abs(Z - b) < d)) RUTOR.push([X, Z])
const andel = (r, ok) => RUTOR.filter(([X, Z]) => ok(r.kort(X, Z), X, Z)).length / RUTOR.length

// --- Den påhittade: rader längs huset med 32 cm emellan. Vänder med nosen uppe ---
const FART = 0.62, ISAR = 0.32, X0 = 1.3, X1 = 9.45, VAND = 1.6, DJUP = Math.max(...MATTA.map((p) => p[1])) - 0.1, rader = []
for (let Z = 0.8, i = 0; Z < DJUP; Z += ISAR, i++) rader.push({ Z, fram: i % 2 === 0 ? 1 : -1 })
const RAD = (X1 - X0) / FART, RUNDA = rader.length * (RAD + VAND)
function han(t, k) {
  const i = Math.min(rader.length - 1, Math.floor(t / (RAD + VAND))), s = t - i * (RAD + VAND), q = rader[i], klar = t >= RUNDA, vand = s > RAD, u = Math.min(1, s / RAD), v = vand ? (s - RAD) / VAND : 0, nasta = rader[i + 1]
  const X = q.fram > 0 ? X0 + (X1 - X0) * u : X1 - (X1 - X0) * u, Z = q.Z + (nasta ? (nasta.Z - q.Z) * v : 0), [x, z] = ur12(X, Z)
  k.x = x; k.z = z; k.y = hojd(x, z); k.yaw = UTE12 + (Math.PI / 2) * q.fram + Math.PI * v; k.tipp = vand ? Math.sin(Math.PI * v) * 0.2 + 0.06 : 0; k.fart = vand || klar ? 0 : FART; k.gar = klar ? 0 : 1; k.syns = true
  return k
}
const kor = (r, fran, till, dt, k = nyKlippning(), efter) => { let n = 0; for (let t = fran; t < till - 1e-9; t += dt) { if (r.stega(dt, han(t + dt, k))) n++; efter?.(t + dt, k) } return n }

{ // En rad, sakta och fort: lika bred hela vägen
  const bredd = (r, X) => { let n = 0; for (let Z = 0; Z < 2; Z += 0.005) if (r.kort(X, Z) >= 0.5) n += 0.005; return n }, svar = [1 / 60, 1 / 12, 0.25].map((dt) => { const r = new Rutnat(); kor(r, 0, RAD, dt); const b = []; for (let X = X0 + 0.1; X < X1 - 0.1; X += 0.05) b.push(bredd(r, X)); return [Math.min(...b), Math.max(...b)] })
  prov('en rad är hel i 60, 12 och 4 bilder i sekunden', svar.every(([a, b]) => a > 2 * KLIPPARE.knivar - 0.07 && b < 2 * KLIPPARE.knivar + 0.1), svar.map(([a, b]) => `${(a * 100).toFixed(0)}-${(b * 100).toFixed(0)} cm`).join(', '))
}
{ // Hela mattan i olika takt ska ge samma bild
  const a = new Rutnat(), b = new Rutnat(); kor(a, 0, RUNDA, 1 / 60); kor(b, 0, RUNDA, 0.25)
  const inne = RUTOR.filter(([X, Z]) => X > X0 + 0.1 && X < X1 - 0.1 && Z > 0.8 && Z < rader.at(-1).Z), olika = inne.filter(([X, Z]) => Math.abs(a.kort(X, Z) - b.kort(X, Z)) > 0.1).length, kvar = inne.filter(([X, Z]) => a.data[(Math.floor((Z - RAMEN.z0) / RUTA) * a.nx + Math.floor((X - RAMEN.x0) / RUTA)) * 4 + 3] < 0.6 * 255).length
  prov('raderna blir likadana i 60 och 4 bilder i sekunden', olika < inne.length * 0.005, `${olika} av ${inne.length} rutor skiljer`)
  prov('inga strimmor mellan raderna', kvar === 0, `${kvar} av ${inne.length} rutor`)
  const ex = ur12(1, 0).map((v, i) => v - ur12(0, 0)[i]); let ratt = 0, alla = 0
  for (const q of rader.slice(0, -1)) for (let X = 2; X < 9; X += 0.3) { const [rx, rz] = a.riktning(X, q.Z - 0.08); alla++; if ((rx * ex[0] + rz * ex[1]) * q.fram > 0.8) ratt++ }
  prov('varannan rad åt andra hållet', ratt / alla > 0.97, pc(ratt / alla))
}
{ // Hopp, motorn av, nosen uppe
  const r = new Rutnat(), k = nyKlippning(), stall = (X, Z, m = {}) => { const [x, z] = ur12(X, Z); Object.assign(k, { x, z, yaw: UTE12, gar: 1, tipp: 0, syns: true }, m) }, kort = () => RUTOR.filter(([X, Z]) => r.kort(X, Z) > 0.5).length
  stall(2, 2); r.stega(1 / 60, k); const en = kort(); stall(8, 5); r.stega(0.25, k); const tva = kort()
  prov('ett hopp blir två fläckar och ingen rand', en > 8 && tva < en * 2.4 && r.kort(5, 3.5) === 0, `${en} rutor, sedan ${tva}`)
  r.borja(); prov('borja ger långt gräs', kort() === 0)
  stall(2, 2, { gar: 0 }); r.stega(1 / 60, k); stall(2.02, 2, { gar: 0.4 }); r.stega(1 / 60, k); stall(2.04, 2, { tipp: 0.2 }); r.stega(1 / 60, k); stall(2.06, 2, { syns: false }); r.stega(1 / 60, k); prov('motorn av, nosen uppe eller borta: inget klipps', kort() === 0)
  stall(3, 3); r.stega(1 / 60, k); stall(3.3, 3, { tipp: 0.2 }); r.stega(0.25, k); stall(3.6, 3); r.stega(0.25, k); prov('sätts den ner efter en vändning klipps inte vägen dit', r.kort(3.3, 3) === 0 && r.kort(3.6, 3) === 1)
}
{ // Växten: en runda, två minuters vila och en runda till
  const r = new Rutnat(), k = nyKlippning(); let skickat = kor(r, 0, RUNDA, 1 / 30, k); const klar = andel(r, (v) => v > 0.75), forst = r.kort(5, rader[0].Z)
  prov('när rundan är klar är det mesta kort', klar > 0.8 && forst > 0.7, `${pc(klar)} av mattan efter ${Math.round(RUNDA)} s, första raden är ${pc(forst)} kort`)
  let hogst = 0, forra = r.kort(5, rader.at(-1).Z)
  for (let t = 0; t < 120; t += 1 / 30) { if (r.stega(1 / 30, han(RUNDA + t, k), true)) skickat++; if (Math.floor(t) !== Math.floor(t + 1 / 30)) { const v = r.kort(5, rader.at(-1).Z); hogst = Math.max(hogst, forra - v); forra = v } }
  const langt = andel(r, (v) => v < 0.15)
  prov('när nästa runda börjar är det långt igen', langt > 0.9, `${pc(langt)} av mattan har mer än 85 % av längden`)
  prov('växten märks inte', hogst * 65 < 1.5, `som mest ${(hogst * 65).toFixed(1)} mm i sekunden`)
  prov('rutnätet skickas sällan', skickat / ((RUNDA + 120) * 30) < 0.75, `${pc(skickat / ((RUNDA + 120) * 30))} av bilderna, ${r.data.length / 1000} kB åt gången`)
  kor(r, 0, 40, 1 / 30, k); r.stega(3600, k); r.stega(0.25, k); prov('en timme på en gång: allt annat är långt', andel(r, (v) => v > 0) < 0.03 && r.data.every((v) => v >= 0), pc(andel(r, (v) => v > 0)))
  prov('växtkurvan', vaxt(-1) === 0 && vaxt(0) === 0 && vaxt(VAXTTID) === 1 && vaxt(1e9) === 1)
}
{ // De lösa stråna
  const N = 90, ut = new Float32Array(N * TAL), r = new Rutnat(), s = new Klipp(N, ut, 8), k = nyKlippning(); let under = 0, over = 0, uppe = 0, flest = 0, bilder = 0
  for (const dt of [1 / 60, 0.25]) { r.borja(); s.borja(); kor(r, 0, 60, dt, k, () => { s.stega(dt, k, r.skar); let l = 0; for (let i = 0; i < N; i++) if (ut[i * TAL + 5] > 0) { const h = ut[i * TAL + 1] - hojd(ut[i * TAL], ut[i * TAL + 2]); l++; if (h < 0.02) under++; if (h > 0.5) over++; if (h > 0.06) uppe++ } flest = Math.max(flest, l); bilder++ }) }
  prov('stråna yr lågt och landar på mattan', !under && !over && uppe / bilder > 0.5 && uppe / bilder < 12, `högst ${flest} ute, i snitt ${(uppe / bilder).toFixed(1)} i luften`)
}
{ // Vad det kostar
  const r = new Rutnat(), k = nyKlippning(), n = 60 * 60; kor(r, 0, 5, 1 / 60, k); const t0 = performance.now(); kor(r, 5, 5 + n / 60, 1 / 60, k); const ms = (performance.now() - t0) / n
  prov('kostar nästan inget', ms < 0.1, `${ms.toFixed(4)} ms per bild, ${r.nx} x ${r.nz} rutor`)
}
prov('mattan i världen', paMattan(...ur12(5, 3)) && !paMattan(...ur12(5, 0)) && !paMattan(...ur12(5, 7)) && Math.hypot(...tillMattan(...ur12(3, 4)).map((v, i) => v - [3, 4][i])) < 1e-3)

{ // Mitt i en runda: raderna bakom är redan klippta, som om den hade gått hela vägen
  new Bana(); const t0 = performance.now(); new Bana(); const t1 = performance.now(), u = new Runda(), T = u.bana.tid * 0.655, p = nyttProv(), stall = (t) => { u.bana.vid(t, p); const [x, z] = ur12(p.X, p.Z); return Object.assign(nyKlippning(), { x, z, yaw: UTE12 + p.v, tipp: p.tipp, gar: 1, syns: true }) }
  const start = stall(T), t5 = performance.now(), hittad = u.tid(start), t2 = performance.now(), r = new Rutnat(), t3 = performance.now(); u.lagg(r, hittad); const t4 = performance.now(), s = new Rutnat(); for (let t = 0; t < T; t += 1 / 60) s.stega(1 / 60, stall(t))
  const olika = RUTOR.filter(([X, Z]) => Math.abs(r.kort(X, Z) - s.kort(X, Z)) > 0.15).length / RUTOR.length
  prov('mitt i en runda ligger de färdiga raderna där', Math.abs(hittad - T) < 0.15 && olika < 0.01 && andel(r, (v) => v > 0.6) > 0.4, `${pc(andel(r, (v) => v > 0.6))} klippt, ${(olika * 100).toFixed(1)} % av rutorna skiljer mot att gå dit. Bana ${(t1 - t0).toFixed(0)} ms, leta ${(t2 - t5).toFixed(0)} ms, lägga ${(t4 - t3).toFixed(0)} ms`)
  prov('klar bara när rundan är slut', u.klar({ ...stall(u.bana.tid), gar: 0 }) && !u.klar(stall(u.bana.tid)) && !u.klar({ ...stall(T), gar: 0 }) && u.tid(Object.assign(stall(T), { x: 0, z: 0 })) === -1)
}

{ // I jul: ingenting vid start, allt byggt men gömt efter forbered (världen bygger i förväg bara shaders för det gömda), och framme på sommaren
  const duk = new Proxy({}, { get: (_t, n) => (n === 'getImageData' || n === 'createImageData' ? (_x, _y, b = _x, h = _y) => ({ data: new Uint8ClampedArray(b * h * 4), width: b, height: h }) : /^create/.test(String(n)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true })
  globalThis.requestAnimationFrame ??= (f) => setTimeout(() => f(performance.now()), 16) // andrum() väntar på nästa bildruta
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => duk, style: {}, setAttribute() {} }), createElementNS: () => ({ style: {}, addEventListener() {}, setAttribute() {} }) }
  const M = await las('liv/klippning/index.ts'), { sattMiljo } = await las('miljo.ts'), ctx = { lage: 'jul', kvalitet: 'mellan' }, k = han(3, nyKlippning()), kam = { x: k.x, y: k.y + 2, z: k.z }
  const barn = M.skapaBarn(ctx, () => k), klippare = M.skapaKlippare(ctx), gras = M.skapaKlippgras(ctx), alla = [barn, klippare, gras]
  const nat = (d) => { let n = 0; d.grupp.traverse((o) => { if (o.isMesh) n++ }); return n }, syns = (d) => { let n = 0; d.grupp.traverseVisible((o) => { if (o.isMesh) n++ }); return n }, steg = () => { barn.uppdatera(1 / 60, { fart: 0, svang: 0, hallning: 'sta', blick: [0, 0] }, 3); klippare.uppdatera(1 / 60, k, 3); gras.uppdatera(1 / 60, k, kam) }
  sattMiljo({ sno: 1 }); klippare.uppdatera(1 / 60, k, 3); gras.uppdatera(1 / 60, k, kam)
  const start = alla.map(nat); await barn.forbered(); const byggda = alla.map(nat), gomda = alla.map(syns); steg(); const jul = alla.map(syns); sattMiljo({ sno: 0 }); steg(); const sommar = alla.map(syns)
  prov('i jul byggs inget vid start, sedan är allt gömt tills sommaren', start.every((n) => !n) && byggda.every((n) => n) && [...gomda, ...jul].every((n) => !n) && sommar.every((n) => n), `nät ${start} vid start, ${byggda} sedan, synliga ${gomda}, ${jul} i snön, ${sommar} på sommaren`)
  alla.forEach((d) => d.kasta())
}

const REGI = Number(process.env.KLIPP_REGI ?? 1100)
if (REGI) {
  const { Regi } = await las('liv/regi.ts'), regi = new Regi('dag', 'mellan'), r = new Rutnat(), u = new Runda(), kam = { x: -34, y: 2, z: 48, sx: 0, sz: 1 }; let gatt = 0, gar = 0, sagt = 0, klar = false, forst = true; const rad = [], slut = [], nya = []
  for (let t = 0; t < REGI; t += 1 / 30) {
    regi.stega(1 / 30, kam); const k = regi.klippning, nu = u.klar(k)
    if (forst && k.gar > 0.5) { forst = false; u.lagg(r, u.tid(k)); rad.push(`från början ${pc(andel(r, (q) => q > 0.75))}`) }
    r.stega(1 / 30, k, nu); gatt += Math.abs(k.fart) / 30; if (k.gar > 0.5) gar += 1 / 30
    if (nu !== klar) { klar = nu; (nu ? slut : nya).push(andel(r, nu ? (q) => q > 0.75 : (q) => q < 0.15)) }
    if (t >= sagt) { sagt += 30; rad.push(`${Math.round(t)}s ${pc(andel(r, (q) => q > 0.75))}${k.gar > 0.5 ? '' : ' (vilar)'}`) }
  }
  console.log(`regin: ${gatt.toFixed(0)} m, motorn går ${pc(gar / REGI)} av tiden\n  ${rad.join(', ')}`)
  prov('regins rundor: det mesta kort när den är klar, långt när nästa börjar', slut.length > 0 && nya.length > 0 && Math.min(...slut) > 0.75 && Math.min(...nya) > 0.9, `kort ${slut.map(pc).join(', ')}, långt ${nya.map(pc).join(', ')}`)
}
console.log(fel ? `${fel} FEL` : 'Allt gick bra')
await server.close(); process.exit(fel ? 1 : 0)
