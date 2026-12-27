// Provar hararna och rådjuren (src/varld/liv/vilt/regi.ts) utan webbläsare: tjugo minuter i taget på den riktiga gatan, med regins bilar, katter och människor, några till och en kamera.
//   node verktyg/viltprov.mjs [dag|jul|vinter] [sekunder] [lag|mellan|hog] [bilder per sekund, 0 = ojämnt] [frö]
// Utan tal körs sommar och vinter med flera frön och bildtakter, tät trafik, folk som går rakt på dem, och ett lopp. Det tar några minuter.
// Kontrollerar att ingen går genom något eller blir påkörd, att de inte hoppar, vrider sig orimligt eller fastnar, att de inte blir stående på asfalten, att de flyr lagom och lugnar sig igen,
// hur ofta de springer och hur mycket av tiden någon är i närheten av ringen, att ingen försvinner eller dyker upp framför kameran, och vad det kostar.
// VILT_KARTA=fil.svg ritar vägarna i den första körningen, VILT_LOGG=1 skriver ut vad de gör.
import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..'), arg = process.argv.slice(2)
// Egen cache: annars rensas den för en utvecklingsserver som är igång
const server = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: `${rot}/node_modules/.vite-viltprov` })
globalThis.self ??= globalThis; globalThis.window ??= globalThis
const las = (f) => server.ssrLoadModule(`/src/varld/${f}`)
const { Viltregi, iOmradet } = await las('liv/vilt/regi.ts'), { HARAR, RADJUR } = await las('liv/vilt/matt.ts'), { Regi } = await las('liv/regi.ts'), { skapaFalt, sattKorridor, varvet, SLINGA, Kurva, vinkel } = await las('liv/vagar.ts'), { tillBanlinje } = await las('banlinjer.ts'), { vaggarOchStolpar } = await las('gata/vaggar.ts'), { hojd } = await las('gata/hojd.ts'), { slump } = await las('slump.ts'), { gronska } = await las('gata/mark/former.ts')
gronska(0, 0) // kartan över gräset byggs annars i första steget. I världen finns den redan
const fel = new Map(), felet = (slag, text) => { const f = fel.get(slag) ?? fel.set(slag, { n: 0, ex: [] }).get(slag); f.n++; if (f.ex.length < 4) f.ex.push(text) }
const pc = (v) => `${Math.round(v * 100)} %`, klocka = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`

// --- Facit: väggar och stolpar räknade på nytt ur grunddata, så att regins fält inte får rätta sig självt -------------------------------------
const facit = {}
for (const lage of ['dag', 'jul']) {
  const { vaggar, stolpar, husytor } = vaggarOchStolpar(lage), rutor = new Map(), nyckel = (i, j) => (i + 500) * 1000 + j + 500
  const lagg = (x0, x1, z0, z1, o) => { for (let i = Math.floor((x0 - 1) / 4); i <= Math.floor((x1 + 1) / 4); i++) for (let j = Math.floor((z0 - 1) / 4); j <= Math.floor((z1 + 1) / 4); j++) { const k = nyckel(i, j); (rutor.get(k) ?? rutor.set(k, []).get(k)).push(o) } }
  for (const w of vaggar) { const t = w.tjock ?? 0.05; lagg(Math.min(w.a[0], w.b[0]) - t, Math.max(w.a[0], w.b[0]) + t, Math.min(w.a[1], w.b[1]) - t, Math.max(w.a[1], w.b[1]) + t, { w, t }) }
  for (const s of stolpar) lagg(s.x - s.r, s.x + s.r, s.z - s.r, s.z + s.r, { s })
  for (const h of husytor) { const x = h.map((p) => p[0]), z = h.map((p) => p[1]); lagg(Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z), { h }) }
  const inne = (f, x, z) => { let i = false; for (let a = 0, b = f.length - 1; a < f.length; b = a++) if (f[a][1] > z !== f[b][1] > z && x < ((f[b][0] - f[a][0]) * (z - f[a][1])) / (f[b][1] - f[a][1]) + f[a][0]) i = !i; return i }
  facit[lage] = {
    vaggar, stolpar, husytor,
    fritt(x, z) {
      let d = 9
      for (const { w, t, s, h } of rutor.get(nyckel(Math.floor(x / 4), Math.floor(z / 4))) ?? []) {
        if (h) { if (inne(h, x, z)) return -1; continue }
        if (s) { d = Math.min(d, Math.hypot(x - s.x, z - s.z) - s.r); continue }
        const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], u = Math.min(1, Math.max(0, ((x - w.a[0]) * ex + (z - w.a[1]) * ez) / (ex * ex + ez * ez || 1)))
        d = Math.min(d, Math.hypot(x - w.a[0] - ex * u, z - w.a[1] - ez * u) - t)
      }
      return d
    },
    /** Skymmer ett hus? Kamera i ögonhöjd. */
    skymt(ax, az, bx, bz) {
      for (const w of vaggar) if (w.slag === 'hus') {
        const ex = bx - ax, ez = bz - az, fx = w.b[0] - w.a[0], fz = w.b[1] - w.a[1], n = ex * fz - ez * fx, px = w.a[0] - ax, pz = w.a[1] - az
        if (Math.abs(n) < 1e-9) continue
        const t = (px * fz - pz * fx) / n, u = (px * ez - pz * ex) / n
        if (t > 0 && t < 1 && u >= 0 && u <= 1) return true
      }
      return false
    }
  }
}
/** Meter från punkten till bilens lådor, negativt innanför. */
const tillBil = (b, x, z) => { let d = 99; for (const e of b.delar) { const l = Math.abs((x - e.x) * e.s + (z - e.z) * e.c) - e.l, t = Math.abs((x - e.x) * e.c - (z - e.z) * e.s) - e.b; d = Math.min(d, l > 0 && t > 0 ? Math.hypot(l, t) : Math.max(l, t)) } return d }

const HALL = new Set(['beta', 'sitt', 'spana', 'ligg', 'tvatta', 'sta', 'ga', 'spring']), STILLA = new Set(['sitt', 'ligg', 'tvatta', 'spana'])
const GRANS = { hare: { r: 0.2, nos: 0.3, fart: 10.6, vrid: 6.2, sid: 16, acc: 11.5 }, radjur: { r: 0.3, nos: 0.55, fart: 9.1, vrid: 2.8, sid: 10, acc: 6.2 } }
/** Följer djuren i en körning och räknar. */
class Matare {
  constructor(namn, V, lage, falt) { Object.assign(this, { namn, V, lage, falt, F: facit[lage], tid: 0, forra: new Map(), spar: new Map(), hallningar: { hare: {}, radjur: {} }, gor: new Map() }); this.s = { hare: { t: 0, inne: 0, gata: 0, rus: 0, skutt: 0 }, radjur: { t: 0, inne: 0, gata: 0, rus: 0, skutt: 0 } }; this.narmast = 99; this.nagonHare = 0; this.kostnad = 0; this.varst = 0; this.toppar = 0; this.steg = 0; this.langstUtan = 0; this.senast = 0 }
  stega(dt, o) { const t = performance.now(); this.V.stega(dt, o); const ms = performance.now() - t; this.kostnad += ms; this.steg++; if (ms > this.varst) { this.varst = ms; this.varstNar = this.tid } if (ms > 3) this.toppar++; this.tid += dt; this.kolla(dt, o) }
  /** Får den försvinna eller dyka upp nu? Bara långt bort, eller när ett hus står i vägen för en kamera nere på marken. */
  farBytas(v, f, { kamera: k }) {
    const x = v.syns ? v.x : f.x, z = v.syns ? v.z : f.z, hog = k.y - hojd(k.x, k.z) > 3
    return Math.hypot(x - k.x, z - k.z) > (hog ? 85 : 130) || (!hog && this.F.skymt(k.x, k.z, x, z))
  }
  /** Efter ett hopp som är meningen: borja() och loppets slut. */
  glom() { this.forra.clear() }
  kolla(dt, o) {
    const { F, falt } = this, vid = (v) => `${this.namn} ${klocka(this.tid)} ${v.slag}${v.nr} vid ${v.x.toFixed(1)},${v.z.toFixed(1)} (${v.gor})`, inne = { hare: false, radjur: false }
    let springer = false
    for (const v of [...this.V.harar, ...this.V.radjur]) {
      const G = GRANS[v.slag], S = this.s[v.slag], f = this.forra.get(v), R = v.ror
      if (!Number.isFinite(v.x + v.z + v.yaw + R.fart + R.svang + R.blick[0] + R.blick[1] + v.intresse)) { felet('ogiltigt tal', vid(v)); continue }
      if (f && f.syns !== v.syns && !this.farBytas(v, f, o)) felet(v.syns ? 'dök upp framför kameran' : 'försvann framför kameran', vid(v))
      if (!v.syns) { this.forra.set(v, { x: v.x, z: v.z, yaw: v.yaw, fart: 0, syns: false, satt: 0, sx: v.x, sz: v.z, fast: 0, fx: v.x, fz: v.z, still: 0 }); continue }
      S.t += dt
      // Kroppen och nosen
      const d = F.fritt(v.x, v.z), sx = Math.sin(v.yaw), sz = Math.cos(v.yaw), n = F.fritt(v.x + sx * G.nos, v.z + sz * G.nos)
      if (d < G.r - 0.03) felet('i ett hinder', `${d.toFixed(2)} m ${vid(v)}`)
      if (n < -0.04) felet('nosen i ett hinder', `${n.toFixed(2)} m ${vid(v)}`)
      for (const b of o.bilar) if (b.syns && Math.abs(b.x - v.x) < 8 && Math.abs(b.z - v.z) < 8) {
        const e = Math.min(tillBil(b, v.x, v.z) - G.r, tillBil(b, v.x + sx * G.nos, v.z + sz * G.nos), tillBil(b, v.x - sx * G.nos * 0.8, v.z - sz * G.nos * 0.8))
        if (Math.abs(b.v) > 0.3) { if (e < this.narmast) { this.narmast = e; this.narmastVid = vid(v) } if (e < 0.05) felet('påkörd', `${e.toFixed(2)} m ${vid(v)}, bilen ${b.v.toFixed(1)} m/s`) } else if (e < -0.04) felet('i en bil som står', `${e.toFixed(2)} m ${vid(v)}`)
      }
      for (const w of [...this.V.harar, ...this.V.radjur]) if (w !== v && w.syns && w.slag === v.slag && Math.hypot(w.x - v.x, w.z - v.z) < G.r * 1.2) felet('två i varandra', vid(v))
      if (f?.syns) {
        const l = Math.hypot(v.x - f.x, v.z - f.z), y = Math.abs(vinkel(v.yaw - f.yaw)), topp = Math.max(R.fart, f.fart)
        if (l > topp * dt * 1.25 + 0.5 * dt + 0.012) felet('hoppar', `${l.toFixed(2)} m på ${(dt * 1000).toFixed(0)} ms i ${topp.toFixed(1)} m/s ${vid(v)}`)
        if (y > G.vrid * dt + 0.01) felet('vrider sig för fort', `${(y / dt).toFixed(1)} rad/s ${vid(v)}`)
        if (Math.abs(R.fart - f.fart) > G.acc * dt + 0.02 && R.fart > f.fart) felet('gasar för hårt', `${((R.fart - f.fart) / dt).toFixed(1)} ${vid(v)}`)
        // Den rör sig dit den är vänd. I ett långt steg hinner den svänga åt två håll, så där går det inte att se
        if (dt < 0.06 && l > 0.05 && R.fart > 1.5 && Math.abs(vinkel(Math.atan2(v.x - f.x, v.z - f.z) - (v.yaw + f.yaw + (Math.abs(v.yaw - f.yaw) > Math.PI ? Math.PI * 2 : 0)) / 2)) > 0.5) felet('går på sned', `${l.toFixed(2)} m i ${R.fart.toFixed(1)} m/s ${vid(v)}`)
      }
      if (R.fart > G.fart) felet('för fort', `${R.fart.toFixed(1)} m/s ${vid(v)}`)
      if (Math.abs(R.svang * R.fart) > G.sid) felet('för snäv kurva', `${R.fart.toFixed(1)} m/s, ${R.svang.toFixed(1)} rad/s ${vid(v)}`)
      if (!HALL.has(R.hallning)) felet('okänd hållning', `${R.hallning} ${vid(v)}`)
      if (R.fart > 0.3 && STILLA.has(R.hallning)) felet('glider', `${R.hallning} i ${R.fart.toFixed(1)} m/s ${vid(v)}`)
      if (R.fart < 0.05 && (R.hallning === 'ga' || R.hallning === 'spring')) felet('går på stället', vid(v))
      if (!v.gor || /[.\d]|undefined/.test(v.gor)) felet('konstig text', `"${v.gor}"`)
      if (v.intresse < 0 || v.intresse > 1) felet('intresse utanför 0 till 1', vid(v))
      this.gor.set(`${v.slag} ${v.gor}`, (this.gor.get(`${v.slag} ${v.gor}`) ?? 0) + dt); this.hallningar[v.slag][R.hallning] = (this.hallningar[v.slag][R.hallning] ?? 0) + dt
      const g = falt.gata(v.x, v.z), still = g < -0.1 && R.fart < 0.15 ? (f?.still ?? 0) + dt : 0
      if (g < 0) S.gata += dt
      if (still > 1.5 && (f?.still ?? 0) <= 1.5) felet('står på asfalten', vid(v))
      // Vill framåt men kommer ingenstans
      const ror = v.vag && v.kant <= 0.05 && R.hallning !== 'spana', l = f ? Math.hypot(v.x - f.fx, v.z - f.fz) : 9, fast = ror && l < 0.3 ? (f?.fast ?? 0) + dt : 0
      if (fast > 5 && (f?.fast ?? 0) <= 5) felet('sitter fast', vid(v))
      // Går runt i ring utan att komma fram
      const gar = R.fart > 0.3 && v.vikt === 0 ? (f?.gar ?? 0) + dt : 0
      if (gar > 90 && (f?.gar ?? 0) <= 90) felet('går utan att komma fram', vid(v))
      // Kommer aldrig från fläcken, vilan oräknad
      const satt = f?.syns && Math.hypot(v.x - f.sx, v.z - f.sz) < 3 ? f.satt + (R.hallning === 'ligg' ? 0 : dt) : 0
      if (satt > 240 && f.satt <= 240) felet('kommer inte från fläcken', vid(v))
      if (f?.syns && R.fart > 4 && f.fart <= 4) S.rus++
      if (f?.syns && R.fart > 0.7 && f.fart <= 0.7) S.skutt++
      if (R.fart > 0.7 && v.slag === 'hare') springer = true
      if (iOmradet(v.x, v.z)) inne[v.slag] = true
      this.forra.set(v, { x: v.x, z: v.z, yaw: v.yaw, fart: R.fart, syns: true, still, gar, satt, sx: satt ? f.sx : v.x, sz: satt ? f.sz : v.z, fast, fx: fast ? f.fx : v.x, fz: fast ? f.fz : v.z })
      if (process.env.VILT_KARTA && !this.tyst) { const p = this.spar.get(v) ?? this.spar.set(v, []).get(v), q = p.at(-1); if (!q || Math.hypot(q[0] - v.x, q[1] - v.z) > 0.4) p.push([v.x, v.z, R.fart]) }
    }
    if (inne.hare) this.s.hare.inne += dt
    if (inne.radjur) this.s.radjur.inne += dt
    if (springer) this.senast = this.tid; else this.langstUtan = Math.max(this.langstUtan, this.tid - this.senast)
  }
  skriv() {
    const m = this.tid / 60, { hare: h, radjur: r } = this.s, topp = (s) => { const l = Object.entries(this.hallningar[s]), sum = l.reduce((a, [, t]) => a + t, 0) || 1; return l.sort((a, b) => b[1] - a[1]).map(([n, t]) => `${n} ${pc(t / sum)}`).join(', ') }
    console.log(`${this.namn}: ${m.toFixed(0)} min, ${(this.kostnad / this.steg).toFixed(3)} ms per steg, värst ${this.varst.toFixed(1)} ms`)
    console.log(`   hararna   sätter fart ${(h.skutt / m).toFixed(1)} gånger i minuten, rusar ${(h.rus / m).toFixed(1)}, längst utan att någon rör sig ${this.langstUtan.toFixed(0)} s, någon i området ${pc(h.inne / this.tid)}, på asfalt ${pc(h.gata / (h.t || 1))}   (${topp('hare')})`)
    console.log(`   rådjuren  går vidare ${(r.skutt / m).toFixed(1)}, springer ${(r.rus / m).toFixed(2)}, någon i området ${pc(r.inne / this.tid)}, på asfalt ${pc(r.gata / (r.t || 1))}   (${topp('radjur')})`)
    console.log(`   närmast en bil i rörelse ${this.narmast.toFixed(2)} m${this.narmast < 1.5 ? ` ${this.narmastVid}` : ''}. ${Object.entries(this.V.rakning).sort((a, b) => b[1] - a[1]).map(([n, a]) => `${n} ${a}`).join(', ')}`)
    if (process.env.VILT_LOGG) console.log([...this.gor].sort((a, b) => b[1] - a[1]).map(([n, t]) => `      ${n} ${pc(t / this.tid)}`).join('\n'))
  }
  prova({ skutt = 0, inneHare = 0, inneRadjur = 0, asfalt = 0.06 } = {}) {
    const m = this.tid / 60, { hare: h, radjur: r } = this.s
    if (h.skutt / m < skutt) felet('hararna är för stilla', `${this.namn} ${(h.skutt / m).toFixed(1)} gånger i minuten`)
    if (h.inne / this.tid < inneHare) felet('ingen hare i området', `${this.namn} ${pc(h.inne / this.tid)}`)
    if (r.inne / this.tid < inneRadjur) felet('inget rådjur i området', `${this.namn} ${pc(r.inne / this.tid)}`)
    for (const [n, s] of [['hararna', h], ['rådjuren', r]]) if (s.gata / (s.t || 1) > asfalt) felet('för mycket på asfalten', `${this.namn} ${n} ${pc(s.gata / s.t)}`)
    if (this.kostnad / this.steg > 0.15) felet('för dyrt', `${this.namn} ${(this.kostnad / this.steg).toFixed(3)} ms per steg`)
    if (this.toppar > this.steg * 2e-4 + 2) felet('för höga toppar', `${this.namn} ${this.toppar} steg över 3 ms, värst ${this.varst.toFixed(1)} vid ${klocka(this.varstNar)}`) // någon enstaka är skräpsamling eller en dator med annat för sig
  }
}
/** Bildens längd: jämn, eller mest 60 i sekunden med ryck på upp till en kvarts sekund. */
const takten = (takt, fro) => { const r = slump(977 + fro); return () => { if (takt) return 1 / takt; const u = r(); return u < 0.8 ? 1 / 60 : u < 0.93 ? 0.02 + r() * 0.05 : 0.07 + r() * 0.18 } }
const SLING = new Kurva(SLINGA, 1.5), P = { x: 0, z: 0, rikt: 0, krok: 0 }
/** En människa som går mellan slumpade punkter på fri mark, och ibland står still en stund. */
function vandrare(falt, fro, ruta) {
  const r = slump(5000 + fro), v = { x: 0, z: 0, y: null, syns: true, ror: { fart: 0 }, k: { ogon: 1.6 } }, plats = () => { for (;;) { const x = ruta[0] + r() * (ruta[1] - ruta[0]), z = ruta[2] + r() * (ruta[3] - ruta[2]); if (falt.fritt(x, z) > 0.6) return { x, z } } }
  let mal = plats(), vila = 0
  Object.assign(v, plats())
  return { v, stega(dt) {
    if ((vila -= dt) > 0) { v.ror.fart = 0; return }
    const dx = mal.x - v.x, dz = mal.z - v.z, l = Math.hypot(dx, dz), s = Math.min(l, 1.3 * dt)
    if (l < 0.1 || falt.fritt(v.x + (dx / l) * 0.5, v.z + (dz / l) * 0.5) < 0.3) { if (l >= 0.1 && falt.fritt(v.x, v.z) < 0.3) Object.assign(v, plats()); mal = plats(); vila = 5 + r() * 40; return }
    v.ror.fart = 1.3; v.x += (dx / l) * s; v.z += (dz / l) * s
  } }
}

// --- 1. Gatan som den är, tjugo minuter i taget ------------------------------------------------------------------------------------------------
let ritad = false
async function gatan(vy, sek, kval, takt, fro) {
  const lage = vy === 'vinter' ? 'jul' : vy, R = new Regi(lage, kval, {}, undefined, null, vy !== 'vinter'), V = new Viltregi(R.falt, lage, kval, fro), M = new Matare(`${vy} ${kval} ${takt || 'ojämnt'} frö ${fro}`, V, lage, R.falt), dtn = takten(takt, fro)
  for (const v of R.alla) for (let i = 0; i < fro; i++) v.slump()
  if (V.harar.length !== HARAR[lage][kval] || V.radjur.length !== RADJUR[lage][kval]) felet('fel antal', M.namn)
  for (const v of [...V.harar, ...V.radjur]) if (gronska(v.x, v.z) < 0.7 || R.falt.gata(v.x, v.z) < 1.5) felet('börjar inte på gräset', `${v.slag}${v.nr} ${v.x.toFixed(1)},${v.z.toFixed(1)}`)
  if (process.env.VILT_LOGG) V.logg = (vad, v) => console.log(`      ${klocka(V.tid)} ${v.slag}${v.nr} ${vad} ${v.x.toFixed(0)},${v.z.toFixed(0)}`)
  const folk = [vandrare(R.falt, fro, [-44, -18, -22, 26]), vandrare(R.falt, fro + 50, [-80, 10, -60, 60])], alla = [...R.alla, ...folk.map((f) => f.v)], kam = { x: -40, y: 30, z: 60, foljd: false }, r = slump(31 + fro)
  for (let t = 0, s = r() * 200; t < sek;) {
    const dt = dtn()
    t += dt
    // Kameran: först uppe i luften, sedan en promenad runt ringen, en stund still på gräset, och tätt bakom ett djur
    const skede = Math.floor(t / 75) % 5
    if (skede === 1 || skede === 2) { s = (s + dt * 1.7) % SLING.langd; SLING.punkt(s, P); kam.x = P.x; kam.z = P.z; kam.y = hojd(P.x, P.z) + 1.7 } else if (skede === 3) { kam.x = -37; kam.z = 9; kam.y = hojd(-37, 9) + 1.6 } else if (skede === 0) { kam.x = -40 + Math.sin(t * 0.05) * 40; kam.z = 10 + Math.cos(t * 0.05) * 60; kam.y = 25 }
    kam.foljd = skede === 4
    if (kam.foljd) { const v = Math.floor(t / 375) % 2 && V.radjur[0] ? V.radjur[0] : V.harar[0]; kam.x = v.x - Math.sin(v.yaw) * 2.5; kam.z = v.z - Math.cos(v.yaw) * 2.5; kam.y = hojd(kam.x, kam.z) + 1 }
    R.stega(dt, kam)
    for (const f of folk) { f.v.syns = Math.floor(t / 100) % 3 === 0; if (f.v.syns) f.stega(dt) }
    const k = R.klippning
    M.stega(dt, { alla, bilar: R.bilar, buller: R.blas.styrka > 0.3 ? { x: R.skottare.x, z: R.skottare.z } : k.syns && k.gar > 0.3 ? k : null, kamera: kam })
  }
  M.skriv()
  M.prova(lage === 'dag' ? { skutt: 4, inneHare: 0.85, inneRadjur: 0.4 } : { skutt: 0.8, inneHare: 0.6, inneRadjur: 0.35 })
  if (process.env.VILT_KARTA && !ritad) { ritad = true; karta(process.env.VILT_KARTA, M) }
}
function karta(fil, M) {
  const { vaggar, stolpar, husytor } = facit[M.lage], farg = ['#d33', '#e80', '#b0b', '#06c', '#0a7'], ut = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-125 -85 160 190" width="1600" height="1900"><rect x="-125" y="-85" width="160" height="190" fill="#e8eedd"/>`]
  for (let x = -125; x < 35; x += 1) for (let z = -85; z < 105; z += 1) { const g = M.falt.gata(x + 0.5, z + 0.5); if (g < 0) ut.push(`<rect x="${x}" y="${z}" width="1.05" height="1.05" fill="#aaa"/>`); else if (gronska(x + 0.5, z + 0.5) < 0.5) ut.push(`<rect x="${x}" y="${z}" width="1.05" height="1.05" fill="#ddd"/>`) }
  for (const h of husytor) ut.push(`<polygon points="${h.map((p) => p.join()).join(' ')}" fill="#875"/>`)
  for (const w of vaggar) ut.push(`<line x1="${w.a[0]}" y1="${w.a[1]}" x2="${w.b[0]}" y2="${w.b[1]}" stroke="${w.slag === 'hack' ? '#373' : '#543'}" stroke-width="${Math.max(0.15, (w.tjock ?? 0.05) * 2)}"/>`)
  for (const s of stolpar) ut.push(`<circle cx="${s.x}" cy="${s.z}" r="${Math.max(0.15, s.r)}" fill="${s.slag === 'trad' ? '#250' : '#777'}"/>`)
  let i = 0
  for (const [v, p] of M.spar) { const f = farg[v.slag === 'hare' ? v.nr : 3 + v.nr]; i++; for (let j = 1; j < p.length; j++) if (Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]) < 6) ut.push(`<line x1="${p[j - 1][0].toFixed(2)}" y1="${p[j - 1][1].toFixed(2)}" x2="${p[j][0].toFixed(2)}" y2="${p[j][1].toFixed(2)}" stroke="${f}" stroke-width="${p[j][2] > 4 ? 0.3 : 0.14}"/>`) }
  writeFileSync(fil, ut.join('\n') + '</svg>')
}

