/**
 * Ljuset på slagfältet när det är mörkt: marschaller och snölyktor vid forten och längs gränsen, och på nyår också en ljusslinga på stolpar runt om.
 * Inga riktiga ljuskällor, de skulle kosta på varenda yta i hela världen. Skenet på snön är en hinna (jul/sken.ts), och murarna, sakerna
 * och figurerna läser samma ljus ur en liten volym (ljusvolym i jul/lampor.ts): en texturläsning hur många lampor det än är.
 */
import { Group, Mesh, MeshStandardNodeMaterial, Vector2, Vector3, Vector4, type BufferGeometry, type Material } from 'three/webgpu'
import { snolykta } from '../../../varld/gata/jul/former'
import { Bygge, v3 } from '../../../varld/jul/bygge'
import { lykta, marschall, type Samling } from '../../../varld/jul/figurer'
import { ljusvolym, skapaGlod, SKEN, type Lampa } from '../../../varld/jul/lampor'
import { lagor } from '../../../varld/jul/luft'
import { infall, SKYMNING, Skenytor } from '../../../varld/jul/sken'
import { T, type Nod } from '../../../varld/mark/brus'
import { SNOFARG, uNatt } from '../../../varld/miljo'
import { slump } from '../../../varld/slump'
import type { Sammanhang } from '../../../varld/typer'
import { skapaFalt } from '../falt'
import type { Falt, P2 } from '../typer'
import { fritt, kappar, nasta, vidFortet } from './grans'
import { BORDH, pabordet } from './bord'
import { yta } from './yta'

type Sken = (p: Nod, n: Nod) => Nod
/** Stolparna som ljusslingan hänger i på nyår, meter, och avståndet mellan lamporna. */
const STOLPE = 2.55, LAMPSTEG = 0.5
/** Så starkt slingans lampor lyser. De ska räcka till mitten av fältet, där man annars inte ser vem som är blå. */
const SLINGA = 34
/** Volymen sparar ljuset i 256 steg. Så mycket starkare läggs det in, så att det svaga i mitten inte blir trappsteg. */
const LYFT = 9

interface Platser { marschaller: P2[]; lyktor: P2[]; slinga: { a: P2; b: P2 }[]; stolpar: P2[] }
function platserna(f: Falt): Platser {
  const marschaller: P2[] = [], lyktor: P2[] = [], runt = kappar(f, 2.4)
  for (const lag of [0, 1] as const) {
    // Den första står snett framför öppningen, där den som spelar börjar (platser i falt.ts)
    for (const [fram, hoger] of [[0.7, 3.75], [0.1, -3], [-3.2, 2.4], [-3.2, -1.9]]) { const p = vidFortet(f, lag, fram, hoger); if (fritt(f, p[0], p[1], 0.1)) marschaller.push(p) }
    for (const [fram, hoger] of [[2.12, 1.95], [2.12, -1.95]]) { const p = vidFortet(f, lag, fram, hoger); if (fritt(f, p[0], p[1], 0.1)) lyktor.push(p) }
  }
  runt.forEach((k, i) => { if (i % 2 && marschaller.every((m) => Math.hypot(m[0] - k.x, m[1] - k.z) > 2.2)) { const l = Math.hypot(k.x - f.mitt[0], k.z - f.mitt[1]), q: P2 = [k.x + ((k.x - f.mitt[0]) / l) * 0.45, k.z + ((k.z - f.mitt[1]) / l) * 0.45]; if (fritt(f, q[0], q[1], 0.3)) marschaller.push(q) } })
  const hoga = f.nyar ? kappar(f, 4.8, 0.45) : []
  return { marschaller, lyktor, slinga: hoga.flatMap((k, i) => { const q = nasta(hoga, i); return k.vidare ? [{ a: [k.x, k.z] as P2, b: [q.x, q.z] as P2 }] : [] }), stolpar: hoga.map((k) => [k.x, k.z] as P2) }
}
/** Slingans lampor, med snöret hängande i en båge mellan stolparna. */
function slingan(p: Platser, arstid: Falt['arstid']) {
  return p.slinga.map(({ a, b }) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(l / LAMPSTEG)), ya = yta(a[0], a[1], arstid) + STOLPE, yb = yta(b[0], b[1], arstid) + STOLPE
    return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return v3(a[0] + (b[0] - a[0]) * t, ya + (yb - ya) * t - 0.42 * 4 * t * (1 - t) * Math.min(1, l / 5), a[1] + (b[1] - a[1]) * t) })
  })
}

