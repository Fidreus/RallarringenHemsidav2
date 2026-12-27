/**
 * Nattloppets ljus. Finns bara på nyår och hämtas först då (se #ladda i index.ts).
 *   strålkastaren   ett enda spotljus framför den egna karten. Den korta remsan i kart.ts är skenet närmast nosen, det här når dit man är på väg
 *   lyktsken        glöd kring alla kartars lyktor, fram och bak: ett ritanrop
 *   snökäppar       med reflex vid vägkanten. De böjer sig när man kör på dem och svajar tillbaka
 *   marschaller     längs snitselbandet, och en ljusslinga på halmen, med ljuset de ger på snön
 */
import { AdditiveBlending, DynamicDrawUsage, Group, InstancedBufferAttribute, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, Sphere, SpotLight, Vector3, Vector4, type BufferGeometry, type Material, type Object3D } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { marschall, type Samling } from '../../../varld/jul/figurer'
import { Bygge, instanser, kortnat, sfarRunt, svarvad, v3 } from '../../../varld/jul/bygge'
import { skapaGlod, type Lampa } from '../../../varld/jul/lampor'
import { lagor } from '../../../varld/jul/luft'
import { infall, Skenytor } from '../../../varld/jul/sken'
import type { Nod } from '../../../varld/mark/brus'
import { uMidnatt, uNatt } from '../../../varld/miljo'
import { slump } from '../../../varld/slump'
import type { Sammanhang } from '../../../varld/typer'
import type { Bana, Bilddel, Lopp } from '../typer'
import { vagljus } from '../vagljus'
import { lampor } from './bage'
import { NIVA, bagplats } from './bansaker'
import { delaBanan } from './bitar'
import { FASTEN, type Karts } from './kart'
import { markNara, markVid } from './niva'
import { BAL } from './sakmodeller'
import { snodjup } from './snodjup'

const T = TSL as any
const KAPPH = 1.25, KAPPR = 0.015
/** Så långt från kameran ritas det på en lång bana, meter. Käpparnas reflex är borta vid 75, elden syns längst i mörkret, och burken den brinner i är sju centimeter. */
const SYNS = { kappar: 75, eld: 100, burk: 28, sken: 60 }

/** Snökäppar: `iA` = fot och hur gammal och blek den är, `iB` = lutningen åt x och z i radianer. */
function kappmaterial(uKart: Nod) {
  const m = new MeshStandardNodeMaterial({ roughness: 0.55 }), A = T.attribute('iA', 'vec4'), B = T.attribute('iB', 'vec4'), g = T.positionGeometry
  const v = B.xy.length().max(1e-3), t = g.y.div(KAPPH), H = v.mul(t), ut = T.float(1).sub(H.cos()).div(v).mul(KAPPH), upp = H.sin().div(v).mul(KAPPH)
  const fot = A.xyz, d = fot.sub(T.cameraPosition).length(), px = d.mul(2).div(T.cameraProjectionMatrix.mul(T.vec4(0, 1, 0, 0)).y.mul(T.screenSize.y))
  // Aldrig smalare än en dryg bildpunkt: på håll är käppen allt man har att hålla sig till
  const smal = T.max(1, px.mul(0.62).div(KAPPR))
  m.positionNode = fot.add(T.vec3(B.x.div(v).mul(ut), upp, B.y.div(v).mul(ut))).add(T.vec3(g.x, 0, g.z).mul(smal))
  // Reflexen skickar tillbaka ljuset dit det kom ifrån: bara den som sitter bakom lyktorna ser den lysa
  const till = fot.xz.sub(uKart.xy), l = till.length().max(0.1), kagla = T.smoothstep(0.7, 0.97, till.dot(uKart.zw).div(l)).mul(T.smoothstep(75, 12, l)), mot = T.cameraPosition.xz.sub(fot.xz).normalize().dot(till.negate().div(l))
  const lyst = T.varying(kagla.mul(T.smoothstep(0.8, 0.985, mot))), traffad = T.varying(kagla.mul(T.smoothstep(26, 4, l)))
  const h = T.varying(g.y), band = T.smoothstep(0.885, 0.895, h).mul(T.smoothstep(1.075, 1.065, h)).toVar(), farg = T.mix(T.vec3(0.92, 0.13, 0.012), T.vec3(0.8, 0.25, 0.06), T.varying(A.w))
  m.colorNode = T.mix(farg, T.vec3(0.75, 0.75, 0.72), band)
  m.emissiveNode = T.vec3(1, 0.93, 0.8).mul(band).mul(lyst.mul(3.4).add(0.012)).add(farg.mul(traffad.mul(0.55).add(0.01))).mul(uNatt)
  return m
}