// --- 2. Tät trafik: tre bilar runt ringen i 30 km/h som inte stannar för någon -------------------------------------------------------------------
function trafiken(lage, sek, fro) {
  const falt = skapaFalt(lage), V = new Viltregi(falt, lage, 'hog', fro), M = new Matare(`tät trafik ${lage} frö ${fro}`, V, lage, falt), r = slump(77 + fro)
  M.tyst = true
  const bilar = [0, 1, 2].map((i) => ({ s: (i / 3) * SLING.langd + r() * 20, hall: i === 1 ? -1 : 1, fart: 6 + r() * 2.4, paus: 0, x: 0, z: 0, yaw: 0, v: 0, syns: true, matt: { langd: 4.7, bredd: 1.8 }, delar: [{ x: 0, z: 0, s: 0, c: 1, l: 2.35, b: 0.9 }] }))
  for (let t = 0; t < sek; t += 1 / 40) {
    for (const b of bilar) {
      // Kör ett par varv och håller sedan borta en stund, så att det finns luckor att gå i
      if ((b.paus -= 1 / 40) > 0) { b.syns = false; continue }
      b.syns = true; b.v += (b.fart - b.v) * 0.05
      b.s += (b.hall * b.v) / 40
      if (b.s > SLING.langd || b.s < 0) { b.s = (b.s + SLING.langd) % SLING.langd; if (r() < 0.6) { b.paus = 8 + r() * 25; b.v = 0 } }
      SLING.punkt(b.s, P); b.yaw = vinkel(P.rikt + (b.hall < 0 ? Math.PI : 0)); b.x = P.x - Math.cos(b.yaw) * 1.3; b.z = P.z + Math.sin(b.yaw) * 1.3
      const d = b.delar[0]; d.x = b.x; d.z = b.z; d.s = Math.sin(b.yaw); d.c = Math.cos(b.yaw)
    }
    M.stega(1 / 40, { alla: [], bilar, buller: null, kamera: { x: 0, y: 60, z: 0, foljd: false } })
  }
  M.skriv(); M.prova()
}

