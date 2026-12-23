/**
 * Allt som hör till banan: startbåge, mållinje, halmbalar, pilskyltar, vimplar, ramper, turboplattor, paket, gömda bullar
 * och det som kastas eller läggs ut. Läser läget ur Bana och Lopp. Se docs/SPEL.md.
 */
import { BufferGeometry, DynamicDrawUsage, Euler, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, PlaneGeometry, Quaternion, Vector3, Vector4, type Material } from 'three/webgpu'
import { T, brus, type Nod } from '../../../varld/mark/brus'
import { skapaGlod } from '../../../varld/jul/lampor'
import { uNatt, uSno, uVind, uTid } from '../../../varld/miljo'
import { slump } from '../../../varld/slump'
import { GEMENSAMT, TOMTER } from '../../../varld/gata/data'
import karta from '../../../../data/karta.json'
import type { Lage, Sammanhang } from '../../../varld/typer'
import { inne } from '../bana'
import type { Bana, Bilddel, Foremal, Handelse, Lopp, Ramp } from '../typer'
import { skapaGast } from './gast'
import { STOLPHOJD, bygga, granris, lampor, type Bagmatt } from './bage'
import { Form, SLAG, SOPAD, flytt, markskugga, v3, type Ruta, type Yta } from './sakform'
import { BAL, guldbulle, halmbal, klippare, paketDag, paketJul, pepparkaka, snoboll, vattenballong, type Niva } from './sakmodeller'
import { FARG, RUTA, foljRorelse, halmmaterial, halmtextur, sakmaterial, lanaBildkarta, speglad, tvasidig } from './sakyta'
import { snodjup } from './snodjup'

const { cos, sin, PI, min, max, abs, hypot } = Math
export const NIVA: Record<Sammanhang['kvalitet'], Niva> = { lag: 0, mellan: 1, hog: 2 }
/** Hur högt över marken det målade ligger. I snön lyfts det till snöytan. */
const LYFT = 0.012, SNOLYFT = 0.045
export const LAGST = -500 // hit flyttas det som inte ska synas

// --- Det som målas på marken ---------------------------------------------------------------------

/** Platta målade ytor, sammanslagna: uv = meter från mitten, `mal` = sort, halv bredd, halv längd. */
function malning(bana: Bana) {
  const P: number[] = [], U: number[] = [], M: number[] = [], I: number[] = []
  const platta = (x: number, z: number, rikt: number, sort: number, hb: number, hl: number, hojd = (px: number, pz: number) => bana.hojd(px, pz)) => {
    const nx = max(1, Math.round(hb * 1.2)), nz = max(1, Math.round(hl * 1.2)), bas = P.length / 3, c = cos(rikt), s = sin(rikt)
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = (i / nx) * 2 * hb - hb, v = hl - (j / nz) * 2 * hl, px = x + u * c + v * -s, pz = z - u * s - v * c; P.push(px, hojd(px, pz), pz); U.push(u, v); M.push(sort, hb, hl) }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = bas + j * (nx + 1) + i, b = a + nx + 1; I.push(a, b, b + 1, a, b + 1, a + 1) }
  }
  const m0 = bana.punkt(0), b0 = bana.punkter[0], mitt = (b0.hoger - b0.vanster) / 2, q = bana.punkt(0, mitt)
  platta(q.x, q.z, m0.rikt, 0, (b0.vanster + b0.hoger) / 2 - 0.05, 0.75)
  for (const t of bana.turbo) platta(t.x, t.z, t.rikt, 1, t.bredd / 2, t.langd / 2)
  for (const s of bana.start) platta(s.x, s.z, s.rikt, 2, 0.85, 1.3)
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(P, 3))
  g.setAttribute('normal', new Float32BufferAttribute(P.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('uv', new Float32BufferAttribute(U, 2))
  g.setAttribute('mal', new Float32BufferAttribute(M, 3))
  g.setIndex(I)
  return g
}

/** Ritas efter marken, skriver inget djup och dras en aning mot kameran: kan aldrig flimra mot asfalten. */
export function markfarg(m: MeshStandardNodeMaterial | MeshBasicNodeMaterial, extra = 0) {
  Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 - extra, polygonOffsetUnits: -4 - extra * 2 })
  m.positionNode = T.positionLocal.add(T.vec3(0, uSno.mul(SNOLYFT).add(LYFT + extra * 0.004), 0))
  return m
}

function malmaterial() {
  const m = markfarg(new MeshStandardNodeMaterial({ metalness: 0 })) as MeshStandardNodeMaterial
  const p = T.uv(), d = T.attribute('mal', 'vec3'), b = brus(T.positionWorld.xz, 1.1).toVar(), f = brus(T.positionWorld.xz, 0.31).toVar(), px = T.fwidth(p.x).max(T.fwidth(p.y)).max(0.004).toVar()
  const inom = (sd: Nod, mjuk: Nod | number = 0) => T.smoothstep(px.add(mjuk), px.negate(), sd)
  const lada = (hx: Nod | number, hy: Nod | number, r: number) => { const q = T.abs(p).sub(T.vec2(hx, hy)).add(r); return T.length(T.max(q, 0)).add(T.min(T.max(q.x, q.y), 0)).sub(r) }
  // Slitage: färgen är nött i små prickar, mer mot kanten
  const nott = T.smoothstep(0.2, 0.42, f.w.mul(0.6).add(b.z.mul(0.4)).add(0.08))
  // Mållinjen: tre rader rutor, en halv meter
  const vag = (v: Nod) => { const t = T.fract(v), e = px.mul(1.2); return T.abs(t.sub(0.5)).sub(0.25).div(e).clamp(-1, 1) }, schack = vag(p.x).mul(vag(p.y.add(0.25))).mul(0.5).add(0.5)
  const mal = { f: T.mix(T.vec3(0.018, 0.018, 0.02), T.vec3(0.83, 0.82, 0.78), schack), a: inom(lada(d.y, d.z, 0.02)).mul(nott.mul(0.35).add(0.63)) }
  // Turbo: mörk platta med ram och tre rader spetsar som pekar framåt, ljuset löper genom dem
  const t = uTid, sd = lada(d.y, d.z, 0.16), v = p.y.add(T.abs(p.x).mul(0.62)), per = 0.62, fas = T.fract(v.div(per)), spets = T.smoothstep(0, px.div(per).mul(1.6).add(0.02), fas.sub(0.12)).mul(T.smoothstep(0, px.div(per).mul(1.6).add(0.02), T.float(0.66).sub(fas))).mul(inom(lada(d.y.sub(0.17), d.z.sub(0.17), 0.08)))
  // På håll flyter spetsarna ihop: låt hela plattan lysa i stället för att bli grå
  const langt = T.smoothstep(0.07, 0.24, px).mul(inom(sd.add(0.1))).toVar()
  const ram = inom(sd.add(0.05)).mul(inom(sd.add(0.1)).oneMinus()), lopp = T.fract(T.floor(v.div(per)).mul(0.31).sub(t.mul(1.7))), puls = T.pow(lopp.oneMinus(), 3)
  const topp = p.y.div(d.z).mul(0.5).add(0.5), gul = T.mix(T.vec3(0.95, 0.26, 0.03), T.vec3(1, 0.66, 0.06), topp), pa = T.max(T.max(spets, ram), langt.mul(0.85))
  const turbo = { f: T.mix(T.vec3(0.03, 0.032, 0.04), gul, pa), a: inom(sd).mul(T.mix(T.float(0.82), nott.mul(0.2).add(0.8), pa)), g: gul.mul(T.mix(spets, 0.75, langt).mul(puls.mul(1.9).add(uNatt.oneMinus().mul(0.3).add(0.14))).add(ram.mul(0.3))).mul(uNatt.mul(1.1).add(1)) }
  // Startrutan: en vit vinkel framtill
  const streck = T.max(inom(T.max(T.abs(p.x).sub(d.y), T.abs(p.y.sub(d.z.sub(0.06))).sub(0.06))), inom(T.max(T.abs(T.abs(p.x).sub(d.y.sub(0.05))).sub(0.05), T.abs(p.y.sub(d.z.sub(0.35))).sub(0.35))))
  const s1 = T.step(0.5, d.x), s2 = T.step(1.5, d.x), val = (a: Nod, b_: Nod, c: Nod) => T.mix(T.mix(a, b_, s1), c, s2)
  // Vitt syns inte på snö: startrutan sprejas röd, som i en skidbacke
  m.colorNode = val(mal.f, turbo.f, T.mix(T.vec3(0.8, 0.79, 0.74), T.vec3(0.62, 0.05, 0.035), uSno)).mul(b.y.mul(0.16).add(0.9))
  m.opacityNode = val(mal.a, turbo.a, streck.mul(nott.mul(0.6).add(0.3)))
  m.emissiveNode = turbo.g.mul(s1.mul(s2.oneMinus()))
  m.roughnessNode = T.float(0.62)
  return m
}

