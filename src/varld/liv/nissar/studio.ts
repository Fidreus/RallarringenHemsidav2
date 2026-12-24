/**
 * Nissarna och tomten i studion.  studio.html?modul=liv/nissar&…
 * visa=hallningar (standard): alla hållningar i en rad, x = -4,2 till 4,2. visa=steg, ga eller smyg: åtta faser av samma steg. visa=sorter: alla sorter stående. visa=spring: springer förbi på riktigt
 * visa=fonster: åtta nissar vid var sitt fönster, åtta ögonblick av samma hopp. vrid=0 bakifrån, 90 från sidan, 180 inifrån. fas=uppe: alla har hävt sig upp. kant= blecket över marken. gor=1: rörelsen går.
 * visa=bus: nyårets hållningar med raket och smällare: tänder, hukar sig (två), jublar (två), skakar av sig snö, springer och smyger med raketen. t= sekunder in i stubinen.
 * visa=tomte&bana=0&s=120,200: ekipaget så många meter in på banan, ett tal per bild. Då räknas kam från släden: åt vänster, upp, framåt.
 */
import { BoxGeometry, Color, Group, Mesh, MeshStandardNodeMaterial, Quaternion, Vector3, type Camera } from 'three/webgpu'
import type { Sammanhang, StudioScen } from '../../typer'
import type { Hallning, Rorelse } from '../typer'
import { pryl, RAKET } from './bus'
import { Prylar } from './prylar'
import { FALLER, Hang, HANGER, harLykta, HOPPAR, HUKAR, LANDAR, nisskala } from './hang'
import { skapaNissar } from './nissar'
import { skapaTomte } from './tomte'

export default (ctx: Sammanhang): StudioScen => {
  const q = new URLSearchParams(location.search), visa = q.get('visa') ?? 'hallningar', grupp = new Group()
  if (visa === 'tomte') {
    const t = skapaTomte(ctx), S = (q.get('s') ?? '200').split(',').map(Number), B = (q.get('bana') ?? '0').split(',').map(Number), plats = new Vector3(), kvat = new Quaternion(), vrid = new Quaternion(), upp = new Vector3(0, 1, 0)
    let n = -1, ny = true, tid = 0
    grupp.add(t.grupp)
    const folj = (k: Camera) => { vrid.setFromAxisAngle(upp, t.plats.yaw); k.position.copy(plats).applyQuaternion(vrid).add(new Vector3(t.plats.x, t.plats.y - 1.2, t.plats.z)); k.quaternion.copy(vrid).multiply(kvat); k.updateMatrixWorld() }
    return {
      del: {
        grupp, sattLage() { n++; ny = true }, kasta: t.kasta,
        uppdatera(dt, _t, k) {
          if (ny) { ny = false; plats.copy(k.position); kvat.copy(k.quaternion); t.till(B[Math.max(0, n) % B.length], S[Math.max(0, n) % S.length], { x: 0, y: 0, z: 0 }) }
          tid += dt; t.uppdatera(Math.min(dt, 0.02), tid, k.position); folj(k)
        }
      }, kamera: [9, 1.5, 3, 0, 1.2, 1.5, 40], golv: false
    }
  }
  const n = 8, f = skapaNissar(ctx, n), H: Hallning[] = ['sta', 'ga', 'spring', 'smyg', 'spana', 'anteckna', 'vinka', 'sitt']
  grupp.add(f.grupp)
  if (visa === 'fonster') return fonster(f, grupp, q)
  if (visa === 'bus') return bus(f, grupp, q, ctx)
  const steg = visa === 'steg' || visa === 'ga' || visa === 'smyg', fart = { steg: 2.6, ga: 0.6, smyg: 0.35 }[visa] ?? 0, r: Rorelse = { fart: 0, svang: 0, hallning: 'sta', blick: [0, 0] }
  let t = 0
  const ett = (dt: number) => {
    t += dt
    for (let i = 0; i < n; i++) {
      const h = steg ? (visa === 'steg' ? 'spring' : (visa as Hallning)) : visa === 'sorter' ? 'sta' : visa === 'spring' ? 'spring' : H[i]
      r.hallning = h; r.svang = 0
      r.fart = steg ? fart : visa === 'spring' ? 2.7 : h === 'spring' ? 2.6 : h === 'ga' ? 0.6 : h === 'smyg' ? 0.3 : 0
      const vrid = steg ? Math.PI / 2 : visa === 'spring' ? Math.PI / 2 : Number(q.get('vrid') ?? 0), x = visa === 'spring' ? ((i * 1.1 + t * 2.7 + 4.4) % 8.8) - 4.4 : (i - 3.5) * 1.2
      f.satt(i, x, h === 'sitt' ? 0.25 : 0, visa === 'spring' ? (i % 3) * 0.5 - 0.5 : 0, vrid, r, true)
    }
    f.uppdatera(dt, t)
  }
  // Åtta exemplar av samma steg i olika faser, annars några sekunder av rörelsen innan bilden tas
  if (steg) for (let i = 0; i < n; i++) f.fas(i, i / n); else for (let k = 0; k < 150; k++) ett(1 / 60)
  return { del: { grupp, uppdatera(dt) { ett(steg ? 0.0001 : Math.min(dt, 0.03)) }, kasta: f.kasta }, kamera: [0, 1.1, 4.6, 0, 0.4, 0, 42] }
}