// --- 3. Rädslan: någon går rakt på dem, någon står still, någon följer efter -----------------------------------------------------------------------
const LANGT = { x: 0, y: 90, z: 0, foljd: false }
function radslan(lage) {
  const falt = skapaFalt(lage), rad = [], T = { hare: { flykt: [], lugn: [] }, radjur: { flykt: [], lugn: [] } }
  for (let fro = 0; fro < 14; fro++) for (const slag of ['hare', 'radjur']) for (const kam of [false, true]) {
    const V = new Viltregi(falt, lage, 'hog', fro), M = new Matare(`rädsla ${lage} ${slag} frö ${fro}`, V, lage, falt), v = (slag === 'hare' ? V.harar : V.radjur)[0]
    M.tyst = true
    const g = { x: 0, z: 0, y: null, syns: true, ror: { fart: 1.4 }, k: { ogon: 1.6 } }, k = { x: 0, y: 0, z: 0, foljd: false }, alla = kam ? [] : [g]
    // Börjar trettio meter bort på fri mark och går rakt fram
    let a0 = fro * 0.9, bort = 30
    while (falt.fritt(v.x + Math.sin(a0) * bort, v.z + Math.cos(a0) * bort) < 0.5) { a0 += 0.3; bort -= 0.4 }
    g.x = v.x + Math.sin(a0) * bort; g.z = v.z + Math.cos(a0) * bort
    let flydde = null, nog = null, narmast = 99, t0 = 0
    for (let t = 0; t < 70; t += 1 / 30) {
      const d = Math.min(...(slag === 'hare' ? [v] : V.radjur).map((q) => Math.hypot(q.x - g.x, q.z - g.z))) // rådjuren springer när den andra gör det
      narmast = Math.min(narmast, d)
      if (flydde === null) { if (v.vikt === 3) { flydde = d; t0 = t } else if (d > 0.5) { const e = Math.hypot(v.x - g.x, v.z - g.z); g.x += ((v.x - g.x) / e) * (1.4 / 30); g.z += ((v.z - g.z) / e) * (1.4 / 30) } } else { g.ror.fart = 0; if (nog === null && v.vikt < 2 && t > t0 + 1) nog = t - t0 }
      if (kam) { k.x = g.x; k.z = g.z; k.y = hojd(g.x, g.z) + 1.6 }
      M.stega(1 / 30, { alla, bilar: [], buller: null, kamera: kam ? k : LANGT })
    }
    if (flydde === null) felet('blir inte rädd', `${M.namn}${kam ? ' för kameran' : ''}, som närmast ${narmast.toFixed(1)} m`)
    else { T[slag].flykt.push(flydde); if (nog === null) felet('lugnar sig inte', M.namn); else T[slag].lugn.push(nog) }
  }
  for (const [slag, [a, b]] of [['hare', [3, 8.5]], ['radjur', [6, 17]]]) {
    const f = T[slag].flykt, l = T[slag].lugn, m = (q) => q.reduce((x, y) => x + y, 0) / (q.length || 1)
    rad.push(`${slag === 'hare' ? 'haren' : 'rådjuret'} springer vid ${Math.min(...f).toFixed(1)} till ${Math.max(...f).toFixed(1)} m (i snitt ${m(f).toFixed(1)}) och är lugn efter ${m(l).toFixed(0)} s, som längst ${Math.max(...l).toFixed(0)}`)
    if (m(f) < a || m(f) > b) felet('fel flyktavstånd', `${lage} ${slag} ${m(f).toFixed(1)} m`)
    if (Math.max(...l) > 40) felet('lugnar sig för sent', `${lage} ${slag} ${Math.max(...l).toFixed(0)} s`)
  }
  // Den som arbetar på sin tomt utan att komma närmare vänjer de sig vid, och kameran som följer dem är inte farlig
  let flykter = 0
  for (let fro = 0; fro < 6; fro++) {
    const V = new Viltregi(falt, lage, 'hog', fro), M = new Matare(`arbetar bredvid ${lage} frö ${fro}`, V, lage, falt), g = { x: -51, z: 3, y: null, syns: true, ror: { fart: 0.5 }, k: { ogon: 1.6 } }
    M.tyst = true
    for (let t = 0; t < 300; t += 1 / 30) { g.x = -50 + Math.sin(t * 0.3) * 1.5; g.z = -4 + Math.cos(t * 0.3) * 1.5; M.stega(1 / 30, { alla: [g], bilar: [], buller: null, kamera: LANGT }) }
    for (const [n, a] of Object.entries(V.rakning)) if (n.startsWith('rädd')) flykter += a
  }
  if (flykter / 30 > 0.5) felet('flyr hela tiden från den som arbetar', `${lage} ${(flykter / 30).toFixed(2)} gånger i minuten`)
  let foljd = 0
  for (const slag of ['hare', 'radjur']) {
    const V = new Viltregi(falt, lage, 'hog', 3), M = new Matare(`följd ${lage} ${slag}`, V, lage, falt), v = (slag === 'hare' ? V.harar : V.radjur)[0], k = { x: 0, y: 0, z: 0, foljd: true }
    M.tyst = true
    for (let t = 0; t < 240; t += 1 / 30) { k.x = v.x - Math.sin(v.yaw) * 1.6; k.z = v.z - Math.cos(v.yaw) * 1.6; k.y = hojd(k.x, k.z) + 0.7; M.stega(1 / 30, { alla: [], bilar: [], buller: null, kamera: k }) }
    foljd += V.rakning['rädd för kamera'] ?? 0
  }
  if (foljd) felet('rädd för kameran som följer dem', `${lage} ${foljd} gånger`)
  console.log(`rädslan ${lage}: ${rad.join('. ')}. Någon som arbetar intill skrämmer dem ${(flykter / 30).toFixed(2)} gånger i minuten`)
}