/** Skenet kring lyktorna. `iA` = plats och radie, `iB` = åt vilket håll lyktan lyser, styrka och om den är röd. */
function lyktmaterial() {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false }), A = T.attribute('iA', 'vec4'), B = T.attribute('iB', 'vec4'), g = T.positionGeometry
  const vy = T.cameraViewMatrix.mul(T.vec4(A.xyz, 1)), d = vy.xyz.length(), px = d.mul(2).div(T.cameraProjectionMatrix.mul(T.vec4(0, 1, 0, 0)).y.mul(T.screenSize.y)), R = T.max(A.w, px.mul(4))
  m.vertexNode = T.cameraProjectionMatrix.mul(T.vec4(vy.xyz.mul(T.float(1).sub(T.float(0.24).div(d.max(0.4)))).add(T.vec3(g.x.sub(0.5).mul(2).mul(R), g.y.mul(2).mul(R), 0)), 1))
  const q = T.varying(T.vec2(g.x.sub(0.5).mul(2), g.y.mul(2))), r2 = q.dot(q), kant = T.smoothstep(1, 0.2, r2)
  // Rakt framifrån bländar den, från sidan syns den knappt
  const rakt = T.cameraPosition.xz.sub(A.xz).normalize().dot(B.xy).max(0), st = T.varying(B.z.mul(rakt.pow(3).mul(0.85).add(rakt.mul(0.15))).mul(A.w.div(R).mul(0.7).add(0.3)))
  const karna = T.float(0.016).div(r2.add(0.016)), farg = T.mix(T.vec3(1, 0.84, 0.6), T.vec3(1, 0.035, 0.015), T.varying(B.w))
  m.colorNode = farg.mul(karna.mul(0.9).add(r2.mul(-4.5).exp().mul(0.1))).mul(kant).mul(st).mul(uNatt)
  return m
}

/** Karossen på marschallerna och sladden på halmen, allt i ett nät. */
function sakmaterial() {
  const m = new MeshStandardNodeMaterial(), y = T.attribute('yta', 'vec3')
  const farg = (m.colorNode = T.attribute('color', 'vec3')) as Nod
  m.roughnessNode = y.x; m.metalnessNode = y.y; m.emissiveNode = farg.mul(y.z).mul(uNatt)
  return m
}