/** Åtta väggbitar med fönster och bleck, och en nisse framför varje. Klockorna startas så att alla är framme vid sitt ögonblick samtidigt. */
function fonster(f: ReturnType<typeof skapaNissar>, grupp: Group, q: URLSearchParams): StudioScen {
  const n = 8, kant = Number(q.get('kant') ?? 0.95), vrid = (Number(q.get('vrid') ?? 90) * Math.PI) / 180, gor = q.has('gor'), bit = Number(q.get('avst') ?? 1.2), B = 0.082, ut = 0.6
  const m = (h: number, g: number, glod = 0) => { const y = new MeshStandardNodeMaterial({ color: new Color(h), roughness: g }); if (glod) { y.emissive = new Color(0xffb060); y.emissiveIntensity = glod } return y }
  const M = [m(0xb8b4a8, 0.8), m(0xe4e4e0, 0.6), m(0x6a4a2a, 0.3, 0.5), m(0xe8f0ff, 0.9)], jul = q.get('lage') !== 'dag', vagg = q.get('vagg') !== '0'
  const h: Hang[] = [], start: number[] = [], r: Rorelse = { fart: 0, svang: 0, hallning: 'hanga', blick: [0, 0] }
  const mal: [number, number][] = q.get('fas') === 'uppe' ? Array.from({ length: n }, (_, i) => [HANGER, 1.95 + i * 0.07]) : q.get('fas') === 'lagt' ? Array.from({ length: n }, (_, i) => [HANGER, 0.05 + i * 0.09]) : [[HUKAR, 0.33], [HOPPAR, 0.17], [HANGER, 0.12], [HANGER, 1.15], [HANGER, 2.6], [HANGER, 3.6], [FALLER, 0.2], [LANDAR, 0.1]]
  for (let i = 0; i < n; i++) {
    const b = new Group(), lada = (x: number, y: number, z: number, bx: number, by: number, bz: number, k: number) => { const a = new Mesh(new BoxGeometry(bx, by, bz), M[k]); a.position.set(x, y, z); a.castShadow = a.receiveShadow = true; b.add(a) }
    // Väggens utsida är z = 0 och fönstret 0,8 gånger 0,9
    if (vagg) { lada(0, kant / 2, -0.06, 1.1, kant, 0.12, 0); lada(0, kant + 1.05, -0.06, 1.1, 0.3, 0.12, 0); for (const s of [-1, 1]) { lada(s * 0.475, kant + 0.45, -0.06, 0.15, 0.9, 0.12, 0); lada(s * 0.45, kant + 0.45, 0.018, 0.1, 1, 0.036, 1) } lada(0, kant + 0.45, -0.06, 0.8, 0.9, 0.01, 2) }
    lada(0, kant - 0.004, 0.03, 0.82, 0.012, 0.104, 1); lada(0, kant - 0.02, 0.08, 0.82, 0.03, 0.004, 1)
    if (jul) lada(0, kant + 0.012, 0.025, 0.8, 0.022, 0.1, 3)
    b.position.set((i - (n - 1) / 2) * bit, 0, 0); b.rotation.y = -vrid; b.translateZ(-ut / 2)
    grupp.add(b)
    const H = new Hang(nisskala(i), harLykta(i)), U = { hojd: kant + 0.02, vagg: ut, bleck: B, yaw: Math.PI - vrid }, S = () => 0.4
    // Provkör klockan för att veta när den är framme
    H.borja(U, 4.2, false, S)
    let t = 0
    while (t < 20 && !(H.fas === mal[i][0] && H.t >= mal[i][1])) { H.stega(1 / 240); t += 1 / 240 }
    H.nolla(); h.push(H); start.push(t); H.borja(U, 4.2, false, S)
  }
  const langst = Math.max(...start)
  let t = 0
  const ett = (dt: number, klocka: number) => {
    t += dt
    for (let i = 0; i < n; i++) {
      const H = h[i]
      if (t > langst - start[i] || gor) { H.stega(klocka); if (gor && !H.igang) H.borja(H, 4.2, i % 3 === 1 && Math.sin(t * 9) > 0, Math.random) }
      r.fonster = H; r.hallning = H.igang ? 'hanga' : 'sta'
      f.satt(i, (i - (n - 1) / 2) * bit + Math.sin(-vrid) * (ut / 2), 0, Math.cos(vrid) * (ut / 2), H.yaw, r, true)
    }
    f.uppdatera(dt, t)
  }
  for (let k = 0; t < langst + 0.001 && k < 4000; k++) ett(1 / 240, 1 / 240)
  return { del: { grupp, uppdatera(dt) { ett(gor ? Math.min(dt, 0.03) : 0.0001, gor ? Math.min(dt, 0.03) : 0) }, kasta: f.kasta }, kamera: [0, 1.1, 5, 0, 0.7, 0, 42] }
}