/** Markens lutning senast mätt av `lutning`: höjdskillnad per meter åt x och z. */
export const LUT = { x: 0, z: 0 }
export function lutning(bana: Bana, x: number, z: number, e = 0.7) {
  LUT.x = (bana.hojd(x + e, z) - bana.hojd(x - e, z)) / (2 * e); LUT.z = (bana.hojd(x, z + e) - bana.hojd(x, z - e)) / (2 * e)
  return LUT
}


/** Mjuk skugga och ljusring under saker. Per instans: x = ring, y = skugga (0 till 1), z = guld. */
export class Flackar {
  readonly mesh: InstancedMesh
  readonly #a: InstancedBufferAttribute
  constructor(antal: number, dag = 0.3) {
    const g = new PlaneGeometry(2, 2).rotateX(-PI / 2), m = markfarg(new MeshBasicNodeMaterial(), 1) as MeshBasicNodeMaterial
    this.#a = new InstancedBufferAttribute(new Float32Array(antal * 3), 3)
    this.#a.setUsage(DynamicDrawUsage)
    g.setAttribute('flack', this.#a)
    const a = T.varying(T.attribute('flack', 'vec3')), r = T.length(T.uv().sub(0.5)).mul(2).toVar()
    const ring = T.smoothstep(0.1, 0.03, T.abs(r.sub(0.86))).mul(0.9).add(T.smoothstep(0.72, 0.8, r).mul(T.smoothstep(0.84, 0.8, r)).mul(0.25)).add(T.smoothstep(0.86, 0.2, r).mul(0.14)).mul(a.x).toVar(), skugga = T.pow(T.smoothstep(1, 0.05, r), 1.5).mul(a.y).mul(uNatt.mul(0.62 - dag).add(dag))
    const ljus = T.mix(T.vec3(1, 0.83, 0.5), T.vec3(1, 0.62, 0.16), a.z).mul(T.mix(T.float(2.7), 1.25, uNatt))
    m.colorNode = ljus.mul(ring.div(ring.add(skugga).max(1e-3)))
    m.opacityNode = T.max(ring.mul(uNatt.mul(0.1).add(0.55)), skugga)
    this.mesh = new InstancedMesh(g, m, antal)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
    this.mesh.name = 'fläckar'
    for (let k = 0; k < antal; k++) this.satt(k, 0, LAGST, 0, 0, 0, 0)
  }
  /** `lx`, `lz` = markens lutning, så att kanten inte hamnar under asfalten i en backe. */
  satt(k: number, x: number, y: number, z: number, r: number, ring: number, skugga: number, guld = 0, lx = 0, lz = 0) {
    const m = this.mesh.instanceMatrix.array, o = k * 16
    m[o] = m[o + 10] = r; m[o + 5] = 1; m[o + 1] = lx * r; m[o + 9] = lz * r; m[o + 12] = x; m[o + 13] = r > 0 ? y : LAGST; m[o + 14] = z; m[o + 15] = 1
    this.#a.setXYZ(k, ring, skugga, guld)
    this.mesh.instanceMatrix.needsUpdate = this.#a.needsUpdate = true
  }
  kasta() { this.mesh.geometry.dispose(); (this.mesh.material as Material).dispose(); this.mesh.dispose() }
}

// --- Ramper, skyltar, halm, vimplar --------------------------------------------------------------

const skevad = (gx: number, gz: number) => new Matrix4().set(1, 0, 0, 0, gx, 1, gz, 0, 0, 0, 1, 0, 0, 0, 0, 1)

/** Plywoodramp på reglar. Skivans ovansida följer reglernas kil exakt. */
function ramp(f: Form, r: Ramp, bana: Bana, n: Niva) {
  const ply: Yta = { farg: FARG.plywood, grov: 0.7, slag: SLAG.tra }, regel: Yta = { farg: 0xc79a62, grov: 0.8, slag: SLAG.tra }, hl = r.langd / 2, hb = r.bredd / 2, L = hypot(r.langd, r.hojd), v = Math.atan2(r.hojd, r.langd), t = 0.028
  // Reglerna räknar markens höjd plus rampens, så formen skevas med marken i stället för att stå vågrätt
  const { x: gx, z: gz } = lutning(bana, r.x, r.z, 1.2)
  f.bas = skevad(gx, gz).multiply(flytt(0, 0, 0, 0, r.rikt)).premultiply(new Matrix4().makeTranslation(r.x, bana.hojd(r.x, r.z), r.z))
  const skiva = flytt(0, r.hojd / 2 - (t / 2) * cos(v), -(t / 2) * sin(v), v)
  f.lada(r.bredd, t, L, skiva, { ...ply, metall: SOPAD }, 0.004)
  f.bild(r.bredd - 0.02, L - 0.02, RUTA.ramp, flytt(0, r.hojd / 2 + 0.005, 0.0, v - PI / 2), { farg: 0xffffff, grov: 0.62, metall: SOPAD, glod: 0.12 })
  // Sidor: triangel av plywood med urtag, och reglar under
  for (const s of [-1, 1]) {
    const x = s * (hb - 0.02), nn = v3(s, 0, 0), tjock = 0.018
    for (const q of [1, -1]) {
      const px = x + q * s * tjock * 0.5, a = v3(px, 0.0, hl - 0.25), b = v3(px, 0.0, -hl + 0.02), c = v3(px, r.hojd - 0.035, -hl + 0.02), nq = nn.clone().multiplyScalar(q)
      if (q * s > 0) f.flik(a, b, c, nq, { ...ply, farg: 0xc0935a }, markskugga(0, 0.25, 0.4)); else f.flik(b, a, c, nq, { ...ply, farg: 0x8a6538 })
    }
  }
  for (let k = 0; k < (n ? 4 : 2); k++) { const x = -hb + 0.05 + (k / (n ? 3 : 1)) * (r.bredd - 0.1); f.lada(0.045, r.hojd - 0.03, 0.07, flytt(x, (r.hojd - 0.03) / 2, -hl + 0.06), regel, 0.006) }
  f.lada(r.bredd - 0.1, 0.09, 0.045, flytt(0, 0.05, -hl + 0.12), regel, 0.006)
  if (n) f.lada(r.bredd - 0.1, 0.045, 0.045, flytt(0, r.hojd * 0.55, -hl + 0.05), regel, 0.006)
  f.bas = new Matrix4()
}

/** Avstånd från en punkt till närmaste fasta sak. Halm och snitselband räknas inte. */
function fritt(bana: Bana, x: number, z: number) {
  let d = 9
  const { vaggar, stolpar } = bana.nara(x, z, 1.5)
  for (const s of stolpar) d = min(d, hypot(s.x - x, s.z - z) - s.r)
  for (const { a, b, slag, tjock } of vaggar) if (slag !== 'halm' && slag !== 'grans') { const ex = b[0] - a[0], ez = b[1] - a[1], t = min(1, max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))); d = min(d, hypot(x - a[0] - ex * t, z - a[1] - ez * t) - (tjock ?? 0.15)) }
  return d
}