/** `kamera` = det man ser ifrån. Utan den ritas hela banans ljus, hur lång den än är. */
export async function skapaNattljus(bana: Bana, ctx: Sammanhang, karts: Karts, kamera: Object3D | null = null): Promise<Bilddel & { grupp: Group }> {
  const grupp = new Group(), n = NIVA[ctx.kvalitet], r = slump(3112), plan = vagljus(bana), stad: (BufferGeometry | Material)[] = [], bitar = delaBanan(bana), glest = bitar.antal > 1 && n < 2
  grupp.name = 'nattljus'
  /** Markens höjd med snön, på samma våning som `mark`. */
  const pa = (x: number, z: number, mark?: number) => { const h = bana.hojd(x, z, mark); return h + snodjup(x, z, mark === undefined ? undefined : h) }
  const lagg = (namn: string, o: Mesh) => { o.name = namn; stad.push(o.geometry, o.material as Material); grupp.add(o); return o }
  /** Ett nät per bit, med samma material. */
  const lappar = (namn: string, nat: (Mesh | null)[], langt: number, stycken?: number) => { const forsta = nat.find((o) => o); if (forsta) bitar.rad(nat.map((o) => o && o.geometry), (g) => { const o = new Mesh(g, forsta.material); o.renderOrder = forsta.renderOrder; return lagg(namn, o) }, langt, stycken) }

  // --- Snökäpparna ---------------------------------------------------------------------------------------------------------------
  const uKart = T.uniform(new Vector4(0, 1e4, 0, 1)), K = plan.kappar, kmark = K.map((k) => markVid(bana, k.x, k.z, k.s)), kh = K.map((k, i) => pa(k.x, k.z, bana.dack.length ? kmark[i] : undefined))
  const luta = new Float32Array(K.length * 2), rader = K.map((k, i) => { luta[i * 2] = (r() - 0.5) * 0.13; luta[i * 2 + 1] = (r() - 0.5) * 0.13; return [k.x, kh[i] - 0.05, k.z, r(), luta[i * 2], luta[i * 2 + 1], 0, 0] })
  const led = (glest ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.14, 0.3, 0.48, 0.66, 0.84, 1]).map((t): [number, number] => [KAPPR * (1 - t * 0.35), t * KAPPH])
  const kappar = lagg('snökäppar', new Mesh(instanser(svarvad([...led, [0, KAPPH + 0.006]], glest ? 4 : [4, 5, 7][n]), ['iA', 'iB'], rader, sfarRunt(rader, 2)), kappmaterial(uKart)))
  kappar.castShadow = false
  const iB = kappar.geometry.getAttribute('iB') as InstancedBufferAttribute, svaj = new Float32Array(K.length * 4) // lutning och fart
  iB.setUsage(DynamicDrawUsage)
  const plats = (rader: { x: number; y: number; z: number }[]) => (i: number, ut: Vector3) => ut.set(rader[i].x, rader[i].y, rader[i].z), kstrom = bitar.strom(kappar, K.map((k) => bitar.vid(k.x, k.z, k.s)), plats(K.map((k, i) => ({ x: k.x, y: kh[i], z: k.z }))), SYNS.kappar)

  // --- Eld, slingor och ljuset de ger ------------------------------------------------------------------------------------------------
  const satser = Array.from({ length: bitar.antal }, () => ({ s: { saker: new Bygge(r, glest ? 0.35 : [0.35, 0.6, 1][n]), sno: new Bygge(r), kuddar: [], lagor: [], rnd: r } as Samling, sken: new Skenytor(), fanns: false })), lagorna: Samling['lagor'] = [], ljus: Lampa[] = [], upp = v3(0, 1, 0)
  const sats = (x: number, z: number) => { const q = satser[bitar.vid(x, z)]; q.fanns = true; return q }
  for (const m of plan.marschaller) {
    const niva = bana.dack.length ? markNara(bana, m.x, m.z) : undefined, y = (x: number, z: number) => pa(x, z, niva), h = y(m.x, m.z) - 0.012, p = v3(m.x, h + 0.15, m.z), { s, sken } = sats(m.x, m.z)
    marschall(s, m.x, h, m.z)
    ljus.push({ p, d: upp, r: 0.03, l: 0, styrka: 1.7, sockel: 'ingen', glod: 0.5, lever: true })
    const R = 2.6
    sken.yta(glest ? 4 : n ? 5 : 3, glest ? 10 : n ? 12 : 8, (u, v) => { const a = v * Math.PI * 2, q = u ** 1.4 * R, x = m.x + Math.cos(a) * q, z = m.z + Math.sin(a) * q, P = v3(x, y(x, z) + 0.035, z); return { p: P, e: infall([{ p, styrka: 7 }], P, upp, undefined, 0.05) * (1 - u ** 3) } })
  }
  const steg = [0.62, 0.42, 0.36][n], fram = BAL.d / 2 + 0.045
  for (const g of plan.slingor) {
    const { s, sken } = sats(g.a[0], g.a[1]), niva = bana.dack.length ? markNara(bana, g.a[0], g.a[1]) : undefined, y = (x: number, z: number) => pa(x, z, niva)
    const dx = g.b[0] - g.a[0], dz = g.b[1] - g.a[1], l = Math.hypot(dx, dz), antal = Math.max(1, Math.round(l / steg)), rad: Vector3[] = [], egna: { p: Vector3; styrka: number }[] = []
    for (let k = 0; k <= antal; k++) {
      const t = k / antal, x = g.a[0] + dx * t + g.ut[0] * fram, z = g.a[1] + dz * t + g.ut[1] * fram, bukt = Math.abs(Math.sin((t * l * Math.PI) / 1.1))
      rad.push(v3(x, y(x, z) + BAL.h - 0.045 - (1 - bukt) * 0.07, z))
      if (k < antal || antal === 1) { const p = rad[k].clone(); p.y -= 0.02; egna.push({ p, styrka: 1.15 }); ljus.push({ p, d: upp, r: 0.011, l: 0, styrka: 0.62 + r() * 0.2, sockel: 'ingen', glod: 0.13 }) }
    }
    if (n) s.saker.ror(rad, 0.0035, 3, { farg: 0x0d1a12, grov: 0.7 })
    const B = 1.9
    sken.yta(Math.max(1, Math.round(l / (glest ? 1.6 : 0.9))), glest ? 3 : 4, (u, v) => {
      const q = v ** 1.3 * B, x = g.a[0] + dx * u + g.ut[0] * (fram - 0.03 + q), z = g.a[1] + dz * u + g.ut[1] * (fram - 0.03 + q), P = v3(x, y(x, z) + 0.03, z), kant = 1 - v ** 2
      return { p: P, e: infall(egna, P, upp, undefined, 0.02) * kant }
    })
  }
  // Bågens lampor lyser upp mållinjen
  {
    const { matt, ram } = bagplats(bana), L = lampor(matt, n).map((q) => ({ p: q.p.applyMatrix4(ram), styrka: q.rad ? 1.9 : 0.35 })), gran = n ? L : L.filter((q) => q.styrka > 1), b = matt.vanster + matt.hoger + 2.4
    const p0 = bana.punkt(0)
    sats(p0.x, p0.z).sken.yta(n ? 12 : 7, n ? 8 : 5, (u, v) => { const p = v3(-matt.vanster - 1.2 + v * b, 0, 7 - u * 14).applyMatrix4(ram); p.y = pa(p.x, p.z) + 0.03; return { p, e: infall(gran, p, upp, undefined, 0.3) * Math.sin(Math.PI * u) ** 0.8 * Math.min(1, 5 * Math.min(v, 1 - v)) } })
  }
  const sm = sakmaterial()
  lappar('marschaller', satser.map(({ s }) => (s.saker.trianglar ? new Mesh(s.saker.geometri(), sm) : null)), SYNS.burk)
  for (const { s } of satser) lagorna.push(...s.lagor)
  if (lagorna.length) bitar.strom(lagg('lågor', lagor(lagorna, r)), lagorna.map(({ p }) => bitar.vid(p.x, p.z)), plats(lagorna.map((l) => l.p)), SYNS.eld)
  if (ljus.length) bitar.strom(lagg('ljuspunkter', skapaGlod(ljus, r)), ljus.map(({ p }) => bitar.vid(p.x, p.z)), plats(ljus.map((l) => l.p)), SYNS.eld)
  lappar('ljus på snön', satser.map(({ sken, fanns }) => (fanns ? sken.mesh() : null)), SYNS.sken, 2)

  // --- Kartarnas lyktor --------------------------------------------------------------------------------------------------------------
  const LYKTOR = 24, lg = instanser(kortnat(1, 1), ['iA', 'iB'], Array.from({ length: LYKTOR }, () => [0, -99, 0, 0, 0, 1, 0, 0]), new Sphere(new Vector3(), 1e4)), lA = lg.getAttribute('iA') as InstancedBufferAttribute, lB = lg.getAttribute('iB') as InstancedBufferAttribute
  lA.setUsage(DynamicDrawUsage); lB.setUsage(DynamicDrawUsage)
  const lykt = lagg('lyktsken', new Mesh(lg, lyktmaterial()))
  lykt.frustumCulled = false
  lykt.renderOrder = 7

  // Spotljuset sitter högre än de riktiga lyktorna och avtar långsammare än i verkligheten. Annars stryker det längs vägen, och den som ligger sist
  // utan någons lyktor bakom sig ser ingenting. Lägsta nivån klarar sig med skenet på snön: ett ljus till kostar på varenda yta.
  const spot = n ? new SpotLight(0xffe9cc, 0, 55, 0.5, 0.75, 0.4) : null
  if (spot) grupp.add(spot, spot.target)

  const _p = new Vector3()
  const satt = (i: number, x: number, yy: number, z: number, R: number, fx: number, fz: number, st: number, rod: number) => { lA.setXYZW(i, x, yy, z, R); lB.setXYZW(i, fx, fz, st, rod) }

  function lyktor(lopp: Lopp, tand: number) {
    for (let i = 0; i < LYKTOR / 4; i++) {
      const o = karts.nod(i), k = lopp.karts[i]
      if (!o || !k || !o.visible) { for (let j = 0; j < 4; j++) satt(i * 4 + j, 0, -99, 0, 0, 0, 1, 0, 0); continue }
      const v = o.rotation.y, fx = -Math.sin(v), fz = -Math.cos(v), broms = (k.fart > 0.5 && (o.children[0]?.userData.sken?.x ?? 0)) || 0
      for (let j = 0; j < 4; j++) {
        const bak = j > 1, m = bak ? FASTEN.baklyktor : FASTEN.lampor
        _p.set(j % 2 ? m.x : -m.x, m.y, m.z).applyQuaternion(o.quaternion).add(o.position)
        satt(i * 4 + j, _p.x, _p.y, _p.z, bak ? 0.17 + broms * 0.12 : 0.42, bak ? -fx : fx, bak ? -fz : fz, tand * (bak ? 0.75 + broms * 1.6 : 2.6), bak ? 1 : 0)
      }
      if (i) continue
      uKart.value.set(o.position.x, o.position.z, fx, fz)
      if (!spot) continue
      spot.position.set(o.position.x + fx * 1.1, o.position.y + 3, o.position.z + fz * 1.1)
      spot.target.position.set(o.position.x + fx * 13, bana.hojd(o.position.x + fx * 13, o.position.z + fz * 13, bana.dack.length ? o.position.y : undefined), o.position.z + fz * 13)
      spot.intensity = tand * 10.5 // starkare bländar när ljuset går rakt på en plogvall i kurvan
    }
    lA.needsUpdate = lB.needsUpdate = true
  }

  /** Käppen trycks undan av karten och fjädrar tillbaka. Bara de som rör sig kostar något. */
  function boj(lopp: Lopp, dt: number) {
    let andrad = false
    const kalla = kstrom.kalla.get('iB')!, h = Math.min(dt, 0.034)
    for (let i = 0; i < K.length; i++) {
      const m = kstrom.live[i]
      if (m < 0) continue
      const j = i * 4, kx = K[i].x, kz = K[i].z
      let vx = 0, vz = 0
      for (const k of lopp.karts) {
        const dx = kx - k.x, dz = kz - k.z
        if (dx > 1.3 || dx < -1.3 || dz > 1.3 || dz < -1.3 || Math.abs(k.y - kmark[i]) > 0.8) continue
        const c = Math.cos(k.rikt), s = Math.sin(k.rikt), a = dx * c - dz * s, b = dx * s + dz * c // i kartens ram: åt höger och bakåt
        const inne = Math.min(1, Math.max(0, Math.min((0.74 - Math.abs(a)) / 0.2, (1.22 - Math.abs(b)) / 0.25)))
        if (!inne) continue
        // Mitt under karten ligger den platt i färdriktningen, vid sidan viker den sig utåt
        const at = Math.sign(a || 1) * Math.min(1, Math.abs(a) / 0.6), fram = Math.sign(k.fart || 1) * (1 - Math.abs(at) * 0.75)
        vx += inne * 1.5 * (at * c - fram * s); vz += inne * 1.5 * (-at * s - fram * c)
      }
      if (!vx && !vz && Math.abs(svaj[j]) + Math.abs(svaj[j + 1]) + Math.abs(svaj[j + 2]) + Math.abs(svaj[j + 3]) < 1e-3) continue
      andrad = true
      for (let q = 0; q < 2; q++) {
        const mal = q ? vz : vx, tryckt = vx || vz
        svaj[j + 2 + q] += ((mal - svaj[j + q]) * (tryckt ? 900 : 260) - svaj[j + 2 + q] * (tryckt ? 45 : 4.2)) * h
        svaj[j + q] = Math.max(-1.5, Math.min(1.5, svaj[j + q] + svaj[j + 2 + q] * h))
      }
      iB.setXY(m, (kalla[j] = luta[i * 2] + svaj[j]), (kalla[j + 1] = luta[i * 2 + 1] + svaj[j + 1]))
    }
    if (andrad) iB.needsUpdate = true
  }

  return {
    grupp,
    uppdatera(lopp, _h, dt) {
      const tand = (uNatt.value as number) * (uMidnatt.value as number)
      if (kamera) bitar.visa(kamera)
      lyktor(lopp, tand)
      boj(lopp, dt)
    },
    kasta() { grupp.removeFromParent(); spot?.dispose(); bitar.kasta(); for (const s of stad) s.dispose() }
  }
}