interface Delat { nyckel: string; sken: Sken; lan: number; kasta(): void }
let delat: Delat | null = null
/**
 * Lampornas ljus mot en punkt och en normal i världen, att lägga i emissiveNode gånger ytans färg. null på sommaren.
 * Lånas av allt som står på fältet, också figurerna. Den sista som lämnar kastar volymen.
 */
export function lanaFaltsken(ctx: Sammanhang): { sken: Sken; kasta(): void } | null {
  if (ctx.lage !== 'jul') return null
  const nyckel = `${!!ctx.nyar}`
  if (!delat || delat.nyckel !== nyckel) {
    const f = skapaFalt('jul', !!ctx.nyar), p = platserna(f), h = (x: number, z: number) => yta(x, z, 'jul'), kallor: { p: Vector3; styrka: number }[] = []
    for (const [x, z] of p.marschaller) kallor.push({ p: v3(x, h(x, z) + 0.3, z), styrka: (f.nyar ? 10 : 8) * LYFT })
    for (const [x, z] of p.lyktor) kallor.push({ p: v3(x, h(x, z) + 0.25, z), styrka: 4 * LYFT })
    for (const b of f.baser) { const [x, z] = pabordet(b, 0.46, 0.1); kallor.push({ p: v3(x, h(...b.varm) + BORDH + 0.14, z), styrka: 3.5 * LYFT }) }
    for (const rad of slingan(p, 'jul')) for (let i = 1; i < rad.length; i += 3) kallor.push({ p: rad[i], styrka: SLINGA * LYFT })
    const v = ljusvolym(kallor, { cell: 0.5, racker: f.nyar ? 12 : 5.5, nara: 0.45, styrka: 0.105 * SKYMNING }), s = (P: Nod, N: Nod): Nod => v.sken(P, N).mul(1 / LYFT)
    delat = { nyckel, lan: 0, sken: s, kasta: () => v.textur.dispose() }
  }
  const min = delat
  min.lan++
  let kvar = true
  return { sken: min.sken, kasta() { if (!kvar) return; kvar = false; if (!--min.lan) { min.kasta(); if (delat === min) delat = null } } }
}

/**
 * Hjullastarens strålkastare mot det som står i deras väg: drivan den just lagt, murarna och de som krigar. På marken lyser maskinen själv (liv/fordon/material.ts),
 * och käglan är densamma som där. `lampa` = var de sitter: x, höjd, z och styrkan, `hall` = åt vilket håll (sin, cos). Gaster.ts flyttar dem, och styrkan är noll när han är borta.
 */
const lampa = T.uniform(new Vector4()), hall = T.uniform(new Vector2(0, 1))
export function lysLastaren(x: number, y: number, z: number, rikt: number, styrka: number) { lampa.value.set(x, y, z, styrka); hall.value.set(Math.sin(rikt), Math.cos(rikt)) }
/** Plogen tar allt som ligger närmare än så här framför lamporna (meter), och det som ligger brantare ner än så. */
const PLOGEN = 3, BRANT = 0.36
function lastarsken(P: Nod, N: Nod): Nod {
  const d = P.sub(lampa.xyz), l = d.x.mul(hall.x).add(d.z.mul(hall.y)), t = d.x.mul(hall.y).sub(d.z.mul(hall.x)).abs(), f = l.sub(PLOGEN).max(0), hojd = d.y.div(l.max(0.5))
  const kagla = T.smoothstep(0, 0.8, f).mul(f.mul(-0.11).exp()).mul(T.smoothstep(f.mul(0.34).add(1.4), f.mul(0.2).add(0.9), t)).mul(T.smoothstep(16, 9, f)).mul(T.smoothstep(-BRANT - 0.06, -BRANT + 0.06, hojd)).mul(T.smoothstep(0.12, -0.02, hojd))
  // Ljuset stryker längs snön: med alla korn i ytan blir den prickig som sandpapper, så här räknas mest formen
  const n = T.mix(T.normalWorldGeometry, N, 0.3).normalize()
  return T.vec3(1, 0.79, 0.48).mul(kagla.mul(n.dot(d.normalize()).mul(-0.75).add(0.25).max(0)).mul(lampa.w))
}