/**
 * Var bågen står: så nära mållinjen som det går med båda fötterna fria från murar, häckar och lyktstolpar.
 * Har banan egna mått på benen (`bana.bage`) gäller de. `ben` är stolparnas mitt i världen.
 */
export function bagplats(bana: Bana): { matt: Bagmatt; ram: Matrix4; ben: { x: number; z: number; r: number }[] } {
  let bast = 1e9, s = 0
  const matt: Bagmatt = { vanster: 4, hoger: 4 }, p0 = bana.punkter[0]
  if (bana.bage) { const [v, h] = bana.bage.map(([x, z]) => bana.narmast(x, z)); s = v.s > bana.langd / 2 ? v.s - bana.langd : v.s; matt.vanster = -v.sida; matt.hoger = h.sida }
  else for (const ds of [0, -0.4, 0.4, -0.8, 0.8, -1.2, 1.2]) {
    const m = [p0.vanster, p0.hoger].map((kant, q) => { for (let o = kant + 0.35; o < kant + 1.8; o += 0.1) { const p = bana.punkt(ds, q ? o : -o); if (fritt(bana, p.x, p.z) > 0.4) return o } return 99 }), pris = abs(ds) + m[0] + m[1]
    if (pris < bast - 0.05) { bast = pris; s = ds; matt.vanster = min(m[0], p0.vanster + 0.4); matt.hoger = min(m[1], p0.hoger + 0.4) }
  }
  const p = bana.punkt(s), fot = [-matt.vanster, matt.hoger].map((o) => { const q = bana.punkt(s, o); return bana.hojd(q.x, q.z) })
  // Lika många centimeter fel under varje fot. Sliprarna går ner i marken och tar upp resten
  const ram = flytt(p.x, (fot[0] + fot[1]) / 2, p.z, 0, p.rikt)
  return { matt, ram, ben: [-matt.vanster, matt.hoger].map((x) => { const q = v3(x, 0, 0).applyMatrix4(ram); return { x: q.x, z: q.z, r: 0.2 } }) }
}

interface Kurva { fran: number; till: number; sida: 1 | -1 }
/** Hittar kurvorna ur kurvaturen. `sida` = åt vilket håll ytterkanten ligger. */
function kurvor(bana: Bana) {
  const P = bana.punkter, n = P.length, ut: Kurva[] = [], krok = (i: number) => P[(i + n) % n].krok, medel = (i: number) => (krok(i - 1) + krok(i) * 2 + krok(i + 1)) / 4
  for (let i = 0; i < n; i++) {
    const t = Math.sign(medel(i))
    if (abs(medel(i)) < 0.028 || (abs(medel(i - 1)) >= 0.028 && Math.sign(medel(i - 1)) === t)) continue
    let j = i, sv = 0
    while (abs(medel(j)) >= 0.028 && Math.sign(medel(j)) === t && j < i + n) { sv += abs(krok(j)) * 2; j++ }
    if (sv > 0.45) ut.push({ fran: P[i].s, till: P[i].s + (j - 1 - i) * (bana.langd / n), sida: t > 0 ? 1 : -1 })
  }
  return ut
}

/** En skylt på två stolpar. `rikt` = dit den vänder sig. */
function skylt(f: Form, bana: Bana, x: number, z: number, rikt: number, ruta: Ruta) {
  const stolpe: Yta = { farg: 0x8d6a44, grov: 0.85, slag: SLAG.tra }
  f.bas = flytt(x, bana.hojd(x, z), z, -0.05, rikt)
  for (const q of [-0.36, 0.36]) f.lada(0.055, 1.7, 0.055, flytt(q, 0.83, -0.05), stolpe, 0.006, markskugga(0, 0.4, 0.4))
  f.lada(1.27, 0.91, 0.024, flytt(0, 1.33, 0), { farg: 0xb08a58, grov: 0.8, slag: SLAG.tra }, 0.006)
  f.bild(1.255, 0.895, ruta, flytt(0, 1.33, 0.0165), { farg: 0xffffff, grov: 0.45, glod: 0.3 })
}

/** Pilskyltar längs ytterkanten, bakom halmen där den finns. */
function pilskyltar(f: Form, bana: Bana, n: Niva) {
  const halm = bana.vaggar.filter((v) => v.slag === 'halm'), pkt = bana.punkter
  const tillHalm = (x: number, z: number) => { let m = 9; for (const { a, b } of halm) { const ex = b[0] - a[0], ez = b[1] - a[1], t = min(1, max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))); m = min(m, hypot(x - a[0] - ex * t, z - a[1] - ez * t)) } return m }
  for (const k of kurvor(bana)) {
    const l = k.till - k.fran, antal = max(2, min(5, Math.round(l / 5) + 1))
    for (let q = 0; q < antal; q++) {
      const s = k.fran + l * (0.12 + (0.76 * q) / (antal - 1)), p0 = pkt[bana.narmast(bana.punkt(s).x, bana.punkt(s).z).i], kant = k.sida > 0 ? p0.hoger : p0.vanster
      let av = kant + 1.5
      for (let o = kant - 0.4; o < kant + 5; o += 0.2) { const p = bana.punkt(s, k.sida * o); if (tillHalm(p.x, p.z) < 0.16) { av = o + BAL.d / 2 + 0.4; break } }
      for (const extra of [0, 0.7, 1.4, -0.5]) {
        const p = bana.punkt(s, k.sida * (av + extra))
        if (fritt(bana, p.x, p.z) < 0.6) continue
        // Vänd mot den som kommer
        const fr = bana.punkt(s - 13), rikt = Math.atan2(fr.x - p.x, fr.z - p.z)
        f.enkel = true
        skylt(f, bana, p.x, p.z, rikt, k.sida < 0 ? RUTA.pil : speglad(RUTA.pil))
        f.enkel = !n
        break
      }
    }
  }
  f.bas = new Matrix4()
}

