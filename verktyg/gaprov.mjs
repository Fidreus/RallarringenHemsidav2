// Provar gångläget utan webbläsare: går åt alla håll från hela gatan och kontrollerar att man varken hamnar i ett hus eller fastnar på gatan.
// Kör sedan den riktiga styrningen (Titta) med låtsad skärm: klick, tangenter, hjul och åkningar vid varje hus.
//   node verktyg/gaprov.mjs [dag|jul|nyar]
// Med dag följs också han som blåser löv på 7 ett helt varv.
// Med nyar provas också blicken mot himlen, tolvslaget, grannarna på gräset, katterna i fönstren och nissarnas bus, med låtsade figurer och den riktiga tablån.
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..'), visning = process.argv[2] ?? 'dag', nyar = visning === 'nyar', lage = nyar ? 'jul' : visning
const server = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: `${rot}/node_modules/.vite-prov` })
const { Gang, narmasteGata, traffa } = await server.ssrLoadModule('/src/app/titta/ga.ts'), { Vector3, PerspectiveCamera } = await server.ssrLoadModule('three/webgpu')
const karta = JSON.parse(readFileSync(resolve(rot, 'data/gatukarta.json'), 'utf8')), k = new PerspectiveCamera(), g = new Gang(), fel = []
const inne = (f, x, z) => { let i = false; for (let a = 0, b = f.length - 1; a < f.length; b = a++) if (f[a][1] > z !== f[b][1] > z && x < ((f[b][0] - f[a][0]) * (z - f[a][1])) / (f[b][1] - f[a][1]) + f[a][0]) i = !i; return i }
const { vaggarOchStolpar } = await server.ssrLoadModule('/src/varld/gata/vaggar.ts')
const tv = performance.now(), { husytor, vaggar, stolpar } = vaggarOchStolpar(lage), rakna = performance.now() - tv
const t0 = performance.now(); await g.laddaVaggar(lage); const laddtid = performance.now() - t0
let start = 0, steg = 0, sum = 0, minst = Infinity, tidSteg = performance.now(), sena = 0
for (const v of karta.vagar) for (let i = 1; i < v.length; i++) {
  const [ax, az] = v[i - 1], [bx, bz] = v[i], l = Math.hypot(bx - ax, bz - az)
  for (let s = 0; s < l; s += 9) for (let r = 0; r < 12; r++) {
    const x = ax + ((bx - ax) * s) / l, z = az + ((bz - az) * s) / l
    g.borja(x, z, (r / 12) * Math.PI * 2); start++
    if (Math.hypot(g.x - x, g.z - z) > 1.2) fel.push(`startar ${Math.hypot(g.x - x, g.z - z).toFixed(1)} m fel vid ${x.toFixed(0)},${z.toFixed(0)}`)
    const x0 = g.x, z0 = g.z
    for (let n = 0; n < 260; n++) { // 26 sekunder med låg bildtakt, springande
      g.stega(0.1, { fram: 1, sida: 0, vrid: 0, spring: true }, k, false); steg++
      if (!Number.isFinite(g.x + g.z + k.position.y)) { fel.push(`ogiltigt läge från ${x.toFixed(0)},${z.toFixed(0)}`); break }
      const y = husytor.find((p) => inne(p, g.x, g.z))
      if (y) { fel.push(`inne i ett hus vid ${g.x.toFixed(1)},${g.z.toFixed(1)}, från ${x.toFixed(0)},${z.toFixed(0)}`); break }
    }
    const kom = Math.hypot(g.x - x0, g.z - z0); sum += kom; minst = Math.min(minst, kom)
  }
}
tidSteg = (performance.now() - tidSteg) / steg
// Ett klick rakt ner på marken ska träffa där man pekar
const o = new Vector3(-40, 30, 20), d = new Vector3(0.1, -1, 0.1).normalize(), t = traffa(o, d)
if (!t || Math.abs(t.x - -37) > 0.6 || Math.abs(t.z - 23) > 0.6) fel.push(`klicket träffade ${JSON.stringify(t)}`)