// --- 4. Loppet: undan från gatan, borta när ingen ser det, och tillbaka efteråt ------------------------------------------------------------------------
function loppet(lage, fro, korridor = null) {
  const falt = skapaFalt(lage), V = new Viltregi(falt, lage, 'hog', fro), M = new Matare(`${korridor ? 'långt lopp' : 'lopp'} ${lage} frö ${fro}`, V, lage, falt), k = { x: 0, y: 0, z: 0, foljd: false }, djur = [...V.harar, ...V.radjur], hog = fro % 3 === 2 // var tredje gång står kameran i luften
  M.tyst = true
  let s = fro * 37, borta = 0, undan = 0, ute = 0, t = 0
  const stega = (sek, varje) => { for (const T = t + sek; t < T; t += 1 / 30) { s = (s + 9 / 30) % SLING.langd; SLING.punkt(s, P); k.x = P.x; k.z = P.z; k.y = hojd(P.x, P.z) + (hog ? 25 : 1.9); M.stega(1 / 30, { alla: [], bilar: [], buller: null, kamera: k }); varje?.() } }
  stega(20 + fro * 11)
  // Varannan gång börjar loppet när någon är ute på gatan
  if (fro % 2) for (let i = 0; i < 9000 && !djur.some((v) => falt.gata(v.x, v.z) < -0.5); i++) stega(1 / 30)
  sattKorridor(korridor); V.lopp(true)
  const t0 = t
  stega(90, () => { let nara = false; for (const v of djur) if (v.syns && falt.gata(v.x, v.z) < 1.5) nara = true; if (nara) { undan = t - t0; if (process.env.VILT_LOGG) for (const v of djur) if (v.syns && falt.gata(v.x, v.z) < 1.5) console.log(`      ${(t - t0).toFixed(1)} ${v.slag}${v.nr} ${v.x.toFixed(1)},${v.z.toFixed(1)} gata ${falt.gata(v.x, v.z).toFixed(1)} fart ${v.ror.fart.toFixed(1)} ${v.fri ? 'fri' : v.vag ? 'väg' : '-'}`); if (t - t0 > 6) ute++ } if (!borta && djur.every((v) => !v.syns)) borta = t - t0 })
  if (ute) felet('för nära gatan i loppet', `${M.namn} efter ${undan.toFixed(1)} s`)
  if (!hog && !borta) felet('är kvar i loppet', `${M.namn} ${djur.filter((v) => v.syns).map((v) => `${v.slag}${v.nr} vid ${v.x.toFixed(0)},${v.z.toFixed(0)}`).join(', ')}`)
  V.lopp(false); sattKorridor(null)
  let kom = null
  const t1 = t
  stega(60, () => { if (kom === null && djur.every((v) => v.syns)) kom = t - t1 })
  if (kom === null) felet('kommer inte tillbaka', M.namn)
  V.lopp(true); stega(3); V.borja(); M.glom(); stega(5)
  if (!djur.every((v) => v.syns)) felet('borja() ställer inte fram dem', M.namn)
  return `${undan.toFixed(1)} s, ${hog ? 'sedda från luften' : `borta efter ${borta.toFixed(0)} s`}, tillbaka efter ${kom?.toFixed(1)}`
}