/** Balarna längs varje halmvägg: en hel rad och en glesare ovanpå, mitt på väggens linje. */
function balrader(bana: Bana) {
  // I jul står balarna på snön och har tryckt ihop den lite
  const r = slump(1907), ut: Matrix4[] = [], L = BAL.l + 0.02, yta = (x: number, z: number) => bana.hojd(x, z) + snodjup(x, z) * 0.8
  for (const v of bana.vaggar) {
    if (v.slag !== 'halm') continue
    const dx = v.b[0] - v.a[0], dz = v.b[1] - v.a[1], l = hypot(dx, dz), n = max(1, Math.round(l / L)), nx = -dz / l, nz = dx / l, ry = Math.atan2(-dz, dx)
    for (let rad = 0; rad < 2; rad++) for (let k = 0; k < n - rad; k++) {
      if (rad && r() < 0.16) continue
      const t = (k + 0.5 + rad * 0.5) / n, o = (r() - 0.5) * 0.07, x = v.a[0] + dx * t + nx * o, z = v.a[1] + dz * t + nz * o, ux = dx / l, uz = dz / l, lut = Math.atan2(yta(x + ux * 0.45, z + uz * 0.45) - yta(x - ux * 0.45, z - uz * 0.45), 0.9), vand = r() < 0.5
      ut.push(new Matrix4().compose(v3(x, yta(x, z) + rad * (BAL.h - 0.012) - (bana.underlag(x, z) === 'gras' ? 0.035 : 0.01), z), new Quaternion().setFromEuler(new Euler(0, ry + (r() - 0.5) * 0.09 + (vand ? PI : 0), vand ? -lut : lut, 'YXZ')), v3(min(1.12, l / n / L) * (0.98 + r() * 0.03), 0.96 + r() * 0.07, 1)))
    }
  }
  return ut
}

/** Snitselband runt banan: pinnar i `f`, och var bandet ska hänga. */
function snitsel(f: Form, bana: Bana, n: Niva) {
  const ut: { a: Vector3; b: Vector3; hang: number }[] = [], r = slump(515), pinne: Yta = { farg: 0xb08c60, grov: 0.85, slag: SLAG.tra }, topp: Yta = { farg: FARG.orange, grov: 0.6, glod: 0.3 }, MAXL = n ? 3.8 : 7.5, H = 0.86, klara = new Set<string>()
  const satt = (x: number, z: number) => {
    const y = bana.hojd(x, z), namn = `${x.toFixed(1)},${z.toFixed(1)}`, lx = (r() - 0.5) * 0.09, lz = (r() - 0.5) * 0.09
    if (!klara.has(namn)) { klara.add(namn); const m = v3(x + lx * 0.55, y + 0.8, z + lz * 0.55); if (!n) { f.ror([v3(x - lx, y - 0.02, z - lz), v3(x + lx, y + 1, z + lz)], 0.024, 3, pinne); return v3(x, y + H, z) } f.ror([v3(x - lx, y - 0.02, z - lz), m], 0.021, 3, pinne); f.ror([m, v3(x + lx, y + 1, z + lz)], 0.0215, 3, topp, { lock: n > 1 }) }
    return v3(x, y + H, z)
  }
  for (const v of bana.vaggar) {
    if (v.slag !== 'grans') continue
    const dx = v.b[0] - v.a[0], dz = v.b[1] - v.a[1], l = hypot(dx, dz), d = max(1, Math.ceil(l / MAXL))
    if (l < 0.3) continue
    let forra = satt(v.a[0], v.a[1])
    for (let k = 1; k <= d; k++) { const q = satt(v.a[0] + (dx * k) / d, v.a[1] + (dz * k) / d); ut.push({ a: forra, b: q, hang: 0.03 + r() * 0.05 }); forra = q }
  }
  return ut
}