// --- Styrningen, med låtsad skärm ------------------------------------------------------------------------------
class Mal {
  l = []
  addEventListener(n, f, o = {}) { const p = { n, f, c: o === true || !!o.capture }; this.l.push(p); o.signal?.addEventListener('abort', () => { this.l = this.l.filter((q) => q !== p) }) }
  removeEventListener(n, f) { this.l = this.l.filter((q) => q.n !== n || q.f !== f) }
  dispatchEvent(e) { for (const p of this.l.filter((q) => q.n === e.type).sort((a, b) => b.c - a.c)) p.f(e); this.upp?.dispatchEvent(e); return true }
}
const win = new Mal(), doc = Object.assign(new Mal(), { documentElement: { style: { removeProperty() {} } }, querySelector: () => null, upp: win }), ingen = { matches: false, addEventListener() {} }
Object.assign(globalThis, { window: win, document: doc, matchMedia: () => ingen })
const { Titta } = await server.ssrLoadModule('/src/app/titta/titta.ts'), { Scene } = await server.ssrLoadModule('three/webgpu'), { hojd } = await server.ssrLoadModule('/src/varld/gata/hojd.ts')
const B = 1600, H = 900
async function ny(vy = 'hela', hus = null, vanta = true) {
  const duk = Object.assign(new Mal(), { style: {}, ownerDocument: doc, clientWidth: B, clientHeight: H, upp: doc, setPointerCapture() {}, releasePointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: B, height: H }) })
  const kam = new PerspectiveCamera(45, B / H, 0.1, 600), lag = [], t = new Titta({ vy, hus, andrat: (l) => lag.push(l) })
  const prov = { kamera: kam, duk, lage, nyar, scen: new Scene(), varm: async () => {}, overtona: async (f) => f() }
  t.starta(prov); t.prov = prov
  if (vanta) await new Promise((r) => setTimeout(r)) // väggarna finns redan i minnet
  const pek = (type, x, y, ms = 0) => duk.dispatchEvent({ type, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: x, clientY: y, pageX: x, pageY: y, timeStamp: ms, preventDefault() {} })
  let storst = 0
  return {
    t, kam, lag, pek, over: () => kam.position.y - hojd(kam.position.x, kam.position.z),
    klick(x, y) { pek('pointerdown', x, y); pek('pointerup', x, y, 80) },
    tangent: (type, code) => win.dispatchEvent({ type, code, key: code, target: null, preventDefault() {} }),
    hjul: (deltaY) => duk.dispatchEvent({ type: 'wheel', deltaY, deltaMode: 0, clientX: 800, clientY: 450, preventDefault() {} }),
    /** Kör ett antal sekunder. Svarar med det längsta kameran flyttade sig mellan två bilder. */
    kor(sek, dt = 1 / 30) { storst = 0; for (let n = Math.round(sek / dt); n--;) { const a = kam.position.clone(); t.uppdatera(dt); storst = Math.max(storst, a.distanceTo(kam.position)) } kam.updateMatrixWorld(); return storst },
    skarm(x, y, z) { kam.updateMatrixWorld(); const p = new Vector3(x, y, z).project(kam); return [((p.x + 1) / 2) * B, ((1 - p.y) / 2) * H] }
  }
}
let prov = 0
const ok = (villkor, text) => { prov++; if (!villkor) fel.push(text) }
{
  const q = await ny()
  q.kor(3)
  ok(q.lag.at(-1) === 'tur', 'sidan börjar inte med turen')
  // Klick överallt i startbilden: man ska landa ute, i ögonhöjd, utan ryck, och kunna gå därifrån
  let klick = 0
  for (let y = 380; y < 880; y += 62) for (let x = 60; x < 1600; x += 118) {
    q.t.gaTill('hela'); q.kor(8, 0.1); q.klick(x, y)
    if (q.t.laget !== 'gar') continue
    klick++
    q.kor(4.4, 0.1); const ryck = q.kor(0.5)
    const p = q.kam.position
    ok(ryck < 0.2 && Math.abs(q.over() - 1.68) < 0.25, `klick på ${x},${y} landar ${q.over().toFixed(1)} m upp, eller rycker ${ryck.toFixed(1)} m`)
    ok(!husytor.some((h) => inne(h, p.x, p.z)), `klick på ${x},${y} landar inne i ett hus vid ${p.x.toFixed(0)},${p.z.toFixed(0)}`)
  }
  ok(klick > 40, `bara ${klick} klick tog en ner på gatan`)
  q.t.stoppa()
}
let sma = 0
for (const h of karta.hus) {
  // Fram till dörren, vänd om, klicka bort mot gatan, och upp igen
  const q = await ny(null, h.nr)
  ok(q.lag.at(-1) === 'fri', `nr ${h.nr}: gränssnittet får inte veta att turen inte går`)
  const ut = q.kam.position.clone()
  q.tangent('keydown', 'KeyW'); q.kor(9); q.tangent('keyup', 'KeyW'); q.kor(0.6)
  const dorr = q.kam.position.clone()
  const p = q.kam.position, gang = narmasteGata(p.x, p.z), langt = Math.hypot(gang.x - p.x, gang.z - p.z)
  q.tangent('keydown', 'ArrowLeft'); q.kor(Math.PI / 1.7); q.tangent('keyup', 'ArrowLeft'); q.kor(0.6)
  if (langt > 5) {
    const m = [p.x + (gang.x - p.x) * (4 / langt), p.z + (gang.z - p.z) * (4 / langt)], [x, y] = q.skarm(m[0], hojd(...m), m[1])
    if (x > 0 && x < B && y > 0 && y < H) { q.klick(x, y); q.kor(4); const gick = dorr.distanceTo(q.kam.position); if (gick < 1.2) sma++ }
  }
  q.t.gaTill('hela')
  const hopp = q.kor(0.4)
  ok(hopp < 1, `nr ${h.nr}: kameran hoppar ${hopp.toFixed(1)} m när man slutar gå`)
  ok(ut.distanceTo(dorr) > 1, `nr ${h.nr}: W flyttar bara ${ut.distanceTo(dorr).toFixed(1)} m`)
  q.t.stoppa()
}
ok(sma < 6, `vid ${sma} hus går det inte att klicka sig bort från dörren`)
{
  const q = await ny('hela'); q.t.gaPaGatan(); q.kor(5)
  const a = q.kam.position.clone()
  for (let i = 0; i < 60; i++) { q.hjul(-4); q.t.uppdatera(1 / 60) }
  q.kor(10); const l = a.distanceTo(q.kam.position)
  ok(l > 1 && l < 12, `en lätt svepning på styrplattan går ${l.toFixed(0)} m`)
  // Från en vy nere på gatan börjar man gå direkt
  q.t.gaTill('langs'); q.kor(8); const b = q.kam.position.clone(); q.tangent('keydown', 'KeyS'); q.kor(1.5); q.tangent('keyup', 'KeyS')
  ok(b.distanceTo(q.kam.position) > 1.5, `S i en och en halv sekund från gatan flyttar bara ${b.distanceTo(q.kam.position).toFixed(1)} m`)
  // Skärmen vrids under åkningen ner
  q.t.gaTill('hela'); q.kor(8); q.t.gaPaGatan(); q.kor(1); q.kam.aspect = 0.5; q.kor(6)
  ok(q.kam.fov === 74, `bildvinkeln blev ${q.kam.fov} när skärmen vreds`)
  // Farten från ett drag får inte finnas kvar efter en åkning
  q.kam.aspect = B / H; q.t.gaTill(null, 66); q.kor(8)
  const ref = q.kam.position.clone()
  q.pek('pointerdown', 800, 400); for (let i = 1; i < 8; i++) { q.pek('pointermove', 800 + i * 40, 400, i * 16); q.t.uppdatera(1 / 60) } q.pek('pointerup', 1080, 400, 130)
  q.t.gaTill(null, 66); q.kor(10)
  ok(ref.distanceTo(q.kam.position) < 0.05, `vyn glider ${ref.distanceTo(q.kam.position).toFixed(1)} m efter ett snabbt drag`)
  q.t.stoppa()
}
// --- Den som följer någon ------------------------------------------------------------------------------------------
{
  // En låtsaskatt som går ett varv på gatan, tätt förbi häckar och bilar
  const { hojd } = await server.ssrLoadModule('/src/varld/gata/hojd.ts'), vag = karta.vagar[0], katt = { id: 'sigge', namn: 'Sigge', hojd: 0.35, plats: { x: 0, y: 0, z: 0, yaw: 0 }, syns: true, finns: () => katt.syns, gor: () => 'Sigge går över gatan', intresse: () => 0.8 }
  let s = 0
  const ga = (dt) => {
    s += dt * 1.1; let kvar = s, i = 0
    for (;;) { const a = vag[i % vag.length], b = vag[(i + 1) % vag.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (kvar > l) { kvar -= l; i++; continue } const u = l ? kvar / l : 0, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u; Object.assign(katt.plats, { x, z, y: hojd(x, z) + 0.2, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }); break }
  }
  ga(0)
  const q = await ny('hela'); q.t.prov.liv = { foljbara: [katt], tomte: null }
  q.t.folj('sigge')
  const mal = new Vector3(), fore = new Vector3(), rikt = new Vector3(), rikt0 = new Vector3(), dt = 1 / 30
  let storst = 0, vridning = 0, langst = 0, lagst = 9, sned = 0
  for (let i = 0; i < 30 * 200; i++) {
    ga(dt); fore.copy(q.kam.position); q.t.uppdatera(dt); q.kam.getWorldDirection(rikt)
    if (i > 300) { // åkningen dit är klar
      mal.set(katt.plats.x, katt.plats.y, katt.plats.z)
      storst = Math.max(storst, fore.distanceTo(q.kam.position) / dt); langst = Math.max(langst, mal.distanceTo(q.kam.position)); lagst = Math.min(lagst, q.over()); vridning = Math.max(vridning, (rikt.angleTo(rikt0) / dt) * 57.3); sned = Math.max(sned, rikt.angleTo(mal.sub(q.kam.position)) * 57.3)
    }
    rikt0.copy(rikt)
  }
  if (process.env.VISA) console.log(`följer: ${storst.toFixed(1)} m/s, vrider ${vridning.toFixed(0)}°/s, längst bort ${langst.toFixed(1)} m, lägst ${lagst.toFixed(2)} m, som mest ${sned.toFixed(0)}° fel`)
  ok(storst < 9 && langst < 4.5 && lagst > 0.3 && sned < 12 && vridning < 120, `följer illa: ${storst.toFixed(1)} m/s, vrider ${vridning.toFixed(0)}°/s, längst bort ${langst.toFixed(1)} m, lägst ${lagst.toFixed(2)} m, som mest ${sned.toFixed(0)}° fel`)
  // Besökaren vrider och zoomar utan att tappa den
  const a = q.kam.position.clone().sub(mal.set(katt.plats.x, katt.plats.y, katt.plats.z)); q.pek('pointerdown', 800, 400); for (let i = 1; i < 12; i++) { q.pek('pointermove', 800 + i * 30, 400, i * 16); q.t.uppdatera(1 / 60) } q.pek('pointerup', 1160, 400, 200)
  for (let i = 0; i < 20; i++) { q.hjul(120); q.t.uppdatera(1 / 60) } q.kor(1)
  const c = q.kam.position.clone().sub(mal)
  ok(q.lag.at(-1) === 'folj' && c.length() > a.length() * 1.4, `zoom ut från ${a.length().toFixed(1)} till ${c.length().toFixed(1)} m, läget är ${q.lag.at(-1)}`)
  // Försvinner den stannar kameran, och "Livet på gatan" letar upp den igen
  katt.syns = false; q.kor(0.2); ok(q.lag.at(-1) === 'fri', `läget är ${q.lag.at(-1)} när den som följs försvinner`)
  katt.syns = true; q.t.gaTill('livet'); q.kor(1)
  // Kameran flyger dit, hänger ungefär tre meter ovanför och följer med. Den som visas ska synas, och bilden får inte rycka
  let dolda = 0, prov = 0, stopp = 0, flygande = 0, ryck = 0, over = 0, nara = 9, langt = 0, fartFor = 0; const plats = q.kam.position.clone()
  for (let i = 0; i < 30 * 120; i++) {
    ga(dt); q.t.uppdatera(dt)
    const fart = plats.distanceTo(q.kam.position) / dt, flyger = fart > 2.5
    if (flyger && !flygande) stopp++
    flygande = flyger ? flygande + 1 : 0
    if (i) ryck = Math.max(ryck, Math.abs(fart - fartFor)) // första bilden kan vara mitt i en åkning
    fartFor = fart
    plats.copy(q.kam.position); mal.set(katt.plats.x, katt.plats.y, katt.plats.z)
    if (!flyger && i % 15 === 0) { prov++; over += plats.y - hojd(mal.x, mal.z); const l = Math.hypot(plats.x - mal.x, plats.z - mal.z); nara = Math.min(nara, l); langt = Math.max(langt, l); if (g.fri(mal.x, mal.y, mal.z, plats.x, plats.y, plats.z) < 1) dolda++ }
  }
  const livet = `livet på gatan: ${stopp} flygningar på två minuter, dold ${dolda} av ${prov} gånger, i snitt ${(over / prov).toFixed(1)} m över och ${nara.toFixed(1)}-${langt.toFixed(1)} m bort, största ryck ${ryck.toFixed(1)} m/s på en bild`
  if (process.env.VISA) console.log(livet)
  ok(stopp > 1 && stopp < 20 && dolda < prov * 0.12 && over / prov > 2.6 && over / prov < 4 && nara > 2 && langt < 10 && ryck < 9, livet)
  q.t.stoppa()
}
// Med ?folj= i adressen kommer väggarna en stund efter att man börjat följa: kameran får ändå inte landa inne i huset bakom den
{
  const { ur12, UTE12 } = await server.ssrLoadModule('/src/varld/liv/vagar.ts'), [x, z] = ur12(-0.25, 0.75), y = hojd(x, z) + 0.23
  for (const vantan of [0.05, 0.4, 1.2]) {
    const katt = { id: 'katt12', namn: 'Katten på 12', hojd: 0.36, plats: { x, y, z, yaw: UTE12 }, finns: () => true, gor: () => 'Katten på 12 ligger och vilar', intresse: () => 0.2 }, q = await ny('hela', null, false)
    q.t.prov.liv = { foljbara: [katt], tomte: null }
    q.t.folj('katt12'); q.kor(vantan); await new Promise((r) => setTimeout(r, 5))
    let inomhus = 0
    for (let i = 0; i < 30 * 12; i++) { q.t.uppdatera(1 / 30); const p = q.kam.position; if (p.y - hojd(p.x, p.z) < 2.4 && husytor.some((h) => inne(h, p.x, p.z))) inomhus++ }
    const p = q.kam.position
    if (process.env.VISA) console.log(`följer på trappan, väggarna efter ${vantan} s: ${inomhus} bilder inne i ett hus, landar ${Math.hypot(p.x - x, p.z - z).toFixed(1)} m bort`)
    ok(!inomhus && g.fri(x, y, z, p.x, p.y, p.z) > 0.8, `kameran är inne i ett hus i ${inomhus} bilder när den börjar följa katten på trappan (väggarna efter ${vantan} s)`)
    q.t.stoppa()
  }
}
// --- Han som blåser löv på 7 ------------------------------------------------------------------------------------------
// Ett helt varv, runt huset och över taket, med den som följer honom och med "Livet på gatan". Sikten mäts mot taken och väggarna som löven stannar mot, inte mot kamerans egen karta
if (lage === 'dag') {
  const { Regi } = await server.ssrLoadModule('/src/varld/liv/regi.ts'), { iRam, ytorna } = await server.ssrLoadModule('/src/varld/liv/lov/ytor.ts'), { tak, hinder } = ytorna(), dt = 1 / 30, slump = Math.random
  const over = (t, X, Z) => (X > t.x0 && X < t.x1 && Z > t.z0 && Z < t.z1 ? Math.min(t.p[0] + t.p[1] * X + t.p[2] * Z, t.q ? t.q[0] + t.q[1] * X + t.q[2] * Z : 99) : null)
  /** Vad står punkten i? `forr` = höjden över varje tak i punkten innan: byter den tecken gick linjen genom det. */
  const iNagot = (X, y, Z, forr) => {
    let hogst = -99, genom = null
    tak.forEach((t, i) => { const h = over(t, X, Z); if (h !== null) { hogst = Math.max(hogst, h); if (forr[i] !== undefined && forr[i] * (y - h) < 0) genom = t.namn } forr[i] = h === null ? undefined : y - h })
    if (genom) return genom
    for (const h of hinder) {
      if (h.slag === 'kulle' || h.slag === 'rund' || y < h.y0 || y > Math.min(h.y1, h.slag !== 'hus' ? 99 : h.over ? hogst - 0.05 : 3.2)) continue // grannarnas hus är låga här, och lådorna i listan har ingen höjd
      const x = X - h.x, z = Z - h.z
      if (Math.abs(x * h.c + z * h.s) < h.l && Math.abs(z * h.c - x * h.s) < h.b) return h.slag
    }
    return null
  }
  const skymd = (a, b) => { const [X0, Z0] = iRam(a.x, a.z), [X1, Z1] = iRam(b.x, b.z), n = Math.ceil(a.distanceTo(b) / 0.08), forr = []; for (let i = 1; i <= n; i++) { const u = i / n, s = iNagot(X0 + (X1 - X0) * u, a.y + (b.y - a.y) * u, Z0 + (Z1 - Z0) * u, forr); if (s) return s } return null }
  for (const satt of ['folj', 'livet']) {
    let fro = 7919; Math.random = () => (fro = (fro * 48271) % 2147483647) / 2147483647 // samma varv varje gång
    const regi = new Regi('dag', 'mellan', {}), v = regi.skottare, han = { id: 'skottare', namn: 'Han på 7', hojd: 1.8, plats: { x: 0, y: 0, z: 0, yaw: 0 }, finns: () => v.syns, gor: () => v.gor, intresse: () => 0.6 }, q = await ny('hela'), mal = new Vector3(), fore = new Vector3(), rikt = new Vector3(), rikt0 = new Vector3()
    const flytta = () => Object.assign(han.plats, { x: v.x, y: (v.y ?? hojd(v.x, v.z)) + 0.95, z: v.z, yaw: v.yaw })
    flytta(); q.t.prov.liv = { foljbara: [han], tomte: null }
    if (satt === 'folj') q.t.folj('skottare'); else q.t.gaTill('livet')
    let bilder = 0, dold = 0, nu = 0, langst = 0, var_ = '', inuti = 0, fort = 0, sving = 0, bort = 0, hogt = 0
    for (let i = 0; i < 30 * 336; i++) {
      regi.stega(dt, q.kam.position); flytta(); fore.copy(q.kam.position); q.t.uppdatera(dt); q.kam.updateMatrixWorld(); q.kam.getWorldDirection(rikt)
      const fart = fore.distanceTo(q.kam.position) / dt, vrid = (rikt.angleTo(rikt0) / dt) * 57.3; rikt0.copy(rikt)
      if (i < 240) continue
      if (v.gor === 'taket') hogt += dt
      if (satt === 'folj') { fort = Math.max(fort, fart); sving = Math.max(sving, vrid) }
      if (i % 3) continue
      bilder++
      mal.set(han.plats.x, han.plats.y + 0.15, han.plats.z)
      const s = skymd(mal, q.kam.position), [X, Z] = iRam(q.kam.position.x, q.kam.position.z), p = mal.clone().project(q.kam)
      if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) bort++
      if (iNagot(X, q.kam.position.y, Z, []) || q.over() < 0.9 || (q.kam.position.y < 5 && tak.some((t) => (over(t, X, Z) ?? -99) > q.kam.position.y))) inuti++
      if (s) { dold++; nu += 0.1; if (nu > langst) { langst = nu; var_ = `bakom ${s} vid ${iRam(mal.x, mal.z).map((c) => c.toFixed(1))}` } } else nu = 0
    }
    Math.random = slump
    const text = `${satt === 'folj' ? 'följer' : 'livet hos'} han som blåser löv: skymd ${((100 * dold) / bilder).toFixed(1)} % av varvet, längst ${langst.toFixed(1)} s ${var_}, ur bild ${((100 * bort) / bilder).toFixed(1)} %, kameran i något ${inuti} gånger av ${bilder}` + (satt === 'folj' ? `, ${fort.toFixed(1)} m/s, vrider ${sving.toFixed(0)}°/s` : '')
    if (process.env.VISA) console.log(text)
    ok(hogt > 40, `han är bara ${hogt.toFixed(0)} s på taket på ett varv`)
    ok(satt === 'folj' ? dold < bilder * 0.03 && langst < 2 && !bort && !inuti && fort < 11 && sving < 100 : dold < bilder * 0.05 && langst < 4.5 && bort < bilder * 0.05 && !inuti, text)
    // Hjulet zoomar, och avståndet som besökaren valde står sig fast kameran själv går runt, lyfter sig och går närmare
    if (satt === 'folj') { const l = () => q.kam.position.distanceTo(mal.set(han.plats.x, han.plats.y, han.plats.z)), l0 = l(); for (let i = 0; i < 12; i++) { q.hjul(120); q.t.uppdatera(1 / 60) } q.kor(3); ok(l() > l0 * 1.5 && q.lag.at(-1) === 'folj', `zoomar från han som blåser löv: ${l0.toFixed(1)} till ${l().toFixed(1)} m, läget är ${q.lag.at(-1)}`) }
    q.t.stoppa()
  }
}
if (nyar) await (await import('./gaprov_nyar.mjs')).default({ server, ny, ok, g, husytor, inne, karta, Vector3, hojd, ingen, B, H })
console.log(`${visning}: ${vaggar.length} väggar, ${stolpar.length} stolpar och ${husytor.length} slutna rum räknades på ${rakna.toFixed(0)} ms (allt ${laddtid.toFixed(0)} ms). ${start} promenader, ${steg} steg, ${tidSteg.toFixed(3)} ms per steg, i snitt ${(sum / start).toFixed(0)} m, kortast ${minst.toFixed(1)} m.`)
const unika = [...new Set(fel)]
console.log(unika.length ? `${unika.length} fel:\n${unika.slice(0, 25).join('\n')}` : `Inga fel. ${prov} prov av styrningen.`)
await server.close(); process.exit(unika.length ? 1 : 0)