/** Lägger fältets ljus på ett färdigt material. Anropas när materialets egna noder är satta. */
export function medFaltsken<M extends MeshStandardNodeMaterial>(m: M, sken: Sken | null, styrka = 1): M {
  if (!sken) return m
  const e = (m.colorNode as Nod ?? T.materialColor).mul(sken(T.positionWorld, T.normalWorld).mul(styrka).add(lastarsken(T.positionWorld, T.normalWorld)))
  m.emissiveNode = m.emissiveNode ? (m.emissiveNode as Nod).add(e) : e
  return m
}

/** Allt som byggts med `Bygge` (jul/bygge.ts): färg, grovhet, metall och egen glöd per hörn, och fältets ljus. */
export function byggmaterial(sken: Sken | null) {
  const m = new MeshStandardNodeMaterial(), y = T.attribute('yta', 'vec3'), farg = (m.colorNode = T.attribute('color', 'vec3')) as Nod
  m.roughnessNode = y.x; m.metalnessNode = y.y; m.emissiveNode = farg.mul(y.z).mul(uNatt)
  return medFaltsken(m, sken)
}

/** Det som lyser. Bara när det är mörkt. */
export function skapaFaltljus(f: Falt, ctx: Sammanhang, mSak: Material): { grupp: Group; kasta(): void } {
  const grupp = new Group(), n = { lag: 0, mellan: 1, hog: 2 }[ctx.kvalitet], r = slump(1903), stad: (BufferGeometry | Material)[] = [], pl = platserna(f), h = (x: number, z: number) => yta(x, z, 'jul'), upp = v3(0, 1, 0)
  const lagg = (namn: string, o: Mesh, skugga = false) => { o.name = namn; o.castShadow = o.receiveShadow = skugga; stad.push(o.geometry); if (o.material !== mSak) stad.push(o.material as Material); grupp.add(o); return o }
  const s: Samling = { saker: new Bygge(r, [0.35, 0.6, 1][n]), sno: new Bygge(r), kuddar: [], lagor: [], rnd: r }, ytor = new Skenytor(), ljus: Lampa[] = []
  const fraser = (x: number, z: number, R: number, styrka: number, y: number) => {
    const p = v3(x, h(x, z) + y, z)
    ytor.yta(n ? 6 : 4, n ? 14 : 9, (u, v) => { const a = v * Math.PI * 2, q = u ** 1.5 * R, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q, P = v3(X, h(X, Z) + 0.022, Z); return { p: P, e: infall([{ p, styrka }], P, upp, undefined, 0.05) * (1 - u ** 3) } })
  }
  for (const [x, z] of pl.marschaller) {
    marschall(s, x, h(x, z) - 0.012, z)
    ljus.push({ p: v3(x, h(x, z) + 0.14, z), d: upp, r: 0.03, l: 0, styrka: 1.9, sockel: 'ingen', glod: 0.55, lever: true })
    fraser(x, z, f.nyar ? 3.1 : 2.7, f.nyar ? 9 : 7.5, 0.16)
  }
  for (const [x, z] of pl.lyktor) {
    snolykta(s, x, h(x, z) - 0.02, z, 1.05, n < 1)
    ljus.push({ p: v3(x, h(x, z) + 0.2, z), d: upp, r: 0.03, l: 0, styrka: 1, sockel: 'ingen', glod: 0.45, lever: true })
    fraser(x, z, 2, 4, 0.2)
  }
  // En lykta på bordet hemma, bredvid muggarna
  for (const b of f.baser) {
    const [x, z] = pabordet(b, 0.46, 0.1), y = h(...b.varm) + BORDH
    lykta(s, x, y, z, b.rikt + 0.4, 0.2)
    ljus.push({ p: v3(x, y + 0.09, z), d: upp, r: 0.02, l: 0, styrka: 1, sockel: 'ingen', glod: 0.3, lever: true })
    fraser(x, z, 2.2, 6, BORDH + 0.12)
  }
  // Ljuset i lyktan silar mellan bollarna: starkast på insidan
  const inifran = (p: Vector3, nn: Vector3) => { let e = 0; for (const [x, z] of pl.lyktor) { const dx = x - p.x, dz = z - p.z, dy = h(x, z) + 0.14 - p.y, d2 = dx * dx + dy * dy + dz * dz; if (d2 < 0.36) e += (0.02 / (d2 + 0.012)) * (0.3 + 0.7 * Math.max(0, (dx * nn.x + dy * nn.y + dz * nn.z) / (Math.sqrt(d2) + 1e-4))) } return Math.min(e, 1.4) * SKYMNING * 22 }
  if (s.sno.trianglar) {
    const m = new MeshStandardNodeMaterial({ roughness: 0.9 })
    m.colorNode = T.color(SNOFARG); m.emissiveNode = T.color(SNOFARG).mul(T.vec3(...SKEN)).mul(T.attribute('sken', 'float')).mul(uNatt)
    lagg('snölyktor', new Mesh(s.sno.geometri(inifran), m), n > 0)
  }

  // Nyår: en ljusslinga på stolpar runt hela fältet, och dess sken över snön
  const slinga = slingan(pl, 'jul'), slinglampor: { p: Vector3; styrka: number }[] = []
  for (const [x, z] of pl.stolpar) { const y = h(x, z); s.saker.ror([v3(x, y - 0.1, z), v3(x, y + STOLPE + 0.06, z)], 0.021, 7, { farg: 0x7a5a3c, grov: 0.85, ton: 0.1 }, { lock: true }) }
  for (const rad of slinga) {
    s.saker.ror(rad, 0.0055, 4, { farg: 0x10140f, grov: 0.7 })
    for (let i = 1; i < rad.length - 1; i++) { const p = rad[i].clone().setY(rad[i].y - 0.035); ljus.push({ p, d: upp, r: 0.016, l: 0, styrka: 1.5 + r() * 0.3, sockel: 'ingen', glod: 0.24 }); s.saker.klot(p, 0.021, { farg: 0xffc98a, grov: 0.3, glod: 5 }, 1); if (i % 3 === 1) slinglampor.push({ p, styrka: SLINGA }) }
  }
  if (slinglampor.length) {
    const xs = f.grans.map((p) => p[0]), zs = f.grans.map((p) => p[1]), x0 = Math.min(...xs) - 3, x1 = Math.max(...xs) + 3, z0 = Math.min(...zs) - 3, z1 = Math.max(...zs) + 3, steg = n ? 0.62 : 0.95
    ytor.yta(Math.round((x1 - x0) / steg), Math.round((z1 - z0) / steg), (u, v) => {
      const x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * v, p = v3(x, h(x, z) + 0.022, z), kant = Math.min(1, 7 * Math.min(u, 1 - u, v, 1 - v))
      return { p, e: infall(slinglampor, p, upp, undefined, 0.3) * kant }
    })
  }
  lagg('fältets ljussaker', new Mesh(s.saker.geometri(), mSak), n > 0)
  lagg('fältets lågor', lagor(s.lagor, r))
  lagg('fältets ljuspunkter', skapaGlod(ljus, r))
  const hinna = ytor.mesh()
  ;(hinna.material as Material).transparent = false // ritas före det som står på marken, se efterMarken i spar.ts
  lagg('fältets ljus på snön', hinna)
  return { grupp, kasta() { grupp.removeFromParent(); for (const q of stad) q.dispose() } }
}