if (arg.length) await gatan(arg[0] ?? 'dag', Number(arg[1] ?? 1200), arg[2] ?? 'hog', Number(arg[3] ?? 60), Number(arg[4] ?? 0))
else {
  for (const q of [['dag', 1200, 'hog', 60, 0], ['dag', 1200, 'hog', 24, 1], ['dag', 1200, 'lag', 0, 2], ['dag', 1200, 'mellan', 30, 3], ['jul', 1200, 'hog', 60, 0], ['vinter', 1200, 'hog', 0, 1], ['vinter', 1200, 'lag', 24, 2]]) await gatan(...q)
  for (const [lage, fro] of [['dag', 0], ['dag', 1], ['dag', 2], ['jul', 3]]) trafiken(lage, 600, fro)
  for (const lage of ['dag', 'jul']) radslan(lage)
  for (const lage of ['dag', 'jul']) console.log(`loppet ${lage}: från gatan på ${[0, 1, 2, 3, 4, 5].map((f) => loppet(lage, f)).join('; ')}`)
  // Och på Stora varvet: då ska de undan från banan utanför gatan också
  for (const lage of ['dag', 'jul']) console.log(`långa loppet ${lage}: från gatan och banan på ${[0, 1, 2, 3, 4, 5].map((f) => loppet(lage, f, (x, z) => { const q = tillBanlinje(x, z); return Math.min(12, q.d - q.halv) })).join('; ')}`)
}

if (fel.size) { console.log('\nFEL'); for (const [s, f] of fel) { console.log(`  ${s}: ${f.n} gånger`); for (const e of f.ex) console.log(`     ${e}`) } } else console.log('\nInga fel.')
await server.close()
process.exit(fel.size ? 1 : 0)