/** Vimpelband och snitselband: hängande snören och band, sammanslagna. Vinden sköts i materialet. */
function vimpelband(rep: { a: Vector3; b: Vector3; hang: number }[], snitslar: { a: Vector3; b: Vector3; hang: number }[], n: Niva) {
  const P: number[] = [], N: number[] = [], C: number[] = [], J: number[] = [], V: number[] = [], I: number[] = [], r = slump(303)
  const DAG = [0xc8321f, 0xf6ecd2, 0x2a6ea6, 0xefb02e, 0x3a8a52], JUL = [0xb5201d, 0xf6ecd2, 0xb5201d, 0xe2ab3a, 0x24603a]
  const lin = (h: number) => [16, 8, 0].map((s) => { const v = ((h >> s) & 255) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
  const horn = (x: number, y: number, z: number, nx: number, nz: number, d: number, j: number, flax: number, fas: number, rand = -1) => { P.push(x, y, z); N.push(nx, 0, nz); C.push(...lin(d)); J.push(...lin(j)); V.push(flax, fas, rand); return P.length / 3 - 1 }
  for (const { a, b, hang } of rep) {
    const l = a.distanceTo(b), kurva = (t: number) => v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - hang * 4 * t * (1 - t), a.z + (b.z - a.z) * t), dx = (b.x - a.x) / l, dz = (b.z - a.z) / l, fas = r() * 9, S = max(n ? 6 : 5, Math.round(l / (n ? 0.8 : 2.4)))
    // Snöret: en tunn trekantig sträng
    let forra: number[] | null = null
    for (let k = 0; k <= S; k++) {
      const p = kurva(k / S), q = 0.011, rad = [[0, 1], [0.87, -0.5], [-0.87, -0.5]].map(([u, w]) => horn(p.x - dz * u * q, p.y + w * q, p.z + dx * u * q, -dz * u, dx * u, 0xe9dfc8, 0xe9dfc8, 0, 0))
      if (forra) for (let w = 0; w < 3; w++) { const e = (w + 1) % 3; I.push(forra[w], rad[w], rad[e], forra[w], rad[e], forra[e]) }
      forra = rad
    }
    const antal = Math.floor(l / 0.36), b2 = 0.12
    for (let k = 0; k < antal; k++) {
      const t = (k + 0.5) / antal, p = kurva(t), dt = b2 / l, e0 = kurva(t - dt), e1 = kurva(t + dt), f1 = DAG[k % 5], f2 = JUL[k % 5], fa = fas + k * 0.7 + r(), h = 0.29
      const A = horn(e0.x, e0.y, e0.z, -dz, dx, f1, f2, 0, fa), B = horn(e1.x, e1.y, e1.z, -dz, dx, f1, f2, 0, fa)
      if (n) {
        const c0 = horn(p.x - dx * 0.055, p.y - h * 0.54, p.z - dz * 0.055, -dz, dx, f1, f2, 0.45, fa), c1 = horn(p.x + dx * 0.055, p.y - h * 0.54, p.z + dz * 0.055, -dz, dx, f1, f2, 0.45, fa), d = horn(p.x, p.y - h, p.z, -dz, dx, f1, f2, 1, fa + 0.6)
        I.push(A, c0, c1, A, c1, B, c0, d, c1)
      } else I.push(A, horn(p.x, p.y - h, p.z, -dz, dx, f1, f2, 1, fa), B)
    }
  }
  // Rödvitt band, sju centimeter brett. Ränderna ritas i materialet
  for (const { a, b, hang } of snitslar) {
    const l = a.distanceTo(b), dx = (b.x - a.x) / l, dz = (b.z - a.z) / l, S = n ? 4 : 2, fas = r() * 9
    let forra: number[] | null = null
    for (let k = 0; k <= S; k++) {
      const t = k / S, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t - hang * 4 * t * (1 - t), z = a.z + (b.z - a.z) * t, fl = 0.35 * sin(PI * t), rad = [0.036, -0.036].map((h, q) => horn(x, y + h, z, -dz, dx, 0xc32a1c, 0xc32a1c, fl * (0.6 + 0.4 * q), fas + t * 3, t * l + q * 0.05))
      if (forra) I.push(forra[0], forra[1], rad[1], forra[0], rad[1], rad[0])
      forra = rad
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(P, 3)); g.setAttribute('normal', new Float32BufferAttribute(N, 3)); g.setAttribute('color', new Float32BufferAttribute(C, 3)); g.setAttribute('julfarg', new Float32BufferAttribute(J, 3)); g.setAttribute('vaj', new Float32BufferAttribute(V, 3))
  g.setIndex(I); g.computeBoundingSphere()
  return g
}
function vimpelmaterial(uJul: Nod) {
  const m = tvasidig(new MeshStandardNodeMaterial({ roughness: 0.8 })), v = T.attribute('vaj', 'vec3'), n = T.attribute('normal', 'vec3'), t = uTid.mul(uVind.mul(5).add(2.4)).add(v.y)
  const slag = T.sin(t).mul(0.6).add(T.sin(t.mul(2.3).add(v.y.mul(3))).mul(0.4)).mul(v.x).mul(uVind.mul(0.26).add(0.05))
  m.positionNode = T.positionLocal.add(n.mul(slag)).add(T.vec3(0, T.abs(slag).mul(0.35), 0))
  const l = v.z.div(0.44), q = T.fract(l), aa = T.fwidth(l).max(0.01), vit = T.smoothstep(0, aa, q).mul(T.smoothstep(0, aa, T.float(0.5).sub(q))).mul(T.step(-0.5, v.z))
  m.colorNode = T.mix(T.mix(T.attribute('color', 'vec3'), T.attribute('julfarg', 'vec3'), uJul), T.vec3(0.86, 0.85, 0.82), vit)
  // Solen lyser igenom tyget
  m.emissiveNode = (m.colorNode as Nod).mul(uNatt.oneMinus().mul(0.22).add(0.05))
  return m
}

/** Kronorna och husen i vägen för vimplarna. Husens konturer följer takfoten, så de räcker som de är. */
const KRONOR = [...TOMTER.flatMap((t) => t.trad), ...GEMENSAMT.trad].map((t) => ({ x: t.x, z: t.z, r: t.kronradie * 0.85, fot: t.hojd * (t.slag === 'tuja' ? 0 : 0.3), topp: t.hojd }))
const HUS = karta.byggnader.map((h) => h.kontur as [number, number][])

/** Band mellan lyktstolpar som står efter varandra, och från bågen till närmaste stolpe eller träd. Inget band går genom ett hus eller en krona. */
function repdragning(bana: Bana, bage: Vector3[]) {
  const ut: { a: Vector3; b: Vector3; hang: number }[] = [], H = 4.6
  const granar = bana.stolpar.filter((s) => s.slag === 'trad' && s.r > 0.6).map((s) => ({ x: s.x, z: s.z, r: s.r, fot: 0, topp: 9 }))
  const fritt = (a: Vector3, b: Vector3, hang: number, n = Math.ceil(a.distanceTo(b) / 0.4)) => {
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t - hang * 4 * t * (1 - t) - bana.hojd(x, z)
      // Trädet som bandet är knutet i får det hänga i
      if ([...KRONOR, ...granar].some((q) => hypot(x - q.x, z - q.z) < q.r && y > q.fot && y < q.topp && hypot(b.x - q.x, b.z - q.z) > 0.3) || HUS.some((h) => inne(x, z, h))) return false
    }
    return true
  }
  const lagg = (a: Vector3, b: Vector3) => { const l = a.distanceTo(b), hang = min(1.1, 0.12 + l * 0.028), ja = l > 4 && l < 46 && fritt(a, b, hang); if (ja) ut.push({ a, b, hang }); return ja }
  const lyktor = bana.stolpar.filter((s) => s.slag === 'lykta').map((s) => ({ p: v3(s.x, bana.hojd(s.x, s.z) + H, s.z), s: bana.narmast(s.x, s.z).s })).sort((a, b) => a.s - b.s)
  if (lyktor.length > 1) lyktor.forEach((q, k) => { if (k < lyktor.length - 1 || lyktor.length > 2) lagg(q.p, lyktor[(k + 1) % lyktor.length].p) })
  const fasten = bana.stolpar.filter((s) => s.slag === 'lykta' || (s.slag === 'trad' && s.r > 0.08)).map((s) => v3(s.x, bana.hojd(s.x, s.z) + (s.slag === 'lykta' ? H : 3.6), s.z))
  bage.forEach((b, k) => {
    const an = bage[1 - k]
    // Bara utåt från bågen, annars hänger vimplarna framför skylten
    const v = fasten.map((p) => ({ p, d: p.distanceTo(b) })).filter(({ p, d }) => d > 5 && d < 34 && (p.x - b.x) * (b.x - an.x) + (p.z - b.z) * (b.z - an.z) > 0).sort((x, y) => x.d - y.d)
    let kvar = 2
    for (const { p } of v) if (kvar && lagg(b, p)) kvar--
  })
  return ut
}

// --- Pölar och lampor ----------------------------------------------------------------------------

/** Vattenpöl på dagen, isfläck i julläget. */
function polmaterial(uJul: Nod) {
  const m = markfarg(new MeshStandardNodeMaterial({ metalness: 0 }), 2) as MeshStandardNodeMaterial, p = T.uv().sub(0.5).mul(2).toVar(), n = T.varying(T.hash(T.instanceIndex.add(5))).mul(9), b = brus(p.add(n), 5.5), r = T.length(p).add(b.y.sub(0.5).mul(0.42)).toVar()
  const w = T.positionWorld.xz, kant = T.smoothstep(0.86, 0.76, r).toVar(), t = uTid, v1 = brus(w.add(T.vec2(t.mul(0.07), t.mul(0.04))), 3.6), v2 = brus(w.yx.sub(T.vec2(t.mul(0.05), t.mul(-0.06))), 2.5)
  const spricka = T.smoothstep(0.022, 0.004, T.abs(brus(w, 2.3).z.sub(0.5))).mul(T.smoothstep(0.45, 0.6, b.x)), rim = T.smoothstep(0.5, 0.84, r)
  const vatten = T.mix(T.vec3(0.022, 0.085, 0.125), T.vec3(0.07, 0.2, 0.26), rim), is = T.mix(T.vec3(0.3, 0.52, 0.66), T.vec3(0.8, 0.9, 0.98), T.max(spricka, rim.mul(rim)))
  m.colorNode = T.mix(vatten, is, uJul)
  m.opacityNode = kant.mul(T.mix(T.mix(T.float(0.92), 0.8, rim), T.float(0.93), uJul))
  m.roughnessNode = T.mix(T.float(0.03), T.mix(T.float(0.09), 0.7, T.max(spricka, rim.mul(rim).mul(0.9))), uJul)
  const l = v1.zw.sub(0.5).add(v2.zw.sub(0.5)).mul(T.mix(T.float(0.09), 0.03, uJul)).add(p.mul(T.smoothstep(0.6, 0.85, r)).mul(T.mix(T.float(0.35), 0.12, uJul)))
  m.normalNode = T.transformNormalToView(T.normalize(T.vec3(l.x, 1, l.y)))
  // Himlen i vattnet: ljusnar i flack vinkel och bryts av krusningarna. Randen är ljus så att pölen syns i tid
  const vinkel = T.positionViewDirection.dot(T.normalViewGeometry).max(0), glans = T.pow(vinkel.oneMinus(), 2.2), krus = T.smoothstep(0.16, 0.0, T.abs(v1.z.add(v2.z).sub(1))).mul(0.3), rand = T.smoothstep(0.05, 0.015, T.abs(r.sub(0.79)))
  const dag = T.vec3(0.5, 0.76, 1).mul(glans.mul(krus.add(0.6)).add(krus.mul(0.12)).add(rand.mul(0.42))).mul(uNatt.oneMinus())
  m.emissiveNode = T.mix(dag, T.vec3(0.35, 0.62, 0.85).mul(uNatt).mul(rand.mul(0.8).add(0.14)), uJul)
  return m
}

/** Skyltens lampor: ljuset vandrar längs raden. */
function lampmaterial() {
  const m = new MeshStandardNodeMaterial({ roughness: 0.18, color: 0xfff0d0 }), i = T.varying(T.float(T.instanceIndex))
  const vandra = T.pow(T.sin(i.mul(PI * 0.5).sub(uTid.mul(3.4))).mul(0.5).add(0.5), 2), nv = T.max(T.dot(T.normalView, T.positionViewDirection), 0)
  m.emissiveNode = T.vec3(1, 0.6, 0.24).mul(vandra.mul(0.75).add(0.45)).mul(nv.mul(nv).mul(0.8).add(0.35)).mul(uNatt.mul(9.4).add(1.5))
  return m
}

// --- Allt tillsammans ----------------------------------------------------------------------------

const finnsKvar = (lopp: Lopp, id: number) => { for (const f of lopp.foremal) if (f.id === id) return true; return false }
const MAXFOREMAL = 12, EJ = new Matrix4().makeScale(0, 0, 0).setPosition(0, LAGST, 0)
const _m = new Matrix4(), _q = new Quaternion(), _e = new Euler(0, 0, 0, 'YXZ'), _p = new Vector3(), _s = new Vector3()
/** Studsig inzoomning 0 till 1. */
const studs = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2 * (t - 1) ** 3 + 1.0 * (t - 1) ** 2)