/** Nyårets hållningar i en rad. */
function bus(f: ReturnType<typeof skapaNissar>, grupp: Group, q: URLSearchParams, ctx: Sammanhang): StudioScen {
  const H: Hallning[] = ['tanda', 'tanda', 'huka', 'huka', 'jubla', 'jubla', 'skaka', 'spring'], vem = [1, 2, 3, 0, 5, 4, 6, 7], n = 8, P = new Prylar(ctx.kvalitet, f.material, n), l = Array.from({ length: n }, pryl), vrid = (Number(q.get('vrid') ?? 0) * Math.PI) / 180, S = Math.sin(vrid), C = Math.cos(vrid)
  for (const o of P.objekt) grupp.add(o)
  const R = H.map((hallning): Rorelse => ({ fart: hallning === 'spring' ? 2.7 : 0, svang: 0, hallning, blick: [0, 0] })), X = (i: number) => (i - 3.5) * 1.15
  for (const i of [0, 1]) {
    const x = X(i) + S * 0.37, z = C * 0.37
    Object.assign(l[i], { syns: true, slag: i ? 'smallare' : 'raket', x, z, y: 0, lut: i ? 1.35 : 0.04, yaw: 1.2, ner: 1, tand: i === 0, stubin: i ? 0.3 : 0, farg: [1, 0.08, 0.04], farg2: [1, 0.6, 0.15] })
    R[i].hand = [x - S * 0.03, l[i].y + (i ? 0.07 : RAKET.kropp - 0.06 - RAKET.ner), z - C * 0.03]
  }
  R[6].sno = 0.9; R[7].bar = 'raket'; Object.assign(l[7], { syns: true, bar: vem[7], farg: [0.1, 0.35, 1], farg2: [0.8, 0.85, 1] })
  let t = 0
  const ett = (dt: number) => { t += dt; for (let i = 0; i < n; i++) f.satt(vem[i], X(i), 0, 0, i === 7 ? vrid + 0.9 : vrid, R[i], true); f.uppdatera(dt, t); P.uppdatera(dt, l, f.nissar, { x: 0, y: 1, z: 4 }) }
  for (let k = 0; k < 170; k++) ett(1 / 60)
  return { del: { grupp, uppdatera(dt) { ett(Math.min(dt, 0.03)) }, kasta() { P.kasta(); f.kasta() } }, kamera: [0, 1, 4.6, 0, 0.35, 0, 42] }
}