export interface Bansaker extends Bilddel {
  grupp: Group
  /** Byter paket, rosetter och färger. Snö och mörker följer miljo.ts av sig själva. */
  sattLage(lage: Lage): void
}

export function skapaBansaker(bana: Bana, ctx: Sammanhang): Bansaker {
  const n = NIVA[ctx.kvalitet], grupp = new Group(), stad: { dispose(): void }[] = [], uJul = T.uniform(0), uLampor = T.uniform(new Vector4(0, 0, 0, 0)), uBlink = T.uniform(0)
  grupp.name = 'bansaker'
  const karta = lanaBildkarta(ctx.kvalitet), halm = halmtextur(ctx.kvalitet)
  const mFast = sakmaterial(karta.tex, { sno: 1, lampor: uLampor, blink: uBlink }), mSak = foljRorelse(sakmaterial(karta.tex), ctx.kvalitet), mHalm = halmmaterial(halm), mMal = malmaterial(), mVimpel = vimpelmaterial(uJul), mPol = polmaterial(uJul)
  mFast.shadowSide = 2
  stad.push(halm, mFast, mSak, mHalm, mMal, mVimpel, mPol)
  const lagg = <O extends Mesh>(namn: string, o: O, skugga: boolean) => { o.name = namn; o.castShadow = skugga; o.receiveShadow = true; o.matrixAutoUpdate = false; grupp.add(o); return o }
  /** Rörliga saker: skuggar bara när skuggkartan ritas om varje bild. */
  const rorlig = (namn: string, g: BufferGeometry, m: Material, antal: number) => { const o = lagg(namn, new InstancedMesh(g, m, max(1, antal)), n > 0); o.instanceMatrix.setUsage(DynamicDrawUsage); o.frustumCulled = false; for (let k = 0; k < o.count; k++) o.setMatrixAt(k, EJ); stad.push(o); return o }

  const { matt, ram: bagram } = bagplats(bana), fast = new Form(!n)
  const bf = new Form(!n)
  bygga(bf, matt, n)
  const gBage = bf.klar().applyMatrix4(bagram)
  pilskyltar(fast, bana, n)
  for (const r of bana.ramper) ramp(fast, r, bana, n)
  // Skylten vid den stora rampen vänder sig mot den som kommer på vägen, i tid för att hinna svänga
  // Sigges skyltar har två lampor som blinkar när han är ute
  for (const s of bana.stolpar) if (s.slag === 'skylt') {
    const v = bana.punkt(bana.narmast(s.x, s.z).s - 17), katt = bana.sigge.some((p) => p.skylt.x === s.x && p.skylt.z === s.z)
    skylt(fast, bana, s.x, s.z, Math.atan2(v.x - s.x, v.z - s.z), katt ? RUTA.sigge : RUTA.genvag)
    if (katt) for (const q of [-0.45, 0.45]) fast.klot(0.075, n ? 1 : 0, flytt(q, 1.87, 0.02), { farg: 0x6b3a08, grov: 0.2, glod: 13 })
  }
  fast.bas = new Matrix4()
  const band = snitsel(fast, bana, n)
  const gFast = fast.antal ? fast.klar() : null
  stad.push(gBage)
  lagg('båge', new Mesh(gBage, mFast), true)
  if (gFast) { stad.push(gFast); lagg('fast', new Mesh(gFast, mFast), true) }

  // Granriset och lamporna
  const rf = new Form(!n)
  granris(rf, matt, n)
  const gRis = rf.klar().applyMatrix4(bagram), ris = lagg('granris', new Mesh(gRis, tvasidig(sakmaterial(karta.tex, { sno: n ? 0.6 : 0.25 }))), n > 0)
  stad.push(gRis, ris.material as Material)
  const pl = lampor(matt, n), rad = pl.filter((l) => l.rad), lf = new Form()
  lf.klot(1, n ? 1 : 0, new Matrix4(), { farg: 0xffffff })
  const gLampa = lf.klar(), mLampa = lampmaterial(), ljus = lagg('lampor', new InstancedMesh(gLampa, mLampa, rad.length), false)
  for (const l of pl) l.p.applyMatrix4(bagram)
  rad.forEach((l, k) => ljus.setMatrixAt(k, _m.makeScale(l.r, l.r, l.r).setPosition(l.p)))
  ljus.computeBoundingSphere()
  const glod = skapaGlod(pl.map((l) => ({ p: l.p, d: v3(0, -1, 0), r: l.r, l: 0, styrka: l.rad || !n ? 1 : 0.7, sockel: 'ingen' as const, glod: l.rad ? 0.26 : n ? 0.16 : 0.22 })), slump(9))
  grupp.add(glod)
  stad.push(gLampa, mLampa, ljus, glod.geometry, glod.material as Material)

  // Halm, målning och vimplar
  const balar = balrader(bana)
  if (balar.length) {
    const g = halmbal(n, [0, 7, 9][n]), o = lagg('halm', new InstancedMesh(g, mHalm, balar.length), true)
    balar.forEach((m, k) => o.setMatrixAt(k, m))
    o.computeBoundingSphere()
    stad.push(g, o)
  }
  const gMal = malning(bana), mal = lagg('målning', new Mesh(gMal, mMal), false)
  mal.renderOrder = 1
  stad.push(gMal)
  const topp = [-matt.vanster, matt.hoger].map((x) => v3(x, STOLPHOJD + 0.06, 0).applyMatrix4(bagram)), rep = repdragning(bana, topp)
  if (rep.length || band.length) { const g = vimpelband(rep, band, n), o = lagg('band', new Mesh(g, mVimpel), n > 0); stad.push(g); o.frustumCulled = false }

  // Paket och bullar. Dagens och julens form byts på samma föremål.
  const antalP = bana.paket.length, antalB = bana.gomda.length, gPaket = { dag: paketDag(n), jul: paketJul(n) }, gBulle = { dag: guldbulle(n), jul: pepparkaka(n) }, gBoll = { dag: vattenballong(n), jul: snoboll(n) }, gKlipp = { dag: klippare(n, false), jul: klippare(n, true) }
  for (const g of [gPaket, gBulle, gBoll, gKlipp]) stad.push(g.dag, g.jul)
  const paket = rorlig('paket', gPaket.dag, mSak, antalP), bullar = rorlig('bullar', gBulle.dag, mSak, antalB), bollar = rorlig('bollar', gBoll.dag, mSak, MAXFOREMAL), klipp = rorlig('klippare', gKlipp.dag, mSak, MAXFOREMAL)
  const gPol = new PlaneGeometry(2, 2, 1, 1).rotateX(-PI / 2), polar = rorlig('pölar', gPol, mPol, MAXFOREMAL)
  polar.castShadow = false
  polar.renderOrder = 3
  stad.push(gPol)
  const gast = skapaGast(bana, ctx.lage === 'jul', n, (namn, g) => { stad.push(g); return rorlig(namn, g, mSak, 1) })
  // Märket ovanför Sigge: skylten i litet format, svävande, så att han syns även bakom en kart
  const mf = new Form(!n)
  mf.lada(0.74, 0.53, 0.03, new Matrix4(), { farg: 0x2a201a, grov: 0.6 }, 0.006)
  for (const v of [0, PI]) mf.bild(0.71, 0.507, RUTA.sigge, new Matrix4().makeRotationY(v).multiply(flytt(0, 0, 0.018)), { farg: 0xffffff, grov: 0.45, glod: 0.75 })
  const gMarke = mf.klar(), marke = rorlig('siggemärke', gMarke, mSak, 1)
  stad.push(gMarke)
  const flackar = new Flackar(antalP + antalB + MAXFOREMAL + 2), sist = flackar.mesh.count - 2 // sedan gästens, och ringen runt Sigge
  grupp.add(flackar.mesh)
  grupp.updateMatrixWorld(true)

  const py = bana.paket.map((p) => bana.hojd(p.x, p.z)), by = bana.gomda.map(([x, z]) => bana.hojd(x, z)), nr = new Map(bana.paket.map((p, k) => [p.id, k])), lut = Float32Array.from([...bana.paket.map((p) => [p.x, p.z]), ...bana.gomda].flatMap(([x, z]) => { const l = lutning(bana, x, z); return [l.x, l.z] }))
  /** Hur framme varje sak är, 0 till 1, och ringens svallning efter att den plockats. */
  const framP = new Float32Array(antalP).fill(1), svallP = new Float32Array(antalP), framB = new Float32Array(antalB), svallB = new Float32Array(antalB)
  const polAlder = new Map<number, number>()
  let klocka = 0, gront = 0, tidForra = 0, ute = 0
  /** Plats och fart per föremål. Reglerna går i egna steg, så saken ritas en bit efter sitt senaste läge, precis som kartarna. */
  const spar = new Map<number, Float32Array>()
  const folj = (f: Foremal, steg: number, bak: number) => {
    let a = spar.get(f.id)
    if (!a) spar.set(f.id, (a = Float32Array.of(f.x, f.y, f.z, 0, 0, 0, f.x, f.y, f.z)))
    if (steg > 1e-4) for (let i = 0; i < 3; i++) { const v = i ? (i > 1 ? f.z : f.y) : f.x; a[i + 3] = (v - a[i]) / steg; a[i] = v }
    for (let i = 0; i < 3; i++) a[i + 6] = a[i] - a[i + 3] * bak
    return a
  }

  const satt = (o: InstancedMesh, k: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, s: number) => o.setMatrixAt(k, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.setScalar(s)))
  const svava = (o: InstancedMesh, k: number, x: number, y: number, z: number, fram: Float32Array, svall: Float32Array, finns: boolean, dt: number, flack: number, guld: number, hojd: number, vrid: number) => {
    // På väg tillbaka: ringen svallar en gång till, som ett litet pling
    if (finns && fram[k] === 0) svall[k] = 0.7
    const f = (fram[k] = min(1, max(0, fram[k] + (finns ? dt / 0.55 : -dt / 0.12))))
    svall[k] = max(0, svall[k] - dt / 0.4)
    const s = finns ? studs(f) : f * 1.25, gung = sin(klocka * 2.1 + k * 1.3)
    if (s > 0.002) satt(o, k, x, y + hojd + gung * 0.055, z, 0.1 * sin(klocka * 1.3 + k), klocka * vrid + k * 0.8, 0.12 + 0.05 * gung, s)
    else o.setMatrixAt(k, EJ)
    const v = svall[k]
    flackar.satt(flack, x, y + snodjup(x, z), z, (finns ? 0.55 * s : 0) + (v > 0 ? 0.6 + (1 - v) * 0.9 : 0), max(v * 1.4, finns ? s * (0.75 + 0.2 * gung) : 0), finns ? s * 0.9 : 0, guld, lut[flack * 2], lut[flack * 2 + 1])
  }

  const sattLage = (lage: Lage) => {
    const jul = lage === 'jul'
    uJul.value = jul ? 1 : 0
    paket.geometry = gPaket[lage]; bullar.geometry = gBulle[lage]; bollar.geometry = gBoll[lage]; klipp.geometry = gKlipp[lage]
    ris.visible = glod.visible = jul
  }
  sattLage(ctx.lage)

  function uppdatera(lopp: Lopp, handelser: readonly Handelse[], dt: number, alfa: number) {
    klocka += dt
    const steg = lopp.tid - tidForra
    tidForra = lopp.tid
    // Ett nytt lopp börjar om på samma nummer: då ska de gamla sakerna vara glömda
    if (steg < -0.5) { spar.clear(); polAlder.clear() }
    const L = uLampor.value as Vector4
    for (const h of handelser) {
      if (h.typ === 'rakna') { if (h.n) L.set(1, h.n < 3 ? 1 : 0, h.n < 2 ? 1 : 0, 0); else { L.set(1, 1, 1, 1); gront = 3 } }
      else if (h.typ === 'paket') { const k = nr.get(h.paket); if (k !== undefined) svallP[k] = 1 }
      else if (h.typ === 'hittade' && h.nr < antalB) svallB[h.nr] = 1
    }
    if (gront > 0 && (gront -= dt) <= 0) L.set(0, 0, 0, 0)

    // När spelaren är i mål går kameran runt karten: då är paketen bara i vägen
    const framme = lopp.karts[0]?.mal === null
    for (let k = 0; k < antalP; k++) { const p = bana.paket[k]; svava(paket, k, p.x, py[k], p.z, framP, svallP, framme && lopp.paket[k] === 0, dt, k, 0, 0.82, 1.15) }
    paket.instanceMatrix.needsUpdate = true
    if (antalB) {
      const fri = lopp.val.lage === 'fri'
      bullar.visible = fri
      if (fri) { for (let k = 0; k < antalB; k++) { const [x, z] = bana.gomda[k]; svava(bullar, k, x, by[k], z, framB, svallB, !lopp.hittade[k], dt, antalP + k, 1, 0.85, 1.7) } bullar.instanceMatrix.needsUpdate = true }
    }

    // Det som kastats, lagts ut eller kör själv
    let nb = 0, np = 0, nk = 0, i = antalP + antalB
    const bak = (1 - alfa) / 120
    for (const f of lopp.foremal) {
      if (f.slag === 'boll' && nb < MAXFOREMAL) {
        const a = folj(f, steg, bak), x = a[6], z = a[8]
        // Ballongen dallrar och drar ut sig i fartens riktning
        const dal = sin(klocka * 22 + f.id) * 0.07, jul = uJul.value as number, d = 1 + 0.1 * (1 - jul) + dal * (1 - jul)
        bollar.setMatrixAt(nb, _m.compose(_p.set(x, a[7], z), _q.setFromEuler(_e.set(jul ? klocka * 14 : 0, f.rikt, 0)), _s.set(2 - d, 2 - d, d)))
        if (i < sist) flackar.satt(i++, x, bana.hojd(x, z) + snodjup(x, z), z, 0.42, 0, 1, 0, lutning(bana, x, z).x, LUT.z)
        nb++
      } else if (f.slag === 'pol' && np < MAXFOREMAL) {
        const a = (polAlder.get(f.id) ?? 0) + dt
        polAlder.set(f.id, a)
        satt(polar, np, f.x, bana.hojd(f.x, f.z) + snodjup(f.x, f.z), f.z, 0, f.rikt + f.id, 0, POLR * studs(min(1, a / 0.35)) * min(1, max(0.01, f.liv / 0.7)))
        lutning(bana, f.x, f.z)
        const e = polar.instanceMatrix.array, o = np++ * 16
        e[o + 1] = LUT.x * e[o] + LUT.z * e[o + 2]; e[o + 9] = LUT.x * e[o + 8] + LUT.z * e[o + 10]
      } else if (f.slag === 'klippare' && nk < MAXFOREMAL) {
        const w = klocka * 31 + f.id * 3, a = folj(f, steg, bak), x = a[6], z = a[8]
        lutning(bana, x, z)
        satt(klipp, nk++, x, a[7] + 0.008 * sin(w * 1.3), z, 0.012 * sin(w) - LUT.x * sin(f.rikt) - LUT.z * cos(f.rikt), f.rikt + 0.05 * sin(klocka * 7), 0.014 * sin(w * 0.8) + LUT.x * cos(f.rikt) - LUT.z * sin(f.rikt), 1)
        if (i < sist) flackar.satt(i++, x, bana.hojd(x, z) + snodjup(x, z), z, 0.72, 0, 1, 0, LUT.x, LUT.z)
      }
    }
    // Glöm pölar som torkat, men inte de som ligger kvar (de skulle växa fram igen)
    if (polAlder.size > np + 8) for (const id of polAlder.keys()) if (!finnsKvar(lopp, id)) polAlder.delete(id)
    if (spar.size > lopp.foremal.length + 4) for (const id of spar.keys()) if (!finnsKvar(lopp, id)) spar.delete(id)
    bollar.count = nb; polar.count = np; klipp.count = nk
    for (; i < sist; i++) flackar.satt(i, 0, LAGST, 0, 0, 0, 0)
    gast.uppdatera(lopp, dt)
    const { x: gx, z: gz, r } = gast.flack
    lutning(bana, gx, gz)
    flackar.satt(sist, gx, bana.hojd(gx, gz) + snodjup(gx, gz), gz, r, 0, r ? 1 : 0, 0, LUT.x, LUT.z)
    // Ringen runt Sigge växer fram när han går ut, så att en vit katt syns på snön i god tid
    const S = lopp.sigge, puls = 0.5 + 0.5 * sin(klocka * 5.5)
    ute += ((S?.ute ? 1 : 0) - ute) * (1 - Math.exp(-5 * dt))
    uBlink.value = ute * (puls > 0.5 ? 1 : 0.05) * (0.7 + 0.5 * (uNatt.value as number))
    if (S && ute > 0.02) {
      const x = S.x - S.vx * bak, z = S.z - S.vz * bak, langs = bana.punkt(S.s, 0, SIGGEP).rikt
      lutning(bana, x, z)
      flackar.satt(sist + 1, x, bana.hojd(x, z) + snodjup(x, z), z, ute * (0.92 + 0.06 * puls), ute * (0.75 + 0.35 * puls), 0, 1, LUT.x, LUT.z)
      const m = min(1, ute * 1.05), gung = sin(klocka * 2.6)
      satt(marke, 0, x, bana.hojd(x, z) + 1.32 + 0.05 * gung, z, 0, langs + 0.12 * sin(klocka * 1.7), 0.04 * gung, m)
    } else { flackar.satt(sist + 1, 0, LAGST, 0, 0, 0, 0); marke.setMatrixAt(0, EJ) }
    marke.instanceMatrix.needsUpdate = true
    bollar.instanceMatrix.needsUpdate = polar.instanceMatrix.needsUpdate = klipp.instanceMatrix.needsUpdate = true
  }

  return {
    grupp, sattLage, uppdatera,
    kasta() { grupp.removeFromParent(); karta.kasta(); flackar.kasta(); for (const s of stad) s.dispose() }
  }
}
const SIGGEP = { x: 0, z: 0, rikt: 0 }
/** Pölens halva bredd i meter. */
const POLR = 1.35
